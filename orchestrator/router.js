/**
 * Orchestrator — classify → route → invoke backend
 * Pipes memory (profile, facts, chat) per backend:
 * - local: light (condensed profile + facts + last 6 msgs)
 * - cursor: full (agent reads memory files + chat)
 * - grok: full (system + chat in API)
 */

const { classify } = require('./classifier');
const { callLocal } = require('./adapters/local');
const { callCursor } = require('./adapters/cursor');
const { callGrok } = require('./adapters/grok');
const { buildLocalContext, buildCursorContext, buildGrokContext } = require('./context');

async function route(message, chatHistory = []) {
  const { backend, reason } = classify(message);
  let response;
  try {
    if (backend === 'local') {
      const ctx = buildLocalContext(chatHistory);
      response = await callLocal(message, ctx);
    } else if (backend === 'cursor') {
      const ctx = buildCursorContext(chatHistory);
      response = await callCursor(message, ctx);
    } else {
      const ctx = buildGrokContext(chatHistory);
      response = await callGrok(message, ctx);
    }
  } catch (err) {
    response = `Error (${backend}): ${err.message}`;
  }
  return { backend, reason, response };
}

module.exports = { route };
