/**
 * Orchestrator server — web GUI + /api/chat
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const express = require('express');
const path = require('path');
const { route } = require('./router');
const chatHistory = require('./chat-history');

const app = express();
app.use(express.json());

const PORT = parseInt(process.env.ORCHESTRATOR_PORT || '3847', 10);

app.use(express.static(path.join(__dirname, 'public')));

app.post('/api/chat', async (req, res) => {
  const message = req.body?.message;
  if (!message || typeof message !== 'string') {
    return res.status(400).json({ error: 'message required' });
  }
  try {
    const history = chatHistory.load();
    const result = await route(message, history);
    chatHistory.append('user', message);
    chatHistory.append('assistant', result.response);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/health', (req, res) => {
  res.json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`[orchestrator] http://localhost:${PORT}`);
});
