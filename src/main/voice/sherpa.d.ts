/** Minimální typy pro části `sherpa-onnx-node`, které ATLAS používá. */
declare module 'sherpa-onnx-node' {
  export interface Waveform {
    samples: Float32Array
    sampleRate: number
  }

  export class OfflineStream {
    acceptWaveform(w: Waveform): void
  }

  export class OfflineRecognizer {
    static createAsync(config: unknown): Promise<OfflineRecognizer>
    createStream(): OfflineStream
    decodeAsync(stream: OfflineStream): Promise<{ text: string }>
  }

  export class OfflineTts {
    static createAsync(config: unknown): Promise<OfflineTts>
    readonly sampleRate: number
    generateAsync(req: { text: string; sid: number; speed: number; enableExternalBuffer?: boolean }): Promise<Waveform>
  }

  export class Vad {
    constructor(config: unknown, bufferSizeInSeconds: number)
    acceptWaveform(samples: Float32Array): void
    isEmpty(): boolean
    isDetected(): boolean
    front(enableExternalBuffer?: boolean): { samples: Float32Array; start: number }
    pop(): void
    reset(): void
    flush(): void
  }
}
