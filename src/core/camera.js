/**
 * Fixed front-facing camera for the cutaway.
 * The distance is solved so the whole room fits inside the frame with a margin,
 * which keeps furniture off the edges at any window aspect ratio.
 */
import * as THREE from 'three';

const FOV = 33;
const CAMERA_Y = 1.52;
const TARGET = new THREE.Vector3(0, 1.22, -0.1);
const MARGIN_X = 0.012; // stage 10: ceiling included in bounds, tighten so the room fills the frame
const MARGIN_Y = 0.008;

export function createCameraRig(renderer, bounds) {
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60);

  const corners = [];
  for (const x of [bounds.min.x, bounds.max.x]) {
    for (const y of [bounds.min.y, bounds.max.y]) {
      for (const z of [bounds.min.z, bounds.max.z]) {
        corners.push(new THREE.Vector3(x, y, z));
      }
    }
  }

  const v = new THREE.Vector3();

  function fitsAt(distance) {
    camera.position.set(TARGET.x, CAMERA_Y, TARGET.z + distance);
    camera.lookAt(TARGET);
    camera.updateMatrixWorld(true);
    camera.updateProjectionMatrix();
    for (const c of corners) {
      v.copy(c).project(camera);
      if (Math.abs(v.x) > 1 - MARGIN_X || Math.abs(v.y) > 1 - MARGIN_Y) return false;
    }
    return true;
  }

  function fit() {
    const size = renderer.getSize(new THREE.Vector2());
    camera.aspect = size.x / size.y;
    camera.updateProjectionMatrix();

    let lo = 2;
    let hi = 40;
    for (let i = 0; i < 26; i += 1) {
      const mid = (lo + hi) / 2;
      if (fitsAt(mid)) hi = mid;
      else lo = mid;
    }
    fitsAt(hi);
    return hi;
  }

  fit();

  return { camera, fit, target: TARGET };
}
