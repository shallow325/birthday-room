import { chromium } from 'playwright-core';
import sharp from 'sharp';
const EDGE = 'C://Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const browser = await chromium.launch({ executablePath: EDGE, args: ['--use-angle=d3d11','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.goto('http://127.0.0.1:5173/index.html', { waitUntil: 'load' });
await page.waitForSelector('.loader.is-hidden', { timeout: 45000 });
await page.waitForTimeout(1200);
await page.screenshot({ path: 'shots/_s_on.png' });
const info = await page.evaluate(() => {
  const { scene } = window.room3d;
  let sun = null;
  scene.traverse((o) => { if (o.isDirectionalLight && o.castShadow) sun = o; });
  sun.userData.save = sun.intensity;
  sun.intensity = 0;
  window.__renderOnce();
  return { pos: sun.position.toArray(), intensity: sun.userData.save };
});
await page.waitForTimeout(400);
await page.screenshot({ path: 'shots/_s_off.png' });
await browser.close();
console.log(JSON.stringify(info));
const a = await sharp('shots/_s_on.png').raw().toBuffer({ resolveWithObject: true });
const b = await sharp('shots/_s_off.png').raw().toBuffer({ resolveWithObject: true });
const { width, height, channels } = a.info;
const out = Buffer.alloc(width * height * 3);
let n = 0, minX=1e9,maxX=-1e9,minY=1e9,maxY=-1e9;
for (let i = 0, j = 0; i < width * height; i++, j += channels) {
  const d = (a.data[j]-b.data[j]) + (a.data[j+1]-b.data[j+1]) + (a.data[j+2]-b.data[j+2]);
  const v = Math.min(255, d * 2);
  out[i*3]=v; out[i*3+1]=v; out[i*3+2]=v;
  if (d > 10) { n++; const x=i%width, y=(i/width)|0; if(x<minX)minX=x; if(x>maxX)maxX=x; if(y<minY)minY=y; if(y>maxY)maxY=y; }
}
await sharp(out, { raw: { width, height, channels: 3 } }).png().toFile('shots/_s_diff.png');
console.log('sun-contributed px', n, 'bbox', {minX,maxX,minY,maxY});
