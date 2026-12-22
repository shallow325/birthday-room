/**
 * A wool rug on the open floor.
 *
 * Deliberately low contrast: a real wool rug in a sunlit room reads as a soft
 * field of colour with a slightly darker border, not as a high-contrast print.
 * Every motif is drawn at a fraction of the field's brightness and the whole
 * thing is blurred just past a pixel so nothing has a vector edge.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RUG } from '../config.js';

// A vintage Persian rug: faded madder red ground, indigo-blue border,
// ochre and ivory motifs. Values are deliberately deep — daylight through the
// window lifts the whole rug by a stop, so anything light washes out.
// A vintage Persian rug that has lived in a sunlit bedroom for thirty years:
// madder red gone dusty, indigo softened to slate, ochre bleached to straw.
const FIELD = '#a8916b'; // stage 7: plain woven oat field — diamond lattice read as geometry print, not Japanese textile
const FIELD_DEEP = '#857152';
const BORDER = '#596672'; // indigo (ai) border
const MOTIF = '#ab9873'; // woven stripe tone
const PIN = '#e2d4b2'; // kinari ivory

function drawRug(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // --- field ---------------------------------------------------------------
  ctx.fillStyle = FIELD;
  ctx.fillRect(0, 0, w, h);

  // --- border: two tones, no bright band -----------------------------------
  const outer = Math.round(h * 0.055);
  const inner = Math.round(h * 0.028);
  ctx.fillStyle = BORDER;
  ctx.fillRect(0, 0, w, outer);
  ctx.fillRect(0, h - outer, w, outer);
  ctx.fillRect(0, 0, outer, h);
  ctx.fillRect(w - outer, 0, outer, h);

  ctx.strokeStyle = PIN;
  ctx.globalAlpha = 0.6;
  ctx.lineWidth = Math.max(1.5, h * 0.0035);
  ctx.strokeRect(outer * 0.55, outer * 0.55, w - outer * 1.1, h - outer * 1.1);
  ctx.globalAlpha = 1;

  ctx.strokeStyle = FIELD_DEEP;
  ctx.lineWidth = Math.max(2, h * 0.005);
  ctx.strokeRect(outer, outer, w - outer * 2, h - outer * 2);

  // --- stage 7: plain field with fine woven stripes, no diamond lattice ---
  // Broad, very low-contrast bands across the width (like a flatweave
  // kilim / tatami edging rhythm) plus two thin indigo pinstripes near
  // each short end. Nothing geometric enough to read as a print.
  const bandCount = 15;
  for (let i = 0; i < bandCount; i += 1) {
    if (i % 2 === 0) continue;
    ctx.globalAlpha = 0.07;
    ctx.fillStyle = MOTIF;
    const bx = outer + inner + ((w - (outer + inner) * 2) / bandCount) * i;
    ctx.fillRect(bx, outer + inner, (w - (outer + inner) * 2) / bandCount, h - (outer + inner) * 2);
  }
  ctx.globalAlpha = 1;
  // Fine weft stripes along the length.
  ctx.globalAlpha = 0.1;
  ctx.fillStyle = FIELD_DEEP;
  for (let y = outer + inner; y < h - outer - inner; y += Math.max(6, h * 0.016)) {
    ctx.fillRect(outer + inner, y, w - (outer + inner) * 2, Math.max(1.5, h * 0.004));
  }
  ctx.globalAlpha = 1;
  // Indigo pinstripes near the short ends.
  ctx.fillStyle = BORDER;
  ctx.globalAlpha = 0.75;
  for (const fx of [0.085, 0.115, 0.885, 0.915]) {
    ctx.fillRect(w * fx, outer + inner, Math.max(2, w * 0.004), h - (outer + inner) * 2);
  }
  ctx.globalAlpha = 1;

  // --- weave: horizontal weft + per-pixel fibre noise ---------------------
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let y = 0; y < h; y += 1) {
    const weft = Math.sin(y * 1.45) * 5 + Math.sin(y * 0.17) * 3;
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4;
      const n = weft + (Math.random() - 0.5) * 20;
      d[i] = Math.max(0, Math.min(255, d[i] + n));
      d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n * 0.95));
      d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n * 0.9));
    }
  }
  ctx.putImageData(img, 0, 0);

  // --- wear: edges are walked on and go darker ----------------------------
  const vign = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.24, w / 2, h / 2, w * 0.6);
  vign.addColorStop(0, 'rgba(0,0,0,0)');
  vign.addColorStop(1, 'rgba(38,22,16,0.34)');
  ctx.fillStyle = vign;
  ctx.fillRect(0, 0, w, h);

  // Sun-bleaching: the half of the rug nearer the window is a little lighter
  // and less saturated than the rest.
  {
    const bleach = ctx.createLinearGradient(0, 0, w, h);
    bleach.addColorStop(0, 'rgba(232, 220, 198, 0.2)');
    bleach.addColorStop(0.45, 'rgba(232, 220, 198, 0.06)');
    bleach.addColorStop(1, 'rgba(70, 48, 36, 0.14)');
    ctx.fillStyle = bleach;
    ctx.fillRect(0, 0, w, h);
  }

  // A printed rug has hard vector edges; a woven one does not.
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const octx = out.getContext('2d');
  octx.filter = 'blur(1.2px) saturate(0.55) contrast(0.92) brightness(1.0)';
  octx.drawImage(canvas, 0, 0);
  octx.filter = 'none';
  return out;
}

/** Fine wool pile: a separate tile so the bump does not carry the pattern. */
function drawPile(size) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = (y * size + x) * 4;
      const v = 118 + Math.sin(y * 1.5) * 16 + (Math.random() - 0.5) * 74;
      d[i] = d[i + 1] = d[i + 2] = Math.max(0, Math.min(255, v));
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

export function buildRug() {
  const group = new THREE.Group();
  group.name = 'rug';

  const colorTex = new THREE.CanvasTexture(drawRug(1280, 864));
  colorTex.colorSpace = THREE.SRGBColorSpace;
  colorTex.anisotropy = 16;

  const pileTex = new THREE.CanvasTexture(drawPile(256));
  pileTex.wrapS = THREE.RepeatWrapping;
  pileTex.wrapT = THREE.RepeatWrapping;
  pileTex.repeat.set(16, 11);
  pileTex.anisotropy = 16;

  const mat = new THREE.MeshStandardMaterial({
    map: colorTex,
    bumpMap: pileTex,
    bumpScale: 0.4,
    roughness: 0.99,
    metalness: 0,
    envMapIntensity: 0.2,
  });
  // Plain wool edge under a patterned top plane: a single rounded box
  // wrapped the pattern around the sides and read as a printed board.
  const edgeMat = new THREE.MeshStandardMaterial({
    color: 0x7d6a4e,
    bumpMap: pileTex,
    bumpScale: 0.4,
    roughness: 0.99,
    envMapIntensity: 0.18,
  });
  const base = new THREE.Mesh(
    new RoundedBoxGeometry(RUG.width, RUG.thickness, RUG.depth, 2, 0.008),
    edgeMat
  );
  base.position.set(RUG.x, RUG.thickness / 2 + 0.002, RUG.z);
  base.receiveShadow = true;
  group.add(base);

  const top = new THREE.Mesh(new THREE.PlaneGeometry(RUG.width - 0.015, RUG.depth - 0.015), mat);
  top.rotation.x = -Math.PI / 2;
  top.position.set(RUG.x, RUG.thickness + 0.0035, RUG.z);
  top.receiveShadow = true;
  // Short fringe on the two short ends.
  const fringeMat = new THREE.MeshStandardMaterial({ color: 0xbfb096, roughness: 0.98 });
  group.add(top);
  const fringe = new THREE.InstancedMesh(new THREE.BoxGeometry(0.055, 0.006, 0.012), fringeMat, 52);
  const dummy = new THREE.Object3D();
  let fi = 0;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 26; i += 1) {
      const wob = Math.sin(i * 12.9898 + side * 3.7) * 0.5 + Math.sin(i * 4.3) * 0.5;
      dummy.position.set(
        RUG.x + side * (RUG.width / 2 + 0.024 + Math.abs(wob) * 0.012),
        0.008,
        RUG.z - RUG.depth / 2 + 0.06 + i * ((RUG.depth - 0.12) / 25) + wob * 0.008
      );
      dummy.rotation.set(0, wob * 0.22, 0);
      dummy.scale.set(0.8 + Math.abs(wob) * 0.5, 1, 1);
      dummy.updateMatrix();
      fringe.setMatrixAt(fi, dummy.matrix);
      fi += 1;
    }
  }
  fringe.instanceMatrix.needsUpdate = true;
  fringe.receiveShadow = true;
  group.add(fringe);

  return group;
}
