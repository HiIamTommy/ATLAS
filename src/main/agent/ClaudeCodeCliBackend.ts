import { spawn, type ChildProcess } from 'node:child_process'
import { createInterface } from 'node:readline'
import type { AgentEvent, AgentRequest } from '@shared/types'
import type { AgentBackend } from './AgentBackend'
import type { AuthService } from '../auth/AuthService'
import { resolveClaude } from './resolveClaude'

/**
 * Backend nad nezměněným Claude Code CLI v headless režimu:
 *   claude -p --output-format stream-json --verbose --model <m> [--resume <id>]
 * Prompt jde přes stdin, takže v argumentech není nic z uživatelského vstupu.
 * Funguje pro oba režimy přihlášení; liší se jen prostředí z AuthService.
 */
export class ClaudeCodeCliBackend implements AgentBackend {
  private proc: ChildProcess | null = null
  private _sessionId: string | null = null

  constructor(
    private auth: AuthService,
    private promptFile: () => string
  ) {}

  get sessionId(): string | null {
    return this._sessionId
  }

  async send(req: AgentRequest, onEvent: (e: AgentEvent) => void): Promise<void> {
    if (this.proc) throw new Error('Agent už pracuje, počkej nebo ho zruš.')
    const claude = await resolveClaude()
    const args = [
      '-p',
      '--output-format', 'stream-json',
      '--verbose',
      '--model', req.model,
      // Úpravy souborů schvaluje uživatel v UI později přes --permission-prompt-tool;
      // pro začátek povolujeme úpravy, příkazy ne.
      '--permission-mode', 'acceptEdits',
      '--append-system-prompt-file', this.promptFile()
    ]
    if (this._sessionId) args.push('--resume', this._sessionId)

    const proc = spawn(claude.file, args, {
      cwd: req.projectDir,
      env: this.auth.envForAgent(),
      shell: claude.needsShell,
      stdio: ['pipe', 'pipe', 'pipe']
    })
    this.proc = proc
    proc.stdin.end(req.prompt)

    let stderr = ''
    proc.stderr.on('data', (d) => (stderr += String(d)))

    const lines = createInterface({ input: proc.stdout })
    lines.on('line', (line) => {
      for (const e of parseStreamLine(line)) {
        if (e.type === 'session') this._sessionId = e.sessionId
        onEvent(e)
      }
    })

    await new Promise<void>((resolve) => {
      proc.on('error', (err) => onEvent({ type: 'error', message: err.message }))
      proc.on('close', (code) => {
        this.proc = null
        if (code !== 0 && code !== null) {
          onEvent({ type: 'error', message: stderr.trim() || `claude skončil s kódem ${code}` })
        }
        resolve()
      })
    })
  }

  cancel(): void {
    this.proc?.kill()
  }
}

/** Převede jeden řádek stream-json výstupu na události pro UI. */
export function parseStreamLine(line: string): AgentEvent[] {
  if (!line.trim()) return []
  let msg: any
  try {
    msg = JSON.parse(line)
  } catch {
    return []
  }
  const out: AgentEvent[] = []
  if (msg.type === 'system' && msg.subtype === 'init' && msg.session_id) {
    out.push({ type: 'session', sessionId: msg.session_id })
  } else if (msg.type === 'assistant' && Array.isArray(msg.message?.content)) {
    for (const block of msg.message.content) {
      if (block.type === 'text' && block.text) out.push({ type: 'text', text: block.text })
      if (block.type === 'tool_use') {
        out.push({ type: 'tool', name: block.name, summary: JSON.stringify(block.input).slice(0, 200) })
      }
    }
  } else if (msg.type === 'result') {
    if (msg.is_error) out.push({ type: 'error', message: String(msg.result ?? 'Neznámá chyba') })
    out.push({ type: 'done', costUsd: msg.total_cost_usd })
  }
  return out
}
