# Smart Orchestration Layer — Architecture Outline

Message comes in → classifier decides → route to best backend. Minimize cost, maximize quality.

---

## Backends

| Backend | What it is | Use when |
|---------|------------|----------|
| **Local** | Ollama or LM Studio — model runs on your machine | Cheap, private, simple tasks |
| **Cursor CLI** | `agent -p -f --trust` — full project context, file edits, tools | Code, builds, daemons, edits |
| **Grok (XAI)** | Cloud API — large context, training cut-off | Heavy reasoning, research, when local/Cursor aren't enough |

---

## Classification Dimensions

- **Task type:** chat, curiosity, code/build, automation, research, simple Q&A
- **Complexity:** trivial, medium, heavy
- **Needs:** file access, memory, tools, or just LLM reply
- **Cost:** prefer local vs OK for cloud
- **Latency:** need fast vs can wait
- **Source:** Discord, dashboard, curiosity daemon, Cursor chat (might bypass — direct to Cursor)

---

## Routing Matrix

| Intent | Backend | Notes |
|--------|---------|-------|
| Chitchat, small talk | Local | Free, low latency |
| Curiosity questions | Local | Frequent, cheap |
| Simple Q&A, factoid | Local | No files or tools needed |
| Code edits, "add this", "change that" | Cursor | File access, project context |
| Builds, daemons, "make this work" | Cursor | Full agent capabilities |
| Research, deep reasoning | Grok | When we want cloud knowledge |
| Browser automation | Cursor + MCP, or Grok | Depends on wiring |
| Ambiguous / edge case | Fallback to Cursor | Safe default with full context |

---

## Classifier

- **Input:** Message text + optional metadata (source, user, recent context length)
- **Output:** `local` | `cursor` | `grok` + optional confidence
- **Constraint:** Must be cheap — runs on every message
- **Options:**
  1. Small local model (Phi-2, TinyLlama, 100M–3B params) — free, fast
  2. Single cheap cloud call (e.g. small/cheap endpoint) — simple but costs per classify
  3. Rule-based first (regex, keywords) — model only for ambiguous cases

---

## Cost (Approximate)

- **Local:** $0 API, uses your GPU/CPU
- **Cursor:** Subscription + per-request — higher per call, but gets full context
- **Grok:** Per-token — variable by model and volume
- **Classifier:** Ideally local/rule-based so cost stays near zero

---

## Flow

```
Message (Discord / dashboard / curiosity)
    ↓
Orchestrator
    ↓
Classifier (task type, complexity, needs)
    ↓
Router → local | cursor | grok
    ↓
Invoke backend
    ↓
Response → back to source (voice, Discord, dashboard)
```

---

## Pieces to Build

1. **Classifier** — model or rules that map message → backend
2. **Router** — takes classification, invokes the right backend, returns response
3. **Backend adapters** — Local (Ollama/LM Studio API), Cursor (CLI spawn), Grok (API)
4. **Cost tracking** — log backend + tokens/usage so we can tune routing
5. **Dashboard / Discord integration** — messages go through orchestrator instead of directly to one backend

---

## Dashboard Architecture Fit

From `DASHBOARD-ARCHITECTURE.md`: the dashboard has a router (Grok vs Cursor). This orchestration layer extends that:

- **Before:** Router chose Grok (chat) or Cursor (build)
- **After:** Classifier chooses Local | Cursor | Grok based on task + cost

So the orchestrator *is* the router, with three backends instead of two.

---

## Run

```bash
npm run orchestrator
```

Open http://localhost:3847. Web GUI: type a message, see which backend (local/cursor/grok) handles it, get the response.

**Memory:** Piped per backend:
- **Local** — condensed profile + facts + last 6 msgs (~1k chars). Keeps context light.
- **Cursor** — agent reads memory/core.md, USER-PROFILE.md, memory/facts.md + chat history. Full context for builds.
- **Grok** — system message (core, profile, facts) + last 10 chat msgs. Full context.

**Env:** `XAI_API_KEY` for Grok. `OLLAMA_URL`, `OLLAMA_MODEL` for local. `ORCHESTRATOR_PORT` (default 3847).
