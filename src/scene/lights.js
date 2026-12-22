/**
 * Lighting: one warm sun through the window, a soft sky fill from the same
 * opening, and two local warm sources (bedside lantern, desk lamp).
 *
 * Stage 10 added a real ceiling slab (room.js) that also casts the sun
 * shadow; the hidden plane below is kept as a belt-and-braces shadow
 * caster at the same height so the window keeps shaping the light.
 */
import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { ROOM, HALF_W, HALF_D, WINDOW, BACK_Z } from '../config.js';
import { SCENE_MODE } from './materials.js';

export function setupLights(scene, refs) {
  RectAreaLightUniformsLib.init();
  // D方案 dusk: window becomes afterglow, paper lantern / desk lamp /
  // bedside warm pools become the key light. Directions unchanged.
  const dusk = SCENE_MODE === 'dusk';

  const lights = {};

  // --- sky / bounce fill ---------------------------------------------------
  // The sky colour stays cool but is pulled toward neutral: at full blue the
  // furniture that faces away from the sun (the bookshelf, the plant) picks up
  // a purple cast that reads as painted plastic rather than timber.
  // Stage 8: dusk hemi was cool blue-grey (0xb9c0dc @ 0.2) — it made the
  // unlit left wall read bright cold-grey against the dark shelf. Warmer
  // mauve and dimmer now; the andon (below) supplies the left-side light.
  // Stage 9: with the ceiling pendant on, the hemisphere becomes its
  // bounce — warm, a step up, so corners lift without going flat.
  // Stage 10: dusk hemi up a step — the pendant point light is weaker now
  // (see below), the bounce carries more of the wall brightness.
  lights.hemi = new THREE.HemisphereLight(dusk ? 0xffe2c2 : 0xefe9dc, dusk ? 0x6b543c : 0x77664f, dusk ? 0.42 : 0.41);
  scene.add(lights.hemi);

  // Soft bounce from the open (removed) front wall — keeps the side walls from
  // going muddy without flattening the sun.
  const bounce = new THREE.DirectionalLight(0xfff0dd, dusk ? 0.14 : 0.17);
  bounce.position.set(-0.6, 2.6, 7.5);
  bounce.target.position.set(0, 1.1, -1);
  scene.add(bounce);
  scene.add(bounce.target);
  lights.bounce = bounce;

  // --- warm fill for the camera-facing side of the left-hand furniture ----
  // A soft, warm, shadowless light from the open front wall side. It keeps the
  // bookshelf and the plant from going muddy, without touching the sun patch.
  // Stage 8: at dusk this shadowless fill was lighting the bookshelf/plant
  // faces with no visible source — half of the "又暗又亮" left side.
  // Nearly off in C; the andon is the left source now.
  const frontFill = new THREE.DirectionalLight(0xffe8d2, dusk ? 0.07 : 0.18);
  frontFill.position.set(-3.4, 2.2, 5.6);
  frontFill.target.position.set(-1.6, 1.2, -1.4);
  scene.add(frontFill);
  scene.add(frontFill.target);
  lights.frontFill = frontFill;

  // --- sun through the window ---------------------------------------------
  // Frustum is kept just large enough for the room so the 4096 map spends all
  // its texels on the window opening — that is what gives the light patch a
  // clean edge instead of a staircase.
  //
  // Elevation is ~46 deg: steep enough that the patch lands on the bare boards
  // between the desk and the rug instead of being swallowed by the rug pile.
  // Lower elevation (~40 deg) pushes the patch deeper into the room so it
  // crosses the back of the rug instead of stopping on the bare boards.
  const sun = new THREE.DirectionalLight(dusk ? 0xff9a5c : 0xffdfae, dusk ? 0.32 : 3.0); // stage 9: afterglow only, pendant is key
  sun.position.set(1.5, 4.3, -5.4); // diagonal window light, clearer direction
  sun.target.position.set(0, 0, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 22;
  sun.shadow.camera.left = -3.7;
  sun.shadow.camera.right = 3.7;
  sun.shadow.camera.top = 3.9;
  sun.shadow.camera.bottom = -3.9;
  sun.shadow.bias = -0.00025;
  sun.shadow.normalBias = 0.016;
  sun.shadow.radius = 7.0;
  scene.add(sun);
  scene.add(sun.target);
  lights.sun = sun;

  // --- soft daylight entering the opening ---------------------------------
  const sky = new THREE.RectAreaLight(dusk ? 0xf2b183 : 0xe9ede4, dusk ? 0.5 : 1.85, WINDOW.width, WINDOW.top - WINDOW.sill);
  sky.position.set(WINDOW.x, (WINDOW.top + WINDOW.sill) / 2, BACK_Z + 0.04);
  sky.rotation.y = Math.PI; // emit into the room (+z)
  sky.lookAt(WINDOW.x, (WINDOW.top + WINDOW.sill) / 2, 0);
  scene.add(sky);
  lights.sky = sky;

  // --- bedside lantern -----------------------------------------------------
  const lanternPos = new THREE.Vector3();
  refs.lanternHolder.getWorldPosition(lanternPos);
  lanternPos.y += 0.16;
  lights.lantern = new THREE.PointLight(0xffab5e, dusk ? 2.1 : 2.7, 4.6, 2); // stage 9: aux pool under the pendant
  lights.lantern.position.copy(lanternPos);
  lights.lantern.castShadow = true;
  lights.lantern.shadow.mapSize.set(1024, 1024);
  lights.lantern.shadow.bias = -0.004;
  lights.lantern.shadow.normalBias = 0.03;
  lights.lantern.shadow.intensity = 0.7; // stage 10: soften the grey shadow block on the back wall
  scene.add(lights.lantern);

  // --- desk lamp -----------------------------------------------------------
  const lampPos = new THREE.Vector3();
  refs.lampHolder.getWorldPosition(lampPos);
  lampPos.y += 0.62;
  lampPos.z += 0.18;
  lights.deskLamp = new THREE.PointLight(0xffbe78, dusk ? 1.7 : 2.1, 4.2, 2); // stage 9: aux
  lights.deskLamp.position.copy(lampPos);
  lights.deskLamp.castShadow = false;
  scene.add(lights.deskLamp);

  // --- andon floor lamp by the bookshelf (stage 8) -------------------------
  // Left-side warm source answering the bedside lantern, deliberately
  // weaker (1.55 vs 4.4) so the night hierarchy stays: bed brightest,
  // desk second, shelf corner a low pool. Light sits a little into the
  // room from the paper core so it rakes across the book spines and
  // falls off up the left wall instead of blowing out the corner.
  if (refs.andonHolder) {
    const andonPos = new THREE.Vector3();
    refs.andonHolder.getWorldPosition(andonPos);
    lights.andon = new THREE.PointLight(0xffb066, dusk ? 0.85 : 0.3, 3.2, 2); // stage 9: aux
    lights.andon.position.set(andonPos.x + 0.24, 0.62, andonPos.z + 0.04); // high in the paper body: less floor streak
    lights.andon.castShadow = false;
    scene.add(lights.andon);
  }

  // --- main ceiling pendant (stage 9) --------------------------------------
  // "谁家晚上不开灯啊" — the room's key light at night. Warm white
  // (~3200K) point inside the washi shade, shadow-casting so furniture
  // throws soft shadows down/out and the room keeps its depth instead of
  // flattening into daylight. Intensity is physical (decay 2): ~13 gives
  // roughly sun-strength on the floor below and a gentle falloff to the
  // walls, so the pure-white wall reads clean and bright, not blown.
  // Daylight versions: shade hangs unlit, intensity 0.
  const pendantPos = new THREE.Vector3(0, 2.44, 0.45);
  if (refs.pendantHolder) {
    refs.pendantHolder.getWorldPosition(pendantPos);
    pendantPos.y = 2.44; // shade centre (holder origin is the floor)
  }
  // Stage 10: with a real ceiling 0.46 m above the shade centre, a single
  // 13-intensity point light would blow a white disc into the ceiling
  // (inverse-square: ~28x the floor irradiance). A washi shade diffuses
  // most light downward, so split it: a weak point for wall/ceiling glow
  // plus a wide downward spot as the room's key light with the shadows.
  lights.pendant = new THREE.PointLight(0xffd9a8, dusk ? 5 : 0, 0, 2);
  lights.pendant.position.copy(pendantPos);
  lights.pendant.castShadow = false;
  scene.add(lights.pendant);

  lights.pendantSpot = new THREE.SpotLight(0xffd9a8, dusk ? 11 : 0, 0, 1.12, 1, 2);
  lights.pendantSpot.position.copy(pendantPos);
  lights.pendantSpot.target.position.set(pendantPos.x, 0, pendantPos.z);
  lights.pendantSpot.castShadow = dusk;
  lights.pendantSpot.shadow.mapSize.set(1024, 1024);
  lights.pendantSpot.shadow.camera.near = 0.18; // just outside the shade
  lights.pendantSpot.shadow.camera.far = 9;
  lights.pendantSpot.shadow.bias = -0.004;
  lights.pendantSpot.shadow.normalBias = 0.03;
  lights.pendantSpot.shadow.radius = 5;
  lights.pendantSpot.shadow.intensity = 0.62; // stage 10: grey shadow block on back wall, softened
  scene.add(lights.pendantSpot);
  scene.add(lights.pendantSpot.target);

  // --- hidden ceiling that makes the window cast a real light shape -------
  // The plane must match the room footprint exactly. Oversizing it (even by a
  // few centimetres) pushes its back edge behind the back wall, where it
  // intercepts the incoming sun before the rays can reach the window — the room
  // then goes flat with no patch at all.
  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(ROOM.width, ROOM.depth),
    new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, ROOM.height + 0.002, 0);
  ceiling.castShadow = true;
  ceiling.receiveShadow = false;
  ceiling.name = 'shadowCeiling';
  scene.add(ceiling);

  return lights;
}
