/** Sdílené typy mezi main procesem, preloadem a rendererem. */

export type ModelAlias = 'opus' | 'sonnet' | 'haiku'

/**
 * Jak se ATLAS přihlašuje ke Claudovi.
 * - `subscription`: nezměněný Claude Code CLI přihlášený tvým účtem přes oficiální `claude auth login`.
 *   ATLAS tokeny nikdy nečte ani neukládá.
 * - `apiKey`: tvůj vlastní API klíč z Claude Console, uložený šifrovaně (Electron safeStorage / DPAPI).
 */
export type AuthMode = 'subscription' | 'apiKey'

export interface AuthStatus {
  mode: AuthMode | null
  signedIn: boolean
  /** Lidsky čitelný popis účtu, pokud ho CLI vrátí (např. e-mail). */
  account?: string
  detail?: string
}

/** Stav hlasového rozhraní v levém panelu. */
export type VoiceState = 'idle' | 'listening' | 'thinking' | 'speaking'

export type InputMode = 'handsFree' | 'pushToTalk'

/** Události, které agent (Claude Code) posílá do UI. */
export type AgentEvent =
  | { type: 'session'; sessionId: string }
  | { type: 'text'; text: string }
  | { type: 'tool'; name: string; summary: string }
  | { type: 'done'; costUsd?: number }
  | { type: 'error'; message: string }

export interface AgentRequest {
  prompt: string
  /** Kořenová složka otevřeného projektu (cwd pro Claude Code). */
  projectDir: string
  model: ModelAlias
}
