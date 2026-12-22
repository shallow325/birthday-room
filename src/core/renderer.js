import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SCENE_MODE } from '../scene/materials.js';

export function createRenderer(container) {
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
    stencil: false,
    alpha: true,
    precision: 'highp',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setClearColor(0x000000, 0); // let the CSS backdrop show around the room
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const duskScene = SCENE_MODE === 'dusk'; // stage 8: C (dusk) is the default
  renderer.toneMappingExposure = duskScene ? 0.95 : 0.9; // stage 9: pendant on, keep white-wall headroom
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);
  return renderer;
}

/** Low-intensity image-based lighting so wood and glass have something to reflect. */
export function createEnvironment(renderer, scene) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envScene = new RoomEnvironment();
  const envRT = pmrem.fromScene(envScene, 0.04);
  scene.environment = envRT.texture;
  // Stage 8: dusk env 0.12 -> 0.10; the cool RoomEnvironment sheen was part
  // of why the unlit left wall read bright cold-grey at night.
  scene.environmentIntensity = SCENE_MODE === 'dusk' ? 0.16 : 0.25; // stage 9: pendant bounce
  envScene.dispose?.();
  pmrem.dispose();
  return envRT;
}
