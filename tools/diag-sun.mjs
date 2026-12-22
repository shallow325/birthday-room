/** Diagnostic: render the scene with the sun shadow on/off and diff the floor. */
import { chromium } from 'playwright-core';
import sharp from 'sharp';

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const browser = await chromium.launch({
  executablePath: EDGE,
  args: ['--use-angle=d3d11', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.goto('http://127.0.0.1:5173/index.html', { waitUntil: 'load' });
await page.waitForSelector('.loader.is-hidden', { timeout: 45000 });
await page.waitForTimeout(1200);

await page.screenshot({ path: 'shots/_diag_on.png' });

await page.evaluate(() => {
  const { scene } = window.room3d;
  scene.traverse((o) => {
    if (o.isDirectionalLight && o.castShadow) o.castShadow = false;
  });
  window.__renderOnce();
});
await page.waitForTimeout(400);
await page.screenshot({ path: 'shots/_diag_off.png' });

await page.evaluate(() => {
  const { scene } = window.room3d;
  scene.traverse((o) => {
    if (o.isDirectionalLight) o.castShadow = true;
  });
  const rug = scene.getObjectByName('rug');
  if (rug) rug.visible = false;
  window.__renderOnce();
});
await page.waitForTimeout(400);
await page.screenshot({ path: 'shots/_diag_norug.png' });

await browser.close();

// Report the diff between shadow-on and shadow-off (i.e. where the sun lands).
const a = await sharp('shots/_diag_on.png').raw().toBuffer({ resolveWithObject: true });
const b = await sharp('shots/_diag_off.png').raw().toBuffer({ resolveWithObject: true });
const { width, height, channels } = a.info;
let minX = 1e9;
let maxX = -1e9;
let minY = 1e9;
let maxY = -1e9;
let changed = 0;
for (let y = 0; y < height; y += 1) {
  for (let x = 0; x < width; x += 1) {
    const i = (y * width + x) * channels;
    const d = Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]);
    if (d > 12) {
      changed += 1;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
}
console.log('sun-affected pixels:', changed);
console.log('bbox', { minX, maxX, minY, maxY });
