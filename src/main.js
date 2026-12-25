import * as THREE from 'three';
import { createRenderer, createEnvironment } from './core/renderer.js';
import { createCameraRig } from './core/camera.js';
import { createOrbitControls } from './core/orbit.js';
import { createFirstPersonControls } from './core/firstPerson.js';
import { createInteractionSystem } from './core/interact.js';
import { createStickyNotes } from '../modules/stage3/notes.js';
import { POSTER } from './config.js';
import { buildDoll } from './scene/doll.js';
import { loadAssets } from './assets.js';
import { ROOM, HALF_W, HALF_D } from './config.js';
import { createMaterials, SCENE_MODE } from './scene/materials.js';
import { buildRoom } from './scene/room.js';
import { buildFurniture } from './scene/furniture.js';
import { buildProps } from './scene/props.js';
import { buildBedding } from './scene/bedding.js';
import { buildRug } from './scene/rug.js';
import { setupLights } from './scene/lights.js';

// Module graph (incl. three.js) loaded: cancel index.html CDN fallback.
window.__roomStarted = true;

const container = document.getElementById('scene');
const bar = document.querySelector('.loader__bar');
const pct = document.querySelector('.loader__pct');
const overlay = document.querySelector('.loader');

if (SCENE_MODE === 'dusk') document.body.classList.add('dusk'); // stage 8: C default
const renderer = createRenderer(container);
const scene = new THREE.Scene();
createEnvironment(renderer, scene);

// Frame the whole cutaway: wall outer faces, floor slab and wall tops.
const rig = createCameraRig(renderer, {
  min: new THREE.Vector3(-HALF_W - ROOM.wallThickness, -ROOM.floorThickness, -HALF_D - ROOM.wallThickness),
  // Stage 10: include the ceiling slab so the whole section fits in frame.
  max: new THREE.Vector3(HALF_W + ROOM.wallThickness, ROOM.height + ROOM.wallThickness, HALF_D),
});
const { camera } = rig;

// Stage 11: real camera interaction. The scene was always true Three.js
// geometry; what was missing is that visitors could not move the camera,
// so all they ever saw was our still screenshots. Orbit is angle-limited
// so the cutaway section faces and the window photo plane stay hidden.
const hint = document.getElementById('hint');
const controls = createOrbitControls(camera, renderer.domElement, rig.target, {
  azimuthDeg: 30,
  minPolarDeg: 66,
  maxPolarDeg: 93,
  minRadius: 1.2,
  maxRadius: 18,
  onFirstInteract: () => hint?.classList.add('is-hidden'),
});
setTimeout(() => hint?.classList.add('is-hidden'), 9000);

const orbitFov = camera.fov;
const fpControls = createFirstPersonControls(camera, renderer.domElement);
let isFirstPerson = false;

const modeBtn = document.getElementById('mode-toggle');
const ORBIT_HINT = '拖动旋转 · 滚轮 / 双指缩放 · 右键拖动平移 · 双击复位';
const FP_HINT = '拖动环顾四周 · 滚轮 / 双指缩放视野 · 双击回正';

modeBtn?.addEventListener('click', () => {
  isFirstPerson = !isFirstPerson;
  if (isFirstPerson) {
    controls.setEnabled(false);
    fpControls.enter();
    modeBtn.textContent = '退出房间';
    if (hint) {
      hint.textContent = FP_HINT;
      hint.classList.remove('is-hidden');
    }
  } else {
    fpControls.exit();
    camera.fov = orbitFov;
    camera.updateProjectionMatrix();
    controls.setEnabled(true);
    controls.update(1);
    modeBtn.textContent = '进入房间';
    if (hint) {
      hint.textContent = ORBIT_HINT;
      hint.classList.remove('is-hidden');
    }
  }
});

const interactOverlay = document.getElementById('interact-overlay');
const interactCard = document.getElementById('interact-card');
const interactText = document.getElementById('interact-text');
const interactClose = document.getElementById('interact-close');

function showInteractUI(message = '') {
  if (!interactOverlay) return;
  interactOverlay.hidden = false;
  if (message && interactCard && interactText) {
    interactText.textContent = message;
    interactCard.hidden = false;
  } else if (interactCard) {
    interactCard.hidden = true;
  }
}

function hideInteractUI() {
  if (interactOverlay) interactOverlay.hidden = true;
  if (interactCard) interactCard.hidden = true;
}

const interact = createInteractionSystem(camera, renderer.domElement, {
  onFocusStart() {
    controls.setEnabled(false);
    fpControls.exit();
    if (modeBtn) modeBtn.disabled = true;
  },
  onFocusEnd() {
    if (modeBtn) modeBtn.disabled = false;
    if (isFirstPerson) fpControls.enter();
    else controls.setEnabled(true);
  },
});

interactClose?.addEventListener('click', () => interact.closeActive());
window.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  // Stage 3: during the 5s wait / fade the easter egg owns the screen;
  // in the cake scene Esc returns to the room instead of closing focus.
  if (easterPhase === 'waiting' || easterPhase === 'fading' || easterPhase === 'revealing') return;
  if (cakeActive) { returnToRoom(); return; }
  interact.closeActive();
});

/* ---------------- Stage 3: nailong easter egg + cake scene ----------------
 * Clicking the existing nailong poster keeps the original camera move-in,
 * then: 5s of dimming room + rising gold dust (no countdown, no popup),
 * a smooth veil fade, and a switch to the independent cake scene
 * (modules/stage3/cake.js, dynamically imported so a load failure can
 * restore the room instead of black-screening). */
const veilEl = document.getElementById('stage3-veil');
const blessingEl = document.getElementById('cake-blessing');
const cakeReturnBtn = document.getElementById('cake-return');
const BLESSING_TEXT =
  '恭喜你又活过了一年，而且活得还挺完整，零件都在，这已经超过很多人了。新的一岁没什么大要求：吃饭别凑合，睡觉别硬熬，遇到不讲理的人别跟他讲理，他要是讲理就不会不讲理了。最后，生日快乐，快乐要是迟到，你就先吃蛋糕，边吃边等。';

let cake = null;
let cakeActive = false;
let cakeLoadPromise = null;
let easterPhase = 'idle'; // idle | waiting | fading | revealing | cake
let easterT = 0;
let goldPoints = null;
let goldMat = null;

function setVeil(opacity) {
  if (veilEl) veilEl.style.opacity = String(Math.max(0, Math.min(1, opacity)));
}

function ensureGoldDust() {
  if (goldPoints) return;
  const count = 380;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    positions[i * 3] = 0.4 + Math.random() * 2.3;
    positions[i * 3 + 1] = 0.5 + Math.random() * 2.0;
    positions[i * 3 + 2] = -1.75 + Math.random() * 1.9;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  goldMat = new THREE.PointsMaterial({
    color: 0xffd98a, size: 0.022, transparent: true, opacity: 0,
    depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
  });
  goldPoints = new THREE.Points(geo, goldMat);
  goldPoints.name = 'stage3-gold-dust';
  scene.add(goldPoints);
}

function loadCake() {
  if (cake) return Promise.resolve(cake);
  if (cakeLoadPromise) return cakeLoadPromise;
  cakeLoadPromise = import('../modules/stage3/cake.js')
    .then((mod) => {
      cake = mod.createCakeScene(THREE, renderer);
      cake.onTextReady = showBlessing;
      const aspect = window.innerWidth / window.innerHeight;
      if (cake.camera) {
        cake.camera.aspect = aspect;
        cake.camera.updateProjectionMatrix();
      }
      cake.setAspect?.(aspect);
      return cake;
    })
    .catch((err) => {
      cakeLoadPromise = null;
      throw err;
    });
  return cakeLoadPromise;
}

// Blessing surfaces segment by segment (fade + blur-to-clear, staggered
// via --seg-delay in notes.css); segments concatenate to BLESSING_TEXT.
const BLESSING_SEGMENTS = [
  '恭喜你又活过了一年，而且活得还挺完整，零件都在，这已经超过很多人了。',
  '新的一岁没什么大要求：吃饭别凑合，睡觉别硬熬，',
  '遇到不讲理的人别跟他讲理，他要是讲理就不会不讲理了。',
  '最后，生日快乐，快乐要是迟到，你就先吃蛋糕，边吃边等。',
];
let blessingReturnTimer = null;

function showBlessing() {
  if (blessingEl) {
    blessingEl.textContent = '';
    BLESSING_SEGMENTS.forEach((seg, i) => {
      const span = document.createElement('span');
      span.className = 'cake-blessing__seg';
      span.style.setProperty('--seg-delay', (i * 0.55).toFixed(2) + 's');
      span.textContent = seg;
      blessingEl.appendChild(span);
    });
    blessingEl.hidden = false;
    blessingEl.classList.remove('is-open');
    void blessingEl.offsetWidth; // restart the segment transitions
    requestAnimationFrame(() => blessingEl.classList.add('is-open'));
  }
  if (cakeReturnBtn) {
    // Quiet entry only after the words have mostly surfaced (~2.6s),
    // so nothing pops in with the text.
    cakeReturnBtn.hidden = false;
    cakeReturnBtn.classList.remove('is-open');
    clearTimeout(blessingReturnTimer);
    blessingReturnTimer = setTimeout(() => {
      cakeReturnBtn.classList.add('is-open');
    }, 2600);
  }
}

function hideBlessing() {
  clearTimeout(blessingReturnTimer);
  blessingReturnTimer = null;
  blessingEl?.classList.remove('is-open');
  if (blessingEl) blessingEl.hidden = true;
  cakeReturnBtn?.classList.remove('is-open');
  if (cakeReturnBtn) cakeReturnBtn.hidden = true;
}

function enterCake() {
  const aspect = window.innerWidth / window.innerHeight;
  if (cake.camera) {
    cake.camera.aspect = aspect;
    cake.camera.updateProjectionMatrix();
  }
  cake.setAspect?.(aspect);
  cakeActive = true;
  cake.start();
}

function failEaster(err) {
  console.error('[stage3] cake scene failed to load, restoring room:', err);
  easterPhase = 'idle';
  cakeActive = false;
  setVeil(0);
  if (goldMat) goldMat.opacity = 0;
  hideBlessing();
  hideInteractUI();
  if (interact.activeId === 'nailong-poster') interact.closeActive();
  else {
    if (modeBtn) modeBtn.disabled = false;
    if (!isFirstPerson) controls.setEnabled(true);
  }
}

function startEaster() {
  if (easterPhase !== 'idle' || cakeActive) return;
  easterPhase = 'waiting';
  easterT = 0;
  ensureGoldDust();
  // Preload during the 5s wait so the fade never stalls on the network/disk.
  loadCake().catch((err) => {
    if (easterPhase === 'waiting' || easterPhase === 'fading') failEaster(err);
  });
}

function returnToRoom() {
  if (!cakeActive && easterPhase !== 'cake') return;
  cakeActive = false;
  easterPhase = 'idle';
  hideBlessing();
  setVeil(0);
  if (goldMat) goldMat.opacity = 0;
  if (interact.activeId === 'nailong-poster') {
    // Restores the pre-click camera and re-enables controls via onFocusEnd.
    interact.closeActive();
  } else {
    if (modeBtn) modeBtn.disabled = false;
    if (isFirstPerson) fpControls.enter();
    else controls.setEnabled(true);
  }
}
cakeReturnBtn?.addEventListener('click', returnToRoom);

function updateEaster(dt) {
  if (easterPhase === 'waiting') {
    easterT += dt;
    const k = Math.min(easterT / 5, 1);
    setVeil(k * 0.45);
    if (goldMat) goldMat.opacity = k * 0.85;
    if (goldPoints) {
      goldPoints.rotation.y += dt * 0.06;
      goldPoints.position.y = Math.sin(easterT * 0.7) * 0.05 + k * 0.12;
    }
    if (easterT >= 5) {
      easterPhase = 'fading';
      easterT = 0;
    }
  } else if (easterPhase === 'fading') {
    easterT += dt;
    setVeil(0.45 + Math.min(easterT / 1.1, 1) * 0.55);
    if (easterT >= 1.1 && cake) {
      enterCake();
      easterPhase = 'revealing';
      easterT = 0;
    }
  } else if (easterPhase === 'revealing') {
    easterT += dt;
    setVeil(1 - Math.min(easterT / 1.4, 1));
    if (easterT >= 1.4) {
      easterPhase = 'cake';
      setVeil(0);
    }
  }
}

// Progress is real downloaded bytes; the room opens once the critical
// floor/wall maps land, posters/models keep filling in behind it.
loadAssets((loadedBytes, totalBytes) => {
  const p = Math.round((loadedBytes / totalBytes) * 100);
  if (bar) bar.style.width = `${p}%`;
  if (pct) pct.textContent = `${p}%`;
})
  .then(({ models, textures }) => {
    const mats = createMaterials(textures);
    const room = buildRoom(mats, textures);
    scene.add(room.group);

    const furniture = buildFurniture(models, mats);
    scene.add(furniture.group);

    // Bedding is authored in world axes over the procedural bed.
    const bedding = buildBedding();
    scene.add(bedding);

    const rug = buildRug();
    scene.add(rug);

    const doll = buildDoll();
    scene.add(doll.group);

    const props = buildProps(models, mats, textures, {
      nightstandTop: furniture.sizes.nightstand.y,
      deskTop: furniture.sizes.desk.y,
      shelfHolder: furniture.holders.shelf,
      shelfSize: furniture.sizes.shelf,
    });
    scene.add(props.group);

    setupLights(scene, {
      lanternHolder: props.lanternHolder,
      lampHolder: props.lampHolder,
      andonHolder: props.andonHolder,
      pendantHolder: props.pendantHolder,
    });

    // Register interactive 3D objects (Stage 2)
    if (props.posterGroup) {
      const posterMat = props.posterSurface?.material;
      const baseEmissive = posterMat?.emissive ? posterMat.emissive.clone() : null;
      interact.register({
        id: 'nailong-poster',
        object: props.posterGroup,
        onHoverChange(on) {
          if (posterMat?.emissive && baseEmissive) {
            posterMat.emissive.copy(baseEmissive);
            if (on) posterMat.emissive.offsetHSL(0, 0, 0.08);
          }
        },
        onClick() {
          // Stage 3 easter egg: original move-in, then 5s wait -> cake scene.
          interact.focusCamera({
            position: new THREE.Vector3(POSTER.x, POSTER.y, POSTER.z + 1.05),
            lookAt: new THREE.Vector3(POSTER.x, POSTER.y, POSTER.z),
            fov: 42,
          });
          startEaster();
        },
        onClose() {
          hideInteractUI();
          setVeil(0);
          if (goldMat) goldMat.opacity = 0;
        },
      });
    }

    for (const wp of props.wallPosters || []) {
      const lookAt = new THREE.Vector3(...wp.pos);
      const camPos = lookAt.clone().addScaledVector(new THREE.Vector3(...wp.normal), 1.05);
      interact.register({
        id: wp.id,
        object: wp.group,
        onHoverChange(on) {
          wp.group.traverse((child) => {
            if (child.isMesh && child.material?.emissive) {
              child.material.emissive.setHex(on ? 0x241c14 : 0x000000);
            }
          });
        },
        onClick() {
          showInteractUI();
          interact.focusCamera({ position: camPos, lookAt, fov: 42 });
        },
        onClose() {
          hideInteractUI();
        },
      });
    }

    interact.register({
      id: 'birthday-doll',
      object: doll.group,
      onHoverChange(on) {
        doll.setHover(on);
      },
      onClick() {
        doll.triggerBounce();
        showInteractUI('生日快乐，新的一岁照顾好自己吧。');
        interact.focusCamera({
          position: new THREE.Vector3(1.55, 0.92, -0.58),
          lookAt: new THREE.Vector3(2.05, 0.72, -1.48),
          fov: 45,
        });
      },
      onClose() {
        hideInteractUI();
      },
    });

    const deskY = furniture.sizes.desk.y;

    // 生日信封（书桌左后）
    if (window.BirthdayLetter) {
      const envTex = new THREE.CanvasTexture(window.BirthdayLetter.renderEnvelope({ width: 1024, height: 716 }));
      envTex.colorSpace = THREE.SRGBColorSpace;
      envTex.anisotropy = 8;

      const letterGroup = new THREE.Group();
      letterGroup.name = 'birthday-letter-envelope';
      const faceMat = new THREE.MeshStandardMaterial({ map: envTex, roughness: 0.86, metalness: 0, envMapIntensity: 0.55 });
      const edgeMat = new THREE.MeshStandardMaterial({ color: 0xe9dcc2, roughness: 0.9, metalness: 0 });
      const envelope = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.012, 0.2), [
        edgeMat, edgeMat, faceMat, edgeMat, edgeMat, edgeMat,
      ]);
      envelope.castShadow = true;
      envelope.receiveShadow = true;
      letterGroup.add(envelope);

      const wax = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.022, 0.004, 24),
        new THREE.MeshStandardMaterial({ color: 0xa8322a, roughness: 0.45 })
      );
      wax.position.set(0, 0.008, 0.002);
      letterGroup.add(wax);

      const letterBaseY = deskY + 0.002;
      letterGroup.position.set(-0.50, letterBaseY, -1.34);
      letterGroup.rotation.y = 0.3;
      scene.add(letterGroup);

      interact.register({
        id: 'birthday-letter',
        object: letterGroup,
        onHoverChange(on) {
          letterGroup.position.y = letterBaseY + (on ? 0.008 : 0);
          faceMat.emissive.setHex(on ? 0x2a1c0e : 0x000000);
        },
        onClick() {
          interact.focusCamera({
            position: new THREE.Vector3(-0.42, 1.24, -0.56),
            lookAt: new THREE.Vector3(-0.50, deskY + 0.02, -1.34),
            fov: 38,
          });
          window.BirthdayLetter.open({
            onClose() {
              interact.closeActive();
            },
          });
        },
        onClose() {
          window.BirthdayLetter.close();
        },
      });
    }

    // 生日旧报纸（书桌左前，默认 2008 年）
    if (window.BirthdayNewspaper) {
      let coverYear = 2008;
      const makeCoverTexture = (year) => {
        const canvas = window.BirthdayNewspaper.renderCover(year, { width: 1024, height: 1400 });
        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 8;
        return tex;
      };

      const coverTex = makeCoverTexture(coverYear);
      const coverMat = new THREE.MeshStandardMaterial({
        map: coverTex,
        roughness: 0.9,
        metalness: 0,
        envMapIntensity: 0.5,
      });
      const paperEdgeMat = new THREE.MeshStandardMaterial({ color: 0xe6dcc4, roughness: 0.92 });

      const paperGroup = new THREE.Group();
      paperGroup.name = 'birthday-old-newspaper';
      const paper = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.008, 0.46), [
        paperEdgeMat, paperEdgeMat, coverMat, paperEdgeMat, paperEdgeMat, paperEdgeMat,
      ]);
      paper.castShadow = true;
      paper.receiveShadow = true;
      paperGroup.add(paper);

      const paperBaseY = deskY + 0.003;
      paperGroup.position.set(-0.36, paperBaseY, -1.20);
      paperGroup.rotation.y = -0.12;
      scene.add(paperGroup);

      interact.register({
        id: 'birthday-newspaper',
        object: paperGroup,
        onHoverChange(on) {
          coverMat.emissive.setHex(on ? 0x2a1c0e : 0x000000);
          paperGroup.position.y = paperBaseY + (on ? 0.006 : 0);
        },
        onClick() {
          interact.focusCamera({
            position: new THREE.Vector3(-0.30, 1.30, -0.46),
            lookAt: new THREE.Vector3(-0.36, deskY + 0.01, -1.20),
            fov: 40,
          });
          window.BirthdayNewspaper.open({
            year: coverYear,
            onYearChange(y) {
              const next = makeCoverTexture(y);
              const old = coverMat.map;
              coverMat.map = next;
              coverMat.needsUpdate = true;
              if (old) old.dispose();
              coverYear = y;
            },
            onClose() {
              interact.closeActive();
            },
          });
        },
        onClose() {
          window.BirthdayNewspaper.close();
        },
      });
    }

    // Stage 3: sticky notes (8 ordinary + 2 hidden), same interact system.
    const stickyNotes = createStickyNotes(THREE, { scene, interact });

    // Stage 11 proof switch: ?hide=bed|desk|shelf (comma-separated for
    // several) hides that independent furniture group, everything else
    // stays — the acceptance test that these are real scene objects.
    const hide = new Set((new URLSearchParams(location.search).get('hide') || '').split(','));
    if (hide.has('bed')) {
      furniture.holders.bed.visible = false;
      bedding.visible = false;
    }
    if (hide.has('desk')) {
      furniture.holders.desk.visible = false;
      props.lampHolder.visible = false;
      props.vaseHolder.visible = false;
      // Desk-top smalls live directly under props.group; hide the ones
      // sitting on the desk footprint so nothing floats in mid-air.
      for (const child of props.group.children) {
        const p = child.position;
        if (p.x > -0.78 && p.x < 0.78 && p.z > -1.9 && p.z < -1.05 && p.y > 0.65) {
          child.visible = false;
        }
      }
    }
    if (hide.has('shelf')) furniture.holders.shelf.visible = false; // books ride along

    // Keep the swappable objects reachable for the next phase.
    window.room3d = { scene, camera, renderer, controls, mats, room, furniture, props, bedding, rug, stickyNotes };
    // Stage 3 test hooks (no on-screen UI): phase/cake state + return.
    window.__stage3 = {
      notes: stickyNotes,
      get phase() { return easterPhase; },
      get cakeActive() { return cakeActive; },
      returnToRoom,
      open: (id) => interact.open(id),
      get activeId() { return interact.activeId; },
    };

    if (new URLSearchParams(location.search).has('debug')) {
      console.table(
        Object.fromEntries(
          Object.entries(furniture.report).map(([k, v]) => [
            k,
            { w: v.size.x.toFixed(2), h: v.size.y.toFixed(2), d: v.size.z.toFixed(2) },
          ])
        )
      );
      console.log('camera distance', camera.position.z.toFixed(2));
      console.log('draw calls', renderer.info.render.calls, '| triangles', renderer.info.render.triangles);
    }

    overlay?.classList.add('is-hidden');

    // ?view=window — close viewpoint for checking the exterior layering.
    // Screenshot tooling only; no on-screen controls are added.
    const params = new URLSearchParams(location.search);
    if (params.get('view') === 'window') {
      windowView = true;
      camera.position.set(-0.18, 1.8, 0.62);
      camera.lookAt(-0.04, 1.7, -2.4);
    }
    // ?view=poster — close viewpoint for checking the character poster.
    if (params.get('view') === 'poster') {
      windowView = true;
      camera.position.set(2.16, 1.97, -0.28);
      camera.lookAt(2.38, 1.93, -1.85);
    }
    // ?view=bed — close viewpoint for checking bedding texture (stage 7).
    if (params.get('view') === 'bed') {
      windowView = true;
      camera.position.set(0.3, 1.55, 1.62);
      camera.lookAt(1.92, 0.58, -1.02);
    }
    // ?az=deg&pol=deg&dist=m — orbit viewpoint deep link / screenshot
    // tooling (stage 11). Azimuth is relative to the front view.
    if (params.has('az') || params.has('pol') || params.has('dist')) {
      controls.setView({
        azimuthDeg: params.has('az') ? Number(params.get('az')) : undefined,
        polarDeg: params.has('pol') ? Number(params.get('pol')) : undefined,
        radius: params.has('dist') ? Number(params.get('dist')) : undefined,
      });
      hint?.classList.add('is-hidden');
    }

    // Stage 3 test deep links: ?note=note-1 opens a note, ?cake jumps
    // straight into the cake scene. Normal visits are unaffected.
    const noteId = params.get('note');
    if (noteId) stickyNotes.openById(noteId);
    if (params.has('cake')) {
      controls.setEnabled(false);
      if (modeBtn) modeBtn.disabled = true;
      loadCake()
        .then(() => {
          enterCake();
          easterPhase = 'cake';
        })
        .catch(failEaster);
    }

    // ?still&t=seconds — deterministic single frame for screenshot tooling
    // (software renderers cannot sustain the animation loop). Normal
    // visitors always get the live loop below.
    if (params.has('still')) {
      const t = Number(params.get('t') || 0);
      const steps = Math.max(1, Math.round(t * 30));
      for (let i = 1; i <= steps; i += 1) room.exterior.update((t * i) / steps, t / steps);
      render();
      if (params.has('debug')) {
        console.log(
          'draw calls', renderer.info.render.calls,
          '| triangles', renderer.info.render.triangles,
          '| programs', renderer.info.programs?.length,
          '| exterior', JSON.stringify(room.exterior.stats)
        );
      }
      return;
    }

    // Falling petals + branch sway need a real animation loop (stage 2).
    const clock = new THREE.Clock();
    let debugLogged = false;
    const animate = () => {
      requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      updateEaster(dt);
      if (cakeActive && cake) {
        cake.update(dt);
        renderer.render(cake.scene, cake.camera);
      } else {
        if (!windowView) {
          if (interact.isBusy) interact.update(dt);
          else if (isFirstPerson) fpControls.update(dt);
          else controls.update(dt);
        }
        doll.update(dt);
        room.updateVisibility(camera, isFirstPerson);
        room.exterior.update(clock.elapsedTime, dt);
        render();
      }
      if (!debugLogged && params.has('debug')) {
        debugLogged = true;
        console.log(
          'draw calls', renderer.info.render.calls,
          '| triangles', renderer.info.render.triangles,
          '| programs', renderer.info.programs?.length,
          '| exterior', JSON.stringify(room.exterior.stats)
        );
      }
    };
    animate();
  })
  .catch((err) => {
    console.error(err);
    if (pct) pct.textContent = '加载失败，点这里重试';
    overlay?.addEventListener('click', () => location.reload(), { once: true });
  });

let windowView = false;
function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  camera.aspect = w / h;
  if (cake?.camera) {
    cake.camera.aspect = w / h;
    cake.camera.updateProjectionMatrix();
    cake.setAspect?.(w / h);
  }
  // Refit only until the visitor takes over the camera; after that a
  // resize must not yank their viewpoint back to the front.
  if (!windowView && !controls.interacted) {
    rig.fit();
    controls.syncHome();
  }
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);

function render() {
  renderer.render(scene, camera);
}

// Expose a one-shot render for screenshot tooling.
window.__renderOnce = render;
