/** Zachytávání mikrofonu pro vizualizaci a (ve fázi 2) pro STT. */
export async function openMicrophone(): Promise<{ analyser: AnalyserNode; stop(): void }> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 }
  })
  const ctx = new AudioContext()
  const source = ctx.createMediaStreamSource(stream)
  const analyser = ctx.createAnalyser()
  analyser.fftSize = 1024
  source.connect(analyser)
  return {
    analyser,
    stop() {
      stream.getTracks().forEach((t) => t.stop())
      void ctx.close()
    }
  }
}
