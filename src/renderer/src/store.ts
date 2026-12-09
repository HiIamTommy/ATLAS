import { create } from 'zustand'
import type { AuthStatus, InputMode, ModelAlias, VoiceState } from '@shared/types'

export interface WorkItem {
  kind: 'text' | 'tool' | 'error'
  text: string
}

interface AtlasState {
  auth: AuthStatus | null
  model: ModelAlias
  inputMode: InputMode
  voiceState: VoiceState
  projectDir: string | null
  items: WorkItem[]
  /** Jsou stažené hlasové modely (Whisper, Piper, VAD)? */
  voiceReady: boolean
  setVoiceReady(r: boolean): void
  setAuth(a: AuthStatus): void
  setModel(m: ModelAlias): void
  setInputMode(m: InputMode): void
  setVoiceState(s: VoiceState): void
  setProjectDir(d: string | null): void
  addItem(i: WorkItem): void
}

export const useAtlas = create<AtlasState>((set) => ({
  auth: null,
  model: 'sonnet',
  inputMode: 'pushToTalk',
  voiceState: 'idle',
  projectDir: null,
  items: [],
  voiceReady: false,
  setVoiceReady: (voiceReady) => set({ voiceReady }),
  setAuth: (auth) => set({ auth }),
  setModel: (model) => set({ model }),
  setInputMode: (inputMode) => set({ inputMode }),
  setVoiceState: (voiceState) => set({ voiceState }),
  setProjectDir: (projectDir) => set({ projectDir }),
  addItem: (i) => set((s) => ({ items: [...s.items, i] }))
}))
