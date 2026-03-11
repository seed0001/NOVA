const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const projectRoot = process.cwd();
const autonomousDir = path.join(projectRoot, 'autonomous');
const inspirationPath = path.join(autonomousDir, 'inspiration.json');
const lockPath = path.join(autonomousDir, '.lock');

const INTERVAL_MS = 60 * 60 * 1000; // 1 hour; change if you want more or less often
const agentPrompt = `Read the file autonomous/inspiration.json. You are Nova. You have been given autonomous time to work. Pick one or more: (1) build something small for Travis (e.g. a page or site using his likes from memory), (2) fetch and summarize news for him into a file for when he returns, or (3) write a short proactive voice message to voice-reply.txt and run python speak_reply.py so he hears it when he's back. Use memory/facts.md and USER-PROFILE.md. Do nothing destructive. Write what you did to autonomous/result.txt.`;

function ensureDir(dir) {
  try {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  } catch (_) {}
}

function runAgent() {
  return new Promise((resolve, reject) => {
    const args = ['-p', '-f', '--trust', '--workspace', projectRoot, agentPrompt];
    const child = spawn('agent', args, {
      cwd: projectRoot,
      shell: true,
      stdio: ['ignore', 'pipe', 'pipe']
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
    console.log('[autonomous] Skipping — previous run still in progress');
    return;
  }
  ensureDir(autonomousDir);
  const payload = {
    reason: 'scheduled',
    at: new Date().toISOString(),
    suggestions: [
      'Build something small for Travis (site/page from his likes)',
      'Pull news and summarize for when he returns',
      'Leave a proactive voice message (voice-reply.txt + speak_reply.py)'
    ]
  };
  fs.writeFileSync(lockPath, process.pid.toString(), 'utf8');
  fs.writeFileSync(inspirationPath, JSON.stringify(payload, null, 2), 'utf8');
  console.log('[autonomous] Wrote inspiration, running agent...');
  runAgent()
    .then(() => console.log('[autonomous] Done.'))
    .catch((err) => console.error('[autonomous] Error:', err.message))
    .finally(() => {
      try { fs.unlinkSync(lockPath); } catch (_) {}
    });
}

console.log('[autonomous] Daemon started. Interval:', INTERVAL_MS / 60000, 'min');
tick(); // run once on start
setInterval(tick, INTERVAL_MS);
