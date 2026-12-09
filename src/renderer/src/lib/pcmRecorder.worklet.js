/**
 * AudioWorklet: sbírá vzorky z mikrofonu (AudioContext běží na 16 kHz)
 * a posílá je do hlavního vlákna po kusech zhruba 100 ms.
 */
class PcmRecorder extends AudioWorkletProcessor {
  constructor() {
    super()
    this.buffer = new Float32Array(1600)
    this.length = 0
    this.port.onmessage = (e) => {
      if (e.data === 'flush') this.flush()
    }
  }

  flush() {
    if (this.length === 0) return
    this.port.postMessage(this.buffer.slice(0, this.length))
    this.length = 0
  }

  process(inputs) {
    const channel = inputs[0] && inputs[0][0]
    if (channel) {
      for (let i = 0; i < channel.length; i++) {
        this.buffer[this.length++] = channel[i]
        if (this.length === this.buffer.length) this.flush()
      }
    }
    return true
  }
}

registerProcessor('pcm-recorder', PcmRecorder)
