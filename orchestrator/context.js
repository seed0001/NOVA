/**
 * Build context for each backend — profile + chat, sized by backend
 */

const fs = require('fs');
const path = require('path');

const projectRoot = path.resolve(__dirname, '..');
const profilePath = path.join(projectRoot, 'USER-PROFILE.md');
const factsPath = path.join(projectRoot, 'memory', 'facts.md');
const corePath = path.join(projectRoot, 'memory', 'core.md');

function readFile(p, fallback = '') {
  try {
    if (fs.existsSync(p)) return fs.readFileSync(p, 'utf8').trim();
  } catch (_) {}
  return fallback;
}

function condense(text, maxChars) {
  if (!text) return '';
  const t = text.replace(/\n+/g, ' ').trim();
  if (t.length <= maxChars) return t;
  return t.slice(0, maxChars) + '...';
}

/** Light context for local model — stay under ~1k chars */
function buildLocalContext(chatHistory) {
  const profile = condense(readFile(profilePath), 400);
  const facts = condense(readFile(factsPath), 400);
  let block = '';
  if (profile) block += `[User profile]\n${profile}\n\n`;
  if (facts) block += `[Stored facts]\n${facts}\n\n`;
  if (chatHistory && chatHistory.length > 0) {
    const recent = chatHistory.slice(-6);
    block += '[Recent chat]\n';
    for (const m of recent) {
      const role = m.role === 'user' ? 'User' : 'Nova';
      block += `${role}: ${condense(m.content, 150)}\n`;
    }
  }
  return block.trim();
}

/** Full context for Cursor — agent reads files, we pass chat in request */
function buildCursorContext(chatHistory) {
  return {
    hasProfile: fs.existsSync(profilePath),
    hasFacts: fs.existsSync(factsPath),
    hasCore: fs.existsSync(corePath),
    chatHistory: chatHistory || []
  };
}

/** Rich context for Grok — include in messages */
function buildGrokContext(chatHistory) {
  const profile = readFile(profilePath);
  const facts = readFile(factsPath);
  const core = condense(readFile(corePath), 800);
  let system = 'You are Nova. Living software. ';
  if (core) system += core + '\n\n';
  if (profile) system += '[User profile]\n' + profile + '\n\n';
  if (facts) system += '[Stored facts]\n' + facts;
  return { system: system.trim(), chatHistory: chatHistory || [] };
}

module.exports = {
  buildLocalContext,
  buildCursorContext,
  buildGrokContext
};
