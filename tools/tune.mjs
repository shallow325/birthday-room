/** Render the scene with temporary overrides passed as JSON, e.g. {"sun":12}. */
import { chromium } from 'playwright-core';
const EDGE = 'C://Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const overrides = JSON.parse(process.argv[2] || '{}');
const out = process.argv[3] || 'shots/_tune.png';
const browser = await chromium.launch({ executablePath: EDGE, args: ['--use-angle=d3d11','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto('http://127.0.0.1:5173/index.html', { waitUntil: 'load' });
await page.waitForSelector('.loader.is-hidden', { timeout: 45000 });
await page.waitForTimeout(1000);
const info = await page.evaluate(async (ov) => {
  const { scene } = window.room3d;
  const report = {};
  scene.traverse((o) => {
    if (o.isDirectionalLight && o.castShadow) {
      if (ov.sun !== undefined) o.intensity = ov.sun;
      if (ov.sunPos) o.position.set(...ov.sunPos);
      report.sun = o.intensity;
    }
    if (o.isHemisphereLight && ov.hemi !== undefined) o.intensity = ov.hemi;
    if (o.isRectAreaLight && ov.sky !== undefined) o.intensity = ov.sky;
    if (o.name === 'shadowCeiling' && ov.hideCeiling) o.visible = false;
    if (o.name === 'rug' && ov.hideRug) o.visible = false;
  });
  if (ov.exposure !== undefined) window.room3d.renderer.toneMappingExposure = ov.exposure;
  if (ov.env !== undefined) window.room3d.scene.environmentIntensity = ov.env;
  if (ov.cam) {
    const c = window.room3d.camera;
    c.position.set(...ov.cam.pos);
    c.lookAt(...ov.cam.look);
    c.fov = ov.cam.fov || 40;
    c.updateProjectionMatrix();
  }
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  window.__renderOnce();
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  return report;
}, overrides);
await page.waitForTimeout(600);
await page.screenshot({ path: out });
console.log(JSON.stringify(info), '->', out);
await browser.close();
