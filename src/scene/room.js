/**
 * The architectural shell: floor slab, back wall with window and door openings,
 * two side walls, skirting, window joinery, door joinery and curtains.
 * The front wall is deliberately absent — this is a front-facing cutaway.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ROOM, HALF_W, HALF_D, BACK_Z, WINDOW, DOOR } from '../config.js';
import { buildExterior } from './exterior.js';

const W = ROOM.width;
const D = ROOM.depth;
const H = ROOM.height;
const T = ROOM.wallThickness;
const FT = ROOM.floorThickness;

/** Box helper that keeps geometry count low and shadows consistent. */
function box(w, h, d, material, x, y, z, parent) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function buildFloor(group, mats) {
  const geo = new THREE.BoxGeometry(W, FT, D);
  const floorMats = [mats.section, mats.section, mats.floor, mats.section, mats.section, mats.section];
  const floor = new THREE.Mesh(geo, floorMats);
  floor.position.set(0, -FT / 2, 0);
  floor.receiveShadow = true;
  floor.castShadow = false;
  group.add(floor);

  // A narrow reveal of the slab edge makes the cut read as a section, not a plane.
  const edge = new THREE.Mesh(
    new THREE.BoxGeometry(W, 0.012, D),
    new THREE.MeshStandardMaterial({ color: 0xb49b78, roughness: 0.88 })
  );
  edge.position.set(0, -FT + 0.006, 0);
  edge.castShadow = false;
  edge.receiveShadow = true;
  group.add(edge);
}

function buildBackWall(group, mats) {
  const zc = BACK_Z - T / 2;

  const seg = (x0, x1, y0, y1) => {
    const w = x1 - x0;
    const h = y1 - y0;
    if (w <= 0.001 || h <= 0.001) return;
    // Inner (+z) face gets the world-aligned plaster; other faces plain.
    const wallMats = [mats.wall, mats.wall, mats.section, mats.wall, mats.wallFor(w, h, x0, y0), mats.wall];
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, T), wallMats);
    mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, zc);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  const winL = WINDOW.x - WINDOW.width / 2;
  const winR = WINDOW.x + WINDOW.width / 2;
  const doorL = DOOR.x - DOOR.width / 2;
  const doorR = DOOR.x + DOOR.width / 2;

  seg(-HALF_W, doorL, 0, H); // left of the door
  seg(doorL, doorR, DOOR.height, H); // above the door
  seg(doorR, winL, 0, H); // between door and window
  seg(winL, winR, 0, WINDOW.sill); // under the window
  seg(winL, winR, WINDOW.top, H); // above the window
  seg(winR, HALF_W, 0, H); // right of the window
}

function buildSideWalls(group, mats) {
  // Inner face keeps the plaster; the face turned to camera is a cut section.
  const leftMats = [mats.wallFor(D, H, -HALF_D, 0), mats.wall, mats.section, mats.wall, mats.section, mats.wall];
  const rightMats = [mats.wall, mats.wallFor(D, H, -HALF_D, 0), mats.section, mats.wall, mats.section, mats.wall];

  const left = new THREE.Mesh(new THREE.BoxGeometry(T, H, D + T), leftMats);
  left.position.set(-HALF_W - T / 2, H / 2, -T / 2);
  left.castShadow = true;
  left.receiveShadow = true;
  group.add(left);

  const right = new THREE.Mesh(new THREE.BoxGeometry(T, H, D + T), rightMats);
  right.position.set(HALF_W + T / 2, H / 2, -T / 2);
  right.castShadow = true;
  right.receiveShadow = true;
  group.add(right);

  return { left, right };
}

function buildSkirting(group, mats) {
  const h = 0.105;
  const t = 0.022;
  const y = h / 2;

  // Back wall, broken around the door opening.
  const doorL = DOOR.x - DOOR.width / 2;
  const doorR = DOOR.x + DOOR.width / 2;
  box(doorL - -HALF_W, h, t, mats.trim, (-HALF_W + doorL) / 2, y, BACK_Z + t / 2, group);
  box(HALF_W - doorR, h, t, mats.trim, (doorR + HALF_W) / 2, y, BACK_Z + t / 2, group);

  // Side walls.
  const leftSkirt = box(t, h, D, mats.trim, -HALF_W + t / 2, y, 0, group);
  leftSkirt.castShadow = false;
  const rightSkirt = box(t, h, D, mats.trim, HALF_W - t / 2, y, 0, group);
  rightSkirt.castShadow = false;
}

function buildWindow(group, mats) {
  const { x, width, sill, top } = WINDOW;
  const height = top - sill;
  const zInner = BACK_Z;
  const zGlass = BACK_Z - T * 0.55;

  // Reveal lining the opening.
  const rT = 0.02;
  box(width, rT, T, mats.trim, x, top - rT / 2, zInner - T / 2, group);
  box(width, rT, T, mats.trim, x, sill + rT / 2, zInner - T / 2, group);
  box(rT, height, T, mats.trim, x - width / 2 + rT / 2, sill + height / 2, zInner - T / 2, group);
  box(rT, height, T, mats.trim, x + width / 2 - rT / 2, sill + height / 2, zInner - T / 2, group);

  // Architrave standing proud of the plaster.
  const aw = 0.075;
  const ad = 0.028;
  const zArch = zInner + ad / 2;
  box(width + aw * 2, aw, ad, mats.trim, x, top + aw / 2, zArch, group);
  box(aw, height, ad, mats.trim, x - width / 2 - aw / 2, sill + height / 2, zArch, group);
  box(aw, height, ad, mats.trim, x + width / 2 + aw / 2, sill + height / 2, zArch, group);

  // Sill board with a rounded nosing.
  const sillGeo = new RoundedBoxGeometry(width + 0.22, 0.045, 0.2, 3, 0.008);
  const sillMesh = new THREE.Mesh(sillGeo, mats.trim);
  sillMesh.position.set(x, sill - 0.0225, zInner + 0.06);
  sillMesh.castShadow = true;
  sillMesh.receiveShadow = true;
  group.add(sillMesh);

  // Glazing bars: one vertical mullion, one horizontal transom.
  const barD = 0.045;
  const barT = 0.052;
  box(barT, height, barD, mats.trim, x, sill + height / 2, zGlass, group);
  box(width, barT, barD, mats.trim, x, sill + height * 0.62, zGlass, group);

  // Outer frame of the sash.
  box(width, 0.05, barD, mats.trim, x, top - 0.025, zGlass, group);
  box(width, 0.05, barD, mats.trim, x, sill + 0.025, zGlass, group);
  box(0.05, height, barD, mats.trim, x - width / 2 + 0.025, sill + height / 2, zGlass, group);
  box(0.05, height, barD, mats.trim, x + width / 2 - 0.025, sill + height / 2, zGlass, group);

  // Stage 10: casement handle on the centre mullion — a window you can
  // actually open. Small brass lever, angled as if latched shut.
  box(0.028, 0.1, 0.018, mats.brass, x + 0.052, sill + height * 0.36, zGlass + 0.035, group);
  const winLever = new THREE.Mesh(new RoundedBoxGeometry(0.02, 0.12, 0.018, 2, 0.007), mats.brass);
  winLever.position.set(x + 0.052, sill + height * 0.36 - 0.045, zGlass + 0.055);
  winLever.rotation.z = 0.35;
  winLever.castShadow = true;
  group.add(winLever);

  // Glass.
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.05, height - 0.05), mats.glass);
  glass.position.set(x, sill + height / 2, zGlass);
  glass.castShadow = false;
  glass.receiveShadow = false;
  group.add(glass);
  return glass;
}

function buildDoor(group, mats) {
  const { x, width, height } = DOOR;
  const zInner = BACK_Z;
  const zSlab = BACK_Z - T * 0.5;

  // Jamb lining.
  const jt = 0.022;
  box(width, jt, T, mats.trim, x, height - jt / 2, zInner - T / 2, group);
  box(jt, height, T, mats.trim, x - width / 2 + jt / 2, height / 2, zInner - T / 2, group);
  box(jt, height, T, mats.trim, x + width / 2 - jt / 2, height / 2, zInner - T / 2, group);

  // Architrave.
  const aw = 0.075;
  const ad = 0.026;
  const zArch = zInner + ad / 2;
  box(width + aw * 2, aw, ad, mats.trim, x, height + aw / 2, zArch, group);
  box(aw, height + aw, ad, mats.trim, x - width / 2 - aw / 2, (height + aw) / 2, zArch, group);
  box(aw, height + aw, ad, mats.trim, x + width / 2 + aw / 2, (height + aw) / 2, zArch, group);

  // Slab.
  const slab = box(width - 0.03, height - 0.03, 0.045, mats.trimPanel, x, (height - 0.03) / 2, zSlab, group);

  // Two raised panels give the door real depth instead of a flat card.
  const panelMat = mats.trimPanel;
  const panelW = width - 0.24;
  const upperH = 0.78;
  const lowerH = 0.9;
  const upper = new THREE.Mesh(new RoundedBoxGeometry(panelW, upperH, 0.016, 2, 0.004), panelMat);
  upper.position.set(x, height * 0.63, zSlab + 0.03);
  upper.castShadow = true;
  upper.receiveShadow = true;
  group.add(upper);

  const lower = new THREE.Mesh(new RoundedBoxGeometry(panelW, lowerH, 0.016, 2, 0.004), panelMat);
  lower.position.set(x, height * 0.3, zSlab + 0.03);
  lower.castShadow = true;
  lower.receiveShadow = true;
  group.add(lower);

  // Lever handle and rose.
  const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.012, 20), mats.brass);
  rose.rotation.x = Math.PI / 2;
  rose.position.set(x + width / 2 - 0.085, 1.03, zSlab + 0.028);
  rose.castShadow = true;
  group.add(rose);

  const lever = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.022, 0.022, 2, 0.008), mats.brass);
  lever.position.set(x + width / 2 - 0.135, 1.03, zSlab + 0.042);
  lever.castShadow = true;
  group.add(lever);

  // Stage 10: hinges on the hanging side + a wood threshold strip, so the
  // door reads as a door in a frame, not a panel glued to the wall.
  for (const hy of [0.38, 1.68]) {
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.1, 12), mats.brass);
    hinge.position.set(x - width / 2 + 0.012, hy, zSlab + 0.026);
    hinge.castShadow = true;
    group.add(hinge);
  }
  const threshold = box(width, 0.014, 0.17, mats.oakDark, x, 0.007, zInner - 0.02, group);
  threshold.castShadow = false;

  return slab;
}

/** Pleated curtain panel built from a displaced plane so folds are real geometry. */
function makeCurtainPanel(width, height, mats) {
  const geo = new THREE.PlaneGeometry(width, height, 96, 14);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const u = (px + width / 2) / width;
    const v = (py + height / 2) / height; // 0 at hem, 1 at rod
    const amp = 0.115 * (0.4 + 0.6 * (1 - v));
    const fold =
      Math.sin(u * Math.PI * 2 * 3.6) * amp +
      Math.sin(u * Math.PI * 2 * 7.4 + 1.1) * amp * 0.42 +
      Math.sin(u * Math.PI * 2 * 12.9 + 2.3) * amp * 0.16;
    pos.setZ(i, fold);
    // Gather slightly toward the rod; hem hangs unevenly (linen, not card).
    pos.setX(i, px * (0.9 + 0.1 * v));
    if (v < 0.08) pos.setY(i, py + Math.sin(u * 17.0) * 0.012 * (1 - v / 0.08));
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mats.curtain);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function buildCurtains(group, mats) {
  const { x, width, top } = WINDOW;
  const rodY = top + 0.16;
  const rodZ = BACK_Z + 0.14;
  const rodLen = width + 0.72;

  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, rodLen, 16), mats.brass);
  rod.rotation.z = Math.PI / 2;
  rod.position.set(x, rodY, rodZ);
  rod.castShadow = true;
  group.add(rod);

  for (const side of [-1, 1]) {
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.032, 16, 12), mats.brass);
    finial.position.set(x + (side * rodLen) / 2, rodY, rodZ);
    finial.castShadow = true;
    group.add(finial);
  }

  // Stage 10: wall brackets — the rod used to float 14 cm off the wall
  // with nothing holding it. Wall plate + arm + ring around the rod.
  for (const side of [-1, 1]) {
    const bx = x + side * 1.08;
    box(0.032, 0.1, 0.012, mats.brass, bx, rodY, BACK_Z + 0.006, group);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, rodZ - BACK_Z, 10), mats.brass);
    arm.rotation.x = Math.PI / 2;
    arm.position.set(bx, rodY, (rodZ + BACK_Z) / 2);
    arm.castShadow = true;
    group.add(arm);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.006, 8, 20), mats.brass);
    ring.rotation.y = Math.PI / 2;
    ring.position.set(bx, rodY, rodZ);
    group.add(ring);
  }

  const panelH = rodY - 0.03;
  const panels = [];
  for (const side of [-1, 1]) {
    // Asymmetric hang: right panel pulled a touch further open (stage 5).
    const panel = makeCurtainPanel(side < 0 ? 0.68 : 0.56, panelH, mats);
    panel.position.set(x + side * (width / 2 + (side < 0 ? 0.07 : 0.15)), panelH / 2 + 0.02, rodZ - 0.02);
    panel.rotation.y = side * 0.03;
    group.add(panel);
    panels.push(panel);
  }
  return { panels, rodY, rodZ };
}

/** Vertical gradient used to fake contact occlusion where walls meet the floor. */
function makeBaseShadowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const g = ctx.createLinearGradient(0, 128, 0, 0);
  g.addColorStop(0, 'rgba(74,62,48,0.34)'); // stage 7: softer, neutral — dark brown read as dirt on white
  g.addColorStop(0.35, 'rgba(74,62,48,0.13)');
  g.addColorStop(0.7, 'rgba(74,62,48,0.03)');
  g.addColorStop(1, 'rgba(74,62,48,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildBaseShadows(group) {
  const tex = makeBaseShadowTexture();
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const h = 0.42;

  const add = (width, x, z, rotY) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, h), mat);
    mesh.position.set(x, h / 2, z);
    mesh.rotation.y = rotY;
    mesh.renderOrder = 2;
    group.add(mesh);
  };

  add(W, 0, BACK_Z + 0.006, 0); // back wall
  add(D, -HALF_W + 0.006, 0, Math.PI / 2); // left wall
  add(D, HALF_W - 0.006, 0, -Math.PI / 2); // right wall
}

/**
 * Soft elliptical ground shadow under the slab (stage 7, assistant's call):
 * the cutaway used to float in a pale beige void, which read as a dollhouse
 * toy. A warm contact shadow grounds it without adding a floor or set.
 */
function buildGroundShadow(group) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(256, 128, 30, 256, 128, 250);
  g.addColorStop(0, 'rgba(66,50,34,0.42)');
  g.addColorStop(0.55, 'rgba(66,50,34,0.26)');
  g.addColorStop(0.82, 'rgba(66,50,34,0.1)');
  g.addColorStop(1, 'rgba(66,50,34,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(W + 3.4, D + 2.6),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(0, -FT - 0.012, 0.35);
  mesh.renderOrder = -1;
  group.add(mesh);
}

/**
 * Stage 10: the ceiling — "没顶啊大哥". A slab the same thickness as the
 * walls, spanning wall to wall and cut flush with the front section plane
 * (z = HALF_D), so the cutaway reads as a sectioned real room: warm-white
 * underside, section material on the cut faces. Two shallow pale-oak beams
 * and a shadow gap where ceiling meets wall give it the restrained Japanese
 * detail without lowering the ceiling feel. The pendant rod now lands on a
 * canopy under this slab (props.js) instead of running out of frame.
 */
function buildCeiling(group, mats) {
  const slabMats = [mats.section, mats.section, mats.section, mats.ceiling, mats.section, mats.section];
  const slab = new THREE.Mesh(new THREE.BoxGeometry(W + T * 2, T, D + T), slabMats);
  // x spans over both side walls; z from behind the back wall to the front cut.
  slab.position.set(0, H + T / 2, -T / 2);
  slab.castShadow = true;
  slab.receiveShadow = true;
  group.add(slab);

  // Shallow beams under the slab, either side of the pendant (z = 0.45).
  for (const z of [-1.15, 1.05]) {
    const beam = box(W + T * 2, 0.1, 0.14, mats.oakLight, 0, H - 0.05, z, group); // ends embedded in the side walls
    beam.castShadow = true;
  }

  // Shadow gap: a slim dark reveal where ceiling meets wall (back + sides).
  const gapMat = new THREE.MeshStandardMaterial({ color: 0x77694f, roughness: 0.95 });
  const gapBack = box(W, 0.022, 0.012, gapMat, 0, H - 0.016, BACK_Z + 0.006, group);
  gapBack.castShadow = false;
  for (const side of [-1, 1]) {
    const gap = box(0.012, 0.022, D, gapMat, side * (HALF_W - 0.006), H - 0.016, 0, group);
    gap.castShadow = false;
  }
}

/**
 * Stage 10 completeness pass: the small hardware a real room has and a
 * viewer notices missing — light switches, sockets, lamp cords that
 * actually reach a socket, curtain-rod brackets, a window handle, door
 * hinges and threshold, a ceiling smoke detector. All procedural, kept
 * small and quiet. Plates face +z in local space; callers rotate.
 */
function buildElectrics(group, mats) {
  const plateMat = new THREE.MeshStandardMaterial({ color: 0xf7f2e6, roughness: 0.45, envMapIntensity: 0.35 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x3a352f, roughness: 0.7 });
  const cordMat = new THREE.MeshStandardMaterial({ color: 0x4a4238, roughness: 0.75 });

  const plate = (x, y, z, rotY) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    const p = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.12, 0.012, 2, 0.006), plateMat);
    p.castShadow = false;
    p.receiveShadow = true;
    g.add(p);
    group.add(g);
    return g;
  };

  // Double rocker switch (main light by the door, bedside switch).
  const rockerSwitch = (x, y, z, rotY) => {
    const g = plate(x, y, z, rotY);
    for (const dx of [-0.028, 0.028]) {
      const r = new THREE.Mesh(new RoundedBoxGeometry(0.044, 0.092, 0.01, 2, 0.004), plateMat);
      r.position.set(dx, 0, 0.008);
      r.rotation.x = dx < 0 ? 0.045 : -0.045; // one on, one off
      g.add(r);
    }
  };

  // Twin socket with dark slots.
  const socket = (x, y, z, rotY) => {
    const g = plate(x, y, z, rotY);
    for (const dy of [-0.028, 0.028]) {
      for (const dx of [-0.013, 0.013]) {
        const slot = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.014, 0.004), darkMat);
        slot.position.set(dx, dy, 0.007);
        g.add(slot);
      }
    }
    return g;
  };

  const cord = (points, plugAtEnd = false, plugAtStart = false) => {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.0055, 6), cordMat);
    tube.castShadow = false;
    tube.receiveShadow = true;
    group.add(tube);
    if (plugAtEnd || plugAtStart) {
      const end = plugAtStart ? points[0] : points[points.length - 1];
      const plug = new THREE.Mesh(new RoundedBoxGeometry(0.032, 0.045, 0.028, 2, 0.006), darkMat);
      plug.position.set(end[0], end[1], end[2]);
      group.add(plug);
    }
  };

  // Main-light switch beside the door (handle side), bedside switch on the
  // right wall above the nightstand.
  rockerSwitch(-1.36, 1.28, BACK_Z + 0.008, 0);
  rockerSwitch(HALF_W - 0.008, 1.02, -0.02, -Math.PI / 2);

  // Andon socket on the left wall + its cord from the lamp base.
  socket(-HALF_W + 0.008, 0.36, 0.54, Math.PI / 2);
  cord(
    [
      [-2.5, 0.09, 0.4],
      [-2.66, 0.05, 0.47],
      [-2.75, 0.16, 0.52],
      [-2.775, 0.34, 0.54],
    ],
    true
  );

  // Bedside socket + charger cable drooping onto the nightstand.
  socket(HALF_W - 0.008, 0.36, 0.68, -Math.PI / 2);
  cord(
    [
      [2.775, 0.34, 0.68],
      [2.72, 0.48, 0.57],
      [2.62, 0.62, 0.45],
      [2.55, 0.64, 0.36],
    ],
    false,
    true
  );

  // Desk-lamp cord dropping behind the desk to its (mostly hidden) socket.
  socket(0.68, 0.34, BACK_Z + 0.008, 0);
  cord([
    [0.55, 0.78, -1.7],
    [0.65, 0.62, -1.79],
    [0.68, 0.42, -1.82],
  ]);

  // Smoke detector on the ceiling, front-left, with its tiny red LED.
  const detector = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.032, 24), plateMat);
  detector.position.set(-2.3, H - 0.016, 0.18);
  detector.castShadow = false;
  group.add(detector);
  const led = new THREE.Mesh(
    new THREE.SphereGeometry(0.006, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0x330d08, emissive: 0xff2a18, emissiveIntensity: 1.6 })
  );
  led.position.set(-2.26, H - 0.034, 0.18);
  group.add(led);
}

function buildFrontWall(group, mats) {
  const zc = HALF_D + T / 2;
  // Inner (-z) face gets the world-aligned plaster; other faces plain.
  const wallMats = [mats.wall, mats.wall, mats.section, mats.wall, mats.wall, mats.wallFor(W + T * 2, H, -HALF_W - T, 0)];
  const wall = new THREE.Mesh(new THREE.BoxGeometry(W + T * 2, H, T), wallMats);
  wall.position.set(0, H / 2, zc);
  wall.castShadow = true;
  wall.receiveShadow = true;
  group.add(wall);

  // Skirting along the inner face of the front wall.
  const h = 0.105;
  const t = 0.022;
  box(W, h, t, mats.trim, 0, h / 2, HALF_D - t / 2, group);

  // Simple warm-oak decorative picture rail / trim on the front wall.
  box(1.6, 0.04, 0.025, mats.oakLight, 0, 1.85, HALF_D - 0.0125, group);
}

export function buildRoom(mats, textures = {}) {
  const group = new THREE.Group();
  group.name = 'room';

  const exterior = buildExterior(textures.windowPhoto);
  group.add(exterior.group);
  buildGroundShadow(group);
  buildFloor(group, mats);

  const backWallGroup = new THREE.Group();
  backWallGroup.name = 'backWall';
  buildBackWall(backWallGroup, mats);
  group.add(backWallGroup);

  const { left: leftWall, right: rightWall } = buildSideWalls(group, mats);

  const ceilingGroup = new THREE.Group();
  ceilingGroup.name = 'ceiling';
  buildCeiling(ceilingGroup, mats);
  group.add(ceilingGroup);

  const frontWallGroup = new THREE.Group();
  frontWallGroup.name = 'frontWall';
  buildFrontWall(frontWallGroup, mats);
  frontWallGroup.visible = false;
  group.add(frontWallGroup);

  buildSkirting(group, mats);
  buildBaseShadows(group);
  const glass = buildWindow(group, mats);
  buildDoor(group, mats);
  const curtains = buildCurtains(group, mats);
  buildElectrics(group, mats);

  const bounds = new THREE.Box3(
    new THREE.Vector3(-HALF_W, -FT, -HALF_D),
    new THREE.Vector3(HALF_W, H + T, HALF_D)
  );

  function updateVisibility(_camera, isFirstPerson = false) {
    leftWall.visible = true;
    rightWall.visible = true;
    backWallGroup.visible = true;
    ceilingGroup.visible = true;
    exterior.group.visible = true;
    frontWallGroup.visible = Boolean(isFirstPerson);
  }

  return { group, bounds, glass, curtains, exterior, updateVisibility };
}
