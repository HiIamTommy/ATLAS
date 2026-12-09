import { execFile, spawn } from 'node:child_process'
import { app, safeStorage } from 'electron'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { AuthMode, AuthStatus } from '@shared/types'
import { resolveClaude } from '../agent/resolveClaude'

interface StoredAuth {
  mode: AuthMode | null
  /** API klíč zašifrovaný přes safeStorage (na Windows DPAPI), base64. */
  encryptedApiKey?: string
}

/**
 * Přihlášení ke Claudovi. Pravidla (viz docs/ARCHITECTURE.md, část Přihlášení):
 * - Předplatné: přihlášení vždy proběhne oficiálním flow Claude Code (`claude auth login`
 *   v prohlížeči). ATLAS přihlašovací údaje ani tokeny nečte, neukládá a nepředává dál.
 * - API klíč: zadáš ho v UI, uloží se zašifrovaně jen na tomhle počítači a předává se
 *   CLI procesu jako proměnná prostředí `ANTHROPIC_API_KEY`.
 * Bez jednoho z toho ATLAS nepustí dál, takže jedna licence nejde sdílet mezi lidi.
 */
export class AuthService {
  private file = join(app.getPath('userData'), 'auth.json')

  private read(): StoredAuth {
    if (!existsSync(this.file)) return { mode: null }
    try {
      return JSON.parse(readFileSync(this.file, 'utf8')) as StoredAuth
    } catch {
      return { mode: null }
    }
  }

  private write(data: StoredAuth): void {
    writeFileSync(this.file, JSON.stringify(data, null, 2), 'utf8')
  }

  setMode(mode: AuthMode): Promise<AuthStatus> {
    this.write({ ...this.read(), mode })
    return this.status()
  }

  setApiKey(key: string): Promise<AuthStatus> {
    if (!safeStorage.isEncryptionAvailable()) {
      throw new Error('Šifrované úložiště systému není dostupné, klíč neuložím v čitelné podobě.')
    }
    const encryptedApiKey = safeStorage.encryptString(key.trim()).toString('base64')
    this.write({ mode: 'apiKey', encryptedApiKey })
    return this.status()
  }

  private apiKey(): string | null {
    const { encryptedApiKey } = this.read()
    if (!encryptedApiKey) return null
    return safeStorage.decryptString(Buffer.from(encryptedApiKey, 'base64'))
  }

  /** Prostředí pro proces Claude Code podle zvoleného režimu. */
  envForAgent(): NodeJS.ProcessEnv {
    const env = { ...process.env }
    // Nikdy nepřebírat cizí klíče z prostředí: rozhoduje jen to, co je nastavené v ATLASu.
    delete env.ANTHROPIC_API_KEY
    delete env.ANTHROPIC_AUTH_TOKEN
    delete env.CLAUDE_CODE_OAUTH_TOKEN
    const { mode } = this.read()
    if (mode === 'apiKey') {
      const key = this.apiKey()
      if (!key) throw new Error('API klíč není uložený.')
      env.ANTHROPIC_API_KEY = key
    }
    return env
  }

  async status(): Promise<AuthStatus> {
    const { mode } = this.read()
    if (mode === null) return { mode, signedIn: false }
    if (mode === 'apiKey') return { mode, signedIn: this.apiKey() !== null, detail: 'Vlastní API klíč' }

    const claude = await resolveClaude()
    return new Promise((resolve) => {
      execFile(
        claude.file,
        ['auth', 'status', '--json'],
        { env: this.envForAgent(), shell: claude.needsShell, timeout: 15_000 },
        (err, stdout) => {
          // `claude auth status` končí kódem 1, když nikdo není přihlášený, ale JSON vypíše
          // i tak. Chyba je proto jen to, z čeho žádný JSON nedostaneme.
          let s: { loggedIn?: boolean; authMethod?: string; email?: string }
          try {
            s = JSON.parse(stdout)
          } catch {
            const detail = err ? err.message : 'Nečitelná odpověď z `claude auth status`'
            return resolve({ mode, signedIn: false, detail })
          }
          if (!s.loggedIn) {
            return resolve({ mode, signedIn: false, detail: 'Přihlášení k účtu Claude neproběhlo. Zkus to znovu.' })
          }
          resolve({ mode, signedIn: true, account: s.email, detail: s.authMethod })
        }
      )
    })
  }

  /** Otevře oficiální přihlášení Claude Code (prohlížeč). Čeká, až skončí. */
  async login(): Promise<AuthStatus> {
    this.write({ ...this.read(), mode: 'subscription' })
    const claude = await resolveClaude()
    await new Promise<void>((resolve, reject) => {
      // Přihlášení může chtít vložit kód z prohlížeče, proto běží ve viditelném terminálu.
      // Na Windows dostane konzolový proces spuštěný s `detached` vlastní okno konzole,
      // takže není potřeba `cmd /c start` a jeho křehké uvozovky.
      const p =
        process.platform === 'win32'
          ? spawn(claude.file, ['auth', 'login', '--claudeai'], {
              env: this.envForAgent(),
              shell: claude.needsShell,
              detached: true,
              windowsHide: false
            })
          : spawn(claude.file, ['auth', 'login', '--claudeai'], { env: this.envForAgent(), stdio: 'inherit' })
      p.on('error', reject)
      p.on('exit', () => resolve())
    })
    return this.status()
  }
}
