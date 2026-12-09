import type { AgentEvent, AgentRequest } from '@shared/types'

/**
 * Jediné místo, kudy ATLAS mluví s Claudem. Hlas i pracovní panel posílají požadavky
 * sem, do jedné sdílené relace, takže sdílí kontext.
 */
export interface AgentBackend {
  send(req: AgentRequest, onEvent: (e: AgentEvent) => void): Promise<void>
  cancel(): void
  /** Id relace Claude Code, přes které se navazuje (`--resume`). */
  readonly sessionId: string | null
}
