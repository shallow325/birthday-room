#!/usr/bin/env node
/**
 * Pack Poly Haven glTF (CC0) into web-optimised GLB.
 * Textures are re-encoded to WebP and downscaled; geometry is NOT simplified
 * so silhouettes and bevels survive.
 *
 * Usage: node tools/pack-models.mjs [textureSize]
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const rawDir = path.join(root, 'assets', '_raw');
const outDir = path.join(root, 'assets', 'models');
const texSize = process.argv[2] || '1024';

// Per-asset texture budget: big hero pieces keep 1024, small props drop to 512.
const SIZE_OVERRIDE = {
  ceramic_vase_01: '512',
  Lantern_01: '512',
  throw_pillows_01: '512',
};

fs.mkdirSync(outDir, { recursive: true });

const assets = fs.readdirSync(rawDir).filter((d) => fs.statSync(path.join(rawDir, d)).isDirectory());
let total = 0;

for (const asset of assets) {
  const src = path.join(rawDir, asset, `${asset}_1k.gltf`);
  if (!fs.existsSync(src)) {
    console.log(`SKIP ${asset} (no gltf)`);
    continue;
  }
  const out = path.join(outDir, `${asset}.glb`);
  const size = SIZE_OVERRIDE[asset] || texSize;
  const args = [
    '@gltf-transform/cli',
    'optimize',
    src,
    out,
    '--texture-compress', 'webp',
    '--texture-size', size,
    // IMPORTANT: --compress quantize (and the default meshopt) corrupts
    // TEXCOORD_0: the attribute becomes normalized UNSIGNED_SHORT holding raw
    // texel counts (e.g. 60094 instead of 0.917), so every texture samples the
    // wrong place and the wood reads as blotchy stone. Keep geometry uncompressed.
    '--compress', 'false',
    '--simplify', 'false',
    '--flatten', 'false',
    '--join', 'false',
    '--instance', 'false',
    '--palette', 'false',
  ];
  try {
    execFileSync('npx', args, { cwd: root, stdio: 'pipe', shell: true });
    const kb = fs.statSync(out).size / 1024;
    total += kb;
    console.log(`${asset.padEnd(28)} ${kb.toFixed(0).padStart(6)} KB  (tex ${size})`);
  } catch (e) {
    console.log(`FAIL ${asset}: ${e.message?.split('\n')[0]}`);
  }
}

console.log(`\nTOTAL models: ${(total / 1024).toFixed(2)} MB`);
