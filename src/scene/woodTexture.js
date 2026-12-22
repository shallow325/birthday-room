/**
 * Procedural wood grain texture.
 *
 * The room needs painted-joinery surfaces (door leaf, skirting, window frame)
 * that are not flat colour but must not cost a texture download. This draws
 * plank grain into a canvas: a warm base, long fibrous streaks, a few knots
 * and the tonal shift of a slightly worn painted surface.
 */
import * as THREE from 'three';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * @param {object} opts
 * @param {number} opts.width       texture width in px
 * @param {number} opts.height      texture height in px
 * @param {number[]} opts.base       [r,g,b] base colour 0-255
 * @param {number} opts.contrast    grain strength 0-1
 * @param {number} opts.streakCount  number of grain lines
 * @param {number} opts.seed
 */
export function makeWoodTexture({
  width = 512,
  height = 512,
  base = [214, 196, 168],
  contrast = 0.16,
  streakCount = 190,
  seed = 7,
} = {}) {
  const rnd = mulberry32(seed);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`;
  ctx.fillRect(0, 0, width, height);

  // Long grain lines running vertically.
  for (let i = 0; i < streakCount; i += 1) {
    const x = rnd() * width;
    const w = 0.6 + rnd() * 2.6;
    const dark = rnd() < 0.5;
    const amp = contrast * (0.35 + rnd() * 0.65) * (dark ? 255 : -255);
    const drift = (rnd() - 0.5) * width * 0.16;
    ctx.strokeStyle = `rgba(${amp > 0 ? 60 : 255},${amp > 0 ? 42 : 250},${amp > 0 ? 28 : 235},${Math.abs(amp) / 255 * 0.5})`;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x, -10);
    const steps = 6;
    for (let s = 1; s <= steps; s += 1) {
      const t = s / steps;
      ctx.lineTo(x + drift * t + Math.sin(t * 7 + i) * 3, -10 + (height + 20) * t);
    }
    ctx.stroke();
  }

  // A handful of soft knots.
  const knots = 2 + Math.floor(rnd() * 3);
  for (let k = 0; k < knots; k += 1) {
    const cx = rnd() * width;
    const cy = rnd() * height;
    const r = 4 + rnd() * 9;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, 'rgba(120, 92, 62, 0.36)');
    g.addColorStop(0.6, 'rgba(140, 110, 76, 0.16)');
    g.addColorStop(1, 'rgba(140, 110, 76, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Broad tonal drift so the surface is not uniform.
  for (let i = 0; i < 22; i += 1) {
    const cx = rnd() * width;
    const cy = rnd() * height;
    const r = 60 + rnd() * 170;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    const up = rnd() < 0.5;
    g.addColorStop(0, up ? 'rgba(255,248,236,0.07)' : 'rgba(90,70,48,0.06)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

/**
 * A matching bump map derived from the same canvas: the grain lines read as
 * a shallow relief under grazing light.
 */
export function makeWoodBump(woodTexture) {
  const src = woodTexture.image;
  const canvas = document.createElement('canvas');
  canvas.width = src.width;
  canvas.height = src.height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(src, 0, 0);
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const l = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) | 0;
    d[i] = d[i + 1] = d[i + 2] = l;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 16;
  return tex;
}
