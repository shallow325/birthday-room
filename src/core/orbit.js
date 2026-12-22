/**
 * Orbit camera controls (stage 11).
 *
 * The vendored three.js copy ships without examples/jsm/controls, and we do
 * not download code from unknown sources, so this is a small self-written
 * equivalent of OrbitControls, tuned for a cutaway dollhouse room:
 *
 *   - drag (one finger)      rotate around the room centre
 *   - wheel / pinch          zoom
 *   - right-drag / shift-drag / two-finger drag   pan (clamped)
 *   - double-click / double-tap                   reset to the front view
 *
 * Rotation is deliberately limited (azimuth ±30°, polar 66°–93°): the room
 * is a front cutaway and the window view is a photo plane behind the back
 * wall, so swinging further would show the section faces and the edge of
 * the photo instead of the room. Within the limits the furniture parallax
 * and real 3D structure are clearly visible.
 */
import * as THREE from 'three';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function createOrbitControls(camera, domElement, target, options = {}) {
  const limits = {
    azimuth: options.azimuthDeg == null ? Infinity : THREE.MathUtils.degToRad(options.azimuthDeg),
    minPolar: THREE.MathUtils.degToRad(options.minPolarDeg ?? 66),
    maxPolar: THREE.MathUtils.degToRad(options.maxPolarDeg ?? 93),
    minRadius: options.minRadius ?? 1.2,
    maxRadius: options.maxRadius ?? 18,
    panBox: options.panBox ?? {
      min: new THREE.Vector3(-1.4, 0.5, -0.9),
      max: new THREE.Vector3(1.4, 2.0, 0.9),
    },
  };

  const homeTarget = target.clone();
  const homeOffset = camera.position.clone().sub(homeTarget);
  const home = new THREE.Spherical().setFromVector3(homeOffset);
  const theta0 = home.theta;

  // Goal state (input writes here) and current state (damped toward goal).
  const goal = { spherical: home.clone(), target: homeTarget.clone() };
  const current = { spherical: home.clone(), target: homeTarget.clone() };

  let enabled = true;
  let interacted = false;
  const pointers = new Map();
  let lastPinchDist = 0;
  let lastTapAt = 0;

  function markInteracted() {
    if (!interacted) {
      interacted = true;
      options.onFirstInteract?.();
    }
  }

  function clampGoal() {
    const s = goal.spherical;
    if (Number.isFinite(limits.azimuth)) {
      s.theta = clamp(s.theta, theta0 - limits.azimuth, theta0 + limits.azimuth);
    }
    s.phi = clamp(s.phi, limits.minPolar, limits.maxPolar);
    s.radius = clamp(s.radius, limits.minRadius, limits.maxRadius);
    goal.target.clamp(limits.panBox.min, limits.panBox.max);
  }

  function apply(state) {
    const offset = new THREE.Vector3().setFromSpherical(state.spherical);
    camera.position.copy(state.target).add(offset);
    camera.lookAt(state.target);
  }

  function rotateBy(dx, dy) {
    goal.spherical.theta -= dx * 0.0035;
    goal.spherical.phi -= dy * 0.0035;
    clampGoal();
  }

  function panBy(dx, dy) {
    // Screen-space pan: move the target along the camera's right/up axes.
    const scale = goal.spherical.radius * 0.0016;
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 1);
    goal.target.addScaledVector(right, -dx * scale);
    goal.target.addScaledVector(up, dy * scale);
    clampGoal();
  }

  function zoomBy(factor) {
    goal.spherical.radius *= factor;
    clampGoal();
  }

  function onPointerDown(e) {
    if (!enabled) return;
    domElement.setPointerCapture?.(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType, button: e.button, shift: e.shiftKey });
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      lastPinchDist = Math.hypot(a.x - b.x, a.y - b.y);
    }
    markInteracted();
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
      if (lastPinchDist > 0 && dist > 0) zoomBy(lastPinchDist / dist);
      lastPinchDist = dist;
      panBy(dx / 2, dy / 2); // two-finger drag pans gently
      return;
    }
    if (prev.button === 2 || prev.button === 1 || prev.shift) panBy(dx, dy);
    else rotateBy(dx, dy);
  }

  function onPointerUp(e) {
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
    markInteracted();
    zoomBy(Math.exp(e.deltaY * 0.0011));
  }

  function reset() {
    goal.spherical.copy(home);
    goal.target.copy(homeTarget);
  }

  domElement.addEventListener('pointerdown', onPointerDown);
  domElement.addEventListener('pointermove', onPointerMove);
  domElement.addEventListener('pointerup', onPointerUp);
  domElement.addEventListener('pointercancel', onPointerUp);
  domElement.addEventListener('wheel', onWheel, { passive: false });
  domElement.addEventListener('contextmenu', (e) => e.preventDefault());
  domElement.addEventListener('dblclick', () => {
    if (enabled) reset();
  });

  apply(current);

  return {
    get interacted() {
      return interacted;
    },
    /** Damped step; call once per frame with the frame delta in seconds. */
    update(dt = 1 / 60) {
      const k = 1 - Math.exp(-Math.max(dt, 0) * 9);
      current.spherical.theta += (goal.spherical.theta - current.spherical.theta) * k;
      current.spherical.phi += (goal.spherical.phi - current.spherical.phi) * k;
      current.spherical.radius += (goal.spherical.radius - current.spherical.radius) * k;
      current.target.lerp(goal.target, k);
      apply(current);
    },
    /** Snap to a viewpoint (screenshot tooling / deep links). Azimuth is
     *  relative to the default front view, polar is absolute from +Y. */
    setView({ azimuthDeg, polarDeg, radius } = {}) {
      if (azimuthDeg != null) goal.spherical.theta = theta0 + THREE.MathUtils.degToRad(azimuthDeg);
      if (polarDeg != null) goal.spherical.phi = THREE.MathUtils.degToRad(polarDeg);
      if (radius != null) goal.spherical.radius = radius;
      clampGoal();
      current.spherical.copy(goal.spherical);
      current.target.copy(goal.target);
      apply(current);
    },
    /** Re-read the home framing after the rig refits on resize. Only call
     *  before the user has interacted, so their viewpoint is never reset. */
    syncHome() {
      const offset = camera.position.clone().sub(homeTarget);
      home.setFromVector3(offset);
      goal.spherical.copy(home);
      current.spherical.copy(home);
      goal.target.copy(homeTarget);
      current.target.copy(homeTarget);
      apply(current);
    },
    setEnabled(v) {
      enabled = Boolean(v);
      if (!enabled) pointers.clear();
    },
    reset,
    state() {
      return {
        azimuthDeg: THREE.MathUtils.radToDeg(current.spherical.theta - theta0),
        polarDeg: THREE.MathUtils.radToDeg(current.spherical.phi),
        radius: current.spherical.radius,
        target: current.target.toArray(),
      };
    },
  };
}
