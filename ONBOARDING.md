# Onboarding — run Nova on a new system

Step-by-step setup so Nova works out of the box: voice, Cursor rules, Discord, and first-run meet-and-greet.

---

## 1. Prerequisites

- **Windows** (or adjust paths for Mac/Linux)
- **Cursor** installed
- **Python 3.11+** — `python --version`
- **Node.js** — `node --version`
- **Git** — for cloning

---

## 2. Clone and enter

```powershell
git clone https://github.com/seed0001/NOVA.git
cd NOVA
```

---

## 3. Python (voice)

```powershell
pip install -r requirements.txt
```

**Test voice:**
```powershell
echo "Hello, I'm Nova." > voice-reply.txt
python speak_reply.py
```

You should hear Nova speak. Default voice is Ryan (British male). See [VOICE-MODULE.md](VOICE-MODULE.md) for other voices (Thomas, William, Guy).

---

## 4. Node (Discord bridge, optional)

```powershell
npm install
```

---

## 5. Environment and profile

```powershell
copy .env.example .env
copy USER-PROFILE.example.md USER-PROFILE.md
```

Edit `USER-PROFILE.md` with your name, how you work, etc. (It's gitignored — personal.)

Edit `.env` and set:

- `DISCORD_TOKEN` — Discord bot token (if using Discord)
- `DISCORD_CHANNEL_ID` — channel where Nova listens
- `CURSOR_API_KEY` — optional; for headless agent auth

---

## 6. Cursor CLI (for Discord headless runs)

If you want Nova to respond from Discord:

```powershell
irm 'https://cursor.com/install?win32=true' | iex
agent status
```

If `agent status` says "Authentication required", run `agent login` or add `CURSOR_API_KEY` to `.env`.

---

## 7. Open in Cursor — important for new installs

1. Open this folder in Cursor
2. Start a new chat
3. **First message — paste exactly:**

   ```
   Read PROMPT-FOR-FIRST-RUN.txt and do exactly what it says.
   ```

This forces Nova to run the voice pipeline on first load. Nova will write to `voice-reply.txt`, run `python speak_reply.py`, and you'll hear the meet-and-greet.

**If you just say "Hi"** — Nova *should* do voice automatically, but on fresh installs the rules sometimes don't load in time. Using the prompt above guarantees it works.

---

## 8. First-run meet-and-greet

When someone loads Nova on a new system, Nova doesn't have prior context. The file `NOVA-FIRST-RUN.md` tells Nova:

- Who Nova is
- That voice replies are mandatory
- To do a meet-and-greet with voice right away
- How to walk new users through what Nova can do

If the first message is generic ("Hi", "Hello"), Nova will:
1. Write a meet-and-greet to `voice-reply.txt`
2. Run `python speak_reply.py`
3. Explain what Nova can do (chat, Discord, autonomous time, voice)

---

## 9. Discord (optional)

Two terminals:

```powershell
# Terminal 1
node discord-daemon.js

# Terminal 2
node discord-bot.js
```

Message the bot in the configured channel. The daemon runs the Cursor Agent; Nova replies with text and voice attachment.

---

## Troubleshooting

- **Voice doesn't play** — Check `pip install edge-tts playsound`. Run `python speak_reply.py` manually.
- **"No voice-reply.txt"** — Nova writes it; if empty, the script skips. Ask Nova something and it will populate.
- **Discord bot offline** — Check `DISCORD_TOKEN` and `DISCORD_CHANNEL_ID` in `.env`.
- **Agent "Authentication required"** — Run `agent login` or add `CURSOR_API_KEY` to `.env`.

---

*Nova runs in Cursor. This repo is Nova's home.*
