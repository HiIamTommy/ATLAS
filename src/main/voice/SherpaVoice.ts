import { app } from 'electron'
import { existsSync } from 'node:fs'
import { cpus } from 'node:os'
import { join } from 'node:path'
import type { OfflineRecognizer, OfflineTts, Vad } from 'sherpa-onnx-node'
import type { Pcm16k, SpeechToText, SynthesizedAudio, TextToSpeech, VoiceActivityDetector } from './types'

/**
 * Lokální hlas přes sherpa-onnx: Whisper (STT), Piper (TTS) a Silero VAD.
 * Modely stahuje `npm run models` do složky models/.
 */

const SAMPLE_RATE = 16_000

/** Složka s modely: `ATLAS_MODELS_DIR`, v sestavené aplikaci resources/models, jinak models/ v projektu. */
export function modelsDir(): string {
  if (process.env.ATLAS_MODELS_DIR) return process.env.ATLAS_MODELS_DIR
  return app.isPackaged ? join(process.resourcesPath, 'models') : join(app.getAppPath(), 'models')
}

/** Nativní modul se načítá až při prvním použití, aby start aplikace nečekal na DLL. */
function sherpa(): typeof import('sherpa-onnx-node') {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('sherpa-onnx-node')
}

function need(file: string): string {
  if (!existsSync(file)) {
    throw new Error(`Chybí hlasový model ${file}. Stáhni modely příkazem \`npm run models\`.`)
  }
  return file
}

const threads = Math.max(1, Math.min(8, cpus().length - 2))

export class WhisperStt implements SpeechToText {
  private recognizer: Promise<OfflineRecognizer> | null = null

  private load(): Promise<OfflineRecognizer> {
    if (!this.recognizer) {
      const dir = join(modelsDir(), 'sherpa-onnx-whisper-turbo')
      this.recognizer = sherpa()
        .OfflineRecognizer.createAsync({
          featConfig: { sampleRate: SAMPLE_RATE, featureDim: 128 },
          modelConfig: {
            whisper: {
              encoder: need(join(dir, 'turbo-encoder.int8.onnx')),
              decoder: need(join(dir, 'turbo-decoder.int8.onnx')),
              language: 'cs',
              task: 'transcribe',
              tailPaddings: -1
            },
            tokens: need(join(dir, 'turbo-tokens.txt')),
            numThreads: threads,
            provider: 'cpu',
            debug: 0
          }
        })
        .catch((e) => {
          this.recognizer = null
          throw e
        })
    }
    return this.recognizer
  }

  /** Načte model dopředu, aby první dotaz nečekal. */
  warmUp(): Promise<unknown> {
    return this.load()
  }

  async transcribe(audio: Pcm16k): Promise<string> {
    const recognizer = await this.load()
    const stream = recognizer.createStream()
    stream.acceptWaveform({ samples: audio, sampleRate: SAMPLE_RATE })
    const result = await recognizer.decodeAsync(stream)
    return result.text.trim()
  }
}

export class PiperTts implements TextToSpeech {
  private tts: Promise<OfflineTts> | null = null

  private load(): Promise<OfflineTts> {
    if (!this.tts) {
      const dir = join(modelsDir(), 'vits-piper-cs_CZ-jirka-medium')
      this.tts = sherpa()
        .OfflineTts.createAsync({
          model: {
            vits: {
              model: need(join(dir, 'cs_CZ-jirka-medium.onnx')),
              tokens: need(join(dir, 'tokens.txt')),
              dataDir: join(dir, 'espeak-ng-data')
            },
            numThreads: 2,
            provider: 'cpu',
            debug: 0
          },
          maxNumSentences: 1
        })
        .catch((e) => {
          this.tts = null
          throw e
        })
    }
    return this.tts
  }

  warmUp(): Promise<unknown> {
    return this.load()
  }

  async synthesize(text: string): Promise<SynthesizedAudio> {
    const tts = await this.load()
    const audio = await tts.generateAsync({ text, sid: 0, speed: 1.0, enableExternalBuffer: false })
    return { samples: audio.samples, sampleRate: audio.sampleRate }
  }
}

export class SileroVad implements VoiceActivityDetector {
  private vad: Vad | null = null
  /** Silero chce okna po 512 vzorcích, zbytek čeká na další kus. */
  private pending = new Float32Array(0)
  private static WINDOW = 512

  private load(): Vad {
    if (!this.vad) {
      this.vad = new (sherpa().Vad)(
        {
          sileroVad: {
            model: need(join(modelsDir(), 'silero_vad.onnx')),
            threshold: 0.5,
            minSilenceDuration: 0.7,
            minSpeechDuration: 0.25,
            maxSpeechDuration: 25,
            windowSize: SileroVad.WINDOW
          },
          sampleRate: SAMPLE_RATE,
          numThreads: 1,
          provider: 'cpu',
          debug: 0
        },
        60
      )
    }
    return this.vad
  }

  /** True, když VAD právě slyší řeč (pro barge-in a stav „poslouchám“). */
  get speaking(): boolean {
    return this.vad?.isDetected() ?? false
  }

  push(chunk: Pcm16k): Pcm16k[] {
    const vad = this.load()
    const all = new Float32Array(this.pending.length + chunk.length)
    all.set(this.pending)
    all.set(chunk, this.pending.length)
    let offset = 0
    for (; offset + SileroVad.WINDOW <= all.length; offset += SileroVad.WINDOW) {
      vad.acceptWaveform(all.subarray(offset, offset + SileroVad.WINDOW))
    }
    this.pending = all.slice(offset)

    const segments: Pcm16k[] = []
    while (!vad.isEmpty()) {
      segments.push(Float32Array.from(vad.front(false).samples))
      vad.pop()
    }
    return segments
  }

  reset(): void {
    this.vad?.reset()
    this.pending = new Float32Array(0)
  }
}
