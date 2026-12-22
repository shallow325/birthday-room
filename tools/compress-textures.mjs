/**
 * Compress ambientCG (CC0) PBR maps into web-sized WebP.
 * Usage: node tools/compress-textures.mjs <srcDir> <prefix> <outDir> <size>
 */
import sharp from 'sharp';
import path from 'node:path';
import fs from 'node:fs/promises';

const MAPS = [
  ['_Color.jpg', 'color', 'srgb'],
  ['_NormalGL.jpg', 'normal', 'srgb'],
  ['_Roughness.jpg', 'rough', 'srgb'],
];

const [, , srcDir, prefix, outDir, sizeArg] = process.argv;
const size = Number(sizeArg || 1024);

await fs.mkdir(outDir, { recursive: true });

for (const [suffix, name, space] of MAPS) {
  const src = path.join(srcDir, `${prefix}${suffix}`);
  try {
    await fs.access(src);
  } catch {
    console.log(`  skip missing ${src}`);
    continue;
  }
  const out = path.join(outDir, `${name}.webp`);
  const info = await sharp(src)
    .resize(size, size, { fit: 'inside', kernel: 'lanczos3' })
    .webp({ quality: 82, effort: 6 })
    .toFile(out);
  console.log(`  ${name}.webp  ${info.width}x${info.height}  ${(info.size / 1024).toFixed(0)} KB`);
}
