import { useCallback, useEffect, useRef, useState } from 'react'
import type { ModelAlias, VoiceState } from '@shared/types'
import { useAtlas } from '../store'
import { Waveform } from './Waveform'
import { openMicrophone, type Microphone } from '../lib/microphone'
import { Speaker } from '../lib/speaker'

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

/** Jeden přehrávač pro celou aplikaci (AudioContext se nemá vytvářet opakovaně). */
const speaker = new Speaker()

export function VoicePanel() {
  const {
    model, setModel, inputMode, setInputMode, voiceState, setVoiceState,
    addItem, voiceReady, setVoiceReady
  } = useAtlas()
  const [micAnalyser, setMicAnalyser] = useState<AnalyserNode | null>(null)
  const [missing, setMissing] = useState<string[]>([])
  const [draft, setDraft] = useState('')
  const mic = useRef<Microphone | null>(null)
  /** Main už poslal všechny věty aktuální odpovědi. */
  const answerComplete = useRef(false)

  const state = () => useAtlas.getState().voiceState

  const send = useCallback(
    async (prompt: string) => {
      if (!prompt.trim()) return
      const { projectDir, model } = useAtlas.getState()
      if (!projectDir) {
        addItem({ kind: 'error', text: 'Nejdřív otevři projekt v pravém panelu.' })
        setVoiceState('idle')
        return
      }
      speaker.stop()
      answerComplete.current = false
      addItem({ kind: 'text', text: `🗣 ${prompt}` })
      setVoiceState('thinking')
      try {
        await window.atlas.agent.send({ prompt, projectDir, model })
      } catch (e) {
        addItem({ kind: 'error', text: e instanceof Error ? e.message : String(e) })
        setVoiceState('idle')
      }
    },
    [addItem, setVoiceState]
  )

  /** Přepíše nahraný úsek a pošle ho Claudovi. */
  const handleSpeech = useCallback(
    async (audio: Float32Array) => {
      setVoiceState('thinking')
      try {
        const text = await window.atlas.voice.transcribe(audio)
        if (!text) {
          setVoiceState('idle')
          return
        }
        await send(text)
      } catch (e) {
        addItem({ kind: 'error', text: `Přepis řeči selhal: ${e instanceof Error ? e.message : String(e)}` })
        setVoiceState('idle')
      }
    },
    [addItem, send, setVoiceState]
  )

  /** Uživatel skočil ATLASu do řeči: umlčet a poslouchat. */
  const bargeIn = useCallback(() => {
    speaker.stop()
    void window.atlas.voice.stopSpeaking()
  }, [])

  // Stav modelů a hlasový výstup z main procesu.
  useEffect(() => {
    window.atlas.voice.status().then((s) => {
      setVoiceReady(s.ready)
      setMissing(s.missing ?? [])
    })
    speaker.onDrained = () => {
      if (answerComplete.current && state() === 'speaking') setVoiceState('idle')
    }
    return window.atlas.voice.onEvent((e) => {
      if (e.type === 'audio') {
        if (state() === 'listening') return // uživatel mezitím začal mluvit
        setVoiceState('speaking')
        speaker.play(e.samples, e.sampleRate)
      } else if (e.type === 'end') {
        answerComplete.current = true
        if (!speaker.isPlaying && state() !== 'listening') setVoiceState('idle')
      } else if (e.type === 'error') {
        addItem({ kind: 'error', text: e.message })
      }
    })
  }, [addItem, setVoiceReady, setVoiceState])

  // Push-to-talk: podržený mezerník (mimo textová pole) nahrává, puštěný odešle.
  useEffect(() => {
    if (inputMode !== 'pushToTalk') return
    const isTyping = (e: KeyboardEvent) => (e.target as HTMLElement)?.tagName === 'INPUT'
    let opening: Promise<void> | null = null
    const down = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat || isTyping(e) || mic.current || opening) return
      e.preventDefault()
      if (!useAtlas.getState().voiceReady) {
        addItem({ kind: 'error', text: 'Hlasové modely nejsou stažené. Spusť `npm run models` a restartuj ATLAS.' })
        return
      }
      if (state() === 'thinking') return
      bargeIn()
      setVoiceState('listening')
      opening = openMicrophone()
        .then((m) => {
          mic.current = m
          setMicAnalyser(m.analyser)
        })
        .catch((err) => {
          addItem({ kind: 'error', text: `Mikrofon nejde otevřít: ${err instanceof Error ? err.message : err}` })
          setVoiceState('idle')
        })
        .finally(() => (opening = null))
    }
    const up = async (e: KeyboardEvent) => {
      if (e.code !== 'Space') return
      await opening
      const m = mic.current
      if (!m) return
      mic.current = null
      setMicAnalyser(null)
      const audio = await m.stop()
      void handleSpeech(audio)
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      void mic.current?.stop()
      mic.current = null
      setMicAnalyser(null)
    }
  }, [inputMode, addItem, bargeIn, handleSpeech, setVoiceState])

  // Hands-free: mikrofon běží stále, úseky řeči hledá Silero VAD v main procesu.
  useEffect(() => {
    if (inputMode !== 'handsFree' || !voiceReady) return
    let cancelled = false
    let opened: Microphone | null = null
    let queue = Promise.resolve()
    void window.atlas.voice.vadReset()

    const onChunk = (chunk: Float32Array) => {
      // Kusy jdou do VAD postupně, aby se nepředbíhaly.
      queue = queue.then(async () => {
        if (cancelled) return
        const { speaking, segments } = await window.atlas.voice.vadPush(chunk)
        const now = state()
        if (speaking && now === 'speaking') bargeIn()
        if (speaking && (now === 'idle' || now === 'speaking')) setVoiceState('listening')
        for (const seg of segments) {
          if (state() === 'thinking') continue // Claude ještě odpovídá na předchozí dotaz
          await handleSpeech(seg)
        }
        if (!speaking && segments.length === 0 && state() === 'listening') setVoiceState('idle')
      })
    }

    openMicrophone(onChunk)
      .then((m) => {
        if (cancelled) return void m.stop()
        opened = m
        setMicAnalyser(m.analyser)
      })
      .catch((err) => addItem({ kind: 'error', text: `Mikrofon nejde otevřít: ${err instanceof Error ? err.message : err}` }))

    return () => {
      cancelled = true
      void opened?.stop()
      setMicAnalyser(null)
    }
  }, [inputMode, voiceReady, addItem, bargeIn, handleSpeech, setVoiceState])

  const analyser = voiceState === 'speaking' ? speaker.analyser : micAnalyser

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
      {!voiceReady && missing.length > 0 && (
        <p className="error">Chybí hlasové modely. Spusť v terminálu `npm run models` a restartuj ATLAS.</p>
      )}
      {voiceReady && inputMode === 'pushToTalk' && <small>Podrž mezerník a mluv, puštěním odešleš.</small>}
      {voiceReady && inputMode === 'handsFree' && <small>Mluv normálně, ATLAS pozná konec věty sám.</small>}

      <form
        onSubmit={(e) => {
          e.preventDefault()
          void send(draft)
          setDraft('')
        }}
      >
        <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Nebo napiš otázku…" />
      </form>
    </section>
  )
}
