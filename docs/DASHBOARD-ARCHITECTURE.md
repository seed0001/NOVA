# Dashboard + Grok/XAI + Cursor (Nova) — Architecture

## Goal

- **Cost / tokens:** Use Grok (XAI) for conversation; use Cursor/Nova for code, daemons, building. A smart router in the dashboard decides which to call.
- **Dashboard** = main interface. User talks there. Connects to Grok for chat.
- **Cursor (Nova)** = tool. When the conversation turns to building, code changes, spinning up daemons, or “we need to implement this,” the router switches to Cursor. Nova gets full context and runs.

## Smart router (in the dashboard)

- **Input:** User message (and maybe recent turn with Grok).
- **Logic:** If the intent is **conversation** (chitchat, questions, planning, curiosity) → send to **Grok/XAI**. If the intent is **code / build / daemons / “make this happen”** → **“Switch over to Cursor”** and call Nova with full context.
- **Output:** Either reply from Grok, or “Handing off to Cursor…” and then Nova runs (code edits, daemon start/stop, etc.) and reports back.

## Memory = shared context

- Memory (e.g. `memory/facts.md`, `memory/core.md`, conversation summary) must be **written into** from the dashboard/Grok side so that when we **pull up Cursor**, Nova has full context:
  - What the user said in the dashboard
  - What Grok said
  - What we’re trying to do
- So: dashboard or a small “sync” step writes into the same memory files Nova reads. When the router invokes Cursor, Nova reads memory and (optionally) a “current request” file (e.g. `dashboard/current-request.txt` or JSON) so she knows exactly what to do.

## Flow (target)

1. User talks in dashboard.
2. Router: conversation → Grok; build/code/daemons → Cursor.
3. If Cursor: dashboard (or a bridge) writes **current request + relevant context** into memory / request file, then invokes Cursor (e.g. agent CLI with a prompt like “Read dashboard/current-request.txt and memory; do the thing”).
4. Nova runs (code, daemons, etc.), writes result back to a file dashboard can read.
5. Dashboard shows result and continues with Grok or user.

## Pieces to build

- Dashboard (UI, chat, router).
- Grok/XAI integration for conversation.
- Router: “Grok vs Cursor” decision + Cursor invocation with context.
- Memory sync: dashboard (or Grok) writes into `memory/` and request file so Nova has full context when called.
- Cursor side: rule or prompt so that when invoked from dashboard, Nova reads memory + request and executes.

---

*Outline from conversation. Memory must be written in so Nova has context when we switch to Cursor.*
