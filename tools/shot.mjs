/**
 * Screenshot the scene with the system Edge/Chrome (no bundled browser needed).
 * Usage: node tools/shot.mjs [outfile] [width] [height] [waitMs]
 */
import { chromium } from 'playwright-core';
import path from 'node:path';

const out = process.argv[2] || path.resolve(import.meta.dirname, '..', 'shots', 'room.png');
const width = Number(process.argv[3] || 1600);
const height = Number(process.argv[4] || 900);
const wait = Number(process.argv[5] || 2500);

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const browser = await chromium.launch({
  executablePath: EDGE,
  args: ['--use-angle=d3d11', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));

page.on('requestfailed', (r) => logs.push(`[reqfail] ${r.url()} ${r.failure()?.errorText}`));
try {
  await page.goto('http://127.0.0.1:5173/index.html?debug', { waitUntil: 'load', timeout: 30000 });
} catch (e) {
  console.log('goto failed:', e.message.split('\n')[0]);
}

// Wait until the loader is hidden (assets resolved) or time out.
try {
  await page.waitForSelector('.loader.is-hidden', { timeout: 45000 });
} catch {
  logs.push('[warn] loader never hid');
}
await page.waitForTimeout(wait);
await page.screenshot({ path: out });
console.log(logs.join('\n') || '(no console output)');
console.log('shot ->', out);
await browser.close();
