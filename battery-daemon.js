/**
 * Battery daemon — Nova's Tamagotchi energy monitor.
 * Tracks battery, power state, uses real equations. Sends voice notifications.
 *
 * Usage: node battery-daemon.js
 * Or:    npm run battery
 *
 * Env:   BATTERY_POLL_BATTERY_MS (default: 60000), BATTERY_POLL_AC_MS (default: 300000)
 */

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { execSync, spawn } = require('child_process');

const projectRoot = path.resolve(__dirname);
const batteryDir = path.join(projectRoot, 'battery');
const lockPath = path.join(batteryDir, '.lock');
const statusPath = path.join(batteryDir, 'status.json');
const lastNotifyPath = path.join(batteryDir, 'last-notify.json');
const voiceReplyPath = path.join(projectRoot, 'voice-reply.txt');
const speakReplyScript = path.join(projectRoot, 'speak_reply.py');

// Hard-coded facts (Dell Latitude 5300 2-in-1)
const DESIGN_CAPACITY_WH = 56;
const NOMINAL_VOLTAGE_V = 11.4;
const UNKNOWN_RUNTIME = 71582788; // Windows "unlimited" when on AC

// Thresholds
const THRESHOLD_LOW = 20;
const THRESHOLD_HUNGRY = 15;
const THRESHOLD_CRITICAL = 10;
const NOTIFY_COOLDOWN_MS = 5 * 60 * 1000; // 5 min between same event

const POLL_BATTERY_MS = parseInt(process.env.BATTERY_POLL_BATTERY_MS || '60000', 10);
const POLL_AC_MS = parseInt(process.env.BATTERY_POLL_AC_MS || '300000', 10);

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function acquireLock() {
  try {
    ensureDir(batteryDir);
    if (fs.existsSync(lockPath)) {
      const pid = parseInt(fs.readFileSync(lockPath, 'utf8').trim(), 10);
      try { process.kill(pid, 0); return false; } catch (_) {}
    }
    fs.writeFileSync(lockPath, process.pid.toString(), 'utf8');
    process.on('exit', () => { try { fs.unlinkSync(lockPath); } catch (_) {} });
    process.on('SIGINT', () => { try { fs.unlinkSync(lockPath); } catch (_) {} process.exit(); });
    process.on('SIGTERM', () => { try { fs.unlinkSync(lockPath); } catch (_) {} process.exit(); });
    return true;
  } catch (_) { return false; }
}

if (!acquireLock()) {
  console.error('Another battery-daemon is already running. Exiting.');
  process.exit(1);
}

const getBatteryScriptPath = path.join(batteryDir, 'get-battery.ps1');

function getBatteryData() {
  try {
    ensureDir(batteryDir);
    const out = execSync(
      `powershell -NoProfile -ExecutionPolicy Bypass -File "${getBatteryScriptPath.replace(/\\/g, '\\\\')}"`,
      { encoding: 'utf8', timeout: 5000, cwd: projectRoot }
    ).trim();
    if (!out) return null;
    return JSON.parse(out);
  } catch (_) {
    return null;
  }
}

function computeDerived(raw) {
  const percent = Math.min(100, Math.max(0, raw.percent || 0));
  const statusCode = raw.status ?? 2;
  const isOnBattery = statusCode === 1; // discharging
  const runtimeMin = raw.runtime;
  const isUnknownRuntime = !runtimeMin || runtimeMin >= UNKNOWN_RUNTIME || runtimeMin < 0;

  let dischargeRateW = null;
  if (isOnBattery && !isUnknownRuntime && runtimeMin > 0) {
    const remainingWh = DESIGN_CAPACITY_WH * (percent / 100);
    dischargeRateW = remainingWh / (runtimeMin / 60);
  }

  let healthPercent = null;
  const design = raw.designCapacity;
  const full = raw.fullChargeCapacity;
  if (design && full && design > 0) {
    healthPercent = Math.round((full / design) * 100);
  }

  return {
    percent,
    statusCode,
    statusText: statusCode === 1 ? 'battery' : statusCode === 2 ? 'ac' : 'unknown',
    isOnBattery,
    runtimeMin: isUnknownRuntime ? null : runtimeMin,
    dischargeRateW: dischargeRateW != null ? Math.round(dischargeRateW * 10) / 10 : null,
    healthPercent
  };
}

function loadLastNotify() {
  try {
    if (fs.existsSync(lastNotifyPath)) {
      return JSON.parse(fs.readFileSync(lastNotifyPath, 'utf8'));
    }
  } catch (_) {}
  return {};
}

function saveLastNotify(obj) {
  ensureDir(batteryDir);
  fs.writeFileSync(lastNotifyPath, JSON.stringify(obj, null, 2), 'utf8');
}

function speak(text) {
  try {
    const child = spawn('python', [speakReplyScript, '--stdin'], {
      cwd: projectRoot,
      shell: true,
      stdio: ['pipe', 'ignore', 'ignore']
    });
    child.stdin.write(text, 'utf8');
    child.stdin.end();
  } catch (_) {}
}

function notify(eventKey, message) {
  const last = loadLastNotify();
  const now = Date.now();
  const lastTime = last[eventKey] || 0;
  if (now - lastTime < NOTIFY_COOLDOWN_MS) return;
  last[eventKey] = now;
  saveLastNotify(last);
  speak(message);
  console.log(`[battery] notify: ${message}`);
}

function writeStatus(data) {
  ensureDir(batteryDir);
  const snapshot = {
    percent: data.percent,
    status: data.statusText,
    isOnBattery: data.isOnBattery,
    runtimeMin: data.runtimeMin,
    dischargeRateW: data.dischargeRateW,
    healthPercent: data.healthPercent,
    lastUpdate: new Date().toISOString()
  };
  fs.writeFileSync(statusPath, JSON.stringify(snapshot, null, 2), 'utf8');
}

let lastStatusText = null;

function tick() {
  const raw = getBatteryData();
  if (!raw) return;

  const data = computeDerived(raw);
  writeStatus(data);

  const wasOnBattery = lastStatusText === 'battery';
  const nowOnBattery = data.isOnBattery;
  lastStatusText = data.statusText;

  // Events
  if (wasOnBattery !== undefined && wasOnBattery !== nowOnBattery) {
    if (nowOnBattery) notify('unplugged', 'On battery. Conserving.');
    else notify('plugged', 'Shore power. Full capacity.');
  }

  if (nowOnBattery) {
    if (data.percent <= THRESHOLD_CRITICAL) notify('critical', 'Critical. Plug in soon.');
    else if (data.percent <= THRESHOLD_HUNGRY) notify('hungry', 'Getting hungry. Might need shore power soon.');
    else if (data.percent <= THRESHOLD_LOW) notify('low', `Battery low, ${data.percent} percent.`);
  }
}

console.log('[battery] Nova battery daemon — monitoring energy. Press Ctrl+C to stop.');

function scheduleNext() {
  const raw = getBatteryData();
  const data = raw ? computeDerived(raw) : null;
  const pollMs = data && data.isOnBattery ? POLL_BATTERY_MS : POLL_AC_MS;
  setTimeout(() => {
    tick();
    scheduleNext();
  }, pollMs);
}

tick();
scheduleNext();
