/**
 * Unified Raycaster interaction system:
 * - Hover detection with pointer cursor & optional hover callback
 * - Click/tap detection (distinguishes drag from click)
 * - Smooth camera focus-in / restore-out with cubic ease-out
 * - Guards against multi-trigger and duplicate clicks during animation
 */
import * as THREE from 'three';

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

export function createInteractionSystem(camera, domElement, options = {}) {
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const items = [];

  let hovered = null;
  let activeItem = null;
  let closingActive = false;
  let anim = null; // { fromPos, fromQuat, fromFov, toPos, toQuat, toFov, t, duration, onDone }
  let savedCam = null;
  let downPos = null;

  function setPointerFromEvent(e) {
    const rect = domElement.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  function findHit(e) {
    setPointerFromEvent(e);
    raycaster.setFromCamera(pointer, camera);
    const roots = items.map((it) => it.object);
    const hits = raycaster.intersectObjects(roots, true);
    if (!hits.length) return null;
    let obj = hits[0].object;
    while (obj) {
      const found = items.find((it) => it.object === obj);
      if (found) return found;
      obj = obj.parent;
    }
    return null;
  }

  function clearHover() {
    if (hovered) {
      hovered.onHoverChange?.(false);
      hovered = null;
      domElement.style.cursor = '';
    }
  }

  function startCameraTween(toPos, toQuat, toFov, duration, onDone) {
    anim = {
      fromPos: camera.position.clone(),
      fromQuat: camera.quaternion.clone(),
      fromFov: camera.fov,
      toPos: toPos.clone(),
      toQuat: toQuat.clone(),
      toFov,
      t: 0,
      duration,
      onDone,
    };
  }

  function onPointerMove(e) {
    if (anim || activeItem) {
      clearHover();
      return;
    }
    const hit = findHit(e);
    if (hit !== hovered) {
      hovered?.onHoverChange?.(false);
      hovered = hit;
      hovered?.onHoverChange?.(true);
      domElement.style.cursor = hovered ? 'pointer' : '';
    }
  }

  function onPointerDown(e) {
    if (anim || activeItem) return;
    downPos = { x: e.clientX, y: e.clientY };
  }

  function onPointerUp(e) {
    if (!downPos || anim || activeItem) {
      downPos = null;
      return;
    }
    const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
    downPos = null;
    if (dist > 6) return; // drag, not click

    const hit = findHit(e);
    if (!hit) return;
    clearHover();
    activeItem = hit;
    options.onFocusStart?.();
    hit.onClick?.();
  }

  domElement.addEventListener('pointermove', onPointerMove);
  domElement.addEventListener('pointerdown', onPointerDown);
  domElement.addEventListener('pointerup', onPointerUp);

  return {
    register(item) {
      items.push(item);
      return item;
    },
    // Stage 3: open a registered item by id (deep links / tests, e.g. ?note=note-1).
    // Same guards as a real click: one active item at a time, no re-entry.
    open(id) {
      if (anim || activeItem) return false;
      const item = items.find((it) => it.id === id);
      if (!item) return false;
      clearHover();
      activeItem = item;
      options.onFocusStart?.();
      item.onClick?.();
      return true;
    },
    get activeId() {
      return activeItem?.id ?? null;
    },
    get isBusy() {
      return Boolean(anim || activeItem);
    },
    focusCamera({ position, lookAt, fov = camera.fov, duration = 0.65, onDone }) {
      savedCam = {
        pos: camera.position.clone(),
        quat: camera.quaternion.clone(),
        fov: camera.fov,
      };
      const m = new THREE.Matrix4().lookAt(position, lookAt, camera.up);
      const toQuat = new THREE.Quaternion().setFromRotationMatrix(m);
      startCameraTween(position, toQuat, fov, duration, onDone);
    },
    closeActive(duration = 0.55) {
      // Allow closing while the focus-in tween is still running (savedCam is
      // still set); only ignore calls during an in-progress restore tween.
      if (!activeItem || closingActive || (anim && !savedCam)) return;
      closingActive = true;
      const closing = activeItem;
      closing.onClose?.();
      closingActive = false;
      if (savedCam) {
        const target = savedCam;
        savedCam = null;
        startCameraTween(target.pos, target.quat, target.fov, duration, () => {
          activeItem = null;
          options.onFocusEnd?.();
        });
      } else {
        activeItem = null;
        options.onFocusEnd?.();
      }
    },
    update(dt = 1 / 60) {
      if (!anim) return;
      anim.t += Math.min(dt, 0.05) / anim.duration;
      const k = easeOutCubic(Math.min(anim.t, 1));
      camera.position.lerpVectors(anim.fromPos, anim.toPos, k);
      camera.quaternion.slerpQuaternions(anim.fromQuat, anim.toQuat, k);
      const nextFov = THREE.MathUtils.lerp(anim.fromFov, anim.toFov, k);
      if (Math.abs(camera.fov - nextFov) > 0.01) {
        camera.fov = nextFov;
        camera.updateProjectionMatrix();
      }
      if (anim.t >= 1) {
        const done = anim.onDone;
        anim = null;
        done?.();
      }
    },
  };
}
