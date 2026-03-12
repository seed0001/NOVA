/**
 * Cursor backend — spawn agent CLI
 */

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const projectRoot = path.resolve(__dirname, '../..');
const requestPath = path.join(projectRoot, 'orchestrator', 'request.json');
const responsePath = path.join(projectRoot, 'orchestrator', 'response.txt');

function getAgentPath() {
  const localAppData = process.env.LOCALAPPDATA || '';
  const winPath = path.join(localAppData, 'cursor-agent', 'agent.cmd');
  if (process.platform === 'win32' && fs.existsSync(winPath)) return winPath;
  return 'agent';
}

function getWorkspacePath() {
  if (process.platform !== 'win32' || !projectRoot.includes(' ')) return projectRoot;
  const { execSync } = require('child_process');
  try {
    const ps = `(New-Object -ComObject Scripting.FileSystemObject).GetFolder('${projectRoot.replace(/'/g, "''")}').ShortPath`;
    return execSync(`powershell -NoProfile -Command "& { ${ps} }"`, { encoding: 'utf8', timeout: 5000 }).trim();
  } catch (_) {}
  return projectRoot;
}

async function callCursor(message, ctx = {}) {
  const request = { message, chatHistory: ctx.chatHistory || [] };
  fs.mkdirSync(path.dirname(requestPath), { recursive: true });
  fs.writeFileSync(requestPath, JSON.stringify(request, null, 2), 'utf8');

  const responseFile = path.join(projectRoot, 'orchestrator', 'response.txt');
  if (fs.existsSync(responseFile)) fs.unlinkSync(responseFile);

  const agentCmd = getAgentPath();
  const workspacePath = getWorkspacePath();
  const memFiles = [];
  if (ctx.hasCore) memFiles.push('memory/core.md');
  if (ctx.hasProfile) memFiles.push('USER-PROFILE.md');
  if (ctx.hasFacts) memFiles.push('memory/facts.md');
  const memInstr = memFiles.length ? `Read ${memFiles.join(', ')} for who you are and who the user is. ` : '';
  const fullPrompt = `Read orchestrator/request.json. ${memInstr}You are Nova. Answer the user's message. When done, write your reply (plain text, no markdown) to orchestrator/response.txt. Keep it concise. Do not ask for confirmation.`;

  return new Promise((resolve, reject) => {
    const child = spawn(agentCmd, [
      '-p', '-f', '--trust',
      '--workspace', workspacePath,
      fullPrompt
    ], {
      cwd: projectRoot,
      shell: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env },
      timeout: 120000
    });
    let stderr = '';
    child.stderr.on('data', (d) => { stderr += d.toString(); });
    child.on('close', (code) => {
      try {
        if (fs.existsSync(responseFile)) {
          const text = fs.readFileSync(responseFile, 'utf8').trim();
          resolve(text || `(Agent exited ${code})`);
        } else {
          reject(new Error(`Agent exited ${code}: ${stderr.slice(-500)}`));
        }
      } catch (e) {
        reject(e);
      }
    });
    child.on('error', reject);
  });
}

module.exports = { callCursor };
