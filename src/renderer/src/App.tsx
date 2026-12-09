import { useEffect } from 'react'
import { useAtlas } from './store'
import { LoginGate } from './components/LoginGate'
import { VoicePanel } from './components/VoicePanel'
import { WorkPanel } from './components/WorkPanel'

export function App() {
  const { auth, setAuth, addItem, setVoiceState } = useAtlas()

  useEffect(() => {
    window.atlas.auth.status().then(setAuth)
    return window.atlas.agent.onEvent((e) => {
      if (e.type === 'text') addItem({ kind: 'text', text: e.text })
      if (e.type === 'tool') addItem({ kind: 'tool', text: `${e.name}: ${e.summary}` })
      if (e.type === 'error') addItem({ kind: 'error', text: e.message })
      // S hlasem přepne stav na „připraven“ až dohraná odpověď (VoicePanel).
      if (e.type === 'done' && !useAtlas.getState().voiceReady) setVoiceState('idle')
    })
  }, [setAuth, addItem, setVoiceState])

  if (!auth?.signedIn) return <LoginGate />

  return (
    <div className="split">
      <VoicePanel />
      <WorkPanel />
    </div>
  )
}
