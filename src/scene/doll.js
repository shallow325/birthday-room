/**
 * Independent 3D plushie doll placed on the rug near the bed.
 * Warm cream/caramel/terracotta palette matching the C-branch room.
 */
import * as THREE from 'three';

export function buildDoll() {
  const group = new THREE.Group();
  group.name = 'birthdayDoll';

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xe8d5be,
    roughness: 0.88,
    metalness: 0.02,
  });
  const earInnerMat = new THREE.MeshStandardMaterial({
    color: 0xd99b82,
    roughness: 0.85,
  });
  const scarfMat = new THREE.MeshStandardMaterial({
    color: 0xc26348,
    roughness: 0.78,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0x261d18,
    roughness: 0.4,
  });

  // Torso
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.115, 20, 16), bodyMat);
  torso.scale.set(1, 1.15, 0.92);
  torso.position.y = 0.13;
  torso.castShadow = true;
  torso.receiveShadow = true;
  group.add(torso);

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.098, 22, 18), bodyMat);
  head.position.set(0, 0.295, 0.01);
  head.castShadow = true;
  head.receiveShadow = true;
  group.add(head);

  // Ears
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.036, 14, 12), bodyMat);
    ear.position.set(side * 0.072, 0.375, 0.005);
    ear.castShadow = true;
    group.add(ear);

    const inner = new THREE.Mesh(new THREE.SphereGeometry(0.021, 12, 10), earInnerMat);
    inner.position.set(side * 0.072, 0.375, 0.022);
    group.add(inner);
  }

  // Snout + nose
  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.034, 14, 12), new THREE.MeshStandardMaterial({ color: 0xf4e8d8, roughness: 0.85 }));
  snout.scale.set(1.15, 0.85, 0.8);
  snout.position.set(0, 0.28, 0.092);
  group.add(snout);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 8), eyeMat);
  nose.position.set(0, 0.29, 0.116);
  group.add(nose);

  // Eyes
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.01, 10, 8), eyeMat);
    eye.position.set(side * 0.036, 0.312, 0.088);
    group.add(eye);
  }

  // Scarf
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.076, 0.02, 10, 22), scarfMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.set(0, 0.22, 0.005);
  scarf.castShadow = true;
  group.add(scarf);

  // Arms & legs
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.055, 6, 10), bodyMat);
    arm.position.set(side * 0.11, 0.155, 0.015);
    arm.rotation.z = side * 0.45;
    arm.castShadow = true;
    group.add(arm);

    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.05, 6, 10), bodyMat);
    leg.position.set(side * 0.06, 0.045, 0.055);
    leg.rotation.x = Math.PI / 2 - 0.25;
    leg.castShadow = true;
    group.add(leg);
  }

  // Place on the bed near the pillow/headboard side (clear of the Nailong poster)
  const baseY = 0.56;
  group.position.set(2.05, baseY, -1.48);
  group.rotation.y = -0.45;

  let bounceTime = 0;
  let bouncing = false;

  return {
    group,
    triggerBounce() {
      bouncing = true;
      bounceTime = 0;
    },
    setHover(on) {
      bodyMat.emissive.setHex(on ? 0x2b1d12 : 0x000000);
    },
    update(dt = 1 / 60) {
      if (!bouncing) return;
      bounceTime += dt;
      const t = bounceTime / 0.7;
      if (t >= 1) {
        bouncing = false;
        group.position.y = baseY;
        group.rotation.z = 0;
        return;
      }
      group.position.y = baseY + Math.sin(t * Math.PI * 2) * 0.045 * (1 - t);
      group.rotation.z = Math.sin(t * Math.PI * 4) * 0.08 * (1 - t);
    },
  };
}
