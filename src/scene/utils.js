import * as THREE from 'three';

/** Soft radial falloff used as a contact-shadow decal under furniture. */
let shadowTexture = null;
export function getContactShadowTexture() {
  if (shadowTexture) return shadowTexture;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(0,0,0,1)');
  g.addColorStop(0.45, 'rgba(0,0,0,0.68)');
  g.addColorStop(0.78, 'rgba(0,0,0,0.16)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  shadowTexture = new THREE.CanvasTexture(canvas);
  shadowTexture.colorSpace = THREE.SRGBColorSpace;
  return shadowTexture;
}

/**
 * A flat dark ellipse just above the floor. Real shadow maps handle directional
 * light; this fills in the ambient occlusion they cannot express.
 */
export function addContactShadow(parent, width, depth, { opacity = 0.3, y = 0.03 } = {}) {
  const geo = new THREE.PlaneGeometry(width, depth);
  const mat = new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    transparent: true,
    opacity,
    depthWrite: false,
    color: 0x2a1d12,
    blending: THREE.NormalBlending,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  mesh.renderOrder = 3;
  parent.add(mesh);
  return mesh;
}

/** Ground a loaded model on y=0 and return its world-space size. */
export function groundModel(object) {
  const box = new THREE.Box3().setFromObject(object);
  object.position.y -= box.min.y;
  const size = new THREE.Vector3();
  box.getSize(size);
  return size;
}

/**
 * Turn on shadow casting/receiving and give every material a sane env response.
 *
 * `tint` multiplies the base colour of every material in the object. It is the
 * cheapest way to pull a whole asset into the room's palette: a piece that
 * faces away from the sun only receives the cool ambient term, and without a
 * nudge its neutral albedo drifts towards grey-blue and reads as painted
 * stone rather than timber.
 */
export function prepareMeshes(object, { castShadow = true, receiveShadow = true, tint = null } = {}) {
  object.traverse((child) => {
    if (!child.isMesh) return;
    child.castShadow = castShadow;
    child.receiveShadow = receiveShadow;
    const mats = Array.isArray(child.material) ? child.material : [child.material];
    for (const m of mats) {
      if (!m) continue;
      if (m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) {
        m.envMapIntensity = Math.min(m.envMapIntensity ?? 1, 0.55);
        if (m.roughness !== undefined) m.roughness = Math.max(m.roughness, 0.55);
        if (tint) m.color.multiply(tint);
      }
      // Models exported with alpha-blended leaves need the depth-safe path.
      if (m.transparent && m.alphaTest === 0) m.alphaTest = 0.02;
    }
  });
}
