# ATLAS — Adaptive Tutor for Learning And Skills

**ATLAS is a voice-first desktop companion powered by Claude that helps you learn and grow software development skills — talk through concepts on the left, while it works with you on real Claude Code projects on the right.**

Osobní desktopová aplikace (Windows) s hlasovým rozhraním: vlevo mluvíš s mentorem, vpravo s tebou pracuje na tvém skutečném projektu přes Claude Code.

## Stav

Fáze 0: kostra aplikace. Funguje přihlášení (účet Claude nebo vlastní API klíč), volba modelu, otevření projektu a textový dotaz do Claude Code se streamovanou odpovědí. Hlas (STT/TTS) přijde ve fázi 2, viz [docs/ROADMAP.md](docs/ROADMAP.md).

## Požadavky

- Node.js 22+
- [Claude Code](https://code.claude.com/docs/en/setup) nainstalovaný a dostupný jako `claude` (doporučený nativní instalátor). Cestu lze přepsat proměnnou `ATLAS_CLAUDE_PATH`.
- Účet Claude s předplatným, nebo vlastní API klíč z Claude Console.

## Spuštění

```bash
npm install
npm run models     # jednorázově stáhne hlasové modely do models/ (~700 MB)
npm run dev        # vývoj s hot reloadem (při prvním spuštění stáhne binárku Electronu)
npm run typecheck
npm run build
npm run dist:win   # instalátor pro Windows (electron-builder)
```

## Dokumentace

- [Architektura a volba technologií](docs/ARCHITECTURE.md)
- [Plán vývoje](docs/ROADMAP.md)

## Licence a přihlášení

ATLAS je určený jen pro osobní použití. Nesdílí žádnou licenci: každý běh vyžaduje přihlášení vlastním účtem Claude (oficiálním přihlášením Claude Code) nebo vlastní API klíč. Podrobnosti v [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#přihlášení-a-licence).
