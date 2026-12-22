/* ==========================================================================
   第三阶段 · 独立 3D 生日蛋糕场景模块（stage3 / cake.js）—— 粒子蛋糕版
   --------------------------------------------------------------------------
   视觉：整座蛋糕（两层圆柱轮廓 + 顶面 + 边缘高光带 + 盘子光环）、数字蜡烛「1」「8」、
        火焰，全部由金色/暖白粒子点云构成（additive、twinkle、尺寸随透视变化、景深衰减），
        无实体奶油/水果/蜡体材质。流程：散乱金粒子缓旋 -> 分层聚成蛋糕轮廓 ->
        数字 18 粒子升起聚成 -> 两朵粒子火焰先后点燃 -> 闪粉/光斑 + 少量烟花 -> 约 9s 回调。

   用法（主项目接入时）：
     import * as THREE from 'three';
     import { createCakeScene } from './modules/stage3/cake.js';
     const cake = createCakeScene(THREE, renderer);
     cake.onTextReady = () => { /* 主项目用 DOM 显示祝福文字 *\/ };
     cake.setAspect(width / height);   // 每次尺寸变化时调用，保证竖屏不裁切
     cake.start();                     // 开始时间线（可重复调用，重置全部状态）
     // 每帧： cake.update(dt); renderer.render(cake.scene, cake.camera);
     // 销毁： cake.dispose();

   约定：
   - 模块内部不创建 renderer、不 requestAnimationFrame、不监听窗口事件；
   - 仅使用传入的 THREE（vendor r170）与传入的 renderer（仅用于读取绘制缓冲高度以适配点精灵尺寸）；
   - 桌面约 1.0 万蛋糕粒子 + 2×260 火焰粒子，移动端自动降档；
   - 所有几何/材质/纹理在 dispose() 中释放。
   ========================================================================== */

const TAU = Math.PI * 2;
const DEG2RAD = Math.PI / 180;

/* ---------- 时间线节点（秒） ---------- */
const T_APPEAR = 0.05;          // 散乱金粒子浮现
const T_PLATE = 1.75;           // 盘子光环开始聚成
const T_T1 = 1.90;              // 下层蛋糕壁 / 边缘
const T_T1_TOP = 2.20;          // 下层顶面
const T_T2 = 2.35;              // 上层蛋糕壁 / 边缘
const T_T2_TOP = 2.65;          // 上层顶面
const T_SPARK = 3.00;           // 周围闪粉光斑
const T_DIGIT_1 = 3.95;         // 数字「1」粒子升起聚成
const T_DIGIT_8 = 4.15;         // 数字「8」粒子升起聚成
const T_IGNITE_1 = 5.50;        // 点燃「1」
const T_IGNITE_8 = 6.25;        // 点燃「8」
const T_FIREWORKS = [6.80, 7.45, 8.10];
const T_TEXT = 9.0;             // 触发 onTextReady

/* ---------- 蛋糕关键尺寸（世界单位） ---------- */
const PLATE_R = 1.52;
const PLATE_Y = 0.035;
const T1_R = 1.18;
const T1_BASE = 0.08;
const T1_TOP = 0.68;
const T2_R = 0.84;
const T2_BASE = 0.68;
const T2_TOP = 1.18;
const DIGIT_H = 0.58;
const DIGIT_DEPTH = 0.19;
const CANDLE_BASE_Y = T2_TOP - 0.002;
const CANDLE_X1 = -0.25;
const CANDLE_X8 = 0.25;
const FLAME_BASE_Y = CANDLE_BASE_Y + DIGIT_H + 0.03;
const FLAME_POS_1 = [-0.232, FLAME_BASE_Y, 0];
const FLAME_POS_8 = [0.25, FLAME_BASE_Y, 0];

export function createCakeScene(THREE, renderer) {
  const doc = typeof document !== 'undefined' ? document : null;

  /* ======================================================================
     工具：确定性随机 / 缓动 / 移动端降档
     ====================================================================== */
  let _seed = 0x18c0ffee;
  function rnd() {
    _seed = (Math.imul(_seed, 1664525) + 1013904223) >>> 0;
    return _seed / 4294967296;
  }
  function rand(a, b) { return a + (b - a) * rnd(); }
  function pick(arr) { return arr[Math.min(arr.length - 1, Math.floor(rnd() * arr.length))]; }

  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const easeOutCubic = (t) => 1 - Math.pow(1 - clamp01(t), 3);
  const easeOutBack = (t) => {
    t = clamp01(t);
    const c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  };

  /** 移动端 / 小屏自动降档（只影响粒子数量，不影响时间线） */
  function detectQuality() {
    try {
      const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
      const nav = typeof navigator !== 'undefined' ? navigator : null;
      const touch = nav && nav.maxTouchPoints > 0;
      const small = typeof screen !== 'undefined' && Math.min(screen.width || 2000, screen.height || 2000) <= 820;
      if (coarse || (touch && small)) return 0.55;
    } catch (err) { /* 忽略 */ }
    return 1;
  }
  const Q = detectQuality();
  const N = (n) => Math.max(12, Math.round(n * Q));

  const textures = [];

  /* ======================================================================
     程序化贴图（光晕 / 背景 / 地面暖光）
     ====================================================================== */
  function makeGlowTexture() {
    const c = doc.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.2, 'rgba(255,255,255,0.66)');
    grd.addColorStop(0.48, 'rgba(255,255,255,0.2)');
    grd.addColorStop(0.76, 'rgba(255,255,255,0.05)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    textures.push(t);
    return t;
  }

  function makeBackdropTexture() {
    const c = doc.createElement('canvas');
    c.width = c.height = 512;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(256, 272, 8, 256, 264, 368);
    grd.addColorStop(0, '#1e1024');
    grd.addColorStop(0.36, '#140c1a');
    grd.addColorStop(0.7, '#0a0610');
    grd.addColorStop(1, '#040308');
    g.fillStyle = grd;
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 60; i++) {
      const x = rand(40, 472), y = rand(40, 420), r = rand(1, 2.2);
      g.fillStyle = `rgba(255,205,150,${rand(0.012, 0.05).toFixed(3)})`;
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    textures.push(t);
    return t;
  }

  function makeFloorGlowTexture() {
    const c = doc.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    grd.addColorStop(0, 'rgba(255,176,104,0.5)');
    grd.addColorStop(0.3, 'rgba(255,140,80,0.2)');
    grd.addColorStop(0.62, 'rgba(255,120,70,0.05)');
    grd.addColorStop(1, 'rgba(255,110,60,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    textures.push(t);
    return t;
  }

  /* ======================================================================
     场景 / 相机
     ====================================================================== */
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x050409);

  const camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.1, 90);
  const camTarget = new THREE.Vector3(0, 1.0, 0);
  const CAM_ELEV = 0.17;
  const CAM_FLAT = 0.985;
  let camDist = 5.2;

  // 构图关键点：盘沿、蛋糕轮廓、数字 18、火焰顶
  const fitPts = [
    [1.57, 0.03, 1.1], [-1.57, 0.03, 1.1], [1.57, 0.03, -1.1], [-1.57, 0.03, -1.1],
    [1.5, 0.03, 1.5], [-1.5, 0.03, 1.5], [1.5, 0.03, -1.5], [-1.5, 0.03, -1.5],
    [1.2, 0.4, 1.2], [-1.2, 0.4, 1.2],
    [0, 2.06, 0], [-0.3, 2.03, 0], [0.3, 2.03, 0],
    [0, 1.79, 0.1], [-0.5, 1.76, 0.1], [0.5, 1.76, 0.1],
    [0, 1.3, -0.86],
  ].map((p) => new THREE.Vector3(p[0], p[1], p[2]));
  const _v = new THREE.Vector3();

  function applyCamera(t) {
    // 极轻微的呼吸摆动，让粒子云的透视厚度更可感，但不破坏构图
    const yaw = Math.sin(t * 0.22) * 0.024 + Math.sin(t * 0.13 + 1.3) * 0.008;
    const se = Math.sin(yaw), ce = Math.cos(yaw);
    camera.position.set(
      camTarget.x + se * CAM_FLAT * camDist,
      camTarget.y + CAM_ELEV * camDist,
      camTarget.z + ce * CAM_FLAT * camDist
    );
    camera.lookAt(camTarget);
    camera.updateMatrixWorld(true);
  }

  /**
   * 按视口比例拟合相机距离：关键点做 NDC 投影校验。
   * 竖屏时允许盘子边缘贴近画面两侧（x 余量 0.985），让蛋糕占比更大，同时保证不裁切。
   */
  function setAspect(aspect) {
    aspect = Number(aspect);
    if (!isFinite(aspect) || aspect <= 0) aspect = 16 / 9;
    aspect = Math.max(0.25, aspect);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();

    const mxLim = aspect < 0.8 ? 0.985 : 0.9;
    const myLim = 0.88;
    const tanH = Math.tan(camera.fov * 0.5 * DEG2RAD);
    const needH = 2.1 / (2 * tanH);
    const needW = 1.57 / (tanH * aspect * 0.96);
    let dist = Math.max(4.4, Math.max(needH, needW) + 1.5);

    for (let i = 0; i < 44; i++) {
      camera.position.set(camTarget.x, camTarget.y + CAM_ELEV * dist, camTarget.z + CAM_FLAT * dist);
      camera.lookAt(camTarget);
      camera.updateMatrixWorld(true);
      camera.updateProjectionMatrix();
      let mx = 0, my = 0;
      for (let k = 0; k < fitPts.length; k++) {
        _v.copy(fitPts[k]).project(camera);
        mx = Math.max(mx, Math.abs(_v.x));
        my = Math.max(my, Math.abs(_v.y));
      }
      const worst = Math.max(mx / mxLim, my / myLim);
      if (worst > 1.0) {
        dist *= 1 + Math.min(0.2, (worst - 1) * 0.9 + 0.006);
      } else if (worst < 0.9) {
        dist = Math.max(4.4, dist * 0.97);
      } else {
        break;
      }
    }
    camDist = dist;
    applyCamera(0);
    camera.updateProjectionMatrix();
    return dist;
  }

  let initAspect = 16 / 9;
  if (renderer && renderer.getSize) {
    const sz = new THREE.Vector2();
    renderer.getSize(sz);
    if (sz.x > 0 && sz.y > 0) initAspect = sz.x / sz.y;
  }
  setAspect(initAspect);

  /* ======================================================================
     共享：光晕贴图 / 背景 / 地面暖光 / 粒子调色板
     ====================================================================== */
  const glowTex = makeGlowTexture();

  const backdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(80, 46),
    new THREE.MeshBasicMaterial({ map: makeBackdropTexture(), depthWrite: false, toneMapped: false })
  );
  backdrop.position.set(0, 1.6, -6.2);
  backdrop.renderOrder = -10;
  scene.add(backdrop);

  const floorGlowMat = new THREE.MeshBasicMaterial({
    map: makeFloorGlowTexture(),
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const floorGlow = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), floorGlowMat);
  floorGlow.rotation.x = -Math.PI / 2;
  floorGlow.position.set(0, 0.004, 0);
  floorGlow.renderOrder = -5;
  scene.add(floorGlow);

  const C_DEEP = new THREE.Color(0xff9a2e);
  const C_GOLD = new THREE.Color(0xffbf55);
  const C_LIGHT = new THREE.Color(0xffd98c);
  const C_CHAMP = new THREE.Color(0xfff0c6);
  const C_IVORY = new THREE.Color(0xfff7e2);

  const WALL_COLORS = [[C_GOLD, 0.52], [C_LIGHT, 0.28], [C_DEEP, 0.12], [C_CHAMP, 0.08]];
  const EDGE_COLORS = [[C_CHAMP, 0.48], [C_LIGHT, 0.34], [C_IVORY, 0.18]];
  const PLATE_COLORS = [[C_GOLD, 0.42], [C_LIGHT, 0.34], [C_CHAMP, 0.24]];
  const DIGIT_FILL_COLORS = [[C_LIGHT, 0.42], [C_GOLD, 0.2], [C_CHAMP, 0.26], [C_IVORY, 0.12]];
  const DIGIT_EDGE_COLORS = [[C_CHAMP, 0.5], [C_LIGHT, 0.28], [C_IVORY, 0.22]];
  const SPARK_COLORS = [[C_CHAMP, 0.42], [C_LIGHT, 0.38], [C_IVORY, 0.2]];

  function pickColor(table) {
    let r = rnd();
    for (let i = 0; i < table.length; i++) {
      r -= table[i][1];
      if (r <= 0) return table[i][0];
    }
    return table[table.length - 1][0];
  }

  /* ======================================================================
     粒子点云：蛋糕主体 + 盘子光环 + 数字 18（同一个 Points，一次 draw call）
     ====================================================================== */
  const P = {
    target: [], start: [], t0: [], dur: [], size: [], phase: [], tw: [],
    swirl: [], arc: [], jit: [], spark: [], color: [],
  };

  // 开场散粒子的参考相机（按创建时已拟合的机位采样视锥内的均匀分布，透视下才不会堆在中心）
  const REF_POS = new THREE.Vector3(camTarget.x, camTarget.y + CAM_ELEV * camDist, camTarget.z + CAM_FLAT * camDist);
  const REF_FWD = new THREE.Vector3(camTarget.x - REF_POS.x, camTarget.y - REF_POS.y, camTarget.z - REF_POS.z).normalize();
  const REF_RIGHT = new THREE.Vector3(1, 0, 0);
  const REF_UP = new THREE.Vector3().crossVectors(REF_RIGHT, REF_FWD).normalize();
  const REF_TAN = Math.tan(camera.fov * 0.5 * DEG2RAD);
  const REF_ASPECT = Math.max(0.9, Math.min(2.0, camera.aspect || 1.78));

  function scatterStart() {
    // 在参考视锥内按屏幕坐标均匀撒点：开场是满屏零散金粒，再向中心收拢
    const d = rand(3.3, 9.2);
    const sx = rand(-1.18, 1.18);
    const sy = rand(-1.1, 1.1);
    const hh = d * REF_TAN;
    const hw = hh * REF_ASPECT;
    return [
      REF_POS.x + REF_FWD.x * d + REF_RIGHT.x * sx * hw + REF_UP.x * sy * hh,
      REF_POS.y + REF_FWD.y * d + REF_RIGHT.y * sx * hw + REF_UP.y * sy * hh,
      REF_POS.z + REF_FWD.z * d + REF_RIGHT.z * sx * hw + REF_UP.z * sy * hh,
    ];
  }

  function addP(tx, ty, tz, o) {
    const s = o.start || scatterStart();
    P.target.push(tx, ty, tz);
    P.start.push(s[0], s[1], s[2]);
    P.t0.push(o.t0);
    P.dur.push(o.dur);
    P.size.push(o.size);
    P.phase.push(o.phase != null ? o.phase : rnd());
    P.tw.push(o.tw != null ? o.tw : rand(1.2, 3.8));
    P.swirl.push(o.swirl != null ? o.swirl : (rnd() < 0.5 ? -1 : 1) * rand(0.7, 2.2));
    P.arc.push(o.arc != null ? o.arc : rand(-0.35, 0.55));
    P.jit.push(o.jit != null ? o.jit : rand(0.003, 0.010));
    P.spark.push(o.spark || 0);
    const c = o.color;
    P.color.push(c.r, c.g, c.b);
  }

  /* ---------- 盘子光环：三道同心光环 + 稀疏盘面 ---------- */
  function addPlateRing(radius, y, count, sizeA, sizeB, dur) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + rand(-0.012, 0.012);
      const r = radius + rand(-0.01, 0.01);
      addP(Math.cos(a) * r, y + rand(-0.006, 0.006), Math.sin(a) * r, {
        t0: T_PLATE + rnd() * 0.5,
        dur: dur,
        size: rand(sizeA, sizeB),
        color: pickColor(PLATE_COLORS),
        tw: rand(1.0, 3.4),
        spark: rnd() < 0.16 ? 1 : 0,
        jit: rand(0.002, 0.006),
        arc: rand(-0.15, 0.25),
      });
    }
  }
  addPlateRing(PLATE_R, PLATE_Y, N(520), 0.026, 0.05, 1.05);
  addPlateRing(1.44, PLATE_Y + 0.012, N(280), 0.022, 0.04, 1.0);
  addPlateRing(1.3, PLATE_Y + 0.008, N(190), 0.02, 0.036, 0.95);
  // 盘面稀疏星尘
  for (let i = 0; i < N(240); i++) {
    const a = rnd() * TAU;
    const r = Math.sqrt(rnd()) * 1.46;
    addP(Math.cos(a) * r, 0.02 + rand(-0.01, 0.01), Math.sin(a) * r, {
      t0: T_PLATE + 0.15 + rnd() * 0.5,
      dur: rand(0.8, 1.05),
      size: rand(0.016, 0.03),
      color: pickColor(PLATE_COLORS),
      tw: rand(1.0, 3.6),
      spark: rnd() < 0.22 ? 1 : 0,
      jit: rand(0.002, 0.006),
      arc: rand(-0.1, 0.2),
    });
  }

  /* ---------- 圆柱侧壁：上下边缘加密，形成轮廓高光带 ---------- */
  function addWall(radius, yBase, yTop, count, tStart, tStagger) {
    for (let i = 0; i < count; i++) {
      const a = rnd() * TAU;
      const u = rnd();
      let y;
      if (u < 0.28) y = lerp(yBase, yBase + 0.07, rnd());
      else if (u < 0.56) y = lerp(yTop - 0.07, yTop, rnd());
      else y = lerp(yBase, yTop, rnd());
      const r = radius + rand(-0.014, 0.014);
      addP(Math.cos(a) * r, y, Math.sin(a) * r, {
        t0: tStart + rnd() * tStagger,
        dur: rand(0.85, 1.1),
        size: rand(0.021, 0.042),
        color: pickColor(WALL_COLORS),
        tw: rand(1.2, 4.0),
        spark: rnd() < 0.05 ? 1 : 0,
        jit: rand(0.003, 0.010),
        arc: rand(-0.35, 0.55),
      });
    }
  }

  /* ---------- 水平光环（顶/底边缘高光带） ---------- */
  function addRimRing(radius, y, count, tStart, tStagger, sizeA, sizeB) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + rand(-0.015, 0.015);
      const r = radius + rand(-0.008, 0.008);
      addP(Math.cos(a) * r, y + rand(-0.006, 0.006), Math.sin(a) * r, {
        t0: tStart + rnd() * tStagger,
        dur: rand(0.85, 1.12),
        size: rand(sizeA, sizeB),
        color: pickColor(EDGE_COLORS),
        tw: rand(1.4, 4.4),
        spark: rnd() < 0.14 ? 1 : 0,
        jit: rand(0.002, 0.007),
        arc: rand(-0.3, 0.45),
      });
    }
  }

  /* ---------- 下层蛋糕 ---------- */
  addWall(T1_R, T1_BASE, T1_TOP, N(2700), T_T1, 0.5);
  addRimRing(T1_R, T1_BASE, N(480), T_T1, 0.45, 0.026, 0.048);
  addRimRing(T1_R, T1_TOP, N(560), T_T1 + 0.08, 0.45, 0.028, 0.054);
  // 下层顶面外露环带（上层蛋糕之外）
  for (let i = 0; i < N(480); i++) {
    const a = rnd() * TAU;
    const u = rnd();
    let r;
    if (u < 0.4) r = rand(T2_R + 0.01, T2_R + 0.06);
    else if (u < 0.8) r = rand(T1_R - 0.06, T1_R - 0.01);
    else r = rand(T2_R + 0.02, T1_R - 0.02);
    addP(Math.cos(a) * r, T1_TOP + rand(-0.006, 0.006), Math.sin(a) * r, {
      t0: T_T1_TOP + rnd() * 0.42,
      dur: rand(0.82, 1.02),
      size: rand(0.019, 0.036),
      color: pickColor(WALL_COLORS),
      tw: rand(1.2, 4.0),
      jit: rand(0.003, 0.009),
      arc: rand(-0.3, 0.4),
    });
  }

  /* ---------- 上层蛋糕 ---------- */
  addWall(T2_R, T2_BASE, T2_TOP, N(2000), T_T2, 0.48);
  addRimRing(T2_R, T2_BASE, N(300), T_T2, 0.42, 0.024, 0.044);
  addRimRing(T2_R, T2_TOP, N(400), T_T2 + 0.08, 0.42, 0.026, 0.05);
  // 上层顶面：同心环 + 稀疏填充
  for (let i = 0; i < N(560); i++) {
    const a = rnd() * TAU;
    const r = rnd() < 0.55
      ? ((Math.floor(rnd() * 4) + 0.5) / 4) * 0.78 + rand(-0.015, 0.015)
      : Math.sqrt(rnd()) * 0.8;
    addP(Math.cos(a) * r, T2_TOP + rand(-0.006, 0.006), Math.sin(a) * r, {
      t0: T_T2_TOP + rnd() * 0.42,
      dur: rand(0.82, 1.02),
      size: rand(0.018, 0.034),
      color: pickColor(WALL_COLORS),
      tw: rand(1.2, 4.0),
      jit: rand(0.003, 0.009),
      arc: rand(-0.3, 0.4),
    });
  }

  /* ---------- 蛋糕周围漂浮的闪粉光斑（带十字星芒） ---------- */
  for (let i = 0; i < N(340); i++) {
    const a = rnd() * TAU;
    const r = rand(0.3, 1.95);
    const y = rand(0.12, 2.0);
    // 避开蛋糕内部
    if (r < 1.22 && y < 1.22) continue;
    addP(Math.cos(a) * r, y, Math.sin(a) * r * 0.85, {
      t0: T_SPARK + rnd() * 0.95,
      dur: rand(0.6, 0.95),
      size: rand(0.04, 0.085),
      color: pickColor(SPARK_COLORS),
      tw: rand(1.6, 5.0),
      spark: 1,
      jit: rand(0.012, 0.03),
      swirl: (rnd() < 0.5 ? -1 : 1) * rand(0.8, 1.8),
      arc: rand(-0.2, 0.35),
    });
  }

  /* ======================================================================
     数字蜡烛「1」「8」—— 粒子造型（前面密集 + 轮廓/侧壁粒子体现厚度，孔洞留空）
     ====================================================================== */
  // 「1」的二维轮廓（带底衬线与左上旗角，高 0.58，居中于 x=0）
  const ONE_POLY = [
    [-0.181, 0], [0.219, 0], [0.219, 0.072], [0.091, 0.072], [0.091, DIGIT_H],
    [-0.023, DIGIT_H], [-0.219, 0.422], [-0.159, 0.352], [-0.053, 0.442], [-0.053, 0.072], [-0.181, 0.072],
  ];
  function pointInPoly(x, y, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
      if (((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  }

  // 「8」：两个椭圆的光滑并集外轮廓 + 上下两个椭圆孔
  const E8_C = { x: 0, y: 0.3 };
  const E8_A = { cx: 0, cy: 0.415, rx: 0.158, ry: 0.165 };
  const E8_B = { cx: 0, cy: 0.185, rx: 0.205, ry: 0.185 };
  const E8_HOLE_T = { cx: 0, cy: 0.425, rx: 0.078, ry: 0.088 };
  const E8_HOLE_B = { cx: 0, cy: 0.182, rx: 0.098, ry: 0.092 };
  function radial8(E, dx, dy) {
    const ox = (E8_C.x - E.cx) / E.rx, oy = (E8_C.y - E.cy) / E.ry;
    const ux = dx / E.rx, uy = dy / E.ry;
    const a = ux * ux + uy * uy, b = 2 * (ox * ux + oy * uy), c = ox * ox + oy * oy - 1;
    const disc = Math.max(0, b * b - 4 * a * c);
    return (-b + Math.sqrt(disc)) / (2 * a);
  }
  function rOut8(th) {
    const dx = Math.cos(th), dy = Math.sin(th);
    const ra = radial8(E8_A, dx, dy), rb = radial8(E8_B, dx, dy);
    const K = 10;
    return Math.pow(Math.pow(ra, K) + Math.pow(rb, K), 1 / K);
  }
  function inside8(x, y, shrink) {
    const dx = x - E8_C.x, dy = y - E8_C.y;
    if (Math.hypot(dx, dy) > rOut8(Math.atan2(dy, dx)) - shrink) return false;
    for (const h of [E8_HOLE_T, E8_HOLE_B]) {
      const ux = (x - h.cx) / (h.rx + shrink), uy = (y - h.cy) / (h.ry + shrink);
      if (ux * ux + uy * uy < 1) return false;
    }
    return true;
  }

  const digitStart = (tx, ty, tz) => {
    // 从蜡烛周围的低处小轨道升起并旋入
    const a = rnd() * TAU;
    const r = rand(0.22, 0.95);
    return [tx + Math.cos(a) * r, ty + rand(-0.62, -0.08), tz + Math.sin(a) * r * 0.8];
  };

  function addDigit1(cx, tStart) {
    const zf = DIGIT_DEPTH / 2;
    // 正面填充
    let placed = 0, guard = 0;
    while (placed < N(430) && guard < 20000) {
      guard++;
      const x = rand(-0.23, 0.23), y = rand(0, DIGIT_H);
      if (!pointInPoly(x, y, ONE_POLY)) continue;
      const tx = cx + x, ty = CANDLE_BASE_Y + y, tz = zf - rand(0, 0.007);
      addP(tx, ty, tz, {
        start: digitStart(tx, ty, tz),
        t0: tStart + rnd() * 0.36,
        dur: rand(0.72, 0.92),
        size: rand(0.024, 0.046),
        color: pickColor(DIGIT_FILL_COLORS),
        tw: rand(1.4, 3.6),
        swirl: (rnd() < 0.5 ? -1 : 1) * rand(1.0, 2.4),
        arc: rand(0.02, 0.12),
        jit: rand(0.002, 0.006),
      });
      placed++;
    }
    // 轮廓 + 侧壁：体现真实厚度
    const edges = [];
    let perim = 0;
    for (let i = 0; i < ONE_POLY.length; i++) {
      const a = ONE_POLY[i], b = ONE_POLY[(i + 1) % ONE_POLY.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      edges.push({ a, b, len });
      perim += len;
    }
    for (let i = 0; i < N(340); i++) {
      let d = rnd() * perim, e = edges[0];
      for (let k = 0; k < edges.length; k++) {
        if (d <= edges[k].len) { e = edges[k]; break; }
        d -= edges[k].len;
      }
      const tt = e.len > 0 ? d / e.len : 0;
      const x = lerp(e.a[0], e.b[0], tt) + rand(-0.004, 0.004);
      const y = lerp(e.a[1], e.b[1], tt) + rand(-0.004, 0.004);
      const zr = rnd();
      const z = zr < 0.3 ? zf : zr < 0.6 ? -zf : rand(-zf, zf);
      const tx = cx + x, ty = CANDLE_BASE_Y + y, tz = z;
      addP(tx, ty, tz, {
        start: digitStart(tx, ty, tz),
        t0: tStart + rnd() * 0.36,
        dur: rand(0.72, 0.92),
        size: rand(0.028, 0.052),
        color: pickColor(DIGIT_EDGE_COLORS),
        tw: rand(1.2, 3.2),
        swirl: (rnd() < 0.5 ? -1 : 1) * rand(1.0, 2.4),
        arc: rand(0.02, 0.1),
        jit: rand(0.002, 0.005),
      });
    }
  }

  function addDigit8(cx, tStart) {
    const zf = DIGIT_DEPTH / 2;
    // 正面填充（避开孔洞）
    let placed = 0, guard = 0;
    while (placed < N(580) && guard < 30000) {
      guard++;
      const x = rand(-0.21, 0.21), y = rand(0, DIGIT_H);
      if (!inside8(x, y, 0.007)) continue;
      const tx = cx + x, ty = CANDLE_BASE_Y + y, tz = zf - rand(0, 0.007);
      addP(tx, ty, tz, {
        start: digitStart(tx, ty, tz),
        t0: tStart + rnd() * 0.38,
        dur: rand(0.74, 0.94),
        size: rand(0.024, 0.046),
        color: pickColor(DIGIT_FILL_COLORS),
        tw: rand(1.4, 3.6),
        swirl: (rnd() < 0.5 ? -1 : 1) * rand(1.0, 2.4),
        arc: rand(0.02, 0.12),
        jit: rand(0.002, 0.006),
      });
      placed++;
    }
    // 外轮廓 + 侧壁
    for (let i = 0; i < N(310); i++) {
      const th = rnd() * TAU;
      const r = rOut8(th) - rand(0.0, 0.005);
      const x = E8_C.x + Math.cos(th) * r;
      const y = E8_C.y + Math.sin(th) * r;
      const zr = rnd();
      const z = zr < 0.3 ? zf : zr < 0.6 ? -zf : rand(-zf, zf);
      const tx = cx + x, ty = CANDLE_BASE_Y + y, tz = z;
      addP(tx, ty, tz, {
        start: digitStart(tx, ty, tz),
        t0: tStart + rnd() * 0.38,
        dur: rand(0.74, 0.94),
        size: rand(0.028, 0.052),
        color: pickColor(DIGIT_EDGE_COLORS),
        tw: rand(1.2, 3.2),
        swirl: (rnd() < 0.5 ? -1 : 1) * rand(1.0, 2.4),
        arc: rand(0.02, 0.1),
        jit: rand(0.002, 0.005),
      });
    }
    // 两个孔的边缘（孔内留空，保证「8」清晰可读）
    for (const h of [E8_HOLE_T, E8_HOLE_B]) {
      const count = h === E8_HOLE_T ? N(130) : N(150);
      for (let i = 0; i < count; i++) {
        const th = rnd() * TAU;
        const x = h.cx + Math.cos(th) * (h.rx + rand(-0.003, 0.004));
        const y = h.cy + Math.sin(th) * (h.ry + rand(-0.003, 0.004));
        const zr = rnd();
        const z = zr < 0.35 ? zf : zr < 0.7 ? -zf : rand(-zf, zf);
        const tx = cx + x, ty = CANDLE_BASE_Y + y, tz = z;
        addP(tx, ty, tz, {
          start: digitStart(tx, ty, tz),
          t0: tStart + rnd() * 0.38,
          dur: rand(0.74, 0.94),
          size: rand(0.026, 0.048),
          color: pickColor(DIGIT_EDGE_COLORS),
          tw: rand(1.2, 3.2),
          swirl: (rnd() < 0.5 ? -1 : 1) * rand(1.0, 2.4),
          arc: rand(0.02, 0.1),
          jit: rand(0.002, 0.005),
        });
      }
    }
  }

  addDigit1(CANDLE_X1, T_DIGIT_1);
  addDigit8(CANDLE_X8, T_DIGIT_8);

  /* ---------- 构建蛋糕粒子几何体 ---------- */
  const cakeCount = P.t0.length;
  const cakeGeo = new THREE.BufferGeometry();
  {
    const zero = new Float32Array(cakeCount * 3);
    cakeGeo.setAttribute('position', new THREE.BufferAttribute(zero, 3));
    cakeGeo.setAttribute('aTarget', new THREE.BufferAttribute(new Float32Array(P.target), 3));
    cakeGeo.setAttribute('aStart', new THREE.BufferAttribute(new Float32Array(P.start), 3));
    cakeGeo.setAttribute('aT0', new THREE.BufferAttribute(new Float32Array(P.t0), 1));
    cakeGeo.setAttribute('aDur', new THREE.BufferAttribute(new Float32Array(P.dur), 1));
    cakeGeo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(P.size), 1));
    cakeGeo.setAttribute('aPhase', new THREE.BufferAttribute(new Float32Array(P.phase), 1));
    cakeGeo.setAttribute('aTw', new THREE.BufferAttribute(new Float32Array(P.tw), 1));
    cakeGeo.setAttribute('aSwirl', new THREE.BufferAttribute(new Float32Array(P.swirl), 1));
    cakeGeo.setAttribute('aArc', new THREE.BufferAttribute(new Float32Array(P.arc), 1));
    cakeGeo.setAttribute('aJit', new THREE.BufferAttribute(new Float32Array(P.jit), 1));
    cakeGeo.setAttribute('aSpark', new THREE.BufferAttribute(new Float32Array(P.spark), 1));
    cakeGeo.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array(P.color), 3));
    cakeGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 12);
  }

  const cakeMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uProj: { value: 800 },
      uAlpha: { value: 0 },
      uLit1: { value: 0 },
      uLit8: { value: 0 },
      uFlamePos1: { value: new THREE.Vector3(FLAME_POS_1[0], FLAME_POS_1[1], FLAME_POS_1[2]) },
      uFlamePos8: { value: new THREE.Vector3(FLAME_POS_8[0], FLAME_POS_8[1], FLAME_POS_8[2]) },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aTarget;
      attribute vec3 aStart;
      attribute float aT0;
      attribute float aDur;
      attribute float aSize;
      attribute float aPhase;
      attribute float aTw;
      attribute float aSwirl;
      attribute float aArc;
      attribute float aJit;
      attribute float aSpark;
      attribute vec3 aColor;
      uniform float uTime;
      uniform float uProj;
      uniform float uAlpha;
      uniform float uLit1;
      uniform float uLit8;
      uniform vec3 uFlamePos1;
      uniform vec3 uFlamePos8;
      varying vec3 vColor;
      varying float vB;
      varying float vSpark;
      void main() {
        if (uAlpha < 0.001) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          gl_PointSize = 0.0;
          vColor = vec3(0.0);
          vB = 0.0;
          vSpark = 0.0;
          return;
        }
        float tt = clamp((uTime - aT0) / aDur, 0.0, 1.0);
        float e = tt * tt * (3.0 - 2.0 * tt);
        e = e * e * (3.0 - 2.0 * e);
        vec3 p = mix(aStart, aTarget, e);
        // 绕自身目标的竖轴旋入（未聚拢时叠加整体缓旋，形成流动的粒子云）
        vec2 rel = p.xz - aTarget.xz;
        float ang = (1.0 - e) * (aSwirl + 0.28 * uTime);
        float c = cos(ang), s = sin(ang);
        p.xz = aTarget.xz + mat2(c, -s, s, c) * rel;
        // 收拢途中的上抛弧线；未聚拢前轻微上下漂浮
        p.y += sin(e * 3.14159265) * aArc + sin(uTime * 0.7 + aPhase * 41.0) * 0.05 * (1.0 - e);
        // 到位后的细微呼吸，保持粒子“活着”
        float w = clamp((uTime - aT0 - aDur) * 1.5, 0.0, 1.0) * aJit;
        p.x += sin(uTime * 0.9 + aPhase * 37.0) * w;
        p.y += sin(uTime * 1.1 + aPhase * 53.0) * w;
        p.z += cos(uTime * 0.8 + aPhase * 29.0) * w;

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;

        float tw = pow(0.5 + 0.5 * sin(uTime * aTw + aPhase * 6.2831), 3.0);
        float pre = mix(0.72, 1.0, e);           // 未聚拢的散粒子略暗略小
        float b = (0.42 + 0.58 * tw) * pre;

        // 火焰暖光映照（靠近点燃的火焰时，粒子变暖变亮）
        float warm = uLit1 * exp(-distance(p, uFlamePos1) * 4.6) + uLit8 * exp(-distance(p, uFlamePos8) * 4.6);
        vColor = aColor * (0.92 + 0.5 * warm) + vec3(1.0, 0.56, 0.24) * warm * 0.45;
        vB = b * uAlpha;
        vSpark = aSpark;
        float depthDim = mix(1.0, 0.66, clamp((-mv.z - 4.5) / 9.0, 0.0, 1.0));
        vB *= depthDim;
        gl_PointSize = clamp(aSize * mix(0.8, 1.0, e) * (0.62 + 0.55 * tw) * (1.0 + 0.45 * warm) * uProj / max(0.4, -mv.z), 1.0, 48.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vB;
      varying float vSpark;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        float core = smoothstep(0.5, 0.0, d);
        float glow = pow(core, 2.3);
        float a = glow;
        if (vSpark > 0.5) {
          float fx = max(0.0, 1.0 - abs(uv.x) * 13.0) * max(0.0, 1.0 - abs(uv.y) * 2.4);
          float fy = max(0.0, 1.0 - abs(uv.y) * 13.0) * max(0.0, 1.0 - abs(uv.x) * 2.4);
          a += (fx + fy) * 0.3 * smoothstep(0.5, 0.3, d);
        }
        float alpha = a * vB;
        if (alpha < 0.002) discard;
        gl_FragColor = vec4(vColor * (0.7 + 1.05 * glow), alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true,
  });

  const cakePoints = new THREE.Points(cakeGeo, cakeMat);
  cakePoints.name = 'cake-particles';
  cakePoints.frustumCulled = false;
  cakePoints.renderOrder = 4;
  scene.add(cakePoints);

  /* ======================================================================
     粒子火焰（两根蜡烛各一朵，独立摇曳、独立 PointLight）
     ====================================================================== */
  const FLAME_PER = N(260);
  const FLAME_COUNT = FLAME_PER * 2;
  const flameGeo = new THREE.BufferGeometry();
  {
    const pos = new Float32Array(FLAME_COUNT * 3);
    const flame = new Float32Array(FLAME_COUNT);
    const u = new Float32Array(FLAME_COUNT);
    const ang = new Float32Array(FLAME_COUNT);
    const rad = new Float32Array(FLAME_COUNT);
    const phase = new Float32Array(FLAME_COUNT);
    const size = new Float32Array(FLAME_COUNT);
    const speed = new Float32Array(FLAME_COUNT);
    for (let i = 0; i < FLAME_COUNT; i++) {
      flame[i] = i < FLAME_PER ? 0 : 1;
      u[i] = rnd();
      ang[i] = rnd() * TAU;
      rad[i] = Math.pow(rnd(), 0.55);
      phase[i] = rnd();
      size[i] = rand(0.02, 0.042);
      speed[i] = rand(0.55, 1.35);
    }
    flameGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    flameGeo.setAttribute('aFlame', new THREE.BufferAttribute(flame, 1));
    flameGeo.setAttribute('aU', new THREE.BufferAttribute(u, 1));
    flameGeo.setAttribute('aAng', new THREE.BufferAttribute(ang, 1));
    flameGeo.setAttribute('aRad', new THREE.BufferAttribute(rad, 1));
    flameGeo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    flameGeo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    flameGeo.setAttribute('aSpeed', new THREE.BufferAttribute(speed, 1));
    flameGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.85, 0), 2);
  }

  const flameMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uProj: { value: 800 },
      uLit1: { value: 0 },
      uLit8: { value: 0 },
      uBase1: { value: new THREE.Vector3(FLAME_POS_1[0], FLAME_POS_1[1], FLAME_POS_1[2]) },
      uBase8: { value: new THREE.Vector3(FLAME_POS_8[0], FLAME_POS_8[1], FLAME_POS_8[2]) },
      uColOuter: { value: new THREE.Color(0xff8626) },
      uColInner: { value: new THREE.Color(0xfff5d2) },
    },
    vertexShader: /* glsl */ `
      attribute float aFlame;
      attribute float aU;
      attribute float aAng;
      attribute float aRad;
      attribute float aPhase;
      attribute float aSize;
      attribute float aSpeed;
      uniform float uTime;
      uniform float uProj;
      uniform float uLit1;
      uniform float uLit8;
      uniform vec3 uBase1;
      uniform vec3 uBase8;
      uniform vec3 uColOuter;
      uniform vec3 uColInner;
      varying vec3 vColor;
      varying float vA;
      void main() {
        float lit = aFlame < 0.5 ? uLit1 : uLit8;
        if (lit < 0.002) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          gl_PointSize = 0.0;
          vColor = vec3(0.0);
          vA = 0.0;
          return;
        }
        vec3 base = aFlame < 0.5 ? uBase1 : uBase8;
        float ph = aFlame < 0.5 ? 0.0 : 2.3;
        float t = uTime + ph;
        float fl = 1.0 + 0.10 * sin(t * 9.3) + 0.05 * sin(t * 17.0 + 1.3) + 0.04 * sin(t * 4.1 + 0.4);
        float grow = min(lit, 1.28);
        float u = fract(aU + uTime * aSpeed);
        float prof = pow(max(0.0, sin(3.14159265 * pow(u, 0.62))), 0.85);
        float R = 0.066 * prof * aRad * grow * fl;
        float H = 0.25 * grow * fl;
        float ang = aAng + uTime * (1.2 + aPhase * 2.2) + u * 2.0;
        float sway = (sin(t * 3.1 + aPhase * 4.0) * 0.024 + sin(t * 6.7 + aPhase * 9.0) * 0.008) * u;
        vec3 p = base;
        p.x += cos(ang) * R + sway;
        p.z += sin(ang) * R;
        p.y += u * H + 0.012;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;

        float fade = smoothstep(0.0, 0.12, u) * (1.0 - smoothstep(0.66, 1.0, u));
        float core = clamp((1.0 - aRad * 0.8) * (1.0 - u * 0.55) + 0.08 * sin(uTime * 23.0 + aPhase * 30.0), 0.0, 1.0);
        vColor = mix(uColOuter, uColInner, smoothstep(0.1, 0.9, core));
        vA = clamp(lit, 0.0, 1.0) * fade * (0.55 + 0.5 * core) * (0.82 + 0.18 * sin(uTime * 26.0 + aPhase * 19.0));
        gl_PointSize = clamp(aSize * (0.55 + 0.75 * prof) * grow * uProj / max(0.4, -mv.z), 1.0, 36.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vA;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        float core = smoothstep(0.5, 0.0, d);
        float glow = pow(core, 2.2);
        float a = glow * vA;
        if (a < 0.002) discard;
        gl_FragColor = vec4(vColor * (0.85 + 1.35 * glow), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true,
  });
  const flamePoints = new THREE.Points(flameGeo, flameMat);
  flamePoints.name = 'flame-particles';
  flamePoints.frustumCulled = false;
  flamePoints.renderOrder = 6;
  scene.add(flamePoints);

  /* ---------- 两朵火焰各自的光晕 / 炭火 / PointLight ---------- */
  const flames = [0, 1].map((idx) => {
    const base = idx === 0 ? FLAME_POS_1 : FLAME_POS_8;
    const haloMat = new THREE.SpriteMaterial({
      map: glowTex, color: 0xffa348, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const halo = new THREE.Sprite(haloMat);
    halo.position.set(base[0], base[1] + 0.1, 0.012);
    halo.scale.setScalar(0.52);
    halo.renderOrder = 7;
    scene.add(halo);

    const haloBigMat = new THREE.SpriteMaterial({
      map: glowTex, color: 0xff8a2e, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const haloBig = new THREE.Sprite(haloBigMat);
    haloBig.position.set(base[0], base[1] + 0.09, 0.006);
    haloBig.scale.setScalar(1.05);
    haloBig.renderOrder = 7;
    scene.add(haloBig);

    const emberMat = new THREE.SpriteMaterial({
      map: glowTex, color: 0xff9a3c, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const ember = new THREE.Sprite(emberMat);
    ember.position.set(base[0], base[1] + 0.012, 0.012);
    ember.scale.setScalar(0.1);
    ember.renderOrder = 7;
    scene.add(ember);

    // 每朵火焰各自一个 PointLight（随点燃与摇曳变化）
    const light = new THREE.PointLight(0xffb060, 0, 6.5, 2);
    light.position.set(base[0], base[1] + 0.09, 0.14);
    scene.add(light);

    return { base, halo, haloMat, haloBig, haloBigMat, ember, emberMat, light };
  });

  /* ======================================================================
     空中浮尘（缓慢漂浮的金色微粒）
     ====================================================================== */
  const DUST_COUNT = N(230);
  const dustGeo = new THREE.BufferGeometry();
  {
    const pos = new Float32Array(DUST_COUNT * 3);
    const size = new Float32Array(DUST_COUNT);
    const phase = new Float32Array(DUST_COUNT);
    const speed = new Float32Array(DUST_COUNT);
    const drift = new Float32Array(DUST_COUNT);
    for (let i = 0; i < DUST_COUNT; i++) {
      const a = rnd() * TAU;
      const r = rand(1.65, 3.7);
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = rand(0.15, 3.4);
      pos[i * 3 + 2] = Math.sin(a) * r * 0.8 - 0.2;
      size[i] = rand(0.015, 0.034);
      phase[i] = rnd();
      speed[i] = rand(0.7, 2.0);
      drift[i] = rand(0.1, 0.3);
    }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    dustGeo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    dustGeo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    dustGeo.setAttribute('aSpeed', new THREE.BufferAttribute(speed, 1));
    dustGeo.setAttribute('aDrift', new THREE.BufferAttribute(drift, 1));
    dustGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.4, 0), 10);
  }
  const dustMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uAlpha: { value: 0 },
      uProj: { value: 800 },
      uColor: { value: new THREE.Color(0xffc070) },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aPhase;
      attribute float aSpeed;
      attribute float aDrift;
      uniform float uTime;
      uniform float uProj;
      varying float vB;
      void main() {
        vec3 p = position;
        p.x += sin(uTime * 0.33 + aPhase * 6.2831) * aDrift;
        p.y += sin(uTime * 0.47 + aPhase * 10.7) * aDrift * 0.65;
        p.z += cos(uTime * 0.29 + aPhase * 4.1) * aDrift;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float tw = pow(0.5 + 0.5 * sin(uTime * aSpeed + aPhase * 6.2831), 4.0);
        vB = 0.2 + 0.8 * tw;
        gl_PointSize = clamp(aSize * (0.65 + 0.6 * tw) * uProj / max(0.4, -mv.z), 1.0, 40.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uAlpha;
      uniform vec3 uColor;
      varying float vB;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        float core = smoothstep(0.5, 0.0, d);
        float a = pow(core, 3.0) * vB * uAlpha;
        if (a < 0.002) discard;
        gl_FragColor = vec4(uColor * (0.7 + 0.8 * vB), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.frustumCulled = false;
  dustPoints.renderOrder = 2;
  scene.add(dustPoints);

  /* ======================================================================
     烟花 + 点燃火星（同一套爆发粒子池）
     ====================================================================== */
  const burstData = { origin: [], vel: [], start: [], life: [], size: [], color: [], seed: [] };
  function addBurstParticles(origin, t0, count, opts) {
    const palette = opts.colors.map((h) => new THREE.Color(h));
    for (let i = 0; i < count; i++) {
      let dx, dy, dz;
      if (opts.hemisphere) {
        dx = rand(-1, 1); dy = rand(0.05, 1); dz = rand(-1, 1);
      } else {
        const z = rand(-1, 1), phi = rnd() * TAU, r = Math.sqrt(Math.max(0, 1 - z * z));
        dx = r * Math.cos(phi); dy = z; dz = r * Math.sin(phi);
      }
      const len = Math.hypot(dx, dy, dz) || 1;
      dx /= len; dy /= len; dz /= len;
      if (opts.hemisphere) dy = Math.abs(dy) * 0.9 + 0.12;
      const sp = opts.speed[0] + (opts.speed[1] - opts.speed[0]) * Math.pow(rnd(), 0.7);
      const c = pick(palette);
      burstData.origin.push(origin[0], origin[1], origin[2]);
      burstData.vel.push(dx * sp, dy * sp, dz * sp);
      burstData.start.push(t0);
      burstData.life.push(opts.life[0] + (opts.life[1] - opts.life[0]) * rnd());
      burstData.size.push(opts.size[0] + (opts.size[1] - opts.size[0]) * rnd());
      burstData.color.push(c.r, c.g, c.b);
      burstData.seed.push(rnd());
    }
  }

  // 点燃火星（每根蜡烛一小簇）
  addBurstParticles([FLAME_POS_1[0], FLAME_POS_1[1] + 0.04, 0.02], T_IGNITE_1, N(28), {
    hemisphere: true, speed: [0.35, 1.15], life: [0.45, 0.95], size: [0.03, 0.058],
    colors: ['#ffe2a0', '#fff3d0', '#ffb650'],
  });
  addBurstParticles([FLAME_POS_8[0], FLAME_POS_8[1] + 0.04, 0.02], T_IGNITE_8, N(28), {
    hemisphere: true, speed: [0.35, 1.15], life: [0.45, 0.95], size: [0.03, 0.058],
    colors: ['#ffe2a0', '#fff3d0', '#ffb650'],
  });

  // 三簇克制的烟花
  const fireworkDefs = [
    { pos: [-1.95, 2.42, -2.5], t: T_FIREWORKS[0], n: N(92), colors: ['#ffc65a', '#ffe0a0', '#ffa53d'], flash: 0xffc670 },
    { pos: [1.78, 2.58, -2.9], t: T_FIREWORKS[1], n: N(96), colors: ['#ff8fa8', '#ffc9b8', '#ffb85c', '#ffe0d0'], flash: 0xffb090 },
    { pos: [0.12, 2.82, -3.4], t: T_FIREWORKS[2], n: N(100), colors: ['#fff0c4', '#ffd27a', '#ffe2a0', '#d2bcff'], flash: 0xffe0b0 },
  ];
  fireworkDefs.forEach((f) => {
    addBurstParticles(f.pos, f.t, f.n, {
      hemisphere: false, speed: [0.85, 1.8], life: [1.5, 2.1], size: [0.07, 0.115],
      colors: f.colors,
    });
  });

  const B_COUNT = burstData.start.length;
  const burstGeo = new THREE.BufferGeometry();
  {
    const pos = new Float32Array(B_COUNT * 3);
    burstGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    burstGeo.setAttribute('aOrigin', new THREE.BufferAttribute(new Float32Array(burstData.origin), 3));
    burstGeo.setAttribute('aVel', new THREE.BufferAttribute(new Float32Array(burstData.vel), 3));
    burstGeo.setAttribute('aStart', new THREE.BufferAttribute(new Float32Array(burstData.start), 1));
    burstGeo.setAttribute('aLife', new THREE.BufferAttribute(new Float32Array(burstData.life), 1));
    burstGeo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(burstData.size), 1));
    burstGeo.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array(burstData.color), 3));
    burstGeo.setAttribute('aSeed', new THREE.BufferAttribute(new Float32Array(burstData.seed), 1));
    burstGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 2, -1), 14);
  }
  const burstMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uProj: { value: 800 },
      uGravity: { value: -0.85 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aOrigin;
      attribute vec3 aVel;
      attribute float aStart;
      attribute float aLife;
      attribute float aSize;
      attribute vec3 aColor;
      attribute float aSeed;
      uniform float uTime;
      uniform float uProj;
      uniform float uGravity;
      varying float vAlpha;
      varying float vTw;
      varying vec3 vColor;
      void main() {
        float t = uTime - aStart;
        float k = t / aLife;
        vColor = aColor;
        if (k < 0.0 || k > 1.0) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          gl_PointSize = 0.0;
          vAlpha = 0.0;
          vTw = 1.0;
          return;
        }
        vec3 p = aOrigin + aVel * t * (1.0 - 0.16 * k);
        p.y += uGravity * t * t * 0.5;
        p.x += sin(t * 9.0 + aSeed * 23.0) * 0.035 * k;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float fade = smoothstep(0.0, 0.05, k) * (1.0 - smoothstep(0.5, 1.0, k));
        vAlpha = fade;
        vTw = 0.62 + 0.38 * sin(uTime * 21.0 + aSeed * 37.0);
        gl_PointSize = clamp(aSize * (1.0 - 0.42 * k) * uProj / max(0.4, -mv.z), 1.0, 42.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      varying float vTw;
      varying vec3 vColor;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        float core = smoothstep(0.5, 0.0, d);
        float glow = pow(core, 2.4);
        float a = glow * vAlpha * vTw;
        if (a < 0.002) discard;
        gl_FragColor = vec4(vColor * (0.55 + 0.95 * glow), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true,
  });
  const burstPoints = new THREE.Points(burstGeo, burstMat);
  burstPoints.frustumCulled = false;
  burstPoints.renderOrder = 6;
  scene.add(burstPoints);

  // 烟花爆开瞬间的中心闪光
  const fireworkFlashes = fireworkDefs.map((f) => {
    const mat = new THREE.SpriteMaterial({
      map: glowTex, color: f.flash, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const sp = new THREE.Sprite(mat);
    sp.position.set(f.pos[0], f.pos[1], f.pos[2]);
    sp.scale.setScalar(0.01);
    sp.renderOrder = 6;
    scene.add(sp);
    return { sprite: sp, mat, t0: f.t };
  });

  /* ======================================================================
     光晕：显现时的中央暖光 + 聚成后常驻的柔和光雾
     ====================================================================== */
  const bloomAMat = new THREE.SpriteMaterial({
    map: glowTex, color: 0xffb060, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const bloomA = new THREE.Sprite(bloomAMat);
  bloomA.position.set(0, 1.0, 0.05);
  bloomA.renderOrder = 3;
  scene.add(bloomA);

  const bloomBMat = new THREE.SpriteMaterial({
    map: glowTex, color: 0xfff2d6, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const bloomB = new THREE.Sprite(bloomBMat);
  bloomB.position.set(0, 0.98, 0.4);
  bloomB.renderOrder = 3;
  scene.add(bloomB);

  const auraMat = new THREE.SpriteMaterial({
    map: glowTex, color: 0xff9a4a, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const aura = new THREE.Sprite(auraMat);
  aura.position.set(0, 0.72, -0.35);
  aura.scale.setScalar(4.6);
  aura.renderOrder = 1;
  scene.add(aura);

  /* ======================================================================
     时间线状态与更新
     ====================================================================== */
  let T = 0;
  let textFired = false;
  let disposed = false;
  let lastProj = -1;

  function computeProj() {
    const h = (renderer && renderer.domElement && renderer.domElement.height) || 900;
    return h / (2 * Math.tan(camera.fov * 0.5 * DEG2RAD));
  }

  function updateFlame(idx, t, tIgnite) {
    const f = flames[idx];
    const lit = t >= tIgnite;
    const p = clamp01((t - tIgnite) / 0.5);
    const grow = lit ? Math.max(0, easeOutBack(p)) : 0;
    const burst = lit ? Math.exp(-(t - tIgnite) * 5.0) : 0;
    const ph = idx === 0 ? 0.0 : 2.3;
    const ft = t + ph;

    // 点燃前的炭火星点
    const emberP = clamp01((t - (tIgnite - 0.45)) / 0.45);
    f.ember.visible = !lit && emberP > 0.001;
    f.emberMat.opacity = lit ? 0 : emberP * 0.85;
    f.ember.scale.setScalar(0.07 + 0.1 * emberP + 0.015 * Math.sin(t * 34 + ph));

    f.haloMat.opacity = clamp01(grow) * (0.6 + 0.13 * Math.sin(ft * 11.0) + 0.05 * Math.sin(ft * 23.0)) + burst * 0.35;
    f.halo.scale.setScalar(grow * (0.52 + 0.05 * Math.sin(ft * 8.0)) + burst * 0.3);
    f.haloBigMat.opacity = clamp01(grow) * (0.22 + 0.05 * Math.sin(ft * 5.3 + 1.0)) + burst * 0.55;
    f.haloBig.scale.setScalar(grow * (1.15 + 0.08 * Math.sin(ft * 4.1)) + burst * 0.85);
    f.halo.position.x = f.base[0] + Math.sin(ft * 3.1) * 0.008;
    f.haloBig.position.x = f.halo.position.x;

    f.light.intensity = lit
      ? grow * 0.9 * (0.82 + 0.12 * Math.sin(ft * 8.6) + 0.06 * Math.sin(ft * 17.0 + 0.7)) * (1 + 1.6 * burst)
      : 0;
    f.light.position.x = f.base[0] + 0.015 * Math.sin(ft * 6.0);
    f.light.position.z = 0.14 + 0.02 * Math.sin(ft * 4.3);
    return { grow, burst };
  }

  function update(dt) {
    if (disposed) return;
    dt = Number(dt);
    if (!isFinite(dt) || dt < 0) dt = 0;
    if (dt > 0.1) dt = 0.1;
    T += dt;
    const t = T;

    // 点尺寸投影系数（像素比 / 视口变化后自动跟随）
    const proj = computeProj();
    if (Math.abs(proj - lastProj) > 0.01) {
      lastProj = proj;
      cakeMat.uniforms.uProj.value = proj;
      flameMat.uniforms.uProj.value = proj;
      dustMat.uniforms.uProj.value = proj;
      burstMat.uniforms.uProj.value = proj;
    }

    applyCamera(t);

    /* --- 火焰状态先算，供粒子暖光使用 --- */
    const f1 = updateFlame(0, t, T_IGNITE_1);
    const f8 = updateFlame(1, t, T_IGNITE_8);
    const lit1 = clamp01(f1.grow);
    const lit8 = clamp01(f8.grow);

    /* --- 蛋糕 / 数字 18 粒子云 --- */
    const alpha = smooth(T_APPEAR, 0.8, t);
    cakeMat.uniforms.uTime.value = t;
    cakeMat.uniforms.uAlpha.value = alpha;
    cakeMat.uniforms.uLit1.value = lit1;
    cakeMat.uniforms.uLit8.value = lit8;
    cakePoints.visible = alpha > 0.002;

    /* --- 粒子火焰 --- */
    flameMat.uniforms.uTime.value = t;
    flameMat.uniforms.uLit1.value = f1.grow;
    flameMat.uniforms.uLit8.value = f8.grow;
    flamePoints.visible = f1.grow > 0.002 || f8.grow > 0.002;

    /* --- 显现暖光 / 常驻光雾 / 地面暖光 --- */
    const bIn = smooth(1.62, 2.2, t);
    const bOut = 1 - smooth(2.28, 3.35, t);
    const bA = bIn * bOut;
    bloomA.visible = bA > 0.002;
    bloomB.visible = bA > 0.002;
    bloomAMat.opacity = bA * 0.44;
    bloomBMat.opacity = bA * 0.46;
    bloomA.scale.setScalar(0.5 + 3.6 * easeOutCubic(clamp01((t - 1.62) / 1.6)));
    bloomB.scale.setScalar(0.25 + 1.5 * easeOutCubic(clamp01((t - 1.62) / 1.3)));
    auraMat.opacity = smooth(2.1, 3.7, t) * (0.1 + 0.018 * Math.sin(t * 1.3)) + bA * 0.08;
    floorGlowMat.opacity = smooth(1.55, 3.3, t) * 0.7;

    /* --- 烟花 / 火星 --- */
    burstMat.uniforms.uTime.value = t;
    burstPoints.visible = t >= T_IGNITE_1 - 0.05;
    for (let i = 0; i < fireworkFlashes.length; i++) {
      const fl = fireworkFlashes[i];
      const p = clamp01((t - fl.t0) / 0.5);
      if (p <= 0 || p >= 1) {
        fl.sprite.visible = false;
        continue;
      }
      fl.sprite.visible = true;
      fl.mat.opacity = (1 - p) * (1 - p) * 0.85;
      fl.sprite.scale.setScalar(0.7 + 2.6 * easeOutCubic(p));
    }

    /* --- 浮尘 --- */
    dustMat.uniforms.uTime.value = t;
    const duAlpha = smooth(2.8, 4.4, t) * 0.68;
    dustMat.uniforms.uAlpha.value = duAlpha;
    dustPoints.visible = duAlpha > 0.002;

    /* --- 文字回调 --- */
    if (!textFired && t >= T_TEXT) {
      textFired = true;
      if (typeof api.onTextReady === 'function') {
        try {
          api.onTextReady();
        } catch (err) {
          if (typeof console !== 'undefined') console.error('[cake] onTextReady threw:', err);
        }
      }
    }
  }

  function start() {
    if (disposed) return;
    T = 0;
    textFired = false;
    update(0);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    scene.traverse((obj) => {
      if (obj.geometry && obj.geometry.dispose) obj.geometry.dispose();
      const mats = obj.material ? (Array.isArray(obj.material) ? obj.material : [obj.material]) : [];
      for (const m of mats) {
        if (m && m.dispose) m.dispose();
      }
    });
    for (const t of textures) if (t && t.dispose) t.dispose();
    scene.clear();
  }

  const api = {
    scene,
    camera,
    onTextReady: null,
    start,
    update,
    dispose,
    setAspect,
    /** 额外辅助（接入方可选）：当前时间线秒数 / 文字触发时刻 */
    getTime: () => T,
    textAt: T_TEXT,
  };

  // 初始状态：全部隐藏，等待 start()
  update(0);

  return api;
}
