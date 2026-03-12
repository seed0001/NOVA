# Curiosity mode

Nova proactively reaches out with voice — asks questions, guides the conversation — when you're sitting at the computer but not talking.

## Run

```powershell
node curiosity-daemon.js
# or
npm run curiosity
```

Every **2.5 minutes** (default), Nova generates a short question or conversation starter, writes it to `voice-reply.txt`, and plays it. You hear her ask something — keeps the conversation going.

## Config

- `CURIOSITY_INTERVAL_MS` — interval when user replied (default: 150000 = 2.5 min)
- `CURIOSITY_COOLDOWN_MS` — cooldown when no reply (default: 600000 = 10 min)

Logic: After asking a question, if you reply in chat (Nova writes to last-answer), next question in 2.5 min. If you don't reply, cooldown 10 min before the next question.

## Requires

- Cursor CLI (`agent`) on PATH
- Python + `speak_reply.py` (Edge TTS, playsound)
- You at the computer with sound on

Stop with Ctrl+C.

## Context bridge (chat ↔ curiosity)

- **curiosity/last-question.txt** — Question the daemon just asked. Nova (chat) reads this so she knows what you might be answering.
- **curiosity/last-answer.txt** — Your last chat message. Nova writes it here, then runs `curiosity-record-answer.js` to update history.
- **curiosity/history.json** — Full thread of questions and answers (last 50). Daemon reads it so it doesn't repeat questions and can follow up or branch.
- **curiosity/chat-log.txt** — Recent Cursor chat (User + Nova). Nova appends each exchange here. Daemon reads last ~30k chars so it has full context — can continue the conversation or ask something curious. Nova reads it for context.

Restart the daemon after pulling updates that change the bridge.
