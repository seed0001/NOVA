#!/usr/bin/env node
/**
 * Open Nova's website in the default browser.
 * Use --live to run a dev server with live reload so you can watch Nova work in real time.
 *
 *   node open-nova-website.js        → open file directly
 *   node open-nova-website.js --live → start live-server, open browser, auto-refresh on changes
 */

const path = require('path');
const { spawn } = require('child_process');

const projectRoot = path.resolve(__dirname);
const novaWebsite = path.join(projectRoot, 'nova-website');
const indexHtml = path.join(novaWebsite, 'index.html');

const useLive = process.argv.includes('--live');

if (useLive) {
  // live-server opens the browser and auto-refreshes when Nova edits
  const child = spawn('npx', ['live-server', 'nova-website', '--port=3747', '--no-cors'], {
    cwd: projectRoot,
    shell: true,
    stdio: 'inherit'
  });
  child.on('error', (err) => {
    console.error('Error:', err.message);
    console.log('Run: npx live-server nova-website --port=3747');
  });
} else {
  // open file directly
  const fileUrl = 'file:///' + indexHtml.replace(/\\/g, '/');
  const cmd = process.platform === 'win32'
    ? `start "" "${fileUrl}"`
    : process.platform === 'darwin'
      ? `open "${fileUrl}"`
      : `xdg-open "${fileUrl}"`;
  require('child_process').exec(cmd, (err) => {
    if (err) console.error(err);
  });
}
