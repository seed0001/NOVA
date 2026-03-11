#!/usr/bin/env python3
"""
Generate an MP3 voice file from a text file using Edge TTS.
Uses en-US-GuyNeural (male). Same pipeline as speak_reply.py.
Used by the Discord daemon to attach voice to every reply.
"""

import argparse
import asyncio
import sys
from pathlib import Path

DEFAULT_VOICE = "en-GB-RyanNeural"  # British male


async def _generate_async(text: str, voice: str, output_path: str) -> None:
    import edge_tts
    communicate = edge_tts.Communicate(text, voice)
    await communicate.save(output_path)


def generate(text_path: str, audio_path: str, voice: str = DEFAULT_VOICE) -> bool:
    src = Path(text_path)
    if not src.exists():
        print(f"Text file not found: {text_path}", file=sys.stderr)
        return False

    raw = src.read_bytes()
    for enc in ("utf-8-sig", "utf-8", "utf-16", "cp1252"):
        try:
            text = raw.decode(enc).strip()
            break
        except (UnicodeDecodeError, LookupError):
            continue
    else:
        print(f"Could not decode {text_path}", file=sys.stderr)
        return False
    if not text:
        print("Text file is empty — skipping voice generation.", file=sys.stderr)
        return False

    try:
        import edge_tts
    except ImportError:
        print("edge-tts not installed. Run: pip install edge-tts", file=sys.stderr)
        return False

    try:
        asyncio.run(_generate_async(text, voice, audio_path))
        print(f"Voice saved: {audio_path}")
        return True
    except Exception as exc:
        print(f"TTS generation failed: {exc}", file=sys.stderr)
        return False


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Generate MP3 from text file (Edge TTS, male).")
    parser.add_argument("text_path", help="Path to the input text file")
    parser.add_argument("audio_path", help="Path to the output MP3 file")
    parser.add_argument("--voice", default=DEFAULT_VOICE, help=f"Edge TTS voice (default: {DEFAULT_VOICE})")
    args = parser.parse_args()

    ok = generate(args.text_path, args.audio_path, args.voice)
    sys.exit(0 if ok else 1)
