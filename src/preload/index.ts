import { contextBridge, ipcRenderer } from 'electron'
import { IPC, type AtlasApi } from '@shared/ipc'
import type { AgentEvent, VoiceEvent } from '@shared/types'

const api: AtlasApi = {
  auth: {
    status: () => ipcRenderer.invoke(IPC.authStatus),
    login: () => ipcRenderer.invoke(IPC.authLogin),
    setMode: (mode) => ipcRenderer.invoke(IPC.authSetMode, mode),
    setApiKey: (key) => ipcRenderer.invoke(IPC.authSetApiKey, key)
  },
  agent: {
    send: (req) => ipcRenderer.invoke(IPC.agentSend, req),
    cancel: () => ipcRenderer.invoke(IPC.agentCancel),
    onEvent: (cb) => {
      const listener = (_e: unknown, ev: AgentEvent) => cb(ev)
      ipcRenderer.on(IPC.agentEvent, listener)
      return () => ipcRenderer.removeListener(IPC.agentEvent, listener)
    }
  },
  project: {
    open: () => ipcRenderer.invoke(IPC.projectOpen)
  },
  voice: {
    status: () => ipcRenderer.invoke(IPC.voiceStatus),
    transcribe: (audio) => ipcRenderer.invoke(IPC.voiceTranscribe, audio),
    vadPush: (chunk) => ipcRenderer.invoke(IPC.voiceVadPush, chunk),
    vadReset: () => ipcRenderer.invoke(IPC.voiceVadReset),
    stopSpeaking: () => ipcRenderer.invoke(IPC.voiceStopSpeaking),
    onEvent: (cb) => {
      const listener = (_e: unknown, ev: VoiceEvent) => cb(ev)
      ipcRenderer.on(IPC.voiceEvent, listener)
      return () => ipcRenderer.removeListener(IPC.voiceEvent, listener)
    }
  }
}

contextBridge.exposeInMainWorld('atlas', api)
