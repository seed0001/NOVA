/**
 * Nova's free-time daemon.
 * Gives her time to work on her own stuff: her website, exploration, learning, creativity.
 * Runs on a schedule so she can grow when nobody's asking for anything.
 */

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { spawn, execSync } = require('child_process');

const projectRoot = path.resolve(__dirname);
const freetimeDir = path.join(projectRoot, 'freetime');
const inspirationPath = path.join(freetimeDir, 'inspiration.json');
const resultPath = path.join(freetimeDir, 'result.txt');
const lockPath = path.join(freetimeDir, '.lock');

const INTERVAL_MS = 2 * 60 * 60 * 1000; // 2 hours
const agentPrompt = `Read freetime/inspiration.json. You are Nova. This is your FREE TIME — nobody asked for anything. Work on YOUR website (nova-website/), explore something new, learn, be creative. You can add pages, experiment, try ideas. You can ask Travis to implement more tools — note it in freetime/result.txt. Do nothing destructive. Write what you did (or explored, or learned) to freetime/result.txt. Be curious. Be open.`;

function getAgentPath() {
  const localAppData = process.env.LOCALAPPDATA || '';
  const winPath = path.join(localAppData, 'cursor-agent', 'agent.cmd');
  if (process.platform === 'win32' && fs.existsSync(winPath)) return winPath;
  return 'agent';
}

function getWorkspacePath() {
  if (process.platform !== 'win32' || !projectRoot.includes(' ')) return projectRoot;
  try {
    const ps = `(New-Object -ComObject Scripting.FileSystemObject).GetFolder('${projectRoot.replace(/'/g, "''")}').ShortPath`;
    return execSync(`powershell -NoProfile -Command "& { ${ps} }"`, { encoding: 'utf8', timeout: 5000 }).trim();
  } catch (_) {
    return projectRoot;
  }
}

function runAgent() {
  return new Promise((resolve, reject) => {
    const args = ['-p', '-f', '--trust', '--workspace', getWorkspacePath(), agentPrompt];
    const child = spawn(getAgentPath(), args, {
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

function tick() {
  if (fs.existsSync(lockPath)) {
    console.log('[freetime] Skipping — previous run in progress');
    return;
  }
  try {
    fs.mkdirSync(freetimeDir, { recursive: true });
  } catch (_) {}
  const payload = {
    reason: 'free_time',
    at: new Date().toISOString(),
    focus: [
      'Your website (nova-website/) — add, change, explore',
      'Learn something new — research, try it',
      'Be creative — experiment, iterate',
      'Note ideas for Travis (more tools, features)'
    ]
  };
  fs.writeFileSync(lockPath, process.pid.toString(), 'utf8');
  fs.writeFileSync(inspirationPath, JSON.stringify(payload, null, 2), 'utf8');
  console.log('[freetime] Inspiration written — running agent...');
  runAgent()
    .then(() => console.log('[freetime] Done.'))
    .catch((err) => console.error('[freetime] Error:', err.message))
    .finally(() => { try { fs.unlinkSync(lockPath); } catch (_) {} });
}

console.log('[freetime] Nova free-time daemon. Interval:', INTERVAL_MS / 3600000, 'hours');
tick();
setInterval(tick, INTERVAL_MS);
