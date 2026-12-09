import { useEffect, useRef } from 'react'

/**
 * Živá vizualizace hlasu. Kreslí z AnalyserNode: teď z mikrofonu,
 * ve fázi 2 i z přehrávaného výstupu TTS (stejný AudioContext).
 */
export function Waveform({ analyser, color }: { analyser: AnalyserNode | null; color: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const c = canvas.current
    if (!c) return
    const ctx = c.getContext('2d')!
    const data = new Uint8Array(analyser?.fftSize ?? 1024)
    let raf = 0
    let t = 0

    const draw = () => {
      const { width, height } = c
      ctx.clearRect(0, 0, width, height)
      ctx.lineWidth = 2
      ctx.strokeStyle = color
      ctx.beginPath()
      if (analyser) analyser.getByteTimeDomainData(data)
      for (let i = 0; i < data.length; i++) {
        const x = (i / (data.length - 1)) * width
        // Bez zvuku jemné "dýchání", ať panel nepůsobí mrtvě.
        const v = analyser ? (data[i] - 128) / 128 : Math.sin(i / 40 + t) * 0.03
        const y = height / 2 + v * (height / 2.2)
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.stroke()
      t += 0.04
      raf = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(raf)
  }, [analyser, color])

  return <canvas ref={canvas} width={560} height={220} className="waveform" />
}
