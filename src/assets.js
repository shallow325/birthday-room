/**
 * Asset manifest + loader.
 * Every mesh asset is a CC0 model from Poly Haven, packed to GLB with WebP
 * textures (see tools/pack-models.mjs). Surface maps come from ambientCG (CC0).
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const MODEL_DIR = 'assets/models';
const TEX_DIR = 'assets/textures';
const POSTER_DIR = 'assets/posters';

// Stage 1: bed / nightstand / desk / chair / bookshelf are procedural oak
// furniture (src/scene/furniture.js) for a unified style, so their GLBs are
// no longer loaded. The files stay in assets/models for rollback.
export const MODEL_FILES = {
  lantern: 'Lantern_01.glb',
  deskLamp: 'desk_lamp_arm_01.glb',
  plant: 'potted_plant_02.glb',
  vase: 'ceramic_vase_01.glb',
};

const TEXTURE_FILES = [
  ['floorColor', `${TEX_DIR}/floor/color.webp`, true],
  ['floorNormal', `${TEX_DIR}/floor/normal.webp`, false],
  ['floorRough', `${TEX_DIR}/floor/rough.webp`, false],
  ['wallColor', `${TEX_DIR}/wall/color.webp`, true],
  ['wallNormal', `${TEX_DIR}/wall/normal.webp`, false],
  ['wallRough', `${TEX_DIR}/wall/rough.webp`, false],
  // Stage 3 rework: user-supplied photos. The Mt Fuji cherry-blossom lake
  // photo is the window view; the other five are framed wall posters.
  ['windowPhoto', `${POSTER_DIR}/window-fuji.jpg`, true],
  ['posterLake', `${POSTER_DIR}/poster-lake.jpg`, true],
  ['posterPeak', `${POSTER_DIR}/poster-peak.jpg`, true],
  ['posterMilkyway', `${POSTER_DIR}/poster-milkyway.jpg`, true],
  ['posterForest', `${POSTER_DIR}/poster-forest.jpg`, true],
  ['posterDusk', `${POSTER_DIR}/poster-dusk.jpg`, true],
  // Stage 4: the yellow character poster for the bed-head slot.
  ['posterNailong', `${POSTER_DIR}/poster-nailong.jpg`, true],
];

/**
 * @param {(loaded:number,total:number)=>void} onProgress
 * @returns {Promise<{models:Record<string,THREE.Group>, textures:Record<string,THREE.Texture>}>}
 */
export function loadAssets(onProgress) {
  const manager = new THREE.LoadingManager();
  const gltfLoader = new GLTFLoader(manager);
  const texLoader = new THREE.TextureLoader(manager);

  const total = TEXTURE_FILES.length + Object.keys(MODEL_FILES).length;
  let loaded = 0;
  const bump = () => {
    loaded += 1;
    onProgress?.(loaded, total);
  };

  const texPromises = TEXTURE_FILES.map(
    ([key, url, isColor]) =>
      // TextureLoader reports completion through its callback only — it does not
      // dispatch a 'load' event on the texture — so the promise is built here.
      new Promise((resolve) => {
        const tex = texLoader.load(
          url,
          (t) => {
            bump();
            resolve([key, t]);
          },
          undefined,
          () => {
            bump();
            resolve([key, null]);
          }
        );
        tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.anisotropy = 16;
      }).then((entry) => entry)
  );

  const modelPromises = Object.entries(MODEL_FILES).map(([key, file]) =>
    gltfLoader.loadAsync(`${MODEL_DIR}/${file}`).then((gltf) => {
      bump();
      return [key, gltf.scene];
    })
  );

  return Promise.all([Promise.all(texPromises), Promise.all(modelPromises)]).then(
    ([texEntries, modelEntries]) => ({
      textures: Object.fromEntries(texEntries),
      models: Object.fromEntries(modelEntries),
    })
  );
}
