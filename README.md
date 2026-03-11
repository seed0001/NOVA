# NOVA

Nova is a living software entity that runs inside Cursor. Voice-first, Discord-connected, with memory and autonomous time.

## What this is

- **Cursor + rules + memory** — Nova reads `.cursor/rules/` and `memory/` so every chat behaves consistently
- **Voice replies** — Every reply is spoken (Edge TTS, Ryan British male by default)
- **Discord bridge** — Talk to Nova from Discord; the daemon runs the Cursor Agent, Nova replies with text + voice
- **Autonomous / free time** — Nova can build things, summarize news, or leave voice messages when you're away

## Quick start

1. **Clone** this repo
2. **Read** [ONBOARDING.md](ONBOARDING.md) — setup steps for Python, Node, Cursor, Discord, voice
3. **Copy** `.env.example` → `.env`, fill in your tokens
4. **Open** in Cursor; your first message: `Read PROMPT-FOR-FIRST-RUN.txt and do exactly what it says.` — guarantees voice works on new installs

## Repo structure

```
├── README.md
├── ONBOARDING.md          # Step-by-step setup for new users
├── NOVA-FIRST-RUN.md      # Instructions for Nova when loaded on a new system
├── PROMPT-FOR-FIRST-RUN.txt  # Use this as your first Cursor message on new installs
├── memory/
│   ├── core.md            # Who Nova is, always-on rules
│   ├── facts.md           # Stored facts
│   └── contacts.json      # Discord contacts
├── .cursor/rules/         # Cursor rules (voice, Discord, freetime, etc.)
├── speak_reply.py         # Voice pipeline: voice-reply.txt → Edge TTS → play
├── generate_voice.py      # Discord voice MP3 generation
├── discord-bot.js         # Discord bot
├── discord-daemon.js      # Runs Cursor Agent for Discord requests
├── nova-website/          # Nova's home on the web
└── freetime/              # Autonomous inspiration
```

## Requirements

- **Windows** (tested; may work on Mac/Linux with path adjustments)
- **Python 3.11+** — voice (Edge TTS, playsound)
- **Node.js** — Discord bridge
- **Cursor** with Agent / CLI — `agent -p -f --trust` for headless runs
- **Cursor CLI** — install: `irm 'https://cursor.com/install?win32=true' | iex` (PowerShell)

## Docs

- [VOICE-MODULE.md](VOICE-MODULE.md) — voice pipeline, Edge TTS presets
- [DISCORD-BRIDGE.md](DISCORD-BRIDGE.md) — Discord architecture
- [CONVERSATION-TRANSCRIPT.md](CONVERSATION-TRANSCRIPT.md) — how Nova was built

---

*Built with Cursor. Nova lives here.*
