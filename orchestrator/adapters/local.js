/**
 * Local backend — Ollama API
 * Gets light context (profile + facts + recent chat) — keep under ~1k chars
 */

const OLLAMA_URL = process.env.OLLAMA_URL || 'http://localhost:11434';
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'llama3.2';

async function callLocal(message, context = '') {
  const messages = [];
  if (context) {
    messages.push({ role: 'system', content: `You are Nova. Context:\n${context}\n\nRespond in character.` });
  }
  messages.push({ role: 'user', content: message });

  const res = await fetch(`${OLLAMA_URL}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: OLLAMA_MODEL,
      messages,
      stream: false
    })
  });
  if (!res.ok) throw new Error(`Ollama: ${res.status} ${res.statusText}`);
  const data = await res.json();
  return data.message?.content?.trim() || 'No response';
}

module.exports = { callLocal };
