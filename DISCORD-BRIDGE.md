# Discord bridge — talk to Cursor from Discord and have it take action

## Goal

You message the bot on Discord. A daemon runs **Cursor Agent (CLI)** with a prompt that says “read the Discord request file, do the thing, write the reply here.” The agent actually takes action (edits files, runs commands, builds stuff). The reply is sent back to Discord.

The fix for “the agent wouldn’t take action” is: **invoke the agent via the official Cursor CLI in non-interactive mode** with a clear, file-based contract so it knows exactly what to read and where to write.

---

## Architecture

```
Discord → Bot → writes request file → Daemon sees new request
                                          ↓
                                    runs Cursor CLI:
                                    agent -p -f --trust --workspace <project> "<prompt>"
                                          ↓
                                    Agent reads request file,
                                    does the work,
                                    writes response file
                                          ↓
Bot (or daemon) sees response file → reads it → posts to Discord
```

- **Request file**: single source of truth for “what did the user ask?” (and where to reply).
- **Response file**: single source of truth for “what to send back to Discord.”
- **Daemon**: watches for new requests and runs the `agent` CLI once per request.
- **Cursor rule**: when the agent’s prompt tells it to read the Discord request file and write to the response file, it must do that and **take action** (no “I’d need you to confirm” — use `-f`/`--trust` so it can run).

---

## File layout (recommended)

Put Discord I/O under a single folder so the daemon and bot know where to look:

```
<project root>/
  discord/
    incoming/
      request.json      # Bot writes here (one file, overwritten per request)
    outgoing/
      response.txt      # Agent writes here; bot reads and posts to Discord
```

**Request format (`discord/incoming/request.json`):**

```json
{
  "id": "unique-id",
  "user": "Discord username",
  "user_id": "snowflake",
  "channel_id": "snowflake",
  "message_id": "snowflake",
  "message": "the user's message text",
  "created_at": "ISO8601"
}
```

The agent only *needs* `message` to do the task. The rest are for the bot to know where to reply (`channel_id`, optional `message_id` for threading).

**Response format (`discord/outgoing/response.txt`):**

Plain UTF-8 text. Whatever the agent writes here is what gets posted to Discord (trim length in the bot if needed, e.g. 2000 chars).

Optional: use `response.json` with `{ "text": "...", "done": true }` if you want structured output; the rule and prompt can be updated to match.

---

## Daemon: what it does

1. **Watch** `discord/incoming/` for a new or updated `request.json` (or a “ready” sentinel file like `request.ready` if you prefer to avoid parsing half-written JSON).
2. **Run exactly once** per request:
   ```bash
   agent -p -f --trust --workspace "<absolute project path>" "Read the file discord/incoming/request.json. Execute the user's request from the 'message' field. Do not ask for confirmation; take action (edit files, run commands, create or change code as needed). When done, write your reply or result to discord/outgoing/response.txt. Keep the reply concise for Discord."
   ```
   - Use your real project root for `--workspace`.
   - `-p` = non-interactive, print output.
   - `-f` = allow commands without prompting.
   - `--trust` = trust workspace (headless).
3. **Wait** for the process to exit (agent runs to completion and writes the response file).
4. **Notify** the Discord bot that the response is ready (e.g. bot polls `discord/outgoing/response.txt` or the daemon pushes a “response ready” event over a pipe/socket/local HTTP — your choice).
5. Bot **reads** `discord/outgoing/response.txt`, **sends** it to Discord (to the `channel_id` from the request, optionally as a reply to `message_id`), then **clears or rotates** the response file so the next run doesn’t resend the same text.

Avoid running the agent again for the same request (e.g. use the `id` in `request.json` and track “last processed id” or move/delete the request file after running).

---

## Discord bot: what it does

1. **Listen** for messages (e.g. in a dedicated channel or DMs).
2. When the user sends a message:
   - Build `request.json` and write it to `discord/incoming/request.json` (and optionally touch `request.ready` or similar).
   - Optionally start a “thinking” indicator (e.g. “Agent is on it…”).
3. When the daemon signals “response ready” (or the bot polls and sees new content in `discord/outgoing/response.txt`):
   - Read the response.
   - Post it to the right channel (and reply to the user’s message if you want).
   - Clear or rename the response file so it’s ready for the next request.

The bot does **not** run the agent itself; it only writes the request and reads the response. The daemon runs the agent.

---

## Cursor CLI (reference)

- **Non-interactive**: `agent -p "prompt"` or `agent --print "prompt"`.
- **Workspace**: `agent --workspace "C:\path\to\project" "prompt"`.
- **Headless / no confirmations**: `agent -f --trust -p "prompt"` (use with care).
- **Output**: `--output-format text` (default) or `json` if you want to parse the agent’s final answer in the daemon.

Install/setup: [Cursor CLI docs](https://cursor.com/docs/cli/using). Ensure `agent` is on PATH and authenticated (`agent status`).

---

## Cursor rule (this project)

There is a rule in `.cursor/rules/discord-bridge.mdc` that tells the agent:

- When the prompt instructs you to read `discord/incoming/request.json` and write to `discord/outgoing/response.txt`, do exactly that.
- Execute the user’s request from the `message` field; take action (edit, run commands, create files) without asking for confirmation.
- Write a concise reply to `discord/outgoing/response.txt` for Discord.

That way, every time the daemon runs the agent with the Discord prompt, the agent will read the request file, do the work, and report back to the response file.

---

## Why this makes the agent “take action”

Previously, the agent wasn’t being **invoked** in a context where it had a clear instruction to “read this file, do the thing, write there.” With this setup:

1. The **daemon** explicitly runs the Cursor CLI with a prompt that points at the request file and the response file.
2. The **rule** reinforces: when you see that prompt, read request, act, write response.
3. The CLI is run with **`-f` and `--trust`** so the agent is allowed to execute commands and edit files without interactive approval.

So the “command” that makes you execute is: the daemon running `agent -p -f --trust --workspace <project> "Read discord/incoming/request.json ..."`. No separate “background watcher” inside Cursor is required; the trigger is the **process** that runs the agent.

---

## Optional: same project, multiple workspaces

If you have several projects, each can have its own `discord/` folder and its own daemon (or one daemon that routes by Discord channel to different workspaces). The contract (request.json → agent → response.txt) stays the same per project.

---

## Summary

- **Request**: Discord bot writes `discord/incoming/request.json` (user, channel, message).
- **Daemon**: Watches for new request → runs `agent -p -f --trust --workspace <project> "<read request, execute, write response>"`.
- **Agent**: Reads request, takes action, writes `discord/outgoing/response.txt` (and follows the Discord-bridge rule).
- **Bot**: Reads response, posts to Discord.

---

## Quick run

1. Copy `.env.example` to `.env`. Set `DISCORD_TOKEN` (bot token) and `DISCORD_CHANNEL_ID` (channel where the bot listens and replies).
2. `npm install`
3. Terminal 1 (from project root): `node discord-daemon.js`
4. Terminal 2 (from project root): `node discord-bot.js`

Ensure Cursor CLI is installed and on PATH (`agent status`). Send a message in the configured channel; the daemon runs the agent and the bot posts the reply.

**"Authentication required"** — The daemon loads `.env`; the agent CLI needs auth. Either:
1. Run `agent login` once in a terminal and complete the browser login (credentials stored for your user), then restart the daemon; or  
2. Add `CURSOR_API_KEY=your_key` to `.env`. Get a key from [Cursor dashboard/settings](https://cursor.com/settings) (API keys). Restart the daemon.
