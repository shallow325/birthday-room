/**
 * Bedding over the procedural oak bed, authored in world axes:
 * head at +x (right wall), foot at -x, mattress top at BED.mattressTop.
 *
 * Stage 7 rework (user: "被子和枕头没有质感"): the old set was one pale
 * wavy sheet + two cylinder-ish pillows. Now it is layered like a real bed
 * — fitted sheet, quilted duvet with stitch lines, folded top band, indigo
 * throw with fringe — and the pillows are pinched, dented, piped pillow
 * shapes, not rounded bars. Colours are kinari/oat linen, deliberately a
 * step deeper than the (now pure-white) wall so bedding and wall do not
 * merge into one white mass.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { LAYOUT, BED } from '../config.js';
import { makeWeaveTexture } from './materials.js';

const CX = LAYOUT.bed.x;
const CZ = LAYOUT.bed.z;
const TOP = BED.mattressTop;

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Linen canvas: warm off-white ground (multiplied by material colour),
 * per-pixel weave + slub streaks, and optional dashed stitch lines so the
 * duvet reads as quilted cloth up close instead of a smooth slab.
 */
function makeLinenTexture({ w = 1024, h = 768, stitch = 0, endStripes = false, seed = 7 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f1ebdd';
  ctx.fillRect(0, 0, w, h);
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  let s = seed * 2654435761 % 2147483647;
  const rnd = () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
  for (let y = 0; y < h; y += 1) {
    const slub = Math.sin(y * 0.31 + Math.sin(y * 0.017) * 5) > 0.9 ? -13 : 0;
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4;
      const weave = Math.sin(x * 2.4) * 5 + Math.sin(y * 2.4) * 5 + Math.sin((x + y) * 0.9) * 3;
      const n = weave + slub + (rnd() - 0.5) * 17;
      d[i] = Math.max(0, Math.min(255, d[i] + n));
      d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n * 0.97));
      d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n * 0.9));
    }
  }
  ctx.putImageData(img, 0, 0);

  if (stitch > 0) {
    ctx.strokeStyle = 'rgba(96,78,52,0.3)';
    ctx.lineWidth = 2;
    ctx.setLineDash([9, 7]);
    for (let x = stitch; x < w; x += stitch) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = stitch; y < h; y += stitch) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    ctx.setLineDash([]);
    // Soft shadow beside each stitch line = quilted puff between seams.
    ctx.strokeStyle = 'rgba(90,72,46,0.06)';
    ctx.lineWidth = 9;
    for (let x = stitch; x < w; x += stitch) {
      ctx.beginPath(); ctx.moveTo(x + 5, 0); ctx.lineTo(x + 5, h); ctx.stroke();
    }
    for (let y = stitch; y < h; y += stitch) {
      ctx.beginPath(); ctx.moveTo(0, y + 5); ctx.lineTo(w, y + 5); ctx.stroke();
    }
  }
  if (endStripes) {
    ctx.fillStyle = 'rgba(240,232,214,0.75)';
    for (const fx of [0.045, 0.085, 0.915, 0.955]) ctx.fillRect(w * fx, 0, w * 0.014, h);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function fabric({ color, map = null, weave, sheen = 0.5, sheenColor = 0xfff6e8, roughness = 0.97, vertexColors = false }) {
  return new THREE.MeshPhysicalMaterial({
    color,
    map,
    roughness,
    metalness: 0,
    sheen,
    sheenRoughness: 0.7,
    sheenColor: new THREE.Color(sheenColor),
    bumpMap: map || weave,
    bumpScale: map ? 0.55 : 0.4,
    roughnessMap: weave,
    envMapIntensity: 0.26,
    vertexColors,
    side: THREE.DoubleSide,
  });
}

/**
 * A cloth layer over the mattress: irregular fold ridges, quilt-cell puff,
 * slept-in creases, and edges that droop past the mattress with a wavy,
 * scalloped hem. Bounds are world x/z; built in world coordinates.
 */
function clothSheet({ x0, x1, z0, z1, baseY, foldAmp, quiltAmp = 0, seed, drapeFront, drapeBack, drapeFoot }) {
  const segX = 120;
  const segZ = 88;
  const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const mx0 = CX - (BED.length - 0.16) / 2;
  const mzFront = CZ + (BED.width - 0.12) / 2;
  const mzBack = CZ - (BED.width - 0.12) / 2;
  // A few fixed slept-in crease lines (point + direction), ridge or valley.
  const creases = [
    { px: 1.3, pz: -0.85, dx: 0.83, dz: 0.55, amp: 0.02 },
    { px: 1.05, pz: -1.25, dx: 0.94, dz: -0.34, amp: -0.016 },
    { px: 1.62, pz: -0.55, dx: 0.45, dz: 0.89, amp: 0.014 },
  ];
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i) + (x0 + x1) / 2;
    const z = pos.getZ(i) + (z0 + z1) / 2;
    // Lengthwise ridges with broad crests and wandering phase.
    const r1 = Math.sin(z * 11 + Math.sin(x * 2.0 + seed) * 1.9 + seed);
    let y =
      baseY +
      Math.sign(r1) * Math.abs(r1) ** 0.72 * foldAmp +
      Math.sin(z * 23 - x * 4.2 + seed * 2) * foldAmp * 0.38 +
      Math.sin(x * 6.1 + seed) * Math.cos(z * 4.6 - seed) * foldAmp * 0.62 +
      Math.sin(x * 13.7 - z * 9.3 + seed * 3) * foldAmp * 0.2;
    // Quilted cells puff between stitch lines (~0.34 m cells).
    if (quiltAmp > 0) {
      const q = Math.sin((x / 0.34) * Math.PI) * Math.sin((z / 0.34) * Math.PI);
      y += quiltAmp * q * q;
    }
    // Soft body mounds + a pulled corner: slept-in, not showroom-flat.
    y += 0.04 * Math.exp(-(((x - 1.5) / 0.58) ** 2 + ((z + 1.32) / 0.44) ** 2));
    y += 0.03 * Math.exp(-(((x - 1.12) / 0.48) ** 2 + ((z + 0.66) / 0.38) ** 2));
    y += 0.042 * Math.exp(-(((x - 0.7) / 0.28) ** 2 + ((z + 0.5) / 0.26) ** 2));
    for (const c of creases) {
      const dist = Math.abs((x - c.px) * c.dz - (z - c.pz) * c.dx);
      const along = (x - c.px) * c.dx + (z - c.pz) * c.dz;
      y += c.amp * Math.exp(-((dist / 0.045) ** 2)) * Math.exp(-((along / 0.55) ** 2));
    }
    // Drape past the mattress edges, fold-wavy so the hanging part is cloth.
    const dF = smooth(mzFront, z1, z);
    const dB = smooth(mzBack, z0, z);
    const dFoot = smooth(mx0, x0, x);
    y -= drapeFront * (0.86 + 0.24 * Math.sin(x * 2.7 + seed) + 0.08 * Math.sin(x * 9.1)) * dF ** 1.35;
    y += Math.sin(x * 19 + seed * 3) * 0.009 * dF ** 2 + Math.sin(x * 41 + seed) * 0.005 * dF ** 2;
    y -= drapeBack * (0.9 + 0.16 * Math.sin(x * 3.3 + seed)) * dB ** 1.35;
    y -= drapeFoot * (0.88 + 0.2 * Math.sin(z * 3.1 + seed)) * dFoot ** 1.35;
    const zz = z + Math.sin(x * 19 + seed * 3) * 0.026 * dF + Math.sin(x * 39 + seed * 5) * 0.009 * dF
      - Math.sin(x * 17 + seed) * 0.018 * dB;
    const xx = x - Math.sin(z * 18 + seed * 2) * 0.02 * dFoot;
    pos.setXYZ(i, xx, y, zz);
  }
  // Gentle baked valley shading (kept light now that geometry + stitch
  // texture carry the folds; the old 0.64 floor read as dirt).
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const dF = smooth(mzFront, z1, z);
    const topValley = 0.5 + 0.5 * Math.sin(z * 11 + Math.sin(x * 2.0 + seed) * 1.9 + seed);
    const frontValley = 0.5 + 0.5 * Math.sin(x * 19 + seed * 3);
    const valley = topValley * (1 - dF) + frontValley * dF;
    let shade = 0.8 + valley * 0.2;
    shade *= 0.84 + 0.16 * Math.min(1, Math.max(0, (y - 0.28) / 0.4));
    colors[i * 3] = shade;
    colors[i * 3 + 1] = shade * 0.99;
    colors[i * 3 + 2] = shade * 0.97;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/** Rounded-rectangle piping cord around a pillow's equator (XZ plane). */
function piping(w, d, radius, mat) {
  const hw = w / 2 - 0.012;
  const hd = d / 2 - 0.012;
  const r = Math.min(radius, hw, hd);
  const pts = [];
  const corners = [
    [hw - r, hd - r, 0], [-hw + r, hd - r, Math.PI / 2],
    [-hw + r, -hd + r, Math.PI], [hw - r, -hd + r, Math.PI * 1.5],
  ];
  for (const [cx, cz, a0] of corners) {
    for (let i = 0; i <= 10; i += 1) {
      const a = a0 + (i / 10) * (Math.PI / 2);
      pts.push(new THREE.Vector3(cx + Math.cos(a) * r, 0, cz + Math.sin(a) * r));
    }
  }
  const curve = new THREE.CatmullRomCurve3(pts, true);
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 140, 0.011, 8, true), mat);
  mesh.castShadow = true;
  return mesh;
}

/**
 * A real pillow shape: square-ish with pinched corners, a head dent on top,
 * edge wrinkles and a piped seam. Not a cylinder, not a bar.
 */
function makePillow({ w, h, d, seed, mat, pipeMat }) {
  const geo = new RoundedBoxGeometry(w, h, d, 14, Math.min(h, d) * 0.5);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i += 1) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const nx = x / (w / 2);
    const ny = y / (h / 2);
    const nz = z / (d / 2);
    // Corners pinch in like a pillowcase being pulled.
    const corner = Math.max(0, Math.abs(nx) ** 4 + Math.abs(nz) ** 4 - 0.55);
    y *= 1 - 0.68 * corner;
    x *= 1 - 0.05 * corner;
    z *= 1 - 0.05 * corner;
    // Head dent on the top face.
    const dent = Math.exp(-(nx * nx * 1.5 + nz * nz * 1.15));
    if (y > 0) y -= (0.065 * dent + 0.02 * Math.max(0, 1 - nx * nx) * Math.max(0, 1 - nz * nz)) * Math.max(0, ny);
    // Wrinkles gathering toward the short ends + a soft overall unevenness.
    y += Math.sin(nz * 10 + seed) * 0.011 * Math.abs(nx) ** 3 * Math.sign(y || 1);
    y += Math.sin(nx * 8 - seed) * 0.008 * Math.abs(nz) ** 3 * Math.sign(y || 1);
    y += Math.sin(nx * 4.3 + seed) * Math.cos(nz * 3.4 - seed) * 0.008 * Math.abs(ny);
    // Sides belly out a little between the seams.
    const belly = 1 + 0.035 * Math.max(0, 1 - ny * ny);
    x *= belly;
    z *= belly;
    pos.setXYZ(i, x, y, z);
    const shade = 0.9 + 0.1 * Math.min(1, Math.abs(ny)) - 0.05 * dent * Math.max(0, ny);
    colors[i * 3] = shade;
    colors[i * 3 + 1] = shade * 0.99;
    colors[i * 3 + 2] = shade * 0.97;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const group = new THREE.Group();
  const body = new THREE.Mesh(geo, mat);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);
  group.add(piping(w, d, 0.1, pipeMat));
  return group;
}

export function buildBedding() {
  const group = new THREE.Group();
  group.name = 'bedding';

  const weave = makeWeaveTexture(14, 11);
  const duvetTex = makeLinenTexture({ stitch: 170, seed: 11 });
  const sheetTex = makeLinenTexture({ stitch: 0, seed: 23 });
  const throwTex = makeLinenTexture({ stitch: 0, endStripes: true, seed: 31 });

  // Kinari/oat linen, a clear step deeper than the white wall.
  const duvetMat = fabric({ color: 0xbfa87f, map: duvetTex, weave, sheen: 0.42, vertexColors: true });
  const sheetMat = fabric({ color: 0xe2d4b4, map: sheetTex, weave, sheen: 0.5, vertexColors: true });
  const pillowMat = fabric({ color: 0xd3ba8f, map: sheetTex, weave, sheen: 0.5, vertexColors: true });
  const pipeMat = fabric({ color: 0xb39b6e, weave, sheen: 0.35 });
  const throwMat = fabric({
    color: 0x5a6b7c, // muted indigo (ai) throw
    map: throwTex,
    weave,
    sheen: 0.32,
    sheenColor: 0xf0d8c4,
    roughness: 0.98,
    vertexColors: true,
  });
  const cushionMat = fabric({
    color: 0x7d8767, // matcha cushion
    weave,
    sheen: 0.4,
    sheenColor: 0xe9edd8,
    roughness: 0.97,
    vertexColors: true,
  });

  // --- fitted sheet over the whole mattress (visible at the head) ----------
  const sheet = new THREE.Mesh(
    clothSheet({
      x0: CX - 1.04, x1: CX + 1.04, z0: CZ - 0.84, z1: CZ + 0.88,
      baseY: TOP + 0.014, foldAmp: 0.007, seed: 2.9,
      drapeFront: 0.2, drapeBack: 0.18, drapeFoot: 0.2,
    }),
    sheetMat
  );
  sheet.castShadow = true;
  sheet.receiveShadow = true;
  group.add(sheet);

  // --- quilted duvet over the foot two-thirds, deep wavy drape -------------
  const duvet = new THREE.Mesh(
    clothSheet({
      x0: CX - 1.16, x1: CX + 0.42, z0: CZ - 0.9, z1: CZ + 1.0,
      baseY: TOP + 0.075, foldAmp: 0.052, quiltAmp: 0.011, seed: 1.7,
      drapeFront: 0.36, drapeBack: 0.26, drapeFoot: 0.34,
    }),
    duvetMat
  );
  duvet.castShadow = true;
  duvet.receiveShadow = true;
  group.add(duvet);

  // --- folded top band turned back toward the pillows ----------------------
  const fold = new THREE.Mesh(
    clothSheet({
      x0: CX + 0.3, x1: CX + 0.74, z0: CZ - 0.82, z1: CZ + 0.82,
      baseY: TOP + 0.125, foldAmp: 0.012, quiltAmp: 0.008, seed: 4.2,
      drapeFront: 0.14, drapeBack: 0.14, drapeFoot: 0,
    }),
    sheetMat
  );
  fold.castShadow = true;
  fold.receiveShadow = true;
  group.add(fold);

  // --- indigo throw across the foot, fringe on the hanging front edge ------
  const throwMesh = new THREE.Mesh(
    clothSheet({
      x0: CX - 0.9, x1: CX - 0.58, z0: CZ - 0.8, z1: CZ + 1.1,
      baseY: TOP + 0.165, foldAmp: 0.036, seed: 7.9,
      drapeFront: 0.4, drapeBack: 0.2, drapeFoot: 0,
    }),
    throwMat
  );
  throwMesh.castShadow = true;
  throwMesh.receiveShadow = true;
  group.add(throwMesh);

  const fringeMat = fabric({ color: 0x93a3b0, weave, sheen: 0.25 });
  const fringeCount = 30;
  const fringe = new THREE.InstancedMesh(new THREE.BoxGeometry(0.007, 0.075, 0.007), fringeMat, fringeCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < fringeCount; i += 1) {
    const x = CX - 0.88 + (i / (fringeCount - 1)) * 0.28;
    const wob = Math.sin(i * 12.9898) * 0.5 + Math.sin(i * 4.7) * 0.5;
    const hemY = TOP + 0.165 - 0.4 * (0.86 + 0.24 * Math.sin(x * 2.7 + 7.9) + 0.08 * Math.sin(x * 9.1));
    dummy.position.set(x, hemY - 0.032, CZ + 1.09 + wob * 0.008);
    dummy.rotation.set(wob * 0.16, 0, wob * 0.12);
    dummy.updateMatrix();
    fringe.setMatrixAt(i, dummy.matrix);
  }
  fringe.instanceMatrix.needsUpdate = true;
  fringe.castShadow = true;
  group.add(fringe);

  // --- two pillows leaning on the headboard, natural size/angle difference -
  const pillowSpecs = [
    { w: 0.54, h: 0.17, d: 0.7, seed: 0.4, x: CX + 0.72, y: TOP + 0.21, z: CZ - 0.42, rz: 0.52, ry: 0.06 },
    { w: 0.5, h: 0.16, d: 0.66, seed: 2.6, x: CX + 0.62, y: TOP + 0.18, z: CZ + 0.4, rz: 0.42, ry: -0.28 },
  ];
  for (const p of pillowSpecs) {
    const pillow = makePillow({ ...p, mat: pillowMat, pipeMat });
    pillow.position.set(p.x, p.y, p.z);
    pillow.rotation.set(0, p.ry, p.rz);
    group.add(pillow);
  }

  // --- matcha cushion in front of the pillows, piped like the pillows -----
  const cushion = makePillow({ w: 0.44, h: 0.14, d: 0.44, seed: 5.1, mat: cushionMat, pipeMat: cushionMat });
  cushion.position.set(CX + 0.34, TOP + 0.17, CZ + 0.03);
  cushion.rotation.set(0.05, 0.34, 0.3);
  group.add(cushion);

  return group;
}
