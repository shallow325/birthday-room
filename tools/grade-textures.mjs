#!/usr/bin/env node
/**
 * Gentle albedo lift for very dark CC0 textures.
 * Several Poly Haven woods ship with near-black diffuse maps (mean < 50/255);
 * under a warm interior they read as silhouettes. This multiplies the base
 * colour map by a per-asset gain and pulls a little saturation back so the
 * result stays believable timber instead of orange plastic.
 *
 * Only `*diff*` maps are touched — normal, roughness and metalness stay exact.
 */
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

// NOTE: this script edits the source JPEGs in place, so each asset must only
// ever be processed once. Entries are removed once applied.
const GAIN = {
  // The "worn" shelf ships heavily desaturated; it needs a saturation boost
  // and a warm push so it does not read as mauve stone under cool ambient.
  wooden_bookshelf_worn: { gain: 1.0, desat: -0.5, warm: 8 },
};

const rawRoot = path.resolve(import.meta.dirname, '..', 'assets', '_raw');

for (const [asset, cfg] of Object.entries(GAIN)) {
  const dir = path.join(rawRoot, asset, 'textures');
  if (!fs.existsSync(dir)) {
    console.log(`skip ${asset} (not downloaded)`);
    continue;
  }
  for (const file of fs.readdirSync(dir)) {
    if (!/diff/i.test(file) || !/\.(jpg|jpeg|png)$/i.test(file)) continue;
    const src = path.join(dir, file);
    const { data, info } = await sharp(src).raw().toBuffer({ resolveWithObject: true });
    const ch = info.channels;
    for (let i = 0; i < data.length; i += ch) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const k = 1 - cfg.desat;
      const warm = cfg.warm || 0;
      data[i] = Math.min(255, (l + (r - l) * k) * cfg.gain + warm);
      data[i + 1] = Math.min(255, (l + (g - l) * k) * cfg.gain);
      data[i + 2] = Math.min(255, (l + (b - l) * k) * cfg.gain - warm);
    }
    const tmp = `${src}.tmp.jpg`;
    await sharp(data, { raw: { width: info.width, height: info.height, channels: ch } })
      .jpeg({ quality: 92 })
      .toFile(tmp);
    await fs.promises.rename(tmp, src);
    const s = await sharp(src).stats();
    console.log(
      `${asset.padEnd(24)} ${file.padEnd(40)} -> ${s.channels
        .slice(0, 3)
        .map((c) => Math.round(c.mean))
        .join(',')}`
    );
  }
}
