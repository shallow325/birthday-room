/**
 * Furniture, stage 1.
 *
 * The five large pieces used to be unrelated GLB models (gothic carved bed,
 * white classical nightstand, plain table as desk, upholstered dining chair,
 * 0.58 m-deep worn bookshelf whose side panel filled the left of frame).
 * They are now procedural natural-oak furniture with real structure —
 * posts, rails, slats, drawer boxes, handles, shelf boards — sharing one
 * material family (see materials.js) so the room reads as one set.
 * Only the plant remains a GLB here; lantern / desk lamp / vase live in props.
 *
 * Local frames: bed length along +x (head at +x), desk/nightstand front
 * facing +z, chair back at +z, bookshelf width along x / front facing +z
 * (the holder turns it against the left wall).
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { LAYOUT, BED, DESK, NIGHTSTAND, SHELF } from '../config.js';
import { groundModel, prepareMeshes, addContactShadow } from './utils.js';
import { makeWeaveTexture } from './materials.js';

function box(parent, w, h, d, mat, x, y, z, { round = 0, ry = 0, rz = 0, rx = 0 } = {}) {
  const geo =
    round > 0
      ? new RoundedBoxGeometry(w, h, d, 3, Math.min(round, Math.min(w, h, d) / 2.01))
      : new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/** Tapered square leg. */
function leg(parent, h, top, bottom, mat, x, z) {
  const geo = new THREE.CylinderGeometry(top * 0.72, bottom * 0.72, h, 4);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.y = Math.PI / 4;
  mesh.position.set(x, h / 2, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/** Bar handle: two standoffs and a horizontal grip. */
function handle(parent, mats, x, y, z, width = 0.13) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.028, 10), mats.brass);
    post.rotation.x = Math.PI / 2;
    post.position.set((s * width) / 2, 0, 0.014);
    post.castShadow = true;
    g.add(post);
  }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, width + 0.02, 12), mats.brass);
  bar.rotation.z = Math.PI / 2;
  bar.position.z = 0.03;
  bar.castShadow = true;
  g.add(bar);
  parent.add(g);
  return g;
}

/* ------------------------------------------------------------------ bed */
function buildBed(mats) {
  const g = new THREE.Group();
  g.name = 'bed';
  const L = BED.length;
  const W = BED.width;
  const hx = L / 2 - 0.05; // head post centre
  const fx = -L / 2 + 0.05; // foot post centre
  const pz = W / 2 - 0.05;

  // Stage 6: Japanese low platform bed, but generously sized. The wide
  // platform deck and the thick mattress carry the visual weight; the
  // headboard is a shoji-like lattice of fine verticals between two rails.
  // Headboard posts + rails.
  for (const s of [-1, 1]) {
    box(g, 0.1, BED.headH, 0.1, mats.oak, hx, BED.headH / 2, s * pz, { round: 0.012 });
    box(g, 0.12, 0.035, 0.12, mats.oakDark, hx, BED.headH + 0.017, s * pz, { round: 0.01 });
  }
  box(g, 0.06, 0.12, W - 0.02, mats.oakH, hx, BED.headH - 0.08, 0, { round: 0.014 });
  box(g, 0.045, 0.07, W - 0.14, mats.oakH, hx, 0.86, 0, { round: 0.01 });
  box(g, 0.04, 0.34, W - 0.16, mats.oak, hx, 0.46, 0, { round: 0.008 }); // solid lower panel
  // Fine lattice verticals between the mid rail and the top rail.
  const slats = 13;
  for (let i = 0; i < slats; i += 1) {
    const z = -W / 2 + 0.16 + i * ((W - 0.32) / (slats - 1));
    box(g, 0.028, BED.headH - 0.86 - 0.1, 0.04, mats.oak, hx, (BED.headH - 0.14 + 0.86) / 2, z, { round: 0.006 });
  }

  // Footboard: lower lattice, same language.
  for (const s of [-1, 1]) {
    box(g, 0.09, BED.footH, 0.09, mats.oak, fx, BED.footH / 2, s * pz, { round: 0.012 });
    box(g, 0.11, 0.032, 0.11, mats.oakDark, fx, BED.footH + 0.016, s * pz, { round: 0.01 });
  }
  box(g, 0.055, 0.11, W - 0.02, mats.oakH, fx, BED.footH - 0.075, 0, { round: 0.014 });
  box(g, 0.04, 0.06, W - 0.16, mats.oakH, fx, 0.34, 0, { round: 0.01 });
  for (let i = 0; i < slats; i += 1) {
    const z = -W / 2 + 0.16 + i * ((W - 0.32) / (slats - 1));
    box(g, 0.026, 0.3, 0.038, mats.oak, fx, 0.53, z, { round: 0.006 });
  }

  // Wide platform deck: the slab the mattress sits on, edges proud of the
  // mattress so the bed reads as a real piece of furniture, not a cot.
  box(g, L - 0.04, 0.07, W - 0.02, mats.oakH, 0, 0.325, 0, { round: 0.01 });
  // Recessed plinth under the deck (shadow gap, Japanese platform style).
  box(g, L - 0.3, 0.24, W - 0.34, mats.oakDark, 0, 0.15, 0, { round: 0.008 });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      leg(g, 0.09, 0.07, 0.055, mats.oakDark, sx * (L / 2 - 0.22), sz * (W / 2 - 0.24));
    }
  }

  // Mattress: thicker (top at BED.mattressTop), piped edge, ticking weave.
  const weave = makeWeaveTexture(9, 7);
  const mattressMat = new THREE.MeshPhysicalMaterial({
    color: 0xe0d3b4,
    roughness: 0.96,
    sheen: 0.4,
    sheenRoughness: 0.75,
    sheenColor: new THREE.Color(0xfff6e8),
    bumpMap: weave,
    bumpScale: 0.3,
    roughnessMap: weave,
    envMapIntensity: 0.28,
  });
  const mattress = box(g, L - 0.14, 0.3, W - 0.1, mattressMat, 0, BED.mattressTop - 0.15, 0, { round: 0.05 });
  mattress.name = 'mattress';
  // Piping cord around the top edge.
  const pipeMat = new THREE.MeshStandardMaterial({ color: 0xc2b08c, roughness: 0.9 });
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, L - 0.18, 8), pipeMat);
    p.rotation.z = Math.PI / 2;
    p.position.set(0, BED.mattressTop - 0.015, s * (W / 2 - 0.075));
    p.castShadow = true;
    g.add(p);
  }
  return g;
}

/* ----------------------------------------------------------------- desk */
function buildDesk(mats) {
  const g = new THREE.Group();
  g.name = 'desk';
  const { width: W, depth: D, height: H } = DESK;

  // Top with a slightly proud rounded edge, apron beneath.
  box(g, W, 0.04, D, mats.oakH, 0, H - 0.02, 0, { round: 0.01 });
  box(g, W - 0.16, 0.09, 0.03, mats.oakH, 0, H - 0.085, D / 2 - 0.07);
  box(g, W - 0.16, 0.09, 0.03, mats.oakH, 0, H - 0.085, -D / 2 + 0.07);

  // Left legs + stretcher; right drawer pedestal.
  for (const s of [-1, 1]) leg(g, H - 0.04, 0.055, 0.04, mats.oak, -W / 2 + 0.07, s * (D / 2 - 0.07));
  box(g, 0.035, 0.05, D - 0.18, mats.oakH, -W / 2 + 0.07, 0.16, 0);

  const pedW = 0.42;
  const pedX = W / 2 - pedW / 2 - 0.04;
  // Pedestal carcass: sides, bottom, plinth.
  for (const s of [-1, 1]) {
    box(g, 0.028, H - 0.16, D - 0.1, mats.oak, pedX + s * (pedW / 2 - 0.014), (H - 0.16) / 2 + 0.06, 0);
  }
  box(g, pedW, 0.028, D - 0.1, mats.oakInner, pedX, 0.075, 0);
  box(g, pedW - 0.04, 0.06, D - 0.14, mats.oakDark, pedX, 0.03, 0);
  box(g, pedW, H - 0.16, 0.02, mats.oakInner, pedX, (H - 0.16) / 2 + 0.06, -D / 2 + 0.06);
  // Two drawer fronts with shadow gaps and bar handles.
  const drawerYs = [H - 0.19, H - 0.42];
  const drawerHs = [0.17, 0.27];
  drawerYs.forEach((y, i) => {
    box(g, pedW - 0.05, drawerHs[i], 0.024, mats.oakH, pedX, y, D / 2 - 0.055, { round: 0.006 });
    handle(g, mats, pedX, y, D / 2 - 0.043, 0.13);
  });
  // Knee-hole back rail.
  box(g, W - pedW - 0.24, 0.07, 0.025, mats.oakH, -0.16, H - 0.16, -D / 2 + 0.08);
  return g;
}

/* ---------------------------------------------------------------- chair */
function buildChair(mats) {
  const g = new THREE.Group();
  g.name = 'chair';
  const seatY = 0.46;

  for (const sx of [-1, 1]) {
    leg(g, seatY, 0.045, 0.032, mats.oak, sx * 0.19, -0.19);
    // Back legs continue up into the back posts, raked slightly.
    const post = box(g, 0.042, 0.98, 0.042, mats.oak, sx * 0.19, 0.49, 0.205, { round: 0.008 });
    post.rotation.x = 0.07;
  }
  // Stretchers.
  box(g, 0.36, 0.03, 0.03, mats.oakH, 0, 0.17, -0.19);
  for (const s of [-1, 1]) box(g, 0.03, 0.03, 0.36, mats.oakH, s * 0.19, 0.2, 0);

  // Seat frame + fabric cushion with weave.
  box(g, 0.46, 0.04, 0.44, mats.oakH, 0, seatY - 0.02, 0, { round: 0.008 });
  const weave = makeWeaveTexture(5, 5);
  const cushionMat = new THREE.MeshPhysicalMaterial({
    color: 0x7a7d68,
    roughness: 0.97,
    sheen: 0.45,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color(0xe8ecd8),
    bumpMap: weave,
    bumpScale: 0.35,
    roughnessMap: weave,
    envMapIntensity: 0.26,
  });
  box(g, 0.44, 0.055, 0.42, cushionMat, 0, seatY + 0.028, 0, { round: 0.024 });

  // Back: top rail + two horizontal slats.
  const topRail = box(g, 0.44, 0.11, 0.035, mats.oakH, 0, 0.93, 0.245, { round: 0.014 });
  topRail.rotation.x = 0.07;
  for (const y of [0.78, 0.65]) {
    const slat = box(g, 0.4, 0.075, 0.028, mats.oakH, 0, y, 0.205 + (y - 0.46) * 0.07, { round: 0.01 });
    slat.rotation.x = 0.07;
  }
  return g;
}

/* ------------------------------------------------------------ nightstand */
function buildNightstand(mats) {
  const g = new THREE.Group();
  g.name = 'nightstand';
  const { width: W, depth: D, height: H } = NIGHTSTAND;

  box(g, W + 0.03, 0.032, D + 0.03, mats.oakH, 0, H - 0.016, 0, { round: 0.008 });
  for (const s of [-1, 1]) {
    box(g, 0.028, H - 0.14, D - 0.04, mats.oak, s * (W / 2 - 0.014), (H - 0.14) / 2 + 0.09, 0);
  }
  box(g, W - 0.04, H - 0.14, 0.02, mats.oakInner, 0, (H - 0.14) / 2 + 0.09, -D / 2 + 0.03);
  // Open shelf floor + plinth legs.
  box(g, W - 0.05, 0.026, D - 0.05, mats.oakInner, 0, 0.16, 0);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) leg(g, 0.1, 0.045, 0.034, mats.oakDark, sx * (W / 2 - 0.055), sz * (D / 2 - 0.055));
  }
  box(g, W - 0.08, 0.045, 0.03, mats.oakDarkH, 0, 0.075, D / 2 - 0.055);
  // Drawer front + handle; shadow gap under the top.
  box(g, W - 0.07, 0.19, 0.024, mats.oakH, 0, H - 0.155, D / 2 - 0.028, { round: 0.006 });
  // Shoji-style fine verticals on the drawer front (stage 6 Japandi).
  for (let i = 0; i < 7; i += 1) {
    box(g, 0.014, 0.17, 0.008, mats.oakDark, -W / 2 + 0.09 + i * ((W - 0.18) / 6), H - 0.155, D / 2 - 0.012);
  }
  handle(g, mats, 0, H - 0.155, D / 2 - 0.016, 0.12);
  box(g, W - 0.05, 0.025, D - 0.05, mats.oakInner, 0, H - 0.27, 0);
  return g;
}

/* ------------------------------------------------------------- bookshelf */
function buildBookshelf(mats) {
  const g = new THREE.Group();
  g.name = 'bookshelf';
  const { width: W, depth: D, height: H } = SHELF;
  const t = 0.032;

  for (const s of [-1, 1]) {
    box(g, t, H, D, mats.oak, s * (W / 2 - t / 2), H / 2, 0, { round: 0.006 });
  }
  box(g, W, 0.04, D + 0.02, mats.oakH, 0, H - 0.02, 0, { round: 0.008 }); // top
  box(g, W - 0.04, 0.09, D - 0.03, mats.oakDarkH, 0, 0.045, 0); // plinth
  box(g, W - t * 2, H - 0.12, 0.018, mats.oakInner, 0, H / 2, -D / 2 + 0.02); // back
  // Shelf boards; their top faces are the book levels used in props.js.
  for (const y of [0.09, 0.45, 0.81, 1.17, 1.53]) {
    box(g, W - t * 2, 0.028, D - 0.045, mats.oakH, 0, y + 0.014, 0.008, { round: 0.004 });
  }
  // Face frame stiles so the front reads as joinery, not a crate.
  for (const s of [-1, 1]) {
    box(g, 0.045, H - 0.04, 0.024, mats.oak, s * (W / 2 - 0.022), H / 2, D / 2 - 0.002, { round: 0.005 });
  }
  box(g, W, 0.05, 0.024, mats.oakH, 0, H - 0.065, D / 2 - 0.002, { round: 0.005 });
  return g;
}

/* ----------------------------------------------------------------- main */
function attach(parent, object, size, { x, z, rotY = 0 }, shadow) {
  const holder = new THREE.Group();
  holder.position.set(x, 0, z);
  holder.rotation.y = rotY;
  holder.add(object);
  parent.add(holder);
  if (shadow) {
    const turned = Math.abs(Math.abs(rotY) - Math.PI / 2) < 0.01;
    const fw = (turned ? size.z : size.x) + shadow[0];
    const fd = (turned ? size.x : size.z) + shadow[1];
    addContactShadow(holder, fw, fd, { opacity: shadow[2] });
  }
  return holder;
}

export function buildFurniture(models, mats) {
  const group = new THREE.Group();
  group.name = 'furniture';
  const report = {};

  const bed = buildBed(mats);
  const bedSize = new THREE.Vector3(BED.length, BED.headH + 0.04, BED.width);
  const bedHolder = attach(group, bed, bedSize, LAYOUT.bed, [0.46, 0.46, 0.58]);
  report.bed = { size: bedSize };

  const nightstand = buildNightstand(mats);
  const nsSize = new THREE.Vector3(NIGHTSTAND.width, NIGHTSTAND.height, NIGHTSTAND.depth);
  const nsHolder = attach(group, nightstand, nsSize, LAYOUT.nightstand, [0.34, 0.34, 0.55]);
  report.nightstand = { size: nsSize };

  const desk = buildDesk(mats);
  const deskSize = new THREE.Vector3(DESK.width, DESK.height, DESK.depth);
  const deskHolder = attach(group, desk, deskSize, LAYOUT.desk, [0.38, 0.38, 0.53]);
  report.desk = { size: deskSize };

  const chair = buildChair(mats);
  const chairSize = new THREE.Vector3(0.46, 0.99, 0.48);
  const chairHolder = attach(group, chair, chairSize, LAYOUT.chair, [0.34, 0.34, 0.5]);
  report.chair = { size: chairSize };

  const shelf = buildBookshelf(mats);
  const shelfSize = new THREE.Vector3(SHELF.width, SHELF.height, SHELF.depth);
  const shelfHolder = attach(group, shelf, shelfSize, LAYOUT.bookshelf, [0.38, 0.34, 0.53]);
  report.bookshelf = { size: shelfSize };

  // Plant stays a GLB (CC0), slightly scaled down so the pot stops dominating.
  // It is the biggest model (2 MB), so it loads after the room opens and
  // drops into its holder when it arrives (see src/assets.js).
  const plantSize = new THREE.Vector3(0.5, 1, 0.5);
  const plantHolder = attach(group, new THREE.Group(), plantSize, LAYOUT.plant, null);
  report.plant = { size: plantSize };
  const placePlant = (plant) => {
    if (!plant) return;
    prepareMeshes(plant, { tint: new THREE.Color(0xb7baa8) }); // desaturate leaves/pot
    plant.scale.setScalar(0.9);
    const size = groundModel(plant);
    size.multiplyScalar(0.9);
    plantSize.copy(size);
    plantHolder.add(plant);
    addContactShadow(plantHolder, size.x + 0.22, size.z + 0.22, { opacity: 0.5 });
  };
  if (models.plant.userData?.pendingModel) models.plant.userData.pendingModel.then(placePlant);
  else placePlant(models.plant);

  return {
    group,
    report,
    holders: {
      bed: bedHolder,
      nightstand: nsHolder,
      desk: deskHolder,
      chair: chairHolder,
      shelf: shelfHolder,
      plant: plantHolder,
    },
    sizes: {
      bed: bedSize,
      nightstand: nsSize,
      desk: deskSize,
      chair: chairSize,
      shelf: shelfSize,
      plant: plantSize,
    },
  };
}
