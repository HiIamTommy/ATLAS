# Plán vývoje

Každá fáze končí něčím, co jde spustit a vyzkoušet.

## Fáze 0 – kostra (hotovo v tomto PR)

- Electron + React + TypeScript, build přes electron-vite, CI na Windows.
- Přihlašovací brána: účet Claude (oficiální `claude auth login`) nebo vlastní API klíč (šifrovaně).
- Rozdělené okno, volba modelu Opus/Sonnet/Haiku, přepínač hands-free / push-to-talk.
- Otevření projektu a textový dotaz do Claude Code se streamovaným výstupem a navazováním relace.
- Vlna z mikrofonu při podržení mezerníku.

## Fáze 1 – spolehlivé jádro agenta (začít tady)

1. Ověřit na Windows: nalezení `claude`, přihlášení v terminálu, `--resume` mezi dotazy.
2. Rozdělit odpověď podle `---NOTES---` (mluvená část vs. poznámky) a zobrazit poznámky jako markdown.
3. Tlačítko „Zrušit“, stav „přemýšlí“ podle událostí agenta, ukládání posledního projektu a relace.
4. Jednotkové testy pro `parseStreamLine` a `SentenceSplitter` (Vitest).

## Fáze 2 – hlas (body 1–4 hotové)

1. `sherpa-onnx-node` 1.13.x v main procesu (verze 2.x už nemá vestavěný espeak-ng, Piper by bez externího fonemizéru nemluvil), skript na stažení modelů do `models/` (Whisper turbo/small, Piper `cs_CZ-jirka-medium`, Silero VAD).
2. Push-to-talk: PCM z rendereru → Whisper → agent.
3. TTS po větách → přehrávání v rendereru → vlna z výstupu.
4. Hands-free přes VAD, přerušení řečí (barge-in).
5. Změřit latenci a doladit velikost modelů.

## Fáze 3 – pracovní panel

1. Strom souborů projektu, Monaco editor s ukládáním.
2. Terminál (xterm.js + node-pty).
3. Schvalování nástrojů z UI přes `--permission-prompt-tool`.
4. Akce „vysvětli tenhle kód“ z editoru do sdílené relace.

## Fáze 4 – adaptivní výuka

1. Úvodní rozhovor: úroveň a cíle → `LearnerStore`.
2. Shrnutí po sezení (strukturovaný výstup) → aktualizace profilu, přechod na SQLite.
3. Kontrolní otázky a krátké testy, opakování slabých témat.
4. Přehled pokroku v UI.
