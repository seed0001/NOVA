# Discord document upload

## 1. From Nova (agent) when replying on Discord

Put any files you want to attach in **`discord/outgoing/attachments/`** before the daemon marks the response ready. The bot will send them with the reply (plus voice MP3 if present).

- One or more files (PDF, images, etc.).
- Bot sends them with the last chunk of the text reply. Files are cleared after send.

## 2. Python module (standalone or from other bots)

**`discord_upload.py`** — upload files to the configured Discord channel.

```bash
# .env must have DISCORD_TOKEN and DISCORD_CHANNEL_ID
python discord_upload.py path/to/file.pdf
python discord_upload.py --content "Here are the docs" file1.pdf file2.png
python discord_upload.py --channel 123456789 file.pdf
```

- Uses Discord REST API (no discord.py needed). Install: `pip install requests python-dotenv`.
- Max 25 MB per file (Discord limit).

Useful for Python bots (e.g. Luna) or scripts that need to push a file to the same channel.
