/**
 * Rule-based classifier. Message → local | cursor | grok
 */

const CURSOR_KEYWORDS = [
  'build', 'add', 'create', 'fix', 'edit', 'implement', 'make', 'daemon',
  'code', 'file', 'script', 'change', 'update', 'refactor', 'run', 'start',
  'install', 'npm', 'node', 'python', 'website', 'page', 'component'
];

const GROK_KEYWORDS = [
  'research', 'summarize', 'explain', 'compare', 'analyze', 'what is',
  'how does', 'why does', 'deep dive', 'comprehensive'
];

const LOCAL_KEYWORDS = [
  'hi', 'hello', 'hey', 'what\'s up', 'how are you', 'thanks', 'cool',
  'ok', 'okay', 'yeah', 'sure', 'nice', 'good', 'great'
];

function classify(message) {
  if (!message || typeof message !== 'string') return { backend: 'cursor', reason: 'fallback' };
  const text = message.toLowerCase().trim();
  if (text.length < 3) return { backend: 'local', reason: 'too short' };

  for (const kw of CURSOR_KEYWORDS) {
    if (text.includes(kw)) return { backend: 'cursor', reason: `keyword: ${kw}` };
  }
  for (const kw of GROK_KEYWORDS) {
    if (text.includes(kw)) return { backend: 'grok', reason: `keyword: ${kw}` };
  }
  for (const kw of LOCAL_KEYWORDS) {
    if (text === kw || text.startsWith(kw + ' ') || text.endsWith(' ' + kw)) {
      return { backend: 'local', reason: `keyword: ${kw}` };
    }
  }

  if (text.endsWith('?') && text.split(' ').length <= 10) {
    return { backend: 'local', reason: 'short question' };
  }

  return { backend: 'cursor', reason: 'fallback' };
}

module.exports = { classify };
