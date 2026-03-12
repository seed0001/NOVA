/**
 * Record the user's answer into curiosity history.
 * Called by Nova after writing the user's message to curiosity/last-answer.txt.
 * Reads last-answer.txt, finds the last unanswered question in history.json, sets its answer.
 *
 * Usage: node curiosity-record-answer.js
 */

const fs = require('fs');
const path = require('path');

const projectRoot = path.resolve(__dirname);
const curiosityDir = path.join(projectRoot, 'curiosity');
const lastAnswerPath = path.join(curiosityDir, 'last-answer.txt');
const historyPath = path.join(curiosityDir, 'history.json');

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
  if (!fs.existsSync(curiosityDir)) fs.mkdirSync(curiosityDir, { recursive: true });
  fs.writeFileSync(historyPath, JSON.stringify(history, null, 2), 'utf8');
}

let answer = '';
try {
  if (fs.existsSync(lastAnswerPath)) answer = fs.readFileSync(lastAnswerPath, 'utf8').trim();
} catch (_) {}

if (!answer) process.exit(0);

const history = loadHistory();
for (let i = history.length - 1; i >= 0; i--) {
  if (history[i].answer == null) {
    history[i].answer = answer;
    history[i].answeredAt = new Date().toISOString();
    saveHistory(history);
    process.exit(0);
  }
}

history.push({ question: null, answer, answeredAt: new Date().toISOString() });
if (history.length > 50) history.splice(0, history.length - 50);
saveHistory(history);
