#!/usr/bin/env node
/** Report where the tall parts of a model sit along Z, to infer facing direction. */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { getBounds } from '@gltf-transform/functions';

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const file = process.argv[2];
const doc = await io.read(file);
const scene = doc.getRoot().listScenes()[0];
const { min, max } = getBounds(scene);
console.log('bbox', min.map((v) => v.toFixed(2)), '->', max.map((v) => v.toFixed(2)));

// Sample POSITION accessors after node transforms is complex; use accessor min/max per node instead.
for (const node of scene.listChildren()) {
  const mesh = node.getMesh();
  if (!mesh) continue;
  const b = getBounds(node);
  console.log(
    `${(node.getName() || 'node').padEnd(34)} z ${b.min[2].toFixed(2).padStart(6)}..${b.max[2].toFixed(2).padStart(6)}  y ${b.min[1].toFixed(2).padStart(5)}..${b.max[1].toFixed(2).padStart(5)}`
  );
}
