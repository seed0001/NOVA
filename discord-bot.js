require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { Client, GatewayIntentBits, AttachmentBuilder } = require('discord.js');

const projectRoot = process.cwd();
const requestPath = path.join(projectRoot, 'discord', 'incoming', 'request.json');
const storeImages = path.join(projectRoot, 'discord', 'store', 'images');
const storeDocuments = path.join(projectRoot, 'discord', 'store', 'documents');
const contactsPath = path.join(projectRoot, 'memory', 'contacts.json');

const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp']);
const responsePath = path.join(projectRoot, 'discord', 'outgoing', 'response.txt');
const responseMp3 = path.join(projectRoot, 'discord', 'outgoing', 'response.mp3');
const responseReady = path.join(projectRoot, 'discord', 'outgoing', 'response.ready');
const DISCORD_TOKEN = process.env.DISCORD_TOKEN;
const CHANNEL_ID = process.env.DISCORD_CHANNEL_ID;
const ANNOUNCE_CHANNEL_ID = process.env.DISCORD_ANNOUNCE_CHANNEL_ID;
const ADMIN_ID = process.env.DISCORD_ADMIN_ID;
const POLL_MS = 2000;
const TIMEOUT_MS = 600000; // 10 min — agent + voice can take a while for complex tasks

if (!DISCORD_TOKEN || !CHANNEL_ID) {
  console.error('Set DISCORD_TOKEN and DISCORD_CHANNEL_ID in .env');
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.DirectMessages
  ]
});

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function loadContacts() {
  try {
    if (fs.existsSync(contactsPath)) return JSON.parse(fs.readFileSync(contactsPath, 'utf8'));
  } catch (_) {}
  return {};
}

function getContactName(userId) {
  const contacts = loadContacts();
  const c = contacts[userId];
  return c && c.name ? c.name : null;
}

function downloadAttachment(url, filePath) {
  return fetch(url, { redirect: 'follow' })
    .then((r) => r.arrayBuffer())
    .then((buf) => fs.promises.writeFile(filePath, Buffer.from(buf)));
}

async function saveAttachments(message) {
  const attachments = [];
  if (!message.attachments || message.attachments.size === 0) return attachments;
  const ts = Date.now();
  const msgId = message.id;
  let i = 0;
  for (const a of message.attachments.values()) {
    const ext = path.extname(a.name).toLowerCase() || '.bin';
    const isImage = IMAGE_EXT.has(ext);
    const dir = isImage ? storeImages : storeDocuments;
    ensureDir(dir);
    const base = `${msgId}_${i}${ext}`;
    const filePath = path.join(dir, base);
    const relPath = path.relative(projectRoot, filePath).replace(/\\/g, '/');
    try {
      await downloadAttachment(a.url, filePath);
      attachments.push({
        type: isImage ? 'image' : 'document',
        path: relPath,
        original_name: a.name
      });
    } catch (e) {
      attachments.push({ type: 'document', path: null, original_name: a.name, error: e.message });
    }
    i++;
  }
  return attachments;
}

function writeRequest(payload) {
  ensureDir(path.dirname(requestPath));
  fs.writeFileSync(requestPath, JSON.stringify(payload, null, 2), 'utf8');
}

function clearAllOutputs() {
  for (const f of [responsePath, responseMp3, responseReady]) {
    try { fs.unlinkSync(f); } catch (_) {}
  }
}

function readResponse() {
  try {
    if (!fs.existsSync(responsePath)) return null;
    const s = fs.readFileSync(responsePath, 'utf8').trim();
    return s || null;
  } catch (_) {
    return null;
  }
}

function isReady() {
  return fs.existsSync(responseReady);
}

function getVoiceAttachment() {
  try {
    if (fs.existsSync(responseMp3) && fs.statSync(responseMp3).size > 0) {
      return new AttachmentBuilder(responseMp3, { name: 'nova-voice.mp3' });
    }
  } catch (_) {}
  return null;
}

function waitForResponse(timeoutMs) {
  const start = Date.now();
  return new Promise((resolve) => {
    const tick = () => {
      if (isReady()) {
        const text = readResponse();
        resolve(text);
        return;
      }
      if (Date.now() - start >= timeoutMs) {
        resolve(null);
        return;
      }
      setTimeout(tick, POLL_MS);
    };
    tick();
  });
}

client.once('ready', async () => {
  console.log('Discord bot ready. Listening in channel', CHANNEL_ID, ADMIN_ID ? '(admin-only)' : '');
  if (ANNOUNCE_CHANNEL_ID) {
    try {
      const ch = await client.channels.fetch(ANNOUNCE_CHANNEL_ID);
      if (ch) await ch.send("Nova restarted. Admin-only builds. Timeout 10 min. Ready.");
    } catch (_) {}
  }
});

client.on('messageCreate', async (message) => {
  if (message.author.bot) return;
  if (message.channel.id !== CHANNEL_ID) return;
  if (ADMIN_ID && message.author.id !== ADMIN_ID) return;

  const text = message.content ? message.content.trim() : '';
  const attachments = await saveAttachments(message);
  if (!text && attachments.length === 0) return;

  const contactName = getContactName(message.author.id);
  const payload = {
    id: `${Date.now()}-${message.id}`,
    user: message.author.username,
    user_id: message.author.id,
    contact_name: contactName || undefined,
    channel_id: message.channel.id,
    message_id: message.id,
    message: text || '(no text; see attachments)',
    attachments: attachments.length ? attachments : undefined,
    created_at: new Date().toISOString()
  };

  ensureDir(path.join(projectRoot, 'discord', 'outgoing'));
  clearAllOutputs();
  writeRequest(payload);

  await message.channel.sendTyping();
  const typingInterval = setInterval(() => {
    message.channel.sendTyping().catch(() => {});
  }, 8000);

  const response = await waitForResponse(TIMEOUT_MS);
  clearInterval(typingInterval);

  try {
    if (response) {
      const voice = getVoiceAttachment();
      const chunk = (s) => s.slice(0, 2000);
      const parts = response.length <= 2000
        ? [response]
        : response.match(/.{1,1990}[\s\n]*/g) || [chunk(response)];

      for (let i = 0; i < parts.length; i++) {
        const isLast = i === parts.length - 1;
        const opts = { content: parts[i].trim() };
        if (isLast && voice) opts.files = [voice];
        await message.reply(opts);
      }
      clearAllOutputs();
    } else {
      await message.reply('Timed out waiting for a response. Is the daemon running?');
    }
  } catch (e) {
    await message.reply(`Error: ${e.message}`).catch(() => {});
  }
});

client.login(DISCORD_TOKEN).catch((e) => {
  console.error('Login failed:', e.message);
  process.exit(1);
});
