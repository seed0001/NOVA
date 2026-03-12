require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { Client, GatewayIntentBits, AttachmentBuilder } = require('discord.js');

const { getWakeMessage } = require('./nova-wake-messages');
const projectRoot = process.cwd();
const requestPath = path.join(projectRoot, 'discord', 'incoming', 'request.json');
const storeImages = path.join(projectRoot, 'discord', 'store', 'images');
const storeDocuments = path.join(projectRoot, 'discord', 'store', 'documents');
const contactsPath = path.join(projectRoot, 'memory', 'contacts.json');

const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp']);
const responsePath = path.join(projectRoot, 'discord', 'outgoing', 'response.txt');
const responseMp3 = path.join(projectRoot, 'discord', 'outgoing', 'response.mp3');
const responseReady = path.join(projectRoot, 'discord', 'outgoing', 'response.ready');
const attachmentsOutDir = path.join(projectRoot, 'discord', 'outgoing', 'attachments');
const pendingApprovalPath = path.join(projectRoot, 'discord', 'incoming', 'pending-approval.json');
const voiceReplyPath = path.join(projectRoot, 'voice-reply.txt');
const speakReplyScript = path.join(projectRoot, 'speak_reply.py');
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

const lockPath = path.join(projectRoot, 'discord', 'store', '.bot.lock');
function acquireLock() {
  try {
    const storeDir = path.dirname(lockPath);
    if (!fs.existsSync(storeDir)) fs.mkdirSync(storeDir, { recursive: true });
    if (fs.existsSync(lockPath)) {
      const pid = parseInt(fs.readFileSync(lockPath, 'utf8').trim(), 10);
      try { process.kill(pid, 0); return false; } catch (_) {}
    }
    fs.writeFileSync(lockPath, process.pid.toString(), 'utf8');
    process.on('exit', () => { try { fs.unlinkSync(lockPath); } catch (_) {} });
    process.on('SIGINT', () => { try { fs.unlinkSync(lockPath); } catch (_) {} process.exit(); });
    process.on('SIGTERM', () => { try { fs.unlinkSync(lockPath); } catch (_) {} process.exit(); });
    return true;
  } catch (_) { return false; }
}
if (!acquireLock()) {
  console.error('Another discord-bot is already running. Exiting.');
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

function isApproved(userId) {
  if (!userId) return false;
  if (ADMIN_ID && userId === ADMIN_ID) return true;
  const contacts = loadContacts();
  const c = contacts[userId];
  return c && (c.approved === true || c.role === 'admin');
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
  try {
    if (fs.existsSync(attachmentsOutDir)) {
      for (const name of fs.readdirSync(attachmentsOutDir)) {
        const full = path.join(attachmentsOutDir, name);
        if (fs.statSync(full).isFile()) fs.unlinkSync(full);
      }
    }
  } catch (_) {}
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

function getDocumentAttachments() {
  const out = [];
  try {
    if (!fs.existsSync(attachmentsOutDir)) return out;
    const names = fs.readdirSync(attachmentsOutDir);
    for (const name of names) {
      const full = path.join(attachmentsOutDir, name);
      if (!fs.statSync(full).isFile()) continue;
      if (path.basename(name).startsWith('.')) continue;
      out.push(new AttachmentBuilder(full, { name }));
    }
  } catch (_) {}
  return out;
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
  console.log('Discord bot ready. Channel', CHANNEL_ID, '| Admin + approved contacts only; unknown users trigger notify.');
  if (ANNOUNCE_CHANNEL_ID) {
    try {
      const ch = await client.channels.fetch(ANNOUNCE_CHANNEL_ID);
      if (ch) await ch.send(getWakeMessage());
    } catch (_) {}
  }
});

function notifyTravisUnknownUser(message, text) {
  const payload = {
    user_id: message.author.id,
    username: message.author.username,
    message: text || '(no text)',
    message_id: message.id,
    channel_id: message.channel.id,
    created_at: new Date().toISOString()
  };
  ensureDir(path.dirname(pendingApprovalPath));
  fs.writeFileSync(pendingApprovalPath, JSON.stringify(payload, null, 2), 'utf8');
  const alert = `Hey Travis, somebody is reaching out on Discord. ${message.author.username} says: ${(text || 'no text').slice(0, 200)}. Should I respond?`;
  try {
    fs.writeFileSync(voiceReplyPath, alert, 'utf8');
    require('child_process').spawn('python', [speakReplyScript], { cwd: projectRoot, shell: true, stdio: 'ignore' });
  } catch (_) {}
}

client.on('messageCreate', async (message) => {
  if (message.author.bot) return;
  if (message.channel.id !== CHANNEL_ID) return;
  if (!message.mentions.users.has(client.user.id)) return;

  const text = (message.content || '').replace(new RegExp(`<@!?${client.user.id}>`, 'g'), '').trim() || '(ping)';
  const attachments = await saveAttachments(message);

  if (!isApproved(message.author.id)) {
    notifyTravisUnknownUser(message, text);
    const ping = ADMIN_ID ? ` <@${ADMIN_ID}>` : '';
    await message.reply(`I need approval from Travis before I can respond.${ping} Someone reached out: "${(text || '(attachments only)').slice(0, 100)}..."`).catch(() => {});
    return;
  }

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
      const docs = getDocumentAttachments();
      const allFiles = [...(voice ? [voice] : []), ...docs];
      const chunk = (s) => s.slice(0, 2000);
      const parts = response.length <= 2000
        ? [response]
        : response.match(/.{1,1990}[\s\n]*/g) || [chunk(response)];

      for (let i = 0; i < parts.length; i++) {
        const isLast = i === parts.length - 1;
        const opts = { content: parts[i].trim() };
        if (isLast && allFiles.length > 0) opts.files = allFiles;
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
