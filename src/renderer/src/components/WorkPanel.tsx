import { useAtlas } from '../store'

/**
 * Pracovní panel. Fáze 1: otevření projektu a průběžný výstup agenta.
 * Další fáze: strom souborů, editor (Monaco), terminál (xterm.js + node-pty), poznámky.
 */
export function WorkPanel() {
  const { projectDir, setProjectDir, items } = useAtlas()

  return (
    <section className="work">
      <header>
        <button onClick={async () => setProjectDir(await window.atlas.project.open())}>Otevřít projekt</button>
        <span className="path">{projectDir ?? 'Žádný projekt'}</span>
      </header>
      <div className="feed">
        {items.map((it, i) => (
          <pre key={i} className={`item ${it.kind}`}>
            {it.text}
          </pre>
        ))}
      </div>
    </section>
  )
}
