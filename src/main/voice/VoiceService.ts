import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { AgentEvent, VoiceEvent, VoiceStatus } from '@shared/types'
import { SentenceSplitter } from './sentenceSplitter'
import { modelsDir, PiperTts, SileroVad, WhisperStt } from './SherpaVoice'
import type { Pcm16k } from './types'

/** Úseky kratší než tohle (0,3 s) jsou nejspíš omylem stisknutý mezerník nebo šum. */
const MIN_SAMPLES = 16_000 * 0.3

/** Markdown se nahlas nečte: odstraní značky, které by Piper vyslovil nebo zkomolil. */
function forSpeech(text: string): string {
  return text
    .replace(/`+/g, '')
    .replace(/[*_#>]+/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Hlasová vrstva v main procesu: přepis řeči, detekce řeči pro hands-free
 * a čtení odpovědí Clauda po větách.
 */
export class VoiceService {
  readonly stt = new WhisperStt()
  readonly tts = new PiperTts()
  readonly vad = new SileroVad()

  private splitter = new SentenceSplitter()
  /** Zvyšuje se při přerušení, rozpracované věty starší generace se zahodí. */
  private generation = 0
  private chain: Promise<void> = Promise.resolve()

  constructor(private emit: (e: VoiceEvent) => void) {}

  status(): VoiceStatus {
    const dir = modelsDir()
    const required = [
      'sherpa-onnx-whisper-turbo/turbo-tokens.txt',
      'vits-piper-cs_CZ-jirka-medium/tokens.txt',
      'silero_vad.onnx'
    ]
    const missing = required.filter((f) => !existsSync(join(dir, f)))
    return missing.length ? { ready: false, missing } : { ready: true }
  }

  /** Načte modely na pozadí, ať první věta nečeká několik sekund. */
  warmUp(): void {
    if (!this.status().ready) return
    void this.stt.warmUp().catch((e) => console.error('Whisper se nenačetl:', e))
    void this.tts.warmUp().catch((e) => console.error('Piper se nenačetl:', e))
  }

  async transcribe(audio: Pcm16k): Promise<string> {
    if (audio.length < MIN_SAMPLES) return ''
    return this.stt.transcribe(audio)
  }

  vadPush(chunk: Pcm16k): { speaking: boolean; segments: Pcm16k[] } {
    const segments = this.vad.push(chunk).filter((s) => s.length >= MIN_SAMPLES)
    return { speaking: this.vad.speaking, segments }
  }

  vadReset(): void {
    this.vad.reset()
  }

  /** Přeruší čtení: zahodí rozpracované věty (barge-in nebo nový dotaz). */
  stopSpeaking(): void {
    this.generation++
    this.splitter = new SentenceSplitter()
  }

  /** Napojí se na události agenta a mluvenou část odpovědi pošle do TTS. */
  onAgentEvent(e: AgentEvent): void {
    if (!this.status().ready) return
    if (e.type === 'text') {
      // Bloky textu přicházejí celé, mezi nimi chybí mezera, kterou splitter potřebuje.
      this.splitter.push(e.text + '\n').speak.forEach((s) => this.enqueue(s))
    } else if (e.type === 'done' || e.type === 'error') {
      this.splitter.flush().forEach((s) => this.enqueue(s))
      this.enqueueEnd()
    }
  }

  private enqueue(sentence: string): void {
    const text = forSpeech(sentence)
    if (!/[\p{L}\p{N}]/u.test(text)) return
    const gen = this.generation
    this.chain = this.chain.then(async () => {
      if (gen !== this.generation) return
      try {
        const audio = await this.tts.synthesize(text)
        if (gen !== this.generation) return
        this.emit({ type: 'audio', text, samples: audio.samples, sampleRate: audio.sampleRate })
      } catch (err) {
        this.emit({ type: 'error', message: `Čtení nahlas selhalo: ${err instanceof Error ? err.message : err}` })
      }
    })
  }

  private enqueueEnd(): void {
    const gen = this.generation
    this.chain = this.chain.then(() => {
      if (gen === this.generation) this.emit({ type: 'end' })
    })
  }
}
