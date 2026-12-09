import { useEffect, useRef, useState } from 'react'
import type { ModelAlias, VoiceState } from '@shared/types'
import { useAtlas } from '../store'
import { Waveform } from './Waveform'
import { openMicrophone } from '../lib/microphone'

const stateLabel: Record<VoiceState, string> = {
  idle: 'Připraven',
  listening: 'Poslouchám…',
  thinking: 'Přemýšlím…',
  speaking: 'Mluvím…'
}
const stateColor: Record<VoiceState, string> = {
  idle: '#5b6b82',
  listening: '#4fd1c5',
  thinking: '#f6c453',
  speaking: '#8b9cff'
}

export function VoicePanel() {
  const { model, setModel, inputMode, setInputMode, voiceState, setVoiceState, projectDir, addItem } = useAtlas()
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null)
  const mic = useRef<Awaited<ReturnType<typeof openMicrophone>> | null>(null)
  const [draft, setDraft] = useState('')

  // Push-to-talk: podržený mezerník (mimo textová pole) zapne mikrofon.
  useEffect(() => {
    if (inputMode !== 'pushToTalk') return
    const isTyping = (e: KeyboardEvent) => (e.target as HTMLElement)?.tagName === 'INPUT'
    const down = async (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat || isTyping(e) || mic.current) return
      mic.current = await openMicrophone()
      setAnalyser(mic.current.analyser)
      setVoiceState('listening')
    }
    const up = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || !mic.current) return
      mic.current.stop()
      mic.current = null
      setAnalyser(null)
      // TODO(fáze 2): nahraný úsek -> STT (Whisper) -> send()
      setVoiceState('idle')
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [inputMode, setVoiceState])

  const send = async (prompt: string) => {
    if (!prompt.trim()) return
    if (!projectDir) {
      addItem({ kind: 'error', text: 'Nejdřív otevři projekt v pravém panelu.' })
      return
    }
    addItem({ kind: 'text', text: `🗣 ${prompt}` })
    setVoiceState('thinking')
    try {
      await window.atlas.agent.send({ prompt, projectDir, model })
    } catch (e) {
      addItem({ kind: 'error', text: e instanceof Error ? e.message : String(e) })
      setVoiceState('idle')
    }
  }

  return (
    <section className="voice">
      <header>
        <select value={model} onChange={(e) => setModel(e.target.value as ModelAlias)}>
          <option value="opus">Opus</option>
          <option value="sonnet">Sonnet</option>
          <option value="haiku">Haiku</option>
        </select>
        <div className="toggle">
          <button className={inputMode === 'handsFree' ? 'on' : ''} onClick={() => setInputMode('handsFree')}>
            Hands-free
          </button>
          <button className={inputMode === 'pushToTalk' ? 'on' : ''} onClick={() => setInputMode('pushToTalk')}>
            Push-to-talk
          </button>
        </div>
      </header>

      <Waveform analyser={analyser} color={stateColor[voiceState]} />
      <div className="state" style={{ color: stateColor[voiceState] }}>
        {stateLabel[voiceState]}
      </div>
      {inputMode === 'pushToTalk' && <small>Podrž mezerník a mluv.</small>}

      {/* Dočasný textový vstup, než bude hotové STT. */}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void send(draft)
          setDraft('')
        }}
      >
        <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Napiš otázku…" />
      </form>
    </section>
  )
}
