require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { spawn, execSync } = require('child_process');

const projectRoot = path.resolve(__dirname);
const responseTxt = path.join(projectRoot, 'discord', 'outgoing', 'response.txt');
const responseMp3 = path.join(projectRoot, 'discord', 'outgoing', 'response.mp3');
const responseReady = path.join(projectRoot, 'discord', 'outgoing', 'response.ready');

function getWorkspacePathForAgent() {
  if (process.platform !== 'win32' || !projectRoot.includes(' ')) return projectRoot;
  try {
    const ps = `(New-Object -ComObject Scripting.FileSystemObject).GetFolder('${projectRoot.replace(/'/g, "''")}').ShortPath`;
    return execSync(`powershell -NoProfile -Command "& { ${ps} }"`, { encoding: 'utf8', timeout: 5000 }).trim();
  } catch (_) {
    return projectRoot;
  }
}
const requestPath = path.join(projectRoot, 'discord', 'incoming', 'request.json');
const outgoingDir = path.join(projectRoot, 'discord', 'outgoing');
const lockPath = path.join(projectRoot, 'discord', 'store', '.daemon.lock');

function acquireLock() {
  try {
    ensureDir(path.dirname(lockPath));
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
  console.error('Another discord-daemon is already running. Exiting.');
  process.exit(1);
}

function ensureDir(dir) {
  try {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  } catch (_) {}
}

const agentPrompt = `Read the file discord/incoming/request.json. You are Nova managing the Discord server. Use 'message' for the request; if 'attachments' is present, use those files: images (discord/store/images) for websites/image store, documents (discord/store/documents) for memory or project references. Use 'contact_name' and memory/contacts.json to know who you're talking to; keep context across everybody's conversations. Execute the request; do not ask for confirmation. When done, write your reply to discord/outgoing/response.txt. Keep the reply concise for Discord.`;

function readRequest() {
  try {
    const raw = fs.readFileSync(requestPath, 'utf8');
    const data = JSON.parse(raw);
    const hasMessage = data && data.message != null && data.message !== '';
    const hasAttachments = data && data.attachments && data.attachments.length > 0;
    if (data && (hasMessage || hasAttachments)) return data;
  } catch (_) {}
  return null;
}

function getAgentPath() {
  const localAppData = process.env.LOCALAPPDATA || '';
  const winPath = path.join(localAppData, 'cursor-agent', 'agent.cmd');
  if (process.platform === 'win32' && fs.existsSync(winPath)) return winPath;
  return 'agent';
}

function runAgent() {
  return new Promise((resolve, reject) => {
    const workspacePath = getWorkspacePathForAgent();
    const args = [
      '-p', '-f', '--trust',
      '--workspace', workspacePath,
      agentPrompt
    ];
    const agentCmd = getAgentPath();
    const child = spawn(agentCmd, args, {
      cwd: projectRoot,
      shell: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env }
    });
    let stderr = '';
    child.stderr.on('data', (d) => { stderr += d.toString(); });
    child.on('close', (code) => {
      if (code !== 0) reject(new Error(`agent exited ${code}: ${stderr.slice(-500)}`));
      else resolve();
    });
    child.on('error', reject);
  });
}

function generateVoice() {
  return new Promise((resolve) => {
    if (!fs.existsSync(responseTxt) || !fs.readFileSync(responseTxt, 'utf8').trim()) {
      console.log('[daemon] No response text for voice generation, skipping.');
      resolve(false);
      return;
    }
    const child = spawn('python', [
      path.join(projectRoot, 'generate_voice.py'),
      responseTxt,
      responseMp3
    ], {
      cwd: projectRoot,
      shell: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 60000
    });
    let stderr = '';
    child.stderr.on('data', (d) => { stderr += d.toString(); });
    child.on('close', (code) => {
      if (code !== 0) {
        console.error('[daemon] Voice generation failed:', stderr.slice(-300));
        resolve(false);
      } else {
        console.log('[daemon] Voice MP3 generated.');
        resolve(true);
      }
    });
    child.on('error', (err) => {
      console.error('[daemon] Voice generation error:', err.message);
      resolve(false);
    });
  });
}

function signalReady() {
  try {
    fs.writeFileSync(responseReady, new Date().toISOString(), 'utf8');
  } catch (_) {}
}

let busy = false;
function main() {
  if (busy) return;
  const req = readRequest();
  if (!req) return;

  busy = true;
  ensureDir(outgoingDir);
  console.log('[daemon] Request from', req.user, '- running agent...');
  runAgent()
    .then(async () => {
      console.log('[daemon] Agent done — generating voice...');
      await generateVoice();
      signalReady();
      try { fs.unlinkSync(requestPath); } catch (_) {}
      console.log('[daemon] Ready signal written.');
    })
    .catch((err) => {
      console.error('[daemon] Error:', err.message);
      let msg = err.message;
      if (err.code === 'ENOENT' || /spawn agent|not found/i.test(msg)) {
        msg = "Cursor Agent CLI isn't installed or not on PATH. Install: PowerShell → irm 'https://cursor.com/install?win32=true' | iex — then restart the daemon.";
      }
      try {
        fs.writeFileSync(responseTxt, `Error: ${msg}`, 'utf8');
      } catch (_) {}
      signalReady();
      try { fs.unlinkSync(requestPath); } catch (_) {}
    })
    .finally(() => { busy = false; });
}

const intervalMs = 2500;
setInterval(main, intervalMs);
main();
