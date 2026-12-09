# Architektura ATLAS

Stav k 9. 12. 2026. Dokument popisuje cílovou architekturu, volbu technologií a důvody. Co je už hotové, je v [ROADMAP.md](ROADMAP.md).

## Shrnutí rozhodnutí

| Oblast | Volba | Proč |
|---|---|---|
| Desktop framework | **Electron + TypeScript + React** (electron-vite) | Claude Code, hlasové knihovny, terminál i editor mají nejlepší podporu v Node. Jeden jazyk pro celou aplikaci. Velikost instalátoru u osobní aplikace nevadí. |
| Napojení na Claude | **Nezměněný Claude Code CLI v headless režimu** (`claude -p --output-format stream-json`) | Jediná cesta, která je v souladu s podmínkami i pro přihlášení předplatným. Dává všechny nástroje Claude Code (soubory, příkazy, relace, `--resume`). |
| Přihlášení | Předplatné přes oficiální `claude auth login`, nebo vlastní API klíč uložený šifrovaně | Bez přihlášení ATLAS nepustí dál. ATLAS nikdy nevidí ani neukládá tokeny účtu. |
| Řeč → text | **Whisper lokálně** přes `sherpa-onnx-node` (model large-v3-turbo nebo menší) | Zdarma, offline, česky slušně. GPU volitelně. |
| Text → řeč | **Piper (VITS) lokálně** přes `sherpa-onnx-node`, český hlas `cs_CZ-jirka-medium` | Zdarma, offline, rychlé i na CPU. |
| Detekce řeči (hands-free) | **Silero VAD** přes `sherpa-onnx-node` | Stejná knihovna, žádná další závislost. |
| Vizualizace hlasu | Web Audio `AnalyserNode` + canvas | TTS audio se přehrává v rendereru, takže vlna jde přímo z výstupu. |
| Paměť studenta | JSON → později **SQLite** (`node:sqlite`) v `userData` | Lokální, bez serveru. |
| Editor / terminál (fáze 3) | Monaco Editor, xterm.js + node-pty | Standard, funguje offline. |

Žádná z těchto částí nic nestojí. Platit se dá jen za samotného Clauda (tvoje předplatné nebo spotřeba API klíče).

## Přehled

```
┌──────────────────────────── Renderer (React) ────────────────────────────┐
│  VoicePanel                           │  WorkPanel                        │
│  - vlna (AnalyserNode)                │  - otevření projektu              │
│  - hands-free / push-to-talk          │  - výstup agenta, poznámky        │
│  - stav: poslouchá/přemýšlí/mluví     │  - (fáze 3) soubory, editor, term │
│  - volba modelu Opus/Sonnet/Haiku     │                                   │
│  - mikrofon → PCM, přehrávání TTS     │                                   │
└──────────────── window.atlas (preload, contextBridge, typované IPC) ──────┘
                                   │
┌──────────────────────────── Main proces (Node) ──────────────────────────┐
│  AuthService ── režim + šifrovaný API klíč, `claude auth status/login`    │
│  AgentBackend ── ClaudeCodeCliBackend: spawn `claude -p …`, stream-json   │
│  VoiceService ── STT (Whisper), TTS (Piper), VAD (Silero) přes sherpa-onnx│
│  SentenceSplitter ── text od Clauda → věty pro TTS / poznámky pro panel   │
│  LearnerStore ── profil studenta → doplněk systémového promptu            │
└───────────────────────────────────────────────────────────────────────────┘
                                   │ stdin/stdout (JSON lines)
                      Claude Code CLI (oficiální, nezměněný)
                                   │
                              Claude (Anthropic)
```

## Jeden kontext pro hlas i práci

Hlas i pracovní panel posílají vše do **jedné relace Claude Code**. První požadavek vrátí `session_id`, další se spouští s `--resume <id>`. Díky tomu Claude ví, co se probíralo nahlas, i co dělal v souborech.

Odpověď má dvě části, které odděluje značka `---NOTES---` (definovaná v `src/main/agent/tutorPrompt.ts`):

1. krátká mluvená odpověď bez markdownu → `SentenceSplitter` → TTS po větách,
2. podrobné vysvětlení, kód a poznámky → pracovní panel.

Když uživatel něco udělá v pravém panelu (např. označí kód a klikne „vysvětli“), jde to stejnou cestou jako hlasový dotaz.

## Průběh jednoho hlasového kola

1. **Poslouchá**: renderer bere mikrofon (`getUserMedia`), posílá PCM 16 kHz do mainu. Push-to-talk: úsek = doba podržení klávesy. Hands-free: úseky určuje Silero VAD.
2. **Přemýšlí**: Whisper přepíše úsek na text → `AgentBackend.send()`.
3. Claude streamuje text. `SentenceSplitter` posílá hotové věty do TTS, jakmile vzniknou, takže ATLAS začne mluvit dřív, než Claude dopíše.
4. **Mluví**: Piper vrátí PCM → renderer přehraje přes Web Audio; stejný `AnalyserNode` kreslí vlnu.
5. Přerušení (barge-in): když VAD zachytí řeč během mluvení, TTS se zastaví a agent se zruší (`cancel`).

Cílová latence do první vyslovené věty: do 2–3 s (Whisper turbo na GPU ~0,5 s, první věta od Clauda ~1 s, Piper ~0,2 s).

## Přihlášení a licence

Zdroj: [Claude Code – Legal and compliance](https://code.claude.com/docs/en/legal-and-compliance), [Authentication](https://code.claude.com/docs/en/authentication), [Agent SDK overview](https://code.claude.com/docs/en/agent-sdk/overview).

Podmínky Anthropicu říkají:

- Vývojáři vlastních aplikací nesmí nabízet přihlášení přes claude.ai ani posílat požadavky přes předplatné za své uživatele, a nesmí sbírat ani ukládat přihlašovací údaje nebo tokeny claude.ai. Přihlášení musí proběhnout přes vlastní flow Anthropicu.
- To **nebrání uživateli přihlásit se do nezměněného Claude Code CLI vlastním předplatným**.
- Pro Agent SDK Anthropic výslovně počítá s API klíčem.

ATLAS z toho vychází takto:

| Režim | Jak funguje | Co ATLAS ukládá |
|---|---|---|
| **Předplatné** | Tlačítko spustí `claude auth login --claudeai` (oficiální přihlášení v prohlížeči). Stav se ověřuje přes `claude auth status --json`. Požadavky jdou přes nezměněný `claude` CLI. | Jen volbu režimu. Žádné tokeny. |
| **API klíč** | Uživatel vloží vlastní klíč z Claude Console. Předává se CLI jako `ANTHROPIC_API_KEY`. | Klíč zašifrovaný přes Electron `safeStorage` (na Windows DPAPI, vázané na tvůj účet Windows). |

Další pravidla v kódu (`AuthService.envForAgent`):

- Proměnné `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN` a `CLAUDE_CODE_OAUTH_TOKEN` z okolního prostředí se vždy zahazují. Rozhoduje jen to, co je nastavené v ATLASu, takže se nepřenese cizí přihlášení.
- Bez přihlášení main proces odmítne každý požadavek na agenta, nejen UI.

Pokud bys ATLAS někdy chtěl dát dalším lidem, ponech jen režim API klíče (každý svůj klíč) a přejdi na Claude Agent SDK. Rozhraní `AgentBackend` je připravené na druhou implementaci.

## Proč Electron, a ne Tauri

| | Electron | Tauri 2 |
|---|---|---|
| Jazyk | jen TypeScript | TypeScript + Rust |
| Claude Code / Agent SDK | přímo v main procesu | Node sidecar navíc, nebo spouštět CLI z Rustu |
| Lokální STT/TTS | `sherpa-onnx-node` (Whisper + Piper + VAD v jednom) | `whisper-rs`, Piper zvlášť, víc vlastní práce |
| Terminál | node-pty, ověřené (VS Code) | portable-pty, méně hotových řešení |
| Velikost / RAM | ~100 MB+, vyšší RAM | výrazně menší |
| Rendering na Windows | Chromium (vlastní) | WebView2 (systémový) |

Pro osobní aplikaci, kde velikost nehraje roli, vyhrává jednodušší vývoj v jednom jazyce. Tauri by dávalo smysl, kdyby cílem bylo i učit se Rust nebo aplikaci šířit.

## Proč CLI, a ne Agent SDK nebo přímé API

- **Messages API (anthropic SDK)**: nemá nástroje Claude Code (soubory, příkazy, relace); museli bychom je psát sami. Navíc jen s API klíčem.
- **Claude Agent SDK**: totéž co CLI, ale podle dokumentace určené pro API klíč. Vhodné, kdyby se ATLAS šířil.
- **Claude Code CLI headless**: funguje s předplatným i API klíčem, je to oficiální binárka v nezměněné podobě, výstup `stream-json` se snadno čte. Zvoleno.

Prompt jde do CLI přes stdin a systémový doplněk přes `--append-system-prompt-file`, takže v argumentech není nic z uživatelského vstupu (důležité na Windows, kde se `claude.cmd` spouští přes shell).

## Oprávnění nástrojů

Fáze 1 spouští CLI s `--permission-mode acceptEdits`: úpravy souborů projdou, příkazy (Bash) se zamítnou. Ve fázi 3 přibude `--permission-prompt-tool` (malý MCP server v main procesu), který pošle žádost o schválení do UI a uživatel ji potvrdí hlasem nebo kliknutím.

## Adaptivní výuka

`LearnerStore` drží úroveň, cíle, témata s mírou jistoty a poznámky. Krátké shrnutí se vkládá do systémového doplňku. Po každém sezení (fáze 4) požádáme Clauda o strukturovaný zápis změn (nová témata, co šlo, co ne) a uložíme ho. Na začátku dalšího sezení ATLAS naváže: „Minule jsme dělali closures, zkusíme krátký test?“

## Struktura repa

```
src/
  main/
    index.ts              okno, IPC handlery
    auth/AuthService.ts   režim přihlášení, safeStorage, claude auth
    agent/                AgentBackend, ClaudeCodeCliBackend, tutorPrompt, resolveClaude
    voice/                rozhraní STT/TTS/VAD, SentenceSplitter
    learner/              LearnerStore
  preload/index.ts        window.atlas (contextBridge)
  renderer/               React UI: LoginGate, VoicePanel, Waveform, WorkPanel
  shared/                 typy a názvy IPC kanálů
models/                   lokální modely (necommitují se)
```

## Otevřené otázky

- Kvalita českého Whisperu na tvém hardwaru: máš GPU (NVIDIA)? Podle toho large-v3-turbo vs. small.
- Hlas Piper `cs_CZ-jirka` je jediný český hlas Piperu; zní použitelně, ne špičkově. Případná volitelná placená alternativa (ElevenLabs) jde přidat jako další implementace `TextToSpeech`.
- Klávesová zkratka pro push-to-talk mimo okno aplikace (globální zkratka) ano/ne.
