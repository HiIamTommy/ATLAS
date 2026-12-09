import { app, BrowserWindow, dialog, ipcMain } from 'electron'
import { join } from 'node:path'
import { IPC } from '@shared/ipc'
import type { AgentRequest, AuthMode } from '@shared/types'
import { AuthService } from './auth/AuthService'
import { ClaudeCodeCliBackend } from './agent/ClaudeCodeCliBackend'
import { writeTutorPromptFile } from './agent/tutorPrompt'
import { LearnerStore } from './learner/LearnerStore'
import { VoiceService } from './voice/VoiceService'

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1000,
    minHeight: 640,
    title: 'ATLAS',
    backgroundColor: '#0e1116',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: false
    }
  })
  if (process.env.ELECTRON_RENDERER_URL) win.loadURL(process.env.ELECTRON_RENDERER_URL)
  else win.loadFile(join(__dirname, '../renderer/index.html'))
  return win
}

app.whenReady().then(() => {
  const auth = new AuthService()
  const learner = new LearnerStore()
  const agent = new ClaudeCodeCliBackend(auth, () => writeTutorPromptFile(learner.summary()))
  const win = createWindow()
  const voice = new VoiceService((e) => win.webContents.send(IPC.voiceEvent, e))
  voice.warmUp()

  ipcMain.handle(IPC.authStatus, () => auth.status())
  ipcMain.handle(IPC.authLogin, () => auth.login())
  ipcMain.handle(IPC.authSetMode, (_e, mode: AuthMode) => auth.setMode(mode))
  ipcMain.handle(IPC.authSetApiKey, (_e, key: string) => auth.setApiKey(key))

  ipcMain.handle(IPC.agentSend, async (_e, req: AgentRequest) => {
    const status = await auth.status()
    if (!status.signedIn) throw new Error('Nejdřív se přihlas účtem Claude nebo vlastním API klíčem.')
    voice.stopSpeaking()
    await agent.send(req, (event) => {
      win.webContents.send(IPC.agentEvent, event)
      voice.onAgentEvent(event)
    })
  })
  ipcMain.handle(IPC.agentCancel, () => agent.cancel())

  ipcMain.handle(IPC.voiceStatus, () => voice.status())
  ipcMain.handle(IPC.voiceTranscribe, (_e, audio: Float32Array) => voice.transcribe(audio))
  ipcMain.handle(IPC.voiceVadPush, (_e, chunk: Float32Array) => voice.vadPush(chunk))
  ipcMain.handle(IPC.voiceVadReset, () => voice.vadReset())
  ipcMain.handle(IPC.voiceStopSpeaking, () => voice.stopSpeaking())

  ipcMain.handle(IPC.projectOpen, async () => {
    const r = await dialog.showOpenDialog(win, { properties: ['openDirectory'], title: 'Otevřít projekt' })
    return r.canceled ? null : r.filePaths[0]
  })
})

app.on('window-all-closed', () => app.quit())
