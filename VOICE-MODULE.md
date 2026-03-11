# Voice module — hear AI replies (Edge TTS)

## What it is

A small pipeline so you can **hear** the AI's reply using **Microsoft Edge TTS**:

1. **I write** my reply (or a summary) into `voice-reply.txt`.
2. **The script** generates audio with Edge TTS and plays it.
3. Default voice is **Ryan** (British male); other male voices: Thomas, William, Guy.

## Files

| File | Purpose |
|------|--------|
| `voice-reply.txt` | Text to speak. I update this when you ask for a spoken reply. |
| `speak_reply.py` | Python script: reads the file, calls Edge TTS, plays the MP3. |
| `speak-reply.ps1` | PowerShell launcher (optional). |
| `requirements.txt` | Python deps: `edge-tts`, `playsound`. |

## Setup (once)

```powershell
pip install -r requirements.txt
```

## How to use

### Speak whatever is in `voice-reply.txt`

**Ryan (British male, default):**

```powershell
python speak_reply.py
```

**Other male voices:**

```powershell
python speak_reply.py --voice ryan       # British (default)
python speak_reply.py --voice thomas     # British
python speak_reply.py --voice william    # Australian
python speak_reply.py --voice guy        # US
```

**Slower:**

```powershell
python speak_reply.py --slow
```

**PowerShell launcher:**

```powershell
.\speak-reply.ps1
.\speak-reply.ps1 -Voice william
```

### When you want a spoken reply

I write to `voice-reply.txt` and run `python speak_reply.py` automatically (voice-first rule).

## Voice selection (Edge TTS)

| Preset | Voice ID | Accent |
|--------|----------|--------|
| `ryan` | en-GB-RyanNeural | British (default) |
| `thomas` | en-GB-ThomasNeural | British |
| `william` | en-AU-WilliamMultilingualNeural | Australian |
| `guy` | en-US-GuyNeural | US |

## Contract (for the AI)

- **Path**: Reply text goes in `voice-reply.txt` in the project root.
- **Encoding**: Plain UTF-8. No raw XML/HTML or control characters.
- **Length**: Prefer a short spoken summary in the file; full reply stays in chat.
- **Script**: Reads `voice-reply.txt`. Default voice is Ryan; override with `--voice`.
