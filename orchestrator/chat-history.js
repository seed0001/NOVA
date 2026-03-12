/**
 * Persist orchestrator chat history
 */

const fs = require('fs');
const path = require('path');

const historyPath = path.join(__dirname, 'chat-history.json');
const MAX_ENTRIES = 50;

function load() {
  try {
    if (fs.existsSync(historyPath)) {
      const raw = fs.readFileSync(historyPath, 'utf8');
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    }
  } catch (_) {}
  return [];
}

function append(role, content) {
  const history = load();
  history.push({ role, content, at: new Date().toISOString() });
  if (history.length > MAX_ENTRIES) history.splice(0, history.length - MAX_ENTRIES);
  fs.mkdirSync(path.dirname(historyPath), { recursive: true });
  fs.writeFileSync(historyPath, JSON.stringify(history, null, 2), 'utf8');
}

module.exports = { load, append };
