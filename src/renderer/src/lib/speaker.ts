/**
 * Přehrává věty z TTS za sebou bez mezer. Přes AnalyserNode z něj kreslí vlna,
 * takže vizualizace jde přímo z hlasu ATLASu.
 */
export class Speaker {
  private ctx = new AudioContext()
  readonly analyser: AnalyserNode
  private nextTime = 0
  private playing = new Set<AudioBufferSourceNode>()
  /** Zavolá se, když dohraje poslední naplánovaná věta. */
  onDrained: (() => void) | null = null

  constructor() {
    this.analyser = this.ctx.createAnalyser()
    this.analyser.fftSize = 1024
    this.analyser.connect(this.ctx.destination)
  }

  get isPlaying(): boolean {
    return this.playing.size > 0
  }

  play(samples: Float32Array, sampleRate: number): void {
    if (this.ctx.state === 'suspended') void this.ctx.resume()
    const buffer = this.ctx.createBuffer(1, samples.length, sampleRate)
    buffer.copyToChannel(new Float32Array(samples), 0)
    const node = this.ctx.createBufferSource()
    node.buffer = buffer
    node.connect(this.analyser)
    const start = Math.max(this.ctx.currentTime + 0.02, this.nextTime)
    node.start(start)
    this.nextTime = start + buffer.duration
    this.playing.add(node)
    node.onended = () => {
      this.playing.delete(node)
      if (this.playing.size === 0) this.onDrained?.()
    }
  }

  /** Okamžitě umlčí (barge-in, nový dotaz). */
  stop(): void {
    for (const node of this.playing) {
      node.onended = null
      node.stop()
    }
    this.playing.clear()
    this.nextTime = 0
  }
}
