/**
 * Post a message to the Discord announce/general channel.
 * Usage: node discord-post.js [path/to/message.txt]
 *   If no file path, reads from stdin.
 * Channel: DISCORD_ANNOUNCE_CHANNEL_ID or DISCORD_POST_CHANNEL_ID or DISCORD_CHANNEL_ID
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { Client, GatewayIntentBits } = require('discord.js');

const DISCORD_TOKEN = process.env.DISCORD_TOKEN;
const CHANNEL_ID =
  process.env.DISCORD_POST_CHANNEL_ID ||
  process.env.DISCORD_ANNOUNCE_CHANNEL_ID ||
  process.env.DISCORD_CHANNEL_ID;

if (!DISCORD_TOKEN || !CHANNEL_ID) {
  console.error('Set DISCORD_TOKEN and DISCORD_ANNOUNCE_CHANNEL_ID (or DISCORD_CHANNEL_ID) in .env');
  process.exit(1);
}

async function getContent() {
  const fileArg = process.argv[2];
  if (fileArg && fs.existsSync(fileArg)) {
    return fs.readFileSync(fileArg, 'utf8').trim();
  }
  if (fileArg) {
    console.error('File not found:', fileArg);
    process.exit(1);
  }
  return new Promise((resolve, reject) => {
    const chunks = [];
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (c) => chunks.push(c));
    process.stdin.on('end', () => resolve(chunks.join('').trim()));
    process.stdin.on('error', reject);
  });
}

function chunkMessage(text, maxLen = 1990) {
  if (!text || text.length <= maxLen) return text ? [text] : [];
  const parts = [];
  let rest = text;
  while (rest.length) {
    const slice = rest.slice(0, maxLen);
    const lastNewline = slice.lastIndexOf('\n');
    const cut = lastNewline > maxLen / 2 ? lastNewline + 1 : maxLen;
    parts.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  return parts;
}

async function main() {
  const content = await getContent();
  if (!content) {
    console.error('No content to send.');
    process.exit(1);
  }

  const client = new Client({
    intents: [GatewayIntentBits.Guilds]
  });

  await new Promise((resolve, reject) => {
    client.once('ready', resolve);
    client.once('error', reject);
    client.login(DISCORD_TOKEN).catch(reject);
  });

  const channel = await client.channels.fetch(CHANNEL_ID);
  if (!channel) {
    console.error('Channel not found:', CHANNEL_ID);
    process.exit(1);
  }

  const parts = chunkMessage(content);
  for (const part of parts) {
    await channel.send(part);
  }

  console.log('Sent', parts.length, 'message(s) to channel', CHANNEL_ID);
  client.destroy();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
