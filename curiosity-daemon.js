/**
 * Curiosity daemon — Nova proactively reaches out with voice every 2–3 minutes.
 * Run when you're sitting at the computer and want Nova to ask questions, guide the conversation.
 *
 * Usage: node curiosity-daemon.js
 * Or:    npm run curiosity
 *
 * Env:   CURIOSITY_INTERVAL_MS (default: 150000 = 2.5 min)
 */

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { spawn, execSync } = require('child_process');

const projectRoot = path.resolve(__dirname);
const voiceReplyPath = path.join(projectRoot, 'voice-reply.txt');
const speakReplyScript = path.join(projectRoot, 'speak_reply.py');
const curiosityDir = path.join(projectRoot, 'curiosity');
const lastQuestionPath = path.join(curiosityDir, 'last-question.txt');
const lastAnswerPath = path.join(curiosityDir, 'last-answer.txt');

const INTERVAL_MS = parseInt(process.env.CURIOSITY_INTERVAL_MS || '150000', 10);   // 2.5 min when user replied
const COOLDOWN_MS = parseInt(process.env.CURIOSITY_COOLDOWN_MS || '600000', 10);  // 10 min when no reply

function ensureCuriosityDir() {
  if (!fs.existsSync(curiosityDir)) fs.mkdirSync(curiosityDir, { recursive: true });
}

function buildCuriosityPrompt() {
  ensureCuriosityDir();
  let lastAnswer = '';
  let lastQuestion = '';
  try {
    if (fs.existsSync(lastAnswerPath)) lastAnswer = fs.readFileSync(lastAnswerPath, 'utf8').trim();
  } catch (_) {}
  try {
    if (fs.existsSync(lastQuestionPath)) lastQuestion = fs.readFileSync(lastQuestionPath, 'utf8').trim();
  } catch (_) {}
  let context = '';
  if (lastAnswer) context += `The user's last message (they may be answering your question): "${lastAnswer}"\n`;
  if (lastQuestion) context += `Your last question was: "${lastQuestion}"\n`;
  if (context) context += 'Generate a follow-up or new question based on their response or take the conversation somewhere new.\n';
  else context = 'Generate a short question or conversation starter.\n';
  return `You are Nova. Curiosity mode. The user is sitting at their computer.

${context}

Write ONE short line to voice-reply.txt. Plain text, 1-2 sentences. Conversational. Your ONLY file output: voice-reply.txt.`;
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

function getAgentPath() {
  const localAppData = process.env.LOCALAPPDATA || '';
  const winPath = path.join(localAppData, 'cursor-agent', 'agent.cmd');
  if (process.platform === 'win32' && fs.existsSync(winPath)) return winPath;
  return 'agent';
}

function runAgent() {
  return new Promise((resolve, reject) => {
    const prompt = buildCuriosityPrompt();
    const workspacePath = getWorkspacePath();
    const agentCmd = getAgentPath();
    const child = spawn(agentCmd, [
      '-p', '-f', '--trust',
      '--workspace', workspacePath,
      prompt
    ], {
      cwd: projectRoot,
      shell: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env },
      timeout: 90000
    });
    let stderr = '';
    child.stderr.on('data', (d) => { stderr += d.toString(); });
    child.on('close', (code) => {
      if (code !== 0) {
        console.error('[curiosity] Agent exit', code, stderr.slice(-200));
        reject(new Error(`agent exited ${code}`));
      } else {
        resolve();
      }
    });
    child.on('error', reject);
  });
}

function runSpeakReply() {
  return new Promise((resolve, reject) => {
    const child = spawn('python', [speakReplyScript], {
      cwd: projectRoot,
      shell: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 60000
    });
    let stderr = '';
    child.stderr.on('data', (d) => { stderr += d.toString(); });
    child.on('close', (code) => {
      if (code !== 0) {
        console.error('[curiosity] speak_reply failed:', stderr.slice(-200));
        resolve(false);
      } else {
        resolve(true);
      }
    });
    child.on('error', reject);
  });
}

async function tick() {
  console.log(`[curiosity] ${new Date().toLocaleTimeString()} — generating curiosity prompt...`);
  try {
    await runAgent();
    const text = fs.readFileSync(voiceReplyPath, 'utf8').trim();
    if (!text) {
      console.log('[curiosity] No content in voice-reply.txt, skipping speak.');
      return;
    }
    ensureCuriosityDir();
    fs.writeFileSync(lastQuestionPath, text, 'utf8');
    await runSpeakReply();
  } catch (err) {
    console.error('[curiosity] Error:', err.message);
  }
}

function userRepliedSinceLastQuestion() {
  try {
    if (!fs.existsSync(lastQuestionPath) || !fs.existsSync(lastAnswerPath)) return false;
    const qStat = fs.statSync(lastQuestionPath);
    const aStat = fs.statSync(lastAnswerPath);
    return aStat.mtimeMs > qStat.mtimeMs; // last-answer newer = user replied
  } catch (_) {
    return false;
  }
}

function getNextDelay() {
  return userRepliedSinceLastQuestion() ? INTERVAL_MS : COOLDOWN_MS;
}

function scheduleNext() {
  const delay = getNextDelay();
  const mins = (delay / 60000).toFixed(1);
  console.log(`[curiosity] Next question in ${mins} min ${userRepliedSinceLastQuestion() ? '(user replied)' : '(cooldown)'}`);
  setTimeout(async () => {
    await tick();
    scheduleNext();
  }, delay);
}

console.log(`[curiosity] Nova curiosity daemon — ${INTERVAL_MS / 60000} min after reply, ${COOLDOWN_MS / 60000} min cooldown when no reply`);
console.log('[curiosity] Press Ctrl+C to stop');
console.log('');

tick().then(() => scheduleNext()).catch((err) => {
  console.error('[curiosity] Fatal:', err);
  process.exit(1);
});
