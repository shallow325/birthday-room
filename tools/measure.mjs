#!/usr/bin/env node
/** Print real-world bounding boxes (quantization-aware) for every GLB. */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { getBounds } from '@gltf-transform/functions';
import fs from 'node:fs';
import path from 'node:path';

const dir = path.resolve(import.meta.dirname, '..', 'assets', 'models');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.glb')).sort()) {
  const doc = await io.read(path.join(dir, file));
  const scene = doc.getRoot().listScenes()[0];
  const { min, max } = getBounds(scene);
  const d = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
  console.log(
    `${file.replace('.glb', '').padEnd(26)} ` +
      `W ${d[0].toFixed(2).padStart(5)} H ${d[1].toFixed(2).padStart(5)} D ${d[2].toFixed(2).padStart(5)}   ` +
      `y ${min[1].toFixed(2).padStart(6)}..${max[1].toFixed(2).padStart(5)}   ` +
      `x ${min[0].toFixed(2).padStart(6)}..${max[0].toFixed(2).padStart(5)}`
  );
}
