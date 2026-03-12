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
const historyPath = path.join(curiosityDir, 'history.json');
const chatLogPath = path.join(curiosityDir, 'chat-log.txt');
const promptFilePath = path.join(curiosityDir, 'prompt.txt');

const INTERVAL_MS = parseInt(process.env.CURIOSITY_INTERVAL_MS || '150000', 10);   // 2.5 min when user replied
const COOLDOWN_MS = parseInt(process.env.CURIOSITY_COOLDOWN_MS || '600000', 10);  // 10 min when no reply

function ensureCuriosityDir() {
  if (!fs.existsSync(curiosityDir)) fs.mkdirSync(curiosityDir, { recursive: true });
}

function loadHistory() {
  try {
    if (fs.existsSync(historyPath)) {
      const raw = fs.readFileSync(historyPath, 'utf8');
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    }
  } catch (_) {}
  return [];
}

function saveHistory(history) {
  ensureCuriosityDir();
  fs.writeFileSync(historyPath, JSON.stringify(history, null, 2), 'utf8');
}

function appendQuestionToHistory(question) {
  const history = loadHistory();
  history.push({ question, answer: null, askedAt: new Date().toISOString() });
  if (history.length > 50) history.splice(0, history.length - 50);
  saveHistory(history);
}

function loadChatLog(maxChars = 30000) {
  try {
    if (fs.existsSync(chatLogPath)) {
      const raw = fs.readFileSync(chatLogPath, 'utf8');
      if (raw.length <= maxChars) return raw.trim();
      return raw.slice(-maxChars).trim();
    }
  } catch (_) {}
  return '';
}

function buildCuriosityPrompt() {
  ensureCuriosityDir();
  const history = loadHistory();
  const chatLog = loadChatLog();
  const lastAnswer = (() => { try { return fs.existsSync(lastAnswerPath) ? fs.readFileSync(lastAnswerPath, 'utf8').trim() : ''; } catch (_) { return ''; } })();
  const lastQuestion = (() => { try { return fs.existsSync(lastQuestionPath) ? fs.readFileSync(lastQuestionPath, 'utf8').trim() : ''; } catch (_) { return ''; } })();

  let context = '';

  if (chatLog) {
    context += 'Recent chat (User and Nova):\n' + chatLog + '\n\n';
  }

  const recent = history.slice(-15);
  if (recent.length > 0) {
    context += 'Recent curiosity Q&A (do NOT repeat; follow up, branch, or go somewhere new):\n';
    for (const entry of recent) {
      if (entry.question) context += `  You asked: "${entry.question}"\n`;
      if (entry.answer != null) context += `  They said: "${entry.answer}"\n`;
    }
    context += '\n';
  }
  if (lastAnswer) context += `Their latest message: "${lastAnswer}"\n`;
  if (lastQuestion) context += `Your last question: "${lastQuestion}"\n`;
  if (context) context += 'You can continue the conversation, branch off something they said, or ask something curious. Do not repeat a question.\n';
  else context = 'Generate a short question or conversation starter.\n';

  return `You are Nova. Curiosity mode. The user is sitting at their computer. You have full context of recent chat — use it.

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
  const fullPrompt = buildCuriosityPrompt();
  ensureCuriosityDir();
  fs.writeFileSync(promptFilePath, fullPrompt, 'utf8');
  const shortPrompt = 'Read curiosity/prompt.txt. Follow the instructions. Your only output: write your question to voice-reply.txt.';
  return new Promise((resolve, reject) => {
    const workspacePath = getWorkspacePath();
    const agentCmd = getAgentPath();
    const child = spawn(agentCmd, [
      '-p', '-f', '--trust',
      '--workspace', workspacePath,
      shortPrompt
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
    appendQuestionToHistory(text);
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
