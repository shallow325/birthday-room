/**
 * Shared surface materials.
 * Floor/wall use real PBR maps (ambientCG, CC0). Stage 1 adds a unified
 * natural-oak family for all procedural furniture: procedural grain for
 * colour, the same canvas as bump, and a derived roughness map so the
 * sheen varies along the grain instead of reading as plastic.
 */
import * as THREE from 'three';
import { makeWoodTexture, makeWoodBump } from './woodTexture.js';

/**
 * Stage 8: the user picked C (E pure-white gallery + D dusk window) as the
 * final version, so C is now the DEFAULT — opening the page with no params
 * shows C. A/B stay reachable for comparison, not deleted:
 *  C (default, also ?scene=dusk) — pure-white wall, thin black landscape
 *     frames, deep wood, Mt Fuji at dusk, warm lamps as key light.
 *  A (?wall=pure) — pure white wall in daylight: tint 0xffffff over the
 *     near-white plaster map (avg RGB 248,245,240), grain/normal pulled
 *     right down so it reads clean white, not dirty beige.
 *  B (?wall=warm) — assistant's counter-proposal: a brighter, cleaner warm
 *     white between pure white and stage-6 kinari (0xf7edd7).
 * ?scene=day is A. An explicit ?scene=dusk wins over ?wall=.
 */
const PARAMS = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
const sceneParam = PARAMS.get('scene');
const wallParam = PARAMS.get('wall');
export const SCENE_MODE =
  sceneParam === 'dusk'
    ? 'dusk'
    : sceneParam === 'day' || wallParam === 'pure' || wallParam === 'warm'
      ? 'day'
      : 'dusk'; // stage 8: C is the default version
export const WALL_MODE = SCENE_MODE === 'dusk' ? 'white' : wallParam === 'warm' ? 'warm' : 'white';
const DUSK = SCENE_MODE === 'dusk';
const WALL_TINT = WALL_MODE === 'warm' ? 0xfbf4e4 : 0xffffff;
const WALL_NORMAL = WALL_MODE === 'warm' ? 0.07 : 0.04;
const SECTION_TINT = DUSK ? 0xcfc0a8 : 0xd8c9ae;
const TRIM_TINT = 0xfdfaf2;

function withRepeat(tex, x, y, rotation = 0) {
  const t = tex.clone();
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(x, y);
  t.rotation = rotation;
  t.center.set(0.5, 0.5);
  t.anisotropy = 16;
  t.needsUpdate = true;
  return t;
}

/** Fine woven-cloth tile shared by bedding, cushion and curtains. */
export function makeWeaveTexture(repeatX = 6, repeatY = 6) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  let seed = 987654321;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = (y * size + x) * 4;
      const slub = Math.sin(y * 0.23 + Math.sin(y * 0.021) * 4) > 0.86 ? 14 : 0;
      const v =
        132 +
        Math.sin(x * 1.9) * 9 +
        Math.sin(y * 1.9) * 9 +
        Math.sin((x + y) * 0.7) * 5 +
        slub +
        (rnd() - 0.5) * 30;
      d[i] = d[i + 1] = d[i + 2] = Math.max(0, Math.min(255, v));
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 16;
  return tex;
}

/**
 * One oak material. `horizontal` rotates the grain for drawer fronts, rails
 * and tabletops. Roughness comes from the grain canvas itself (dark grain =
 * rougher), so highlights break up along the wood.
 */
function oakMaterial({ base, seed, contrast = 0.24, horizontal = false, repeat = [1, 1] }) {
  const map = makeWoodTexture({ width: 1024, height: 1024, base, contrast, streakCount: 420, seed });
  const bump = makeWoodBump(map);
  const rough = makeWoodBump(map);
  for (const t of [map, bump, rough]) {
    t.repeat.set(repeat[0], repeat[1]);
    if (horizontal) {
      t.center.set(0.5, 0.5);
      t.rotation = Math.PI / 2;
    }
  }
  return new THREE.MeshStandardMaterial({
    map,
    bumpMap: bump,
    bumpScale: 0.34,
    roughnessMap: rough,
    roughness: 1.0,
    metalness: 0,
    envMapIntensity: 0.3,
  });
}

export function createMaterials(textures) {
  const { floorColor, floorNormal, floorRough, wallColor, wallNormal, wallRough } = textures;

  // Larger plank repeat than before (4.2x2.9 read as small parquet).
  const floor = new THREE.MeshStandardMaterial({
    map: withRepeat(floorColor, 3.0, 2.1, Math.PI / 2),
    normalMap: withRepeat(floorNormal, 3.0, 2.1, Math.PI / 2),
    roughnessMap: withRepeat(floorRough, 3.0, 2.1, Math.PI / 2),
    color: DUSK ? 0xa8825e : 0xfff6e8, // A/B pale matte oak; C gallery branch deepens floor for contrast vs white wall
    roughness: 0.82,
    metalness: 0,
    normalScale: new THREE.Vector2(0.5, 0.5),
    envMapIntensity: 0.3,
  });

  const wall = new THREE.MeshStandardMaterial({
    map: withRepeat(wallColor, 2.6, 1.4),
    normalMap: withRepeat(wallNormal, 2.6, 1.4),
    roughnessMap: withRepeat(wallRough, 2.6, 1.4),
    color: WALL_TINT,
    roughness: 0.97,
    metalness: 0,
    normalScale: new THREE.Vector2(WALL_NORMAL, WALL_NORMAL),
    envMapIntensity: 0.15,
  });

  /** The exposed cut faces of walls and floor. */
  const section = new THREE.MeshStandardMaterial({
    color: SECTION_TINT,
    roughness: 0.98,
    metalness: 0,
    envMapIntensity: 0.18,
  });

  // Painted joinery — door leaf, skirting, window frame.
  const trimWood = makeWoodTexture({
    width: 1024,
    height: 1024,
    base: [240, 230, 208],
    contrast: 0.1,
    streakCount: 150,
    seed: 21,
  });
  const trimBump = makeWoodBump(trimWood);
  trimWood.repeat.set(1, 2.2);
  trimBump.repeat.set(1, 2.2);

  const trim = new THREE.MeshStandardMaterial({
    color: TRIM_TINT,
    map: trimWood,
    bumpMap: trimBump,
    bumpScale: 0.012,
    roughness: 0.64,
    metalness: 0,
    envMapIntensity: 0.4,
  });

  const trimPanel = new THREE.MeshStandardMaterial({
    color: DUSK ? 0xb08d63 : 0xf3ead6, // door leaf: pale oak (A/B) / deeper wood (C gallery contrast)
    map: trimWood,
    bumpMap: trimBump,
    bumpScale: 0.012,
    roughness: 0.68,
    metalness: 0,
    envMapIntensity: 0.38,
  });

  const ceilingTrim = new THREE.MeshStandardMaterial({
    color: 0xf8f2e4,
    roughness: 0.74,
    metalness: 0,
    envMapIntensity: 0.3,
  });

  // Stage 10: ceiling underside. Warm white, a step below the pure-white
  // wall so the pendant's upward pool reads as a soft glow instead of a
  // blown white disc; plaster maps at a large tile so no repeat seam shows.
  const ceiling = new THREE.MeshStandardMaterial({
    map: withRepeat(wallColor, 2.2, 1.5),
    roughnessMap: withRepeat(wallRough, 2.2, 1.5),
    color: DUSK ? 0xfff6e6 : 0xfffaf0,
    emissive: DUSK ? 0x241a0e : 0x000000, // faint bounce so the underside is warm white, not brown
    roughness: 0.96,
    metalness: 0,
    envMapIntensity: 0.12,
  });

  const glass = new THREE.MeshPhysicalMaterial({
    color: 0xdfeaf0,
    roughness: 0.04,
    metalness: 0,
    transparent: true,
    opacity: 0.045,
    envMapIntensity: 0.5,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const weave = makeWeaveTexture(3, 10);
  const curtain = new THREE.MeshPhysicalMaterial({
    color: DUSK ? 0xcdbb9c : 0xd9c9a8, // kinari linen curtain, deeper at dusk
    roughness: 0.95,
    metalness: 0,
    sheen: 0.45,
    sheenRoughness: 0.68,
    sheenColor: new THREE.Color(0xfff3dd),
    bumpMap: weave,
    bumpScale: 0.35,
    roughnessMap: weave,
    side: THREE.DoubleSide,
    envMapIntensity: 0.3,
  });

  const brass = new THREE.MeshStandardMaterial({
    color: 0x8f7752,
    roughness: 0.52,
    metalness: 0.9,
    envMapIntensity: 0.85,
  });

  // --- unified furniture oak family ---------------------------------------
  // Stage 6 Japandi: pale hinoki / white-oak family, one step lighter.
  // C gallery branch: furniture wood deepens ~28% so pale-oak-on-white
  // becomes walnut-on-white strong contrast (E方案). A/B keep pale hinoki.
  const dk = (rgb) => (DUSK ? rgb.map((v) => Math.round(v * 0.72)) : rgb);
  const oak = oakMaterial({ base: dk([178, 146, 110]), seed: 41, contrast: 0.22 });
  const oakH = oakMaterial({ base: dk([184, 152, 114]), seed: 43, horizontal: true, contrast: 0.22 });
  const oakDark = oakMaterial({ base: dk([134, 106, 78]), seed: 47, contrast: 0.27 });
  const oakDarkH = oakMaterial({ base: dk([139, 110, 81]), seed: 53, contrast: 0.27, horizontal: true });
  const oakLight = oakMaterial({ base: dk([199, 169, 131]), seed: 59, contrast: 0.22 });
  const oakInner = oakMaterial({ base: dk([160, 130, 98]), seed: 61, contrast: 0.24 });
  // Thin black gallery frame (C branch, landscape posters only — the
  // character poster keeps its oak frame untouched).
  const frameBlack = new THREE.MeshStandardMaterial({
    color: 0x1c1a18, roughness: 0.42, metalness: 0.15, envMapIntensity: 0.5,
  });

  /**
   * Wall material whose texture is scaled in world units and offset by the
   * segment's origin, so adjoining wall segments share one continuous
   * plaster pattern instead of each restarting the tile (visible seams).
   */
  // Stage 10: tile widened 2.4 -> 5.6 m (full back-wall width) so the
  // plaster map never repeats across a wall — the old tile wrap showed as
  // faint vertical seams in the bright pendant light. Grain reads softer.
  const WALL_TILE = 5.6; // metres per texture tile
  function wallFor(w, h, u0, v0) {
    const place = (tex) => {
      const t = withRepeat(tex, w / WALL_TILE, h / WALL_TILE);
      t.offset.set(u0 / WALL_TILE, v0 / WALL_TILE);
      return t;
    };
    return new THREE.MeshStandardMaterial({
      map: place(wallColor),
      normalMap: place(wallNormal),
      roughnessMap: place(wallRough),
      color: WALL_TINT,
      roughness: 0.97,
      metalness: 0,
      normalScale: new THREE.Vector2(WALL_NORMAL, WALL_NORMAL),
      envMapIntensity: 0.15,
    });
  }

  return {
    floor,
    wall,
    wallFor,
    section,
    trim,
    trimPanel,
    ceilingTrim,
    ceiling,
    glass,
    curtain,
    brass,
    oak,
    oakH,
    oakDark,
    oakDarkH,
    oakLight,
    oakInner,
    frameBlack,
  };
}
