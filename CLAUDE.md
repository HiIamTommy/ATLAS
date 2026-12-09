# ATLAS – pokyny pro Claude Code

- Komunikace, komentáře v kódu a UI texty česky; identifikátory anglicky.
- Electron + TypeScript + React, build přes electron-vite. Main proces: `src/main`, preload: `src/preload`, UI: `src/renderer`, sdílené typy a IPC kanály: `src/shared`.
- Každý nový IPC kanál přidej do `src/shared/ipc.ts` (konstanta + typ v `AtlasApi`) a do preloadu.
- Claudovi se volá jen přes `AgentBackend` (`src/main/agent`). Nepřidávej vlastní claude.ai přihlášení ani práci s OAuth tokeny: předplatné jde výhradně přes oficiální `claude auth login`, jinak vlastní API klíč (viz docs/ARCHITECTURE.md).
- Hlas jen lokálně a zdarma (sherpa-onnx: Whisper, Piper, Silero VAD). Placené služby jen jako volitelná implementace rozhraní v `src/main/voice/types.ts`.
- Před commitem: `npm run typecheck && npm run build`.
- Větve vždy pojmenuj `<typ>/<Topic>-<Description>`: typ je `feature`, `fix` nebo `refactor`, Topic je oblast (např. `Voice`, `UI`, `Core`, `Auth`, `Agent`), Description je krátký výstižný popis toho, co PR řeší. Příklad: `feature/Voice-PushToTalkStt`. Nikdy nepoužívej náhodné ani automatické názvy.
