/**
 * Asset manifest + loader.
 * Every mesh asset is a CC0 model from Poly Haven, packed to GLB with WebP
 * textures (see tools/pack-models.mjs). Surface maps come from ambientCG (CC0).
 *
 * Loading strategy (2026-12-26, GitHub Pages on slow mobile networks):
 * every file starts downloading immediately and in parallel, progress is
 * reported in real bytes, and each download retries on failure. Only the
 * floor/wall maps (~0.6 MB) block opening the room; posters and GLB models
 * (~5.5 MB) keep loading in the background and pop into their placeholders
 * when they arrive. No asset is recompressed — quality is untouched.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// On GitHub Pages the big files are fetched from the jsDelivr mirror of
// this repo (index.html sets __roomAssetBase); locally this stays '' so
// relative paths are used. A failed CDN download falls back to the
// relative origin path per file (see fetchWithRetry).
const ASSET_BASE = typeof window !== 'undefined' && window.__roomAssetBase
  ? window.__roomAssetBase.replace(/^\.\//, '')
  : '';
const MODEL_DIR = 'assets/models';
const TEX_DIR = 'assets/textures';
const POSTER_DIR = 'assets/posters';

// Stage 1: bed / nightstand / desk / chair / bookshelf are procedural oak
// furniture (src/scene/furniture.js) for a unified style, so their GLBs are
// no longer loaded. The files stay in assets/models for rollback.
export const MODEL_FILES = {
  lantern: 'Lantern_01.glb',
  deskLamp: 'desk_lamp_arm_01.glb',
  plant: 'potted_plant_02.glb',
  vase: 'ceramic_vase_01.glb',
};

// [key, url, isColor, bytes, critical] — bytes are the real file sizes so the
// progress bar moves with actual downloaded bytes, not file count.
const TEXTURE_FILES = [
  ['floorColor', `${TEX_DIR}/floor/color.webp`, true, 83794, true],
  ['floorNormal', `${TEX_DIR}/floor/normal.webp`, false, 13832, true],
  ['floorRough', `${TEX_DIR}/floor/rough.webp`, false, 47264, true],
  ['wallColor', `${TEX_DIR}/wall/color.webp`, true, 50610, true],
  ['wallNormal', `${TEX_DIR}/wall/normal.webp`, false, 300042, true],
  ['wallRough', `${TEX_DIR}/wall/rough.webp`, false, 23252, true],
  // Stage 3 rework: user-supplied photos. The Mt Fuji cherry-blossom lake
  // photo is the window view; the other five are framed wall posters.
  ['windowPhoto', `${POSTER_DIR}/window-fuji.jpg`, true, 518033, false],
  ['posterLake', `${POSTER_DIR}/poster-lake.jpg`, true, 146317, false],
  ['posterPeak', `${POSTER_DIR}/poster-peak.jpg`, true, 64148, false],
  ['posterMilkyway', `${POSTER_DIR}/poster-milkyway.jpg`, true, 115705, false],
  ['posterForest', `${POSTER_DIR}/poster-forest.jpg`, true, 90899, false],
  ['posterDusk', `${POSTER_DIR}/poster-dusk.jpg`, true, 78004, false],
  // Stage 4: the yellow character poster for the bed-head slot.
  ['posterNailong', `${POSTER_DIR}/poster-nailong.jpg`, true, 67444, false],
];

const MODEL_BYTES = {
  lantern: 943364,
  deskLamp: 1082580,
  plant: 2077664,
  vase: 286628,
};

const TOTAL_BYTES =
  TEXTURE_FILES.reduce((sum, [, , , bytes]) => sum + bytes, 0) +
  Object.values(MODEL_BYTES).reduce((sum, bytes) => sum + bytes, 0);

/**
 * Download one file as an ArrayBuffer, streaming byte progress.
 * CDN first (2 attempts) when ASSET_BASE is set, then the relative origin
 * path (2 attempts); local dev just retries the relative path 3 times.
 */
async function fetchWithRetry(url, priority, reportBytes) {
  const plan = ASSET_BASE
    ? [ASSET_BASE + url, ASSET_BASE + url, url, url]
    : [url, url, url];
  let lastError = null;
  for (let attempt = 0; attempt < plan.length; attempt += 1) {
    try {
      const res = await fetch(plan[attempt], { priority });
      if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
      if (!res.body) {
        const buf = await res.arrayBuffer();
        reportBytes(buf.byteLength);
        return buf;
      }
      const reader = res.body.getReader();
      const chunks = [];
      let received = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        received += value.byteLength;
        reportBytes(received);
      }
      const buf = new Uint8Array(received);
      let offset = 0;
      for (const chunk of chunks) {
        buf.set(chunk, offset);
        offset += chunk.byteLength;
      }
      return buf.buffer;
    } catch (err) {
      lastError = err;
      reportBytes(0); // restart this file's byte count on the next attempt
      if (attempt < plan.length - 1) await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
    }
  }
  throw lastError;
}

/** 1x1 warm placeholder so a not-yet-loaded poster reads as blank paper. */
function placeholderTexture(isColor) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#e9dcc2';
  ctx.fillRect(0, 0, 1, 1);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 16;
  return tex;
}

function decodeImage(buffer, type) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(new Blob([buffer], { type }));
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });
}

/**
 * Starts every download at once. Resolves as soon as the critical floor/wall
 * maps are in; deferred textures/models fill their placeholders afterwards
 * (models via `group.userData.pendingModel`, a promise of the real scene).
 * @param {(loadedBytes:number,totalBytes:number)=>void} onProgress
 * @returns {Promise<{models:Record<string,THREE.Group>, textures:Record<string,THREE.Texture>}>}
 */
export function loadAssets(onProgress) {
  const gltfLoader = new GLTFLoader();
  const perFile = new Map();
  const report = (url) => (bytes) => {
    perFile.set(url, bytes);
    let loaded = 0;
    for (const n of perFile.values()) loaded += n;
    onProgress?.(Math.min(loaded, TOTAL_BYTES), TOTAL_BYTES);
  };

  const textures = {};
  const critical = [];
  for (const [key, url, isColor, , isCritical] of TEXTURE_FILES) {
    const tex = placeholderTexture(isColor);
    textures[key] = tex;
    const type = url.endsWith('.webp') ? 'image/webp' : 'image/jpeg';
    const done = fetchWithRetry(url, isCritical ? 'high' : 'low', report(url))
      .then((buf) => decodeImage(buf, type))
      .then((img) => {
        tex.image = img;
        tex.needsUpdate = true;
      })
      .catch((err) => {
        // Keep the placeholder rather than locking the visitor out.
        console.error('[assets] texture failed, keeping placeholder:', url, err);
      });
    if (isCritical) critical.push(done);
  }

  const models = {};
  for (const [key, file] of Object.entries(MODEL_FILES)) {
    const url = `${MODEL_DIR}/${file}`;
    const placeholder = new THREE.Group();
    placeholder.name = `${key}-placeholder`;
    placeholder.userData.pendingModel = fetchWithRetry(url, 'low', report(url))
      .then((buf) => gltfLoader.parseAsync(buf, `${MODEL_DIR}/`))
      .then((gltf) => gltf.scene)
      .catch((err) => {
        console.error('[assets] model failed, leaving placeholder:', url, err);
        return null;
      });
    models[key] = placeholder;
  }

  return Promise.all(critical).then(() => ({ textures, models }));
}
