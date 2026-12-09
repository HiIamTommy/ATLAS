import type { AgentEvent, AgentRequest, AuthMode, AuthStatus } from './types'

/** Názvy IPC kanálů na jednom místě, aby se main a renderer nerozjely. */
export const IPC = {
  authStatus: 'auth:status',
  authLogin: 'auth:login',
  authSetApiKey: 'auth:setApiKey',
  authSetMode: 'auth:setMode',
  agentSend: 'agent:send',
  agentCancel: 'agent:cancel',
  agentEvent: 'agent:event',
  projectOpen: 'project:open'
} as const

/** API, které preload vystaví rendereru jako `window.atlas`. */
export interface AtlasApi {
  auth: {
    status(): Promise<AuthStatus>
    /** Spustí oficiální přihlášení Claude Code v prohlížeči. */
    login(): Promise<AuthStatus>
    setMode(mode: AuthMode): Promise<AuthStatus>
    setApiKey(key: string): Promise<AuthStatus>
  }
  agent: {
    send(req: AgentRequest): Promise<void>
    cancel(): Promise<void>
    onEvent(cb: (e: AgentEvent) => void): () => void
  }
  project: {
    open(): Promise<string | null>
  }
}
