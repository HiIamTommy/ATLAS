import { useState } from 'react'
import { useAtlas } from '../store'

/** Bez přihlášení vlastním účtem Claude nebo vlastním API klíčem ATLAS dál nepustí. */
export function LoginGate() {
  const { auth, setAuth } = useAtlas()
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const run = async (fn: () => Promise<typeof auth>) => {
    setBusy(true)
    setError(null)
    try {
      const s = await fn()
      if (s) setAuth(s)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="login">
      <h1>ATLAS</h1>
      <p>Přihlas se svým účtem Claude, nebo zadej vlastní API klíč.</p>

      <button disabled={busy} onClick={() => run(() => window.atlas.auth.login())}>
        Přihlásit účtem Claude (předplatné)
      </button>
      <small>Přihlášení proběhne v prohlížeči přes oficiální Claude Code. ATLAS tvoje údaje nevidí.</small>

      <div className="or">nebo</div>

      <input
        type="password"
        placeholder="sk-ant-..."
        value={key}
        onChange={(e) => setKey(e.target.value)}
      />
      <button disabled={busy || !key} onClick={() => run(() => window.atlas.auth.setApiKey(key))}>
        Použít API klíč
      </button>
      <small>Klíč se uloží šifrovaně jen na tomto počítači.</small>

      {auth && !auth.signedIn && auth.detail && <p className="error">{auth.detail}</p>}
      {error && <p className="error">{error}</p>}
    </div>
  )
}
