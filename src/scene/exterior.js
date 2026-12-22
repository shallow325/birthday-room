/**
 * Window view, stage 3 rework.
 *
 * The user judged the stage-2 procedural exterior (trees / buildings /
 * ridges) as looking like a pasted texture and asked for their own photo —
 * Mt Fuji framed by cherry blossom over a lake — as the window view. So
 * the procedural landscape is gone; the photo sits on a large backdrop
 * plane behind the back wall, sized and centred so that, through the
 * window opening, Fuji's peak sits in the upper-middle of the panes, the
 * blossom branches frame the top and the lake shows along the bottom.
 * The plane is wider/taller than any ray through the opening (main and
 * window-closeup cameras), so its edges are never visible.
 *
 * Falling petals are kept (fewer, biased toward the sides) in front of
 * the photo so the view still moves without covering the mountain.
 */
import * as THREE from 'three';
import { BACK_Z } from '../config.js';
import { SCENE_MODE } from './materials.js';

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
const rnd = mulberry32(20261221);
const rr = (lo, hi) => lo + rnd() * (hi - lo);

/**
 * Photo backdrop. Plane 3.4 x 2.55 m (the photo's 4:3, undistorted) at
 * z = -3.10, centre y = 1.45: the peak (~42% down the photo) then lands
 * at y ~ 1.65, the middle of the window (sill 0.98, top 2.30), the lake
 * horizon (~76% down) at y ~ 0.79, just below the sill sightline, so a
 * band of lake shows along the bottom panes and blossom frames the top.
 */
function buildPhotoBackdrop(photoTex) {
  const group = new THREE.Group();
  if (photoTex) {
    photoTex.colorSpace = THREE.SRGBColorSpace;
    photoTex.anisotropy = 16;
    const dusk = SCENE_MODE === 'dusk';
    const mat = new THREE.MeshBasicMaterial({
      map: photoTex,
      // Day: slightly dimmed so the blue sky sits with the warm interior.
      // Dusk (D方案): pressed down and warmed; the gradient overlay below
      // adds the orange-purple sky the uniform tint cannot.
      color: dusk ? new THREE.Color(0.66, 0.52, 0.52) : new THREE.Color(0.94, 0.92, 0.88),
      toneMapped: false,
    });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.55), mat);
    plane.position.set(0.01, 1.52, -3.1);
    plane.castShadow = false; // the sun shines from behind this plane
    plane.receiveShadow = false;
    plane.name = 'windowPhoto';
    group.add(plane);
    if (dusk) {
      // Orange-purple dusk gradient + first stars, just in front of the
      // photo. Alpha is strongest in the sky, weakest on the lake band.
      const canvas = document.createElement('canvas');
      canvas.width = 64;
      canvas.height = 512;
      const ctx = canvas.getContext('2d');
      const g = ctx.createLinearGradient(0, 0, 0, 512);
      g.addColorStop(0, 'rgba(38,34,84,0.62)');
      g.addColorStop(0.34, 'rgba(112,62,110,0.42)');
      g.addColorStop(0.58, 'rgba(238,122,62,0.4)');
      g.addColorStop(0.74, 'rgba(250,166,88,0.3)');
      g.addColorStop(0.86, 'rgba(70,52,92,0.38)');
      g.addColorStop(1, 'rgba(26,30,64,0.55)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 512);
      ctx.fillStyle = 'rgba(255,246,230,0.9)';
      let seed = 424243;
      const rndS = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
      for (let i = 0; i < 90; i += 1) {
        const y = rndS() * 190;
        ctx.globalAlpha = 0.25 + rndS() * 0.75 * (1 - y / 220);
        ctx.fillRect(rndS() * 64, y, 1.4, 1.4);
      }
      ctx.globalAlpha = 1;
      const gradTex = new THREE.CanvasTexture(canvas);
      gradTex.colorSpace = THREE.SRGBColorSpace;
      const overlay = new THREE.Mesh(
        new THREE.PlaneGeometry(3.4, 2.55),
        new THREE.MeshBasicMaterial({ map: gradTex, transparent: true, depthWrite: false, toneMapped: false })
      );
      overlay.position.set(0.01, 1.52, -3.08);
      overlay.name = 'duskGradient';
      group.add(overlay);
    }
  }
  return group;
}

/** One notched cherry petal, unit length, base at origin, tip at y=1. */
function petalGeometry() {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(-0.36, 0.18, -0.4, 0.55, -0.3, 0.8);
  s.quadraticCurveTo(-0.22, 0.99, -0.07, 0.94);
  s.quadraticCurveTo(0, 0.84, 0.07, 0.94); // the sakura notch
  s.quadraticCurveTo(0.22, 0.99, 0.3, 0.8);
  s.bezierCurveTo(0.4, 0.55, 0.36, 0.18, 0, 0);
  const geo = new THREE.ShapeGeometry(s, 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const base = new THREE.Color(0xfff7f8);
  const tip = new THREE.Color(0xe6b3bf);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    // Cup the petal: belly forward, edges curl back.
    pos.setZ(i, Math.sin(Math.min(1, y) * Math.PI) * 0.16 - x * x * 0.55);
    c.copy(base).lerp(tip, Math.min(1, Math.max(0, y)));
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Falling petals between the glass and the photo. Biased toward the
 * left/right thirds so Fuji's peak stays clear; a few drift through the
 * middle at smaller scale.
 */
function buildPetals(group, count = 72) {
  const geo = petalGeometry();
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.85,
    metalness: 0,
    side: THREE.DoubleSide,
    envMapIntensity: 0.4,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.name = 'fallingPetals';
  mesh.castShadow = false;
  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();

  const spawnX = () => {
    // 75% in the side thirds, 25% anywhere.
    if (rnd() < 0.75) return (rnd() < 0.5 ? -1 : 1) * rr(0.38, 1.25);
    return rr(-0.38, 0.38);
  };

  const state = [];
  for (let i = 0; i < count; i += 1) {
    state.push({
      x: spawnX(),
      y: rr(0.15, 2.6),
      z: rr(BACK_Z - 0.95, BACK_Z - 0.25),
      fall: rr(0.1, 0.22),
      phase: rnd() * Math.PI * 2,
      sway: rr(0.6, 1.5),
      rotSpeed: rr(0.7, 2.0),
      scale: rr(0.026, 0.042),
    });
    mesh.setColorAt(i, tmpColor.setHex(0xffffff).lerp(new THREE.Color(0xf6c3d0), rnd()));
  }
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  group.add(mesh);

  function update(t, dt) {
    // Slowly veering wind: two sines so gusts never feel metronomic.
    const wind = Math.sin(t * 0.45) * 0.6 + Math.sin(t * 0.19 + 1.3) * 0.55;
    for (let i = 0; i < count; i += 1) {
      const p = state[i];
      p.y -= p.fall * dt;
      p.x += (wind * 0.11 + Math.sin(t * p.sway + p.phase) * 0.06) * dt;
      p.z += Math.cos(t * p.sway * 0.8 + p.phase) * 0.04 * dt;
      if (p.y < 0.05 || p.x > 1.6 || p.x < -1.6) {
        p.x = spawnX();
        p.y = rr(2.2, 2.65);
        p.z = rr(BACK_Z - 0.95, BACK_Z - 0.3);
      }
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(
        t * p.rotSpeed + p.phase,
        Math.sin(t * p.sway + p.phase) * 1.1,
        t * p.rotSpeed * 0.7 + p.phase * 2
      );
      dummy.scale.set(p.scale, p.scale, p.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
  update(0, 0);
  return { mesh, update, count };
}

export function buildExterior(photoTex) {
  const group = new THREE.Group();
  group.name = 'exterior';
  group.add(buildPhotoBackdrop(photoTex));
  const petals = buildPetals(group, 72);
  return {
    group,
    stats: { petals: petals.count, photoBackdrop: Boolean(photoTex) },
    update(t, dt) {
      petals.update(t, dt);
    },
  };
}
