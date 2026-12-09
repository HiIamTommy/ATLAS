import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

export interface ClaudeCommand {
  /** Cesta ke spustitelnému souboru `claude`. */
  file: string
  /** Na Windows je instalace přes npm jen `claude.cmd`, ten jde spustit jen přes shell. */
  needsShell: boolean
}

let cached: ClaudeCommand | null = null

/**
 * Najde nainstalovaný Claude Code CLI. Přednost má `ATLAS_CLAUDE_PATH`,
 * pak nativní instalace (`claude.exe` na Windows), pak cokoli na PATH.
 * ATLAS používá CLI tak, jak ho Anthropic vydává, nic v něm nemění.
 */
export async function resolveClaude(): Promise<ClaudeCommand> {
  if (cached) return cached
  const override = process.env.ATLAS_CLAUDE_PATH
  if (override) return (cached = { file: override, needsShell: /\.(cmd|bat)$/i.test(override) })

  if (process.platform === 'win32') {
    try {
      const { stdout } = await execFileAsync('where', ['claude'])
      const hits = stdout.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)
      const exe = hits.find((h) => h.toLowerCase().endsWith('.exe'))
      if (exe) return (cached = { file: exe, needsShell: false })
      if (hits[0]) return (cached = { file: hits[0], needsShell: true })
    } catch {
      /* spadne níž na chybu */
    }
    throw new Error('Claude Code CLI nebyl nalezen. Nainstaluj ho podle https://code.claude.com/docs/en/setup')
  }
  return (cached = { file: 'claude', needsShell: false })
}
