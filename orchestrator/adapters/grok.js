/**
 * Grok backend — XAI API
 * Gets full context (profile, facts, core, chat history)
 */

const XAI_API_URL = 'https://api.x.ai/v1/chat/completions';
const XAI_MODEL = process.env.XAI_MODEL || 'grok-3-mini';

async function callGrok(message, ctx = {}) {
  const apiKey = process.env.XAI_API_KEY;
  if (!apiKey) throw new Error('XAI_API_KEY not set in .env');

  const messages = [];
  if (ctx.system) {
    messages.push({ role: 'system', content: ctx.system });
  }
  if (ctx.chatHistory && ctx.chatHistory.length > 0) {
    for (const m of ctx.chatHistory.slice(-10)) {
      messages.push({ role: m.role, content: m.content });
    }
  }
  messages.push({ role: 'user', content: message });

  const res = await fetch(XAI_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model: XAI_MODEL,
      messages,
      max_tokens: 2048
    })
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`XAI: ${res.status} ${err}`);
  }
  const data = await res.json();
  const content = data.choices?.[0]?.message?.content;
  return content?.trim() || 'No response';
}

module.exports = { callGrok };
