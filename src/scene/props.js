/**
 * Props that dress the room, stage 1: books in the procedural shelf, a
 * the yellow character poster over the bed head, small wall layers, and
 * restrained lived-in clutter on the
 * desk and nightstand. Lantern / desk lamp / vase remain CC0 GLBs.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { POSTER, LAYOUT, BACK_Z, HALF_W } from '../config.js';
import { groundModel, prepareMeshes } from './utils.js';
import { makeWeaveTexture, SCENE_MODE } from './materials.js';

// Stage 5: sun-faded cloth bindings, no saturated toy colours.
const SPINE_COLORS = [
  0x8a6655, 0x6d7260, 0x5a6570, 0x9a8663, 0x77626b, 0x9c7a5c, 0x5f6d63, 0x7d6a52, 0x99917d,
  0x6b5a48, 0x94766b, 0x5d6a5e, 0xa39a86, 0x7a5f52,
];

/** Deterministic RNG so the shelf composition is stable between loads. */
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

function makeSpineTexture() {
  const w = 64;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  const img = ctx.getImageData(0, 0, w, h);
  const rnd = mulberry32(1234);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4;
      const streak = Math.sin(x * 1.7 + Math.sin(y * 0.02) * 3) * 5;
      const grain = (rnd() - 0.5) * 16;
      const v = 255 + streak + grain;
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
    }
  }
  ctx.putImageData(img, 0, 0);
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  ctx.fillRect(0, h * 0.08, w, h * 0.02);
  ctx.fillRect(0, h * 0.9, w, h * 0.02);
  ctx.fillStyle = 'rgba(60,48,36,0.35)';
  ctx.fillRect(w * 0.22, h * 0.2, w * 0.56, 3);
  ctx.fillRect(w * 0.3, h * 0.26, w * 0.4, 2);
  ctx.fillStyle = 'rgba(255,250,238,0.28)';
  ctx.fillRect(0, 0, 3, h);
  ctx.fillRect(w - 3, 0, 3, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Books for the procedural shelf (1.35 wide x 0.34 deep). One shelf bay is
 * left for linen storage boxes so it does not read as a bookshop wall.
 */
function buildBooks(shelfSize, mats) {
  const group = new THREE.Group();
  group.name = 'books';
  const spineTex = makeSpineTexture();
  const rnd = mulberry32(20261219);

  const interiorW = shelfSize.x - 0.15;
  const frontZ = shelfSize.z / 2 - 0.035;
  // Top faces of the shelf boards built in furniture.js.
  const levels = [0.118, 0.478, 0.838, 1.198, 1.558];
  const maxH = 0.27;
  const boxBay = { level: 1.198, x0: 0.14, x1: 0.54 };

  const dummy = new THREE.Object3D();
  const items = [];
  for (const level of levels) {
    let cursor = -interiorW / 2 + 0.015;
    while (cursor < interiorW / 2 - 0.04) {
      if (level === boxBay.level && cursor > boxBay.x0 - 0.05 && cursor < boxBay.x1) {
        cursor = boxBay.x1 + 0.02;
        continue;
      }
      if (rnd() < 0.1) {
        cursor += 0.03 + rnd() * 0.06;
        continue;
      }
      const bw = 0.018 + rnd() * 0.026;
      const bh = maxH * (0.62 + rnd() * 0.38);
      const bd = 0.15 + rnd() * 0.045;
      if (cursor + bw > interiorW / 2) break;
      items.push({
        x: cursor + bw / 2,
        y: level,
        z: frontZ - bd / 2,
        w: bw,
        h: bh,
        d: bd,
        tilt: rnd() < 0.16 ? (rnd() - 0.5) * 0.2 : 0,
        pull: rnd() < 0.12 ? rnd() * 0.035 : 0,
        color: SPINE_COLORS[(rnd() * SPINE_COLORS.length) | 0],
      });
      cursor += bw + 0.0015;
    }
  }

  const geo = new THREE.BoxGeometry(1, 1, 1);
  const dusk = SCENE_MODE === 'dusk';
  const mat = new THREE.MeshStandardMaterial({
    map: spineTex,
    roughness: 0.86,
    metalness: 0,
    // Stage 8: spines were catching cool env/fill and glowing against the
    // dark shelf at night; pull env down in C, the andon does the lighting.
    envMapIntensity: dusk ? 0.14 : 0.32,
  });
  const instanced = new THREE.InstancedMesh(geo, mat, items.length);
  instanced.castShadow = true;
  instanced.receiveShadow = true;
  const color = new THREE.Color();
  items.forEach((b, i) => {
    dummy.position.set(b.x, b.y + b.h / 2, b.z + (b.pull || 0));
    dummy.rotation.set(0, 0, b.tilt);
    dummy.scale.set(b.w, b.h, b.d);
    dummy.updateMatrix();
    instanced.setMatrixAt(i, dummy.matrix);
    instanced.setColorAt(i, color.setHex(b.color).multiplyScalar(dusk ? 0.85 : 1));
  });
  instanced.instanceMatrix.needsUpdate = true;
  if (instanced.instanceColor) instanced.instanceColor.needsUpdate = true;
  group.add(instanced);

  // Linen storage boxes in the reserved bay.
  const boxMats = (dusk ? [0xa79a7e, 0x7e8272] : [0xbdb096, 0x969a86]).map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95, envMapIntensity: dusk ? 0.14 : 0.25 })
  );
  [0.24, 0.44].forEach((x, i) => {
    const b = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.24, 0.24, 2, 0.012), boxMats[i]);
    b.position.set(x, boxBay.level + 0.12, frontZ - 0.13);
    b.castShadow = true;
    b.receiveShadow = true;
    group.add(b);
    const lid = new THREE.Mesh(new RoundedBoxGeometry(0.19, 0.03, 0.25, 2, 0.01), mats.oakLight);
    lid.position.set(x, boxBay.level + 0.255, frontZ - 0.13);
    lid.castShadow = true;
    group.add(lid);
    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(0.07, 0.045),
      new THREE.MeshStandardMaterial({ color: dusk ? 0xd6c9ac : 0xe9dfc9, roughness: 0.9 })
    );
    label.position.set(x, boxBay.level + 0.13, frontZ - 0.008);
    group.add(label);
  });

  return group;
}

/** Neutral warm abstract print for the reserved poster slot. */
function makeArtTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 480;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#e8dcc2';
  ctx.fillRect(0, 0, 384, 480);
  ctx.fillStyle = '#c8a06b';
  ctx.beginPath();
  ctx.arc(192, 185, 82, 0, Math.PI * 2);
  ctx.fill();
  const hills = [
    ['#a9a58a', 300, 46],
    ['#82856e', 345, 58],
    ['#68725e', 398, 66],
  ];
  for (const [c, y, amp] of hills) {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(110, y - amp, 250, y + amp * 0.4, 384, y - amp * 0.5);
    ctx.lineTo(384, 480);
    ctx.lineTo(0, 480);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(90,70,48,0.5)';
  ctx.lineWidth = 3;
  for (const [x, y, s] of [[96, 110, 16], [140, 88, 12], [282, 102, 14]]) {
    ctx.beginPath();
    ctx.arc(x - s / 2, y, s / 2, Math.PI * 1.15, Math.PI * 1.85);
    ctx.arc(x + s / 2, y, s / 2, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

let frameShadowTex = null;
/** Soft rectangular drop shadow so frames sit on the wall, not in it. */
function frameShadow(w, h) {
  if (!frameShadowTex) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.filter = 'blur(16px)';
    ctx.fillStyle = 'rgba(46,32,18,0.85)';
    ctx.fillRect(34, 34, 188, 188);
    frameShadowTex = new THREE.CanvasTexture(canvas);
  }
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w + 0.1, h + 0.1),
    new THREE.MeshBasicMaterial({
      map: frameShadowTex,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    })
  );
  m.renderOrder = 1;
  return m;
}

function framedPrint(mats, { x, y, w, h, art, inset = 0.05, glow = 0 }) {
  const group = new THREE.Group();
  const z = BACK_Z + 0.02;
  const shadow = frameShadow(w, h);
  shadow.position.set(x + 0.012, y - 0.016, z + 0.001);
  group.add(shadow);
  const matBoard = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshStandardMaterial({ color: 0xf7f1e3, roughness: 0.94, metalness: 0 })
  );
  matBoard.position.set(x, y, z + 0.002);
  matBoard.receiveShadow = true;
  group.add(matBoard);
  const surface = new THREE.Mesh(
    new THREE.PlaneGeometry(w - inset * 2, h - inset * 2),
    art
      ? new THREE.MeshStandardMaterial({
          map: art,
          roughness: 0.82,
          metalness: 0,
          envMapIntensity: 0.3,
          // A touch of emissive lifts photo posters out of the dim wall
          // light so they read as prints, not grey paper (stage 4).
          emissive: 0xffffff,
          emissiveMap: art,
          emissiveIntensity: glow,
        })
      : new THREE.MeshStandardMaterial({ color: 0xf0d488, roughness: 0.92, metalness: 0, envMapIntensity: 0.25 })
  );
  surface.position.set(x, y, z + 0.004);
  surface.receiveShadow = true;
  group.add(surface);
  const fw = 0.026;
  const fd = 0.022;
  const mk = (bw, bh, bx, by) => {
    const m = new THREE.Mesh(new RoundedBoxGeometry(bw, bh, fd, 2, 0.004), mats.oakDark);
    m.position.set(bx, by, z + fd / 2);
    m.castShadow = true;
    group.add(m);
  };
  mk(w + fw * 2, fw, x, y + h / 2 + fw / 2);
  mk(w + fw * 2, fw, x, y - h / 2 - fw / 2);
  mk(fw, h + fw * 2, x - w / 2 - fw / 2, y);
  mk(fw, h + fw * 2, x + w / 2 + fw / 2, y);
  return { group, surface };
}

/** Small calendar sheet beside the desk — wall layer, not decoration spam. */
function buildCalendar(mats) {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.scale(2, 2);
  ctx.fillStyle = '#f2ead8';
  ctx.fillRect(0, 0, 192, 256);
  ctx.fillStyle = '#9a6a55';
  ctx.fillRect(0, 0, 192, 44);
  ctx.fillStyle = '#f6efe0';
  ctx.font = 'bold 24px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('12', 96, 32);
  ctx.fillStyle = 'rgba(90,72,52,0.65)';
  for (let r = 0; r < 5; r += 1) {
    for (let c = 0; c < 7; c += 1) {
      ctx.beginPath();
      ctx.arc(22 + c * 25, 76 + r * 34, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.strokeStyle = '#9a6a55';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(22 + 5 * 25, 76 + 2 * 34, 11, 0, Math.PI * 2);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sheet = new THREE.Mesh(
    new THREE.PlaneGeometry(0.27, 0.36),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.94 })
  );
  sheet.position.set(1.43, 1.88, BACK_Z + 0.012);
  sheet.rotation.z = 0.012;
  sheet.receiveShadow = true;
  const pin = new THREE.Mesh(new THREE.SphereGeometry(0.011, 12, 8), mats.brass);
  pin.position.set(1.43, 2.07, BACK_Z + 0.02);
  const g = new THREE.Group();
  g.add(sheet, pin);
  return g;
}

function smallBox(parent, w, h, d, mat, x, y, z, ry = 0) {
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(0.008, h / 2.01)), mat);
  m.position.set(x, y, z);
  m.rotation.y = ry;
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function mug(parent, x, y, z, color) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.58, envMapIntensity: 0.4 });
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.034, 0.09, 24, 1, true), mat);
  cup.position.y = 0.045;
  cup.material = mat.clone();
  cup.material.side = THREE.DoubleSide;
  cup.castShadow = true;
  g.add(cup);
  const bottom = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.008, 24), mat);
  bottom.position.y = 0.004;
  g.add(bottom);
  const tea = new THREE.Mesh(
    new THREE.CircleGeometry(0.036, 24),
    new THREE.MeshStandardMaterial({ color: 0x6b4426, roughness: 0.25 })
  );
  tea.rotation.x = -Math.PI / 2;
  tea.position.y = 0.078;
  g.add(tea);
  const handleMesh = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.006, 10, 20, Math.PI), mat);
  handleMesh.position.set(0.042, 0.048, 0);
  handleMesh.rotation.z = -Math.PI / 2;
  handleMesh.castShadow = true;
  g.add(handleMesh);
  parent.add(g);
  return g;
}



/**
 * Framed photo poster, local XY plane facing +z, origin at centre.
 * Cream mat board, photo inset, oak frame — same family as framedPrint.
 */
function framedPhoto(mats, tex, w, h) {
  const group = new THREE.Group();
  const shadow = frameShadow(w, h);
  shadow.position.set(0.012, -0.016, 0.001);
  group.add(shadow);
  const gallery = SCENE_MODE === 'dusk'; // E方案: white mat + thin black frame
  const matBoard = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    // Stage 8: gallery mat stays white on paper, but at night a literal
    // 0xfbfaf7 board + emissive photo read as a lightbox on the left wall.
    new THREE.MeshStandardMaterial({ color: gallery ? 0xe9e1d1 : 0xf3ead8, roughness: 0.94, metalness: 0 })
  );
  matBoard.position.z = 0.002;
  matBoard.receiveShadow = true;
  group.add(matBoard);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  const photo = new THREE.Mesh(
    new THREE.PlaneGeometry(w - 0.07, h - 0.07),
    new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.82,
      metalness: 0,
      envMapIntensity: 0.26,
      emissive: 0xffffff,
      emissiveMap: tex,
      emissiveIntensity: gallery ? 0.07 : 0.1,
    })
  );
  photo.position.z = 0.005;
  photo.receiveShadow = true;
  group.add(photo);
  const fw = gallery ? 0.016 : 0.03;
  const fd = gallery ? 0.018 : 0.024;
  const mk = (bw, bh, bx, by) => {
    const m = new THREE.Mesh(new RoundedBoxGeometry(bw, bh, fd, 2, 0.003), gallery ? mats.frameBlack : mats.oakDark);
    m.position.set(bx, by, fd / 2);
    m.castShadow = true;
    group.add(m);
  };
  mk(w + fw * 2, fw, 0, h / 2 + fw / 2);
  mk(w + fw * 2, fw, 0, -h / 2 - fw / 2);
  mk(fw, h + fw * 2, -w / 2 - fw / 2, 0);
  mk(fw, h + fw * 2, w / 2 + fw / 2, 0);
  return group;
}

/**
 * Stage 3: the user's five landscape photos as framed posters.
 * Side walls carry most of them (they were the emptiest); sizes stagger,
 * nothing covers the reserved character-poster slot on the back wall.
 * The small sun print, calendar and sticky notes stay — they sit in
 * different wall zones and keep the lived-in layer.
 */
function buildWallPosters(group, mats, textures) {
  if (!textures) return [];
  const list = [];
  const place = (id, tex, w, h, x, y, z, ry, normal) => {
    if (!tex) return;
    const g = framedPhoto(mats, tex, w, h);
    g.position.set(x, y, z);
    g.rotation.y = ry;
    group.add(g);
    list.push({ id, group: g, pos: [x, y, z], normal });
  };
  // Back wall, above the door: snow peak under deep blue sky.
  place('poster-peak', textures.posterPeak, 0.84, 0.54, -2.08, 2.47, BACK_Z + 0.02, 0, [0, 0, 1]);
  // Left wall: vertical lake-reflection print over the plant corner,
  // milky way above the bookshelf.
  place('poster-lake', textures.posterLake, 0.6, 0.9, -HALF_W + 0.02, 1.74, 0.98, Math.PI / 2, [1, 0, 0]);
  place('poster-milkyway', textures.posterMilkyway, 0.8, 0.54, -HALF_W + 0.02, 2.38, -0.3, Math.PI / 2, [1, 0, 0]);
  // Right wall: forest snow mountain large over the basket corner,
  // dusk peaks staggered higher toward the bed head.
  place('poster-forest', textures.posterForest, 0.96, 0.64, HALF_W - 0.02, 1.78, 0.94, -Math.PI / 2, [-1, 0, 0]);
  place('poster-dusk', textures.posterDusk, 0.74, 0.5, HALF_W - 0.02, 2.04, -0.04, -Math.PI / 2, [-1, 0, 0]);
  return list;
}

/** Striped woven texture for the foreground runner. */
function makeRunnerTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.scale(2, 2);
  ctx.fillStyle = '#d8c69c'; // tatami straw
  ctx.fillRect(0, 0, 512, 128);
  const stripes = [
    ['#4d5a68', 14], ['#8a9a72', 6], ['#7d8a68', 10], ['#d0bd94', 22],
    ['#4d5a68', 5], ['#93a07a', 12], ['#d0bd94', 22], ['#8a9a72', 6], ['#4d5a68', 14],
  ];
  let y = 4;
  for (const [c, h] of stripes) {
    ctx.fillStyle = c;
    ctx.fillRect(0, y, 512, h);
    y += h + 4;
  }
  // Weave noise.
  const img = ctx.getImageData(0, 0, 1024, 256);
  const rnd = mulberry32(4242);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (rnd() - 0.5) * 18;
    img.data[i] += n;
    img.data[i + 1] += n;
    img.data[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}


/** Linen fabric material with woven bump (stage 5 de-cartooning). */
function linenMat(color, repeat = 6) {
  const weave = makeWeaveTexture(repeat, repeat);
  return new THREE.MeshPhysicalMaterial({
    color, roughness: 0.98, metalness: 0,
    sheen: 0.4, sheenRoughness: 0.78, sheenColor: new THREE.Color(0xfff4e0),
    bumpMap: weave, bumpScale: 0.4, roughnessMap: weave, envMapIntensity: 0.22,
  });
}

/**
 * Floor cushion as a stuffed linen pouf: displaced cylinder with an
 * irregular outline, sunken top and creases — not a smooth toy disc.
 */
function makeFloorCushion(r, h, color, seed) {
  // Lathe profile: rounded stuffed pouf with a sunken top.
  const profile = [
    [0.0, -0.5], [0.55, -0.5], [0.86, -0.44], [0.99, -0.22], [1.0, 0.02],
    [0.95, 0.26], [0.8, 0.42], [0.52, 0.5], [0.2, 0.46], [0.0, 0.43],
  ].map(([pr, py]) => new THREE.Vector2(Math.max(0.001, pr * r), py * h));
  const geo = new THREE.LatheGeometry(profile, 56);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i); const y = pos.getY(i); const z = pos.getZ(i);
    const ang = Math.atan2(z, x);
    const rad = Math.hypot(x, z);
    const wob = 1 + Math.sin(ang * 3 + seed) * 0.012 + Math.sin(ang * 6 - seed * 2) * 0.007;
    let ny = y;
    if (y > h * 0.18) ny += Math.sin(ang * 8 + seed) * 0.0035 * Math.min(1, rad / r);
    pos.setXYZ(i, x * wob, ny, z * wob * 0.95);
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, linenMat(color, 8));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Woven rattan texture (basket / bench body). */
function makeWovenTexture(repeatX = 6, repeatY = 3) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#a98a64';
  ctx.fillRect(0, 0, 256, 256);
  const rnd = mulberry32(99);
  for (let y = 0; y < 256; y += 16) {
    for (let x = 0; x < 256; x += 16) {
      const over = ((x + y) / 16) % 2 === 0;
      ctx.fillStyle = over ? 'rgba(232,210,170,0.32)' : 'rgba(88,64,38,0.3)';
      ctx.fillRect(x + 1, y + 1, 14, 14);
      ctx.fillStyle = `rgba(70,50,30,${0.12 + rnd() * 0.15})`;
      if (over) ctx.fillRect(x + 1, y + 12, 14, 3); else ctx.fillRect(x + 12, y + 1, 3, 14);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

/**
 * Stage 3 foreground: layered runner, low tea table, second cushion and
 * a storage ottoman fill the front floor as a reading corner without
 * blocking the desk/bed activity zone.
 */
function buildStage3Props(group, mats) {
  const std = (color, roughness = 0.92) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, envMapIntensity: 0.28 });
  const add = (mesh, x, y, z, ry = 0) => {
    mesh.position.set(x, y, z);
    mesh.rotation.y = ry;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const bookTex = makeSpineTexture();
  const book = (w, h, d, c, x, y, z, ry) =>
    smallBox(group, w, h, d,
      new THREE.MeshStandardMaterial({ map: bookTex, color: c, roughness: 0.88 }), x, y, z, ry);

  // Layered runner over the main rug's front edge.
  const runner = add(
    new THREE.Mesh(
      new RoundedBoxGeometry(2.2, 0.014, 0.56, 2, 0.006),
      new THREE.MeshStandardMaterial({ map: makeRunnerTexture(), roughness: 0.98 })
    ),
    -0.5, 0.032, 1.52, 0.015
  );
  runner.castShadow = false;

  // Low round tea table between the cushions.
  const tableX = -0.35;
  const tableZ = 1.26;
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.035, 32), mats.oakDark), tableX, 0.355, tableZ);
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.02, 32), mats.oakDark), tableX, 0.33, tableZ);
  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    const leg = add(
      new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.016, 0.34, 12), mats.oakDark),
      tableX + Math.cos(a) * 0.24, 0.17, tableZ + Math.sin(a) * 0.24
    );
    leg.rotation.z = Math.cos(a) * 0.1;
    leg.rotation.x = -Math.sin(a) * 0.1;
  }
  book(0.22, 0.03, 0.16, 0x8a6655, tableX - 0.1, 0.39, tableZ + 0.05, 0.3);
  book(0.19, 0.026, 0.14, 0x5d6a5e, tableX - 0.09, 0.418, tableZ + 0.05, 0.12);
  mug(group, tableX + 0.17, 0.373, tableZ - 0.1, 0xc4b096); // stoneware, not toy red

  // Second floor cushion, mustard, with piping and a centre button.
  const c2x = 0.62;
  const c2z = 1.34;
  const c2 = makeFloorCushion(0.3, 0.21, 0xb7a582, 2.7); // oatmeal linen pouf
  c2.position.set(c2x, 0.125, c2z);
  c2.rotation.y = 0.5;
  group.add(c2);
  const piping = add(new THREE.Mesh(new THREE.TorusGeometry(0.272, 0.006, 8, 40), std(0x9a8a6c, 0.95)), c2x, 0.205, c2z);
  piping.rotation.x = Math.PI / 2;
  piping.scale.set(1, 0.94, 1);
  piping.castShadow = false;

  // Storage ottoman, foreground right: upholstered lid, oak base, tray+book.
  const ox = 1.48;
  const oz = 1.34;
  const rattanMat = new THREE.MeshStandardMaterial({
    map: makeWovenTexture(4, 2), roughness: 0.96, metalness: 0, envMapIntensity: 0.22,
  });
  add(new THREE.Mesh(new RoundedBoxGeometry(0.9, 0.3, 0.44, 3, 0.025), rattanMat), ox, 0.23, oz, -0.04);
  const lid = add(new THREE.Mesh(new RoundedBoxGeometry(0.94, 0.11, 0.48, 4, 0.045), linenMat(0xb3a184, 7)), ox, 0.43, oz, -0.04);
  lid.rotation.z = 0.006;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const legMesh = add(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.014, 0.1, 10), mats.oakDark),
      ox + sx * 0.4, 0.05, oz + sz * 0.17, -0.04);
    legMesh.rotation.z = sx * 0.1;
    legMesh.rotation.x = -sz * 0.1;
  }
  // Wooden tray with a book and small plant pot on the lid.
  add(new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.025, 0.3, 2, 0.008), mats.oakLight), ox - 0.16, 0.5, oz, 0.06);
  book(0.24, 0.032, 0.17, 0x6d7260, ox - 0.18, 0.53, oz, 0.18);
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.03, 0.065, 16), std(0xa07a63, 0.92)), ox + 0.28, 0.52, oz - 0.06);
  const leafMat = std(0x75856a, 0.88);
  for (let i = 0; i < 10; i += 1) {
    const a = (i / 10) * Math.PI * 2;
    const leaf = add(
      new THREE.Mesh(new THREE.SphereGeometry(0.017, 10, 8), leafMat),
      ox + 0.28 + Math.cos(a) * 0.022, 0.57 + (i % 3) * 0.007, oz - 0.06 + Math.sin(a) * 0.022
    );
    leaf.scale.set(0.55, 1.25, 0.55);
    leaf.rotation.set(Math.sin(a) * 0.7, 0, Math.cos(a) * -0.7);
  }
}

/** Stage 2 (second round): foreground layering + small lived-in details. */
function buildStage2Props(group, mats, sceneRefs) {
  const std = (color, roughness = 0.92) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, envMapIntensity: 0.28 });
  const add = (mesh, x, y, z, ry = 0) => {
    mesh.position.set(x, y, z);
    mesh.rotation.y = ry;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  // Woven runner along the bed front; the slippers stand on it.
  add(new THREE.Mesh(new RoundedBoxGeometry(1.55, 0.014, 0.44, 2, 0.006), linenMat(0xc9b78e, 8)), 1.35, 0.035, 0.1);
  for (const dz of [-0.16, 0, 0.16]) {
    add(new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.004, 0.035), std(0x5a6672, 0.98)), 1.35, 0.043, 0.1 + dz);
  }

  // Round floor cushion, left foreground.
  const cushion = makeFloorCushion(0.36, 0.23, 0x83856e, 5.3); // mist-green linen pouf
  cushion.position.set(-1.28, 0.13, 1.1);
  cushion.rotation.y = 0.7;
  group.add(cushion);
  const cushionPiping = add(
    new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.007, 8, 44), std(0x73755f, 0.95)),
    -1.28, 0.215, 1.1
  );
  cushionPiping.rotation.x = Math.PI / 2;
  cushionPiping.scale.set(1, 0.94, 1);
  cushionPiping.castShadow = false;
  // An open book left on the cushion.
  const bookTex2 = makeSpineTexture();
  smallBox(group, 0.24, 0.018, 0.17, new THREE.MeshStandardMaterial({ map: bookTex2, color: 0x82604f, roughness: 0.88 }), -0.98, 0.055, 1.5, 0.5);

  // Woven storage basket, right foreground: rolled throw + leaning books.
  const basketCanvas = document.createElement('canvas');
  basketCanvas.width = basketCanvas.height = 128;
  const bctx = basketCanvas.getContext('2d');
  bctx.fillStyle = '#a68a64';
  bctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 10) {
    bctx.fillStyle = y % 20 === 0 ? 'rgba(80,55,30,0.45)' : 'rgba(230,205,165,0.35)';
    bctx.fillRect(0, y, 128, 3);
  }
  for (let x = 0; x < 128; x += 8) {
    bctx.fillStyle = 'rgba(80,55,30,0.28)';
    bctx.fillRect(x, 0, 2, 128);
  }
  const basketTex = new THREE.CanvasTexture(basketCanvas);
  basketTex.wrapS = basketTex.wrapT = THREE.RepeatWrapping;
  basketTex.repeat.set(4, 2);
  basketTex.colorSpace = THREE.SRGBColorSpace;
  const basketMat = new THREE.MeshStandardMaterial({ map: basketTex, roughness: 0.96, side: THREE.DoubleSide });
  const basket = add(
    new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.205, 0.42, 24, 1, true), basketMat),
    2.3, 0.21, 0.95
  );
  basket.castShadow = true;
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.02, 24), basketMat), 2.3, 0.012, 0.95);
  const rim = add(new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.016, 10, 32), std(0x9a7648, 0.95)), 2.3, 0.42, 0.95);
  rim.rotation.x = Math.PI / 2;
  for (const sx of [-1, 1]) {
    const handleMesh = add(
      new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.011, 8, 20, Math.PI), std(0x8a6a42, 0.95)),
      2.3 + sx * 0.27, 0.4, 0.95
    );
    handleMesh.rotation.z = sx * Math.PI / 2;
    handleMesh.rotation.y = Math.PI / 2;
  }
  // Folded throw blankets in the basket (rolled ones read as paper tubes).
  const blanket = (w, h, d, c, x, y, z, ry, rz = 0) => {
    const m = add(new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, 0.045), std(c, 0.99)), x, y, z, ry);
    m.rotation.z = rz;
    return m;
  };
  blanket(0.36, 0.15, 0.3, 0xd6c8ac, 2.28, 0.44, 0.93, 0.25, 0.06);
  blanket(0.33, 0.14, 0.28, 0xa3a48c, 2.32, 0.56, 0.96, -0.15, -0.05);
  // One throw draped over the rim: top fold + hanging flap with fringe.
  blanket(0.3, 0.07, 0.24, 0xa97f63, 2.12, 0.5, 1.12, 0.5, 0.12);
  const flap = add(
    new THREE.Mesh(new RoundedBoxGeometry(0.26, 0.3, 0.035, 3, 0.015), std(0xa97f63, 0.99)),
    2.04, 0.33, 1.18, 0.5
  );
  flap.rotation.x = 0.1;
  for (let i = 0; i < 7; i += 1) {
    const fringe = add(
      new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.05, 6), std(0xd9c6a4, 0.99)),
      2.04 + (i - 3) * 0.034, 0.155, 1.2 - Math.abs(i - 3) * 0.004, 0.5
    );
    fringe.castShadow = false;
  }
  smallBox(group, 0.2, 0.03, 0.145, new THREE.MeshStandardMaterial({ map: bookTex2, color: 0x5d6a5e, roughness: 0.88 }), 2.38, 0.045, 1.52, -0.35);
  smallBox(group, 0.18, 0.026, 0.13, new THREE.MeshStandardMaterial({ map: bookTex2, color: 0x93835f, roughness: 0.88 }), 2.39, 0.073, 1.51, -0.18);

  // Floor book stack beside the bookshelf.
  let fy = 0;
  [[0.26, 0.04, 0x6d7260, 0.14], [0.24, 0.034, 0x8a6655, -0.1], [0.22, 0.03, 0x5a6570, 0.24]].forEach(([w, h, c, ry]) => {
    smallBox(group, w, h, 0.18, new THREE.MeshStandardMaterial({ map: bookTex2, color: c, roughness: 0.88 }), -2.0, fy + h / 2, 0.34, ry);
    fy += h;
  });

  // Desk succulent in a terracotta pot.
  const deskTop = sceneRefs.deskTop;
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.034, 0.07, 18), std(0xa07a63, 0.92)), -0.34, deskTop + 0.035, LAYOUT.desk.z - 0.18);
  const leafMat = std(0x75856a, 0.88);
  for (let i = 0; i < 14; i += 1) {
    const a = (i / 14) * Math.PI * 2;
    const leaf = add(
      new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), leafMat),
      -0.34 + Math.cos(a) * 0.026, deskTop + 0.085 + (i % 3) * 0.008, LAYOUT.desk.z - 0.18 + Math.sin(a) * 0.026
    );
    leaf.scale.set(0.55, 1.25, 0.55);
    leaf.rotation.set(Math.sin(a) * 0.7, 0, Math.cos(a) * -0.7);
  }

  // Sticky notes by the desk, small photos above the calendar.
  const noteColors = [0xe6d3a3, 0xdfc4b8, 0xc2c9b2];
  noteColors.forEach((c, i) => {
    const note = new THREE.Mesh(new THREE.PlaneGeometry(0.085, 0.085), std(c, 0.95));
    note.position.set(-1.56 + i * 0.105, 1.52 + (i % 2) * 0.05, BACK_Z + 0.012);
    note.rotation.z = (i - 1) * 0.07;
    note.receiveShadow = true;
    group.add(note);
  });
  [[1.34, 2.38, 0xd9c6a4], [1.58, 2.32, 0xb7c0ae]].forEach(([x, y, c]) => {
    const photo = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.16), std(0xf0e6d2, 0.94));
    photo.position.set(x, y, BACK_Z + 0.012);
    photo.rotation.z = (x - 1.19) * 0.35;
    group.add(photo);
    const inner = new THREE.Mesh(new THREE.PlaneGeometry(0.105, 0.125), std(c, 0.9));
    inner.position.set(x, y + 0.008, BACK_Z + 0.014);
    inner.rotation.z = photo.rotation.z;
    group.add(inner);
  });

  // Glass of water on the nightstand.
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xdfeaf0, roughness: 0.08, transparent: true, opacity: 0.32, envMapIntensity: 0.7,
  });
  const tumbler = add(
    new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.03, 0.095, 20, 1, true), glassMat),
    LAYOUT.nightstand.x - 0.2, sceneRefs.nightstandTop + 0.048, LAYOUT.nightstand.z - 0.1
  );
  tumbler.castShadow = false;
  add(
    new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.028, 0.055, 20), std(0xb9cdd2, 0.25)),
    LAYOUT.nightstand.x - 0.2, sceneRefs.nightstandTop + 0.032, LAYOUT.nightstand.z - 0.1
  ).castShadow = false;
}

/**
 * Stage 8: andon — a low Japanese paper floor lamp beside the bookshelf.
 * The C-version left side had no light source of its own: the wall read
 * cold grey-bright from fill light while the deep-wood shelf stayed dark
 * ("又暗又亮"). The andon gives that corner a real warm source answering
 * the bedside lantern, so the shelf is lit from beside it and the left
 * wall falls off smoothly instead of glowing flat. Dark wood frame, washi
 * panels, thin lattice — restrained, no cartoon proportions. The lamp
 * object exists in every version; only its glow/light strength changes
 * (see lights.js). Placed in the gap between shelf end (z=0.055) and the
 * plant (z~0.66), clear of the lake poster above the plant.
 */
function buildAndon(mats) {
  const dusk = SCENE_MODE === 'dusk';
  const g = new THREE.Group();
  g.name = 'andon';
  const W = 0.27;
  const D = 0.27;
  const bodyH = 0.68; // tall enough to read over the plant in front of it
  const legH = 0.05;
  const frame = mats.oakDark;
  const add = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };
  // Washi core: one softly emissive box behind the lattice.
  const washi = new THREE.MeshStandardMaterial({
    color: 0xf3e2c2,
    roughness: 0.92,
    metalness: 0,
    emissive: 0xffb066,
    emissiveIntensity: dusk ? 0.85 : 0.22, // stage 9: aux now, main pendant carries the room
    envMapIntensity: 0.15,
  });
  const core = add(new THREE.BoxGeometry(W - 0.035, bodyH, D - 0.035), washi, 0, legH + bodyH / 2, 0);
  core.castShadow = false;
  // Corner posts.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      add(
        new THREE.BoxGeometry(0.026, legH + bodyH, 0.026),
        frame,
        sx * (W / 2 - 0.013),
        (legH + bodyH) / 2,
        sz * (D / 2 - 0.013)
      );
    }
  }
  // Top cap + base plinth, slightly proud of the body.
  add(new THREE.BoxGeometry(W + 0.03, 0.028, D + 0.03), frame, 0, legH + bodyH + 0.014, 0);
  add(new THREE.BoxGeometry(W + 0.02, 0.024, D + 0.02), frame, 0, legH - 0.012, 0);
  // Horizontal rails top/bottom of the paper field, all four sides.
  for (const y of [legH + 0.012, legH + bodyH - 0.012]) {
    add(new THREE.BoxGeometry(W, 0.024, 0.02), frame, 0, y, D / 2 - 0.01);
    add(new THREE.BoxGeometry(W, 0.024, 0.02), frame, 0, y, -D / 2 + 0.01);
    add(new THREE.BoxGeometry(0.02, 0.024, D), frame, W / 2 - 0.01, y, 0);
    add(new THREE.BoxGeometry(0.02, 0.024, D), frame, -W / 2 + 0.01, y, 0);
  }
  // Thin lattice: two verticals + one horizontal per visible face
  // (front +z and room-facing +x; back faces get the same for orbit views).
  const lat = 0.009;
  for (const off of [-W / 6, W / 6]) {
    add(new THREE.BoxGeometry(lat, bodyH - 0.02, lat), frame, off, legH + bodyH / 2, D / 2 - 0.006);
    add(new THREE.BoxGeometry(lat, bodyH - 0.02, lat), frame, off, legH + bodyH / 2, -D / 2 + 0.006);
    add(new THREE.BoxGeometry(lat, bodyH - 0.02, lat), frame, W / 2 - 0.006, legH + bodyH / 2, off);
    add(new THREE.BoxGeometry(lat, bodyH - 0.02, lat), frame, -W / 2 + 0.006, legH + bodyH / 2, off);
  }
  const midY = legH + bodyH / 2;
  add(new THREE.BoxGeometry(W - 0.02, lat, lat), frame, 0, midY, D / 2 - 0.006);
  add(new THREE.BoxGeometry(W - 0.02, lat, lat), frame, 0, midY, -D / 2 + 0.006);
  add(new THREE.BoxGeometry(lat, lat, D - 0.02), frame, W / 2 - 0.006, midY, 0);
  add(new THREE.BoxGeometry(lat, lat, D - 0.02), frame, -W / 2 + 0.006, midY, 0);
  return g;
}

/**
 * Stage 9: main pendant — "谁家晚上不开灯啊". The C version was lit only
 * by three small pools (bedside / desk / andon) like nobody had flipped
 * the ceiling switch. This is the ceiling light: a washi paper pendant
 * (Akari-style flattened globe, thin bamboo ribs, dark caps, slim rod)
 * hanging centre-front of the room. The cutaway has no ceiling, so the
 * rod simply runs up out of frame. Shade centre y=2.44 at z=0.45 keeps
 * its lower edge projected above the window head (2.30 at the back wall)
 * and well clear of the character poster (x=2.38). The object exists in
 * every version; at dusk it glows and carries the main light (lights.js),
 * in daylight versions it hangs unlit.
 */
function buildPendant(mats) {
  const dusk = SCENE_MODE === 'dusk';
  const g = new THREE.Group();
  g.name = 'pendant';
  const R = 0.36; // shade radius (0.72 m across — a real room's main shade)
  const squash = 0.62; // flattened globe
  const shadeY = 2.44;

  const washi = new THREE.MeshStandardMaterial({
    color: 0xfff3dc,
    roughness: 0.94,
    metalness: 0,
    emissive: 0xffbe78,
    emissiveIntensity: dusk ? 1.95 : 0.05,
    envMapIntensity: 0.12,
    side: THREE.DoubleSide,
  });
  // Lathe profile of a flattened globe, pinched at both poles.
  const pts = [];
  for (let i = 0; i <= 24; i += 1) {
    const t = i / 24; // 0 bottom pole .. 1 top pole
    const a = Math.PI * t;
    const r = Math.max(0.012, R * Math.pow(Math.sin(a), 0.82));
    pts.push(new THREE.Vector2(r, shadeY - R * squash * Math.cos(a)));
  }
  const shade = new THREE.Mesh(new THREE.LatheGeometry(pts, 48), washi);
  shade.castShadow = false; // the main point light sits inside; never shadow itself
  shade.receiveShadow = false;
  g.add(shade);

  // Thin horizontal ribs following the profile (bamboo spiral, simplified).
  const ribMat = new THREE.MeshStandardMaterial({
    color: 0xd9bd93,
    roughness: 0.85,
    metalness: 0,
    emissive: 0xffbe78,
    emissiveIntensity: dusk ? 0.55 : 0.02,
    envMapIntensity: 0.1,
  });
  for (let i = 1; i < 9; i += 1) {
    const t = i / 9;
    const a = Math.PI * t;
    const r = R * Math.pow(Math.sin(a), 0.82) + 0.0015;
    const y = shadeY - R * squash * Math.cos(a);
    const rib = new THREE.Mesh(new THREE.TorusGeometry(r, 0.0022, 6, 64), ribMat);
    rib.rotation.x = Math.PI / 2;
    rib.position.y = y;
    rib.castShadow = false;
    g.add(rib);
  }

  // Dark wood caps top/bottom + slim rod up out of frame + pull cord.
  const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.045, 24), mats.oakDark);
  capTop.position.y = shadeY + R * squash + 0.012;
  g.add(capTop);
  const capBot = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.03, 0.04, 24), mats.oakDark);
  capBot.position.y = shadeY - R * squash - 0.01;
  g.add(capBot);
  const rodMat = new THREE.MeshStandardMaterial({ color: 0x2a2521, roughness: 0.55, metalness: 0.4 });
  // Stage 10: the room has a ceiling now (underside y = 2.9, room.js), so
  // the rod ends at a ceiling canopy instead of running out of frame.
  const ceilY = 2.9;
  const rod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.006, 0.006, ceilY - (shadeY + R * squash), 10),
    rodMat
  );
  rod.position.y = (ceilY + shadeY + R * squash) / 2;
  rod.castShadow = false;
  g.add(rod);
  const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.058, 0.03, 24), mats.oakDark);
  canopy.position.y = ceilY - 0.015;
  canopy.castShadow = false;
  g.add(canopy);
  // No pull cord: at this height it would dangle in front of the window
  // glass in projection. Wall switch it is.
  return g;
}

export function buildProps(models, mats, textures, sceneRefs) {
  const group = new THREE.Group();
  group.name = 'props';
  const rnd = mulberry32(777);

  // GLB props load after the room opens (src/assets.js); the holder is
  // placed now and the real model drops in when it arrives.
  const mount = (model, x, y, z, rotY = 0, onReady = null) => {
    const holder = new THREE.Group();
    holder.position.set(x, y, z);
    holder.rotation.y = rotY;
    group.add(holder);
    const place = (real) => {
      if (!real) return;
      prepareMeshes(real, { tint: new THREE.Color(0xe6ddcc) });
      groundModel(real);
      holder.add(real);
      onReady?.(real);
    };
    if (model.userData?.pendingModel) model.userData.pendingModel.then(place);
    else place(model);
    return holder;
  };

  // --- bedside lantern ---------------------------------------------------
  const lanternHolder = mount(
    models.lantern,
    LAYOUT.nightstand.x + 0.03,
    sceneRefs.nightstandTop,
    LAYOUT.nightstand.z - 0.04
  );

  // --- desk lamp -----------------------------------------------------------
  const lampX = LAYOUT.desk.x + 0.5;
  const lampZ = LAYOUT.desk.z - 0.2;
  const lampHolder = mount(models.deskLamp, lampX, sceneRefs.deskTop, lampZ, -0.5, (lamp) => {
    // The GLB's arm is a saturated orange that fights the oak palette; a warm
    // grey multiplier pulls it to muted terracotta without touching the bulb.
    lamp.traverse((child) => {
      if (!child.isMesh) return;
      const mats2 = Array.isArray(child.material) ? child.material : [child.material];
      for (const m of mats2) {
        if (m && !/light/i.test(m.name || '')) { m.map = null; m.color.setHex(0x74604e); m.roughness = 0.68; if (m.emissive) m.emissive.setHex(0x140e08); m.metalness = 0.35; m.needsUpdate = true; }
      }
    });
  });

  // --- vase ------------------------------------------------------------------
  const vaseHolder = mount(models.vase, LAYOUT.desk.x - 0.52, sceneRefs.deskTop, LAYOUT.desk.z - 0.12);

  // --- andon floor lamp by the bookshelf (stage 8) ---------------------------
  const andonHolder = buildAndon(mats);
  andonHolder.position.set(-2.38, 0, 0.3); // just in front of the shelf end, clear of the plant
  group.add(andonHolder);

  // --- main washi pendant (stage 9) ---------------------------------------
  const pendantHolder = buildPendant(mats);
  pendantHolder.position.set(0, 0, 0.45); // room centre, a step toward camera
  group.add(pendantHolder);

  // --- books + storage boxes -------------------------------------------------
  const books = buildBooks(sceneRefs.shelfSize, mats);
  sceneRefs.shelfHolder.add(books);

  // --- desk lived-in details ---------------------------------------------------
  const deskTop = sceneRefs.deskTop;
  const deskZ = LAYOUT.desk.z;
  // Book stack, left.
  const bookTex = makeSpineTexture();
  const bookColors = [0x82604f, 0x5d6a5e, 0x93835f];
  let stackY = deskTop;
  [
    { w: 0.21, h: 0.032, d: 0.15, rot: 0.07 },
    { w: 0.2, h: 0.028, d: 0.145, rot: -0.05 },
    { w: 0.19, h: 0.036, d: 0.14, rot: 0.13 },
  ].forEach((b, i) => {
    smallBox(
      group,
      b.w,
      b.h,
      b.d,
      new THREE.MeshStandardMaterial({ map: bookTex, color: bookColors[i], roughness: 0.86 }),
      0.58 + i * 0.004,
      stackY + b.h / 2,
      deskZ + 0.17,
      b.rot
    );
    stackY += b.h;
  });
  // Open notebook, centre.
  const paperMat = new THREE.MeshStandardMaterial({ color: 0xf3ead6, roughness: 0.95 });
  const coverMat = new THREE.MeshStandardMaterial({ color: 0x6d5a43, roughness: 0.88 });
  smallBox(group, 0.34, 0.008, 0.24, coverMat, 0.0, deskTop + 0.004, deskZ + 0.1, -0.08);
  for (const s of [-1, 1]) {
    const page = smallBox(group, 0.16, 0.006, 0.23, paperMat, 0.0 + s * 0.082, deskTop + 0.012, deskZ + 0.1, -0.08);
    page.rotation.z = s * -0.035;
  }
  // Pen cup with pens.
  const cup = new THREE.Mesh(
    new THREE.CylinderGeometry(0.038, 0.033, 0.1, 20, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x8a6a4a, roughness: 0.7, side: THREE.DoubleSide })
  );
  cup.position.set(0.22, deskTop + 0.05, deskZ - 0.14);
  cup.castShadow = true;
  group.add(cup);
  const penColors = [0x556270, 0x8a6655, 0x3a352e];
  penColors.forEach((c, i) => {
    const pen = new THREE.Mesh(
      new THREE.CylinderGeometry(0.004, 0.004, 0.15, 8),
      new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 })
    );
    pen.position.set(0.21 + i * 0.012, deskTop + 0.12, deskZ - 0.145 + i * 0.008);
    pen.rotation.z = 0.16 - i * 0.13;
    pen.rotation.x = (rnd() - 0.5) * 0.15;
    pen.castShadow = true;
    group.add(pen);
  });
  mug(group, 0.26, deskTop, deskZ + 0.16, 0xa8ad97);

  // --- nightstand details -------------------------------------------------------
  const nsTop = sceneRefs.nightstandTop;
  smallBox(
    group,
    0.17,
    0.03,
    0.12,
    new THREE.MeshStandardMaterial({ map: bookTex, color: 0x6d7260, roughness: 0.86 }),
    LAYOUT.nightstand.x - 0.16,
    nsTop + 0.015,
    LAYOUT.nightstand.z + 0.1,
    0.22
  );
  // Small alarm clock.
  const clock = new THREE.Group();
  clock.position.set(LAYOUT.nightstand.x + 0.19, nsTop, LAYOUT.nightstand.z + 0.1);
  clock.rotation.y = -0.25;
  const clockBody = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.028, 28), mats.oakDark);
  clockBody.rotation.x = Math.PI / 2;
  clockBody.position.y = 0.055;
  clockBody.castShadow = true;
  clock.add(clockBody);
  const face = new THREE.Mesh(
    new THREE.CircleGeometry(0.043, 28),
    new THREE.MeshStandardMaterial({ color: 0xf2ead8, roughness: 0.85 })
  );
  face.position.set(0, 0.055, 0.015);
  clock.add(face);
  const handMat = new THREE.MeshBasicMaterial({ color: 0x3a2f24 });
  const hour = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.026, 0.002), handMat);
  hour.position.set(0.006, 0.062, 0.017);
  hour.rotation.z = -0.9;
  clock.add(hour);
  const minute = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.036, 0.002), handMat);
  minute.position.set(-0.004, 0.068, 0.017);
  minute.rotation.z = 0.35;
  clock.add(minute);
  for (const s of [-1, 1]) {
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.035, 8), mats.brass);
    foot.position.set(s * 0.032, 0.014, 0);
    foot.rotation.z = s * 0.35;
    clock.add(foot);
  }
  group.add(clock);
  // A book tucked in the open shelf.
  smallBox(
    group,
    0.16,
    0.028,
    0.11,
    new THREE.MeshStandardMaterial({ map: bookTex, color: 0x8a6655, roughness: 0.86 }),
    LAYOUT.nightstand.x - 0.1,
    0.178,
    LAYOUT.nightstand.z + 0.02,
    -0.06
  );

  // --- wall layers ---------------------------------------------------------------
  const poster = framedPrint(mats, {
    x: POSTER.x,
    y: POSTER.y,
    w: POSTER.width,
    h: POSTER.height,
    art: textures?.posterNailong || null,
    inset: 0.035,
    glow: 0.2,
  });
  poster.group.name = 'poster';
  poster.surface.name = 'posterSurface';
  group.add(poster.group);

  const smallArt = framedPrint(mats, { x: -1.44, y: 1.94, w: 0.3, h: 0.4, art: makeArtTexture() });
  group.add(smallArt.group);
  group.add(buildCalendar(mats));
  const wallPosters = buildWallPosters(group, mats, textures);

  // --- slippers by the bed ---------------------------------------
  const slipperMat = linenMat(0xbfae92, 5);
  for (const [x, ry, zz] of [[1.42, 0.34, 0.08], [1.66, -0.18, 0.01]]) {
    const slipper = new THREE.Group();
    slipper.position.set(x, 0.04, zz);
    slipper.rotation.y = ry;
    const sole = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.028, 0.27, 3, 0.013), slipperMat);
    sole.position.y = 0.014;
    sole.castShadow = true;
    sole.receiveShadow = true;
    slipper.add(sole);
    const upper = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.052, 0.09, 18, 1, false, 0, Math.PI),
      slipperMat
    );
    upper.rotation.z = Math.PI / 2;
    upper.rotation.y = Math.PI / 2;
    upper.position.set(0, 0.028, -0.055);
    upper.castShadow = true;
    slipper.add(upper);
    group.add(slipper);
  }

  buildStage2Props(group, mats, sceneRefs);
  buildStage3Props(group, mats);

  return {
    group,
    lanternHolder,
    lampHolder,
    andonHolder,
    pendantHolder,
    vaseHolder,
    posterSurface: poster.surface,
    posterGroup: poster.group,
    wallPosters,
    books,
  };
}
