/**
 * First-person camera controls: stand inside the room, look around 360°
 * continuously (yaw) and ±60° vertically (pitch), with smooth damping
 * and FOV zoom.
 */
import * as THREE from 'three';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function createFirstPersonControls(camera, domElement, options = {}) {
  const standPos = (options.position ?? new THREE.Vector3(0, 1.55, 0.9)).clone();
  const maxPitch = THREE.MathUtils.degToRad(options.maxPitchDeg ?? 60);
  const minFov = options.minFov ?? 20;
  const maxFov = options.maxFov ?? 75;
  const defaultFov = options.defaultFov ?? 52;

  let enabled = false;
  const goal = { yaw: 0, pitch: 0, fov: defaultFov };
  const current = { yaw: 0, pitch: 0, fov: defaultFov };

  const pointers = new Map();
  let lastPinchDist = 0;
  let lastTapAt = 0;

  function apply() {
    camera.position.copy(standPos);
    camera.rotation.set(current.pitch, current.yaw, 0, 'YXZ');
    if (Math.abs(camera.fov - current.fov) > 0.01) {
      camera.fov = current.fov;
      camera.updateProjectionMatrix();
    }
  }

  function reset() {
    goal.yaw = 0;
    goal.pitch = 0;
    goal.fov = defaultFov;
  }

  function onPointerDown(e) {
    if (!enabled) return;
    domElement.setPointerCapture?.(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      lastPinchDist = Math.hypot(a.x - b.x, a.y - b.y);
    }
  }

  function onPointerMove(e) {
    if (!enabled) return;
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    pointers.set(e.pointerId, { ...prev, x: e.clientX, y: e.clientY });

    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (lastPinchDist > 0 && dist > 0) {
        goal.fov = clamp(goal.fov * (lastPinchDist / dist), minFov, maxFov);
      }
      lastPinchDist = dist;
      return;
    }

    goal.yaw += dx * 0.0032;
    goal.pitch = clamp(goal.pitch + dy * 0.0028, -maxPitch, maxPitch);
  }

  function onPointerUp(e) {
    if (!enabled) return;
    const wasTap = pointers.size === 1 && e.type === 'pointerup';
    pointers.delete(e.pointerId);
    if (pointers.size < 2) lastPinchDist = 0;
    if (wasTap && e.pointerType === 'touch') {
      const now = performance.now();
      if (now - lastTapAt < 320) reset();
      lastTapAt = now;
    }
  }

  function onWheel(e) {
    if (!enabled) return;
    e.preventDefault();
    goal.fov = clamp(goal.fov * Math.exp(e.deltaY * 0.0011), minFov, maxFov);
  }

  function onDblClick() {
    if (!enabled) return;
    reset();
  }

  domElement.addEventListener('pointerdown', onPointerDown);
  domElement.addEventListener('pointermove', onPointerMove);
  domElement.addEventListener('pointerup', onPointerUp);
  domElement.addEventListener('pointercancel', onPointerUp);
  domElement.addEventListener('wheel', onWheel, { passive: false });
  domElement.addEventListener('dblclick', onDblClick);

  return {
    enter() {
      enabled = true;
      pointers.clear();
      reset();
      current.yaw = goal.yaw;
      current.pitch = goal.pitch;
      current.fov = goal.fov;
      camera.fov = current.fov;
      camera.updateProjectionMatrix();
      apply();
    },
    exit() {
      enabled = false;
      pointers.clear();
    },
    update(dt = 1 / 60) {
      if (!enabled) return;
      const k = 1 - Math.exp(-Math.max(dt, 0) * 10);
      current.yaw += (goal.yaw - current.yaw) * k;
      current.pitch += (goal.pitch - current.pitch) * k;
      current.fov += (goal.fov - current.fov) * k;
      apply();
    },
    reset,
  };
}
