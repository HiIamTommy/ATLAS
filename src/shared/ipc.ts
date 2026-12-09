import type { AgentEvent, AgentRequest, AuthMode, AuthStatus, VadResult, VoiceEvent, VoiceStatus } from './types'

/** Názvy IPC kanálů na jednom místě, aby se main a renderer nerozjely. */
export const IPC = {
  authStatus: 'auth:status',
  authLogin: 'auth:login',
  authSetApiKey: 'auth:setApiKey',
  authSetMode: 'auth:setMode',
  agentSend: 'agent:send',
  agentCancel: 'agent:cancel',
  agentEvent: 'agent:event',
  projectOpen: 'project:open',
  voiceStatus: 'voice:status',
  voiceTranscribe: 'voice:transcribe',
  voiceVadPush: 'voice:vadPush',
  voiceVadReset: 'voice:vadReset',
  voiceStopSpeaking: 'voice:stopSpeaking',
  voiceEvent: 'voice:event'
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
  voice: {
    /** Jsou stažené hlasové modely? */
    status(): Promise<VoiceStatus>
    /** Přepíše úsek řeči (16 kHz mono) na text. */
    transcribe(audio: Float32Array): Promise<string>
    /** Hands-free: pošle kus zvuku z mikrofonu do detektoru řeči. */
    vadPush(chunk: Float32Array): Promise<VadResult>
    vadReset(): Promise<void>
    /** Přeruší čtení odpovědi nahlas. */
    stopSpeaking(): Promise<void>
    onEvent(cb: (e: VoiceEvent) => void): () => void
  }
}
