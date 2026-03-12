#!/usr/bin/env python3
"""
Read voice-reply.txt, generate speech with Edge TTS, and play it.
Uses explicit male voices (Guy, Ryan, Christopher). Override with --voice.
"""

import argparse
import asyncio
import sys
import tempfile
from pathlib import Path

# Paths: script dir = project root for voice-reply.txt
SCRIPT_DIR = Path(__file__).resolve().parent
VOICE_FILE = SCRIPT_DIR / "voice-reply.txt"

# Male voices with accents (Edge TTS)
VOICE_PRESETS = {
    "ryan": "en-GB-RyanNeural",      # British male
    "thomas": "en-GB-ThomasNeural",   # British male
    "william": "en-AU-WilliamMultilingualNeural",  # Australian male
    "guy": "en-US-GuyNeural",         # US male (neutral)
    "christopher": "en-US-ChristopherNeural",
}


async def _speak(text: str, voice: str, output_path: str) -> None:
    import edge_tts
    communicate = edge_tts.Communicate(text, voice)
    await communicate.save(output_path)


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Speak voice-reply.txt using Edge TTS (default: Ryan, British male)."
    )
    parser.add_argument(
        "--voice",
        choices=list(VOICE_PRESETS),
        default="ryan",
        help="Male voice: ryan (British), thomas (British), william (Australian), guy (US). Default: ryan",
    )
    parser.add_argument(
        "--slow",
        action="store_true",
        help="Speak more slowly (rate -20%%).",
    )
    parser.add_argument(
        "--stdin",
        action="store_true",
        help="Read text from stdin instead of voice-reply.txt (avoids file race/cache).",
    )
    args = parser.parse_args()

    if args.stdin:
        text = sys.stdin.read().strip()
    else:
        if not VOICE_FILE.exists():
            print("No voice-reply.txt found. Create it or ask the AI to write a reply there first.", file=sys.stderr)
            sys.exit(1)
        text = VOICE_FILE.read_text(encoding="utf-8").strip()
    if not text:
        print("voice-reply.txt is empty. Nothing to speak.")
        return

    try:
        import edge_tts
    except ImportError:
        print("edge-tts not installed. Run: pip install edge-tts", file=sys.stderr)
        sys.exit(1)

    try:
        from playsound import playsound
    except ImportError:
        print("playsound not installed. Run: pip install playsound", file=sys.stderr)
        sys.exit(1)

    voice_id = VOICE_PRESETS[args.voice]
    print(f"Speaking ({args.voice} / {voice_id})...")

    with tempfile.NamedTemporaryFile(delete=False, suffix=".mp3") as f:
        path = f.name

    try:
        rate = "-20%" if args.slow else "+0%"
        communicate = edge_tts.Communicate(text, voice_id, rate=rate)
        asyncio.run(communicate.save(path))
        playsound(path, block=True)
    finally:
        Path(path).unlink(missing_ok=True)
    print("Done.")


if __name__ == "__main__":
    main()
