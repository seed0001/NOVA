#!/usr/bin/env python3
"""
Upload one or more files to a Discord channel.
Uses Discord REST API. For use by Nova or Python bots.

Env: DISCORD_TOKEN, DISCORD_CHANNEL_ID (or pass channel_id).
Usage:
  python discord_upload.py file1.pdf file2.png
  python discord_upload.py --content "Here are the docs" file1.pdf
  python discord_upload.py --channel 123456789 file.pdf
"""

import argparse
import os
import sys
from pathlib import Path

try:
    import requests
except ImportError:
    print("Install requests: pip install requests", file=sys.stderr)
    sys.exit(1)


def load_dotenv():
    try:
        from dotenv import load_dotenv as _load
        _load()
    except ImportError:
        pass


def upload_files(channel_id: str, token: str, paths: list[Path], content: str = "") -> bool:
    if not paths:
        print("No files to upload.", file=sys.stderr)
        return False
    url = f"https://discord.com/api/v10/channels/{channel_id}/messages"
    headers = {"Authorization": token}
    file_handles = []
    for p in paths:
        if not p.exists():
            print(f"File not found: {p}", file=sys.stderr)
            continue
        if p.stat().st_size > 25 * 1024 * 1024:  # 25 MB Discord limit
            print(f"Skipping {p.name}: over 25 MB", file=sys.stderr)
            continue
        file_handles.append((p.name, open(p, "rb")))
    if not file_handles:
        return False
    try:
        payload = {}
        if content:
            payload["content"] = content
        data = [("payload_json", (None, __import__("json").dumps(payload), "application/json"))]
        for i, (name, fh) in enumerate(file_handles):
            data.append((f"files[{i}]", (name, fh)))
        r = requests.post(url, headers=headers, files=data, timeout=60)
        for _, fh in file_handles:
            fh.close()
        if r.status_code != 200:
            print(f"Discord API error: {r.status_code} {r.text}", file=sys.stderr)
            return False
        print("Uploaded:", [name for name, _ in file_handles])
        return True
    except Exception as e:
        print(f"Upload failed: {e}", file=sys.stderr)
        return False


def main():
    load_dotenv()
    parser = argparse.ArgumentParser(description="Upload files to Discord channel")
    parser.add_argument("files", nargs="+", type=Path, help="File path(s) to upload")
    parser.add_argument("--content", "-c", default="", help="Optional message text")
    parser.add_argument("--channel", default=None, help="Channel ID (default: DISCORD_CHANNEL_ID)")
    args = parser.parse_args()
    token = os.environ.get("DISCORD_TOKEN")
    channel_id = args.channel or os.environ.get("DISCORD_CHANNEL_ID")
    if not token or not channel_id:
        print("Set DISCORD_TOKEN and DISCORD_CHANNEL_ID in .env (or --channel)", file=sys.stderr)
        sys.exit(1)
    ok = upload_files(channel_id, token, args.files, args.content)
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
