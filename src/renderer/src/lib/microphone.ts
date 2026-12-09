import recorderUrl from './pcmRecorder.worklet.js?url'

/** Whisper i Silero VAD chtějí 16 kHz mono; Chromium mikrofon převzorkuje sám. */
export const SAMPLE_RATE = 16_000

export interface Microphone {
  analyser: AnalyserNode
  /** Zastaví mikrofon a vrátí vše, co se nahrálo (pro push-to-talk). */
  stop(): Promise<Float32Array>
}

/**
 * Otevře mikrofon. `onChunk` dostává průběžně kusy PCM (~100 ms) pro hands-free;
 * při push-to-talk stačí výsledek `stop()`.
 */
export async function openMicrophone(onChunk?: (chunk: Float32Array) => void): Promise<Microphone> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 }
  })
  const ctx = new AudioContext({ sampleRate: SAMPLE_RATE })
  await ctx.audioWorklet.addModule(recorderUrl)
  const source = ctx.createMediaStreamSource(stream)
  const analyser = ctx.createAnalyser()
  analyser.fftSize = 1024
  const recorder = new AudioWorkletNode(ctx, 'pcm-recorder')
  source.connect(analyser)
  source.connect(recorder)

  const chunks: Float32Array[] = []
  let flushed: (() => void) | null = null
  recorder.port.onmessage = (e: MessageEvent<Float32Array>) => {
    chunks.push(e.data)
    onChunk?.(e.data)
    flushed?.()
  }

  return {
    analyser,
    async stop() {
      // Dobrat poslední kus z workletu, ať se neusekne konec věty.
      await new Promise<void>((resolve) => {
        flushed = resolve
        recorder.port.postMessage('flush')
        setTimeout(resolve, 150)
      })
      stream.getTracks().forEach((t) => t.stop())
      recorder.port.onmessage = null
      void ctx.close()
      return concat(chunks)
    }
  }
}

function concat(chunks: Float32Array[]): Float32Array {
  const out = new Float32Array(chunks.reduce((n, c) => n + c.length, 0))
  let offset = 0
  for (const c of chunks) {
    out.set(c, offset)
    offset += c.length
  }
  return out
}
