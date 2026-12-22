/**
 * Evaluate a snippet inside the running page (which has `window.room3d`).
 * Usage: node tools/probe.mjs "<js expression>"
 */
import { chromium } from 'playwright-core';

const expr = process.argv[2];
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

const browser = await chromium.launch({
  executablePath: EDGE,
  args: ['--use-angle=d3d11', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1200, height: 700 } });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto('http://127.0.0.1:5173/index.html', { waitUntil: 'load' });
await page.waitForSelector('.loader.is-hidden', { timeout: 45000 });
await page.waitForTimeout(800);

const out = await page.evaluate(new Function(`return (async () => { ${expr} })()`));
console.log(typeof out === 'string' ? out : JSON.stringify(out, null, 2));
await browser.close();
