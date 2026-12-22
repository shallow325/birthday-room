/**
 * Stage 3: sticky-note system.
 * 8 ordinary notes + 2 hidden notes scattered around the room, registered
 * into the existing unified interaction system (src/core/interact.js).
 * Clicking a note moves the camera in close and opens a paper reading card;
 * closing (button / Esc) restores the previous camera view via interact.
 *
 * Copy confirmed by the user on 2026-12-22 — do not reword.
 */

const HAND_FONT =
  "'Segoe Print','Bradley Hand','Comic Sans MS','KaiTi','STKaiti','Microsoft YaHei',cursive";

// pos: world position on the wall/furniture surface.
// normal: outward direction the note faces (camera focus sits along it).
// ry: group yaw so the plane faces `normal`. tilt: in-plane rotation (rad).
const NOTES = [
  {
    id: 'note-1', where: '书桌旁·后墙',
    text: '重要提醒：这张便签很重要。至于为什么重要，我写的时候也忘了。你要是想起来了记得告诉我，咱俩一起重要一下。',
    pos: [1.02, 1.34, -1.836], normal: [0, 0, 1], ry: 0,
    w: 0.27, h: 0.27, color: '#f2dfae', tilt: -0.045, fix: 'tape', curl: 1,
  },
  {
    id: 'note-2', where: '床头·右墙',
    text: '睡不着就数羊。数到一百还没睡，说明羊也睡不着，你们可以聊聊。聊完还不睡，那是羊的问题。',
    pos: [2.786, 1.3, -1.42], normal: [-1, 0, 0], ry: -Math.PI / 2,
    w: 0.26, h: 0.26, color: '#f4d9d2', tilt: 0.05, fix: 'pin', curl: -1,
  },
  {
    id: 'note-3', where: '书架上方·左墙',
    text: '这本书我没看完。不是不好看，是我翻到第3页就开始思考人生，思考完天亮了。知识以一种卑鄙的方式绕开了我。',
    pos: [-2.786, 2.22, -1.15], normal: [1, 0, 0], ry: Math.PI / 2,
    w: 0.28, h: 0.26, color: '#e9e4c8', tilt: -0.03, fix: 'tape', curl: 1,
  },
  {
    id: 'note-4', where: '门边·后墙',
    text: '出门前检查三件事：手机、钥匙、脑子。前两样丢了能找，第三样丢了你甚至不会发现。',
    pos: [-1.36, 1.16, -1.836], normal: [0, 0, 1], ry: 0,
    w: 0.25, h: 0.25, color: '#d8e2c4', tilt: 0.06, fix: 'pin', curl: -1,
  },
  {
    id: 'note-5', where: '书桌右侧面·抽屉柜',
    text: '别跟冰箱吵架。它冷，但它有吃的。你热，你有什么？你只有情绪。',
    pos: [0.668, 0.36, -1.48], normal: [1, 0, 0], ry: Math.PI / 2,
    w: 0.24, h: 0.24, color: '#f2dfae', tilt: -0.055, fix: 'tape', curl: 1,
  },
  {
    id: 'note-6', where: '左墙·湖景海报下方',
    text: '据可靠消息，你今天会遇到一件好事。消息来源不可靠，但你先信着，反正信了也不收钱。',
    pos: [-2.786, 1.0, 1.32], normal: [1, 0, 0], ry: Math.PI / 2,
    w: 0.26, h: 0.26, color: '#f4d9d2', tilt: 0.035, fix: 'tape', curl: -1,
  },
  {
    id: 'note-7', where: '书架侧边·左墙',
    text: '『学习使我快乐』这句话我研究了很久。结论是：写这句话的人，肯定已经学完了。',
    pos: [-2.786, 1.32, 0.3], normal: [1, 0, 0], ry: Math.PI / 2,
    w: 0.26, h: 0.24, color: '#d8e2c4', tilt: -0.04, fix: 'pin', curl: 1,
  },
  {
    id: 'note-8', where: '床边·后墙',
    text: '如果生活欺骗了你，不要悲伤。先看看它骗了你多少钱，超过五十就报警，五十以下就当交学费，学费还不能退。',
    pos: [1.8, 1.26, -1.836], normal: [0, 0, 1], ry: 0,
    w: 0.27, h: 0.27, color: '#efe3c2', tilt: 0.045, fix: 'tape', curl: -1,
  },
  {
    id: 'note-h1', where: '隐藏·床底附近（床侧低处）', hidden: true,
    text: '你居然连这儿都翻？行，你这好奇心放古代高低是个夜探皇宫的。既然找到这张，说明房间快被你翻遍了——那我藏的东西你也快找到了。点奶龙。别问，问就是它知道。',
    pos: [1.02, 0.27, -0.108], normal: [0, 0, 1], ry: 0,
    w: 0.26, h: 0.26, color: '#e9e4c8', tilt: -0.07, fix: 'pin', curl: 1,
    camLift: 0.34,
  },
  {
    id: 'note-h2', where: '隐藏·书架端板低处', hidden: true,
    text: '这张便签没有内容。真的。你盯着它看的这十秒，就是它的全部内容。恭喜，你刚刚浪费了十秒，但浪费得很专注，这叫沉浸式浪费。',
    pos: [-2.61, 0.98, 0.062], normal: [0, 0, 1], ry: 0,
    w: 0.24, h: 0.24, color: '#f4d9d2', tilt: 0.065, fix: 'tape', curl: -1,
  },
];

function wrapText(ctx, text, maxWidth) {
  const lines = [];
  let line = '';
  for (const ch of text) {
    if (ctx.measureText(line + ch).width > maxWidth && line) {
      lines.push(line);
      line = ch;
    } else {
      line += ch;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function makeNoteTexture(THREE, note) {
  const W = 512;
  const H = Math.round((512 * note.h) / note.w);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Aged paper base with a soft vignette and fibre noise.
  ctx.fillStyle = note.color;
  ctx.fillRect(0, 0, W, H);
  const grad = ctx.createRadialGradient(W / 2, H / 2, W * 0.25, W / 2, H / 2, W * 0.75);
  grad.addColorStop(0, 'rgba(255,252,240,0.20)');
  grad.addColorStop(1, 'rgba(120,90,40,0.16)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  let seed = note.id.length * 7919 + note.text.length * 131;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 900; i += 1) {
    ctx.fillStyle = `rgba(${110 + rnd() * 60},${85 + rnd() * 45},40,${0.03 + rnd() * 0.05})`;
    ctx.fillRect(rnd() * W, rnd() * H, 1.6, 1.6);
  }
  // Faint ruled line at the top, like torn notebook paper.
  ctx.strokeStyle = 'rgba(150,110,70,0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(28, 44);
  ctx.lineTo(W - 28, 44);
  ctx.stroke();

  // Handwritten text, wrapped to the paper.
  const pad = 46;
  let fontSize = 43;
  let lines = [];
  for (; fontSize >= 30; fontSize -= 2) {
    ctx.font = `${fontSize}px ${HAND_FONT}`;
    lines = wrapText(ctx, note.text, W - pad * 2);
    if (lines.length * fontSize * 1.42 <= H - 110) break;
  }
  ctx.fillStyle = '#43331f';
  ctx.textBaseline = 'top';
  const lineH = fontSize * 1.42;
  lines.forEach((line, i) => {
    ctx.save();
    ctx.translate(pad, 64 + i * lineH);
    ctx.rotate((rnd() - 0.5) * 0.012);
    ctx.fillText(line, 0, 0);
    ctx.restore();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function curledPlane(THREE, w, h, curlDir) {
  const geo = new THREE.PlaneGeometry(w, h, 14, 14);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const u = Math.min(1, Math.max(0, x / w + 0.5)); // 0..1 across (clamped: pow of negative = NaN)
    const v = Math.min(1, Math.max(0, y / h + 0.5)); // 0..1 up
    // Bottom corners lift off the wall, one side curls a little more.
    const lift =
      Math.pow(1 - v, 2.2) * 0.016 +
      Math.pow(curlDir > 0 ? u : 1 - u, 3) * 0.012 * (1.15 - v);
    pos.setZ(i, lift);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildNoteMesh(THREE, note) {
  const group = new THREE.Group();
  group.name = note.id;
  const tex = makeNoteTexture(THREE, note);
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.94,
    metalness: 0,
    side: THREE.DoubleSide,
    emissive: 0xffffff,
    emissiveMap: tex,
    emissiveIntensity: 0.05,
    envMapIntensity: 0.35,
  });
  const paper = new THREE.Mesh(curledPlane(THREE, note.w, note.h, note.curl), mat);
  paper.receiveShadow = true;
  group.add(paper);

  if (note.fix === 'tape') {
    const tape = new THREE.Mesh(
      new THREE.PlaneGeometry(note.w * 0.42, 0.038),
      new THREE.MeshStandardMaterial({
        color: 0xe8dcc0, roughness: 0.55, transparent: true, opacity: 0.72,
        side: THREE.DoubleSide, envMapIntensity: 0.5,
      })
    );
    tape.position.set(0, note.h / 2 - 0.008, 0.006);
    tape.rotation.z = note.tilt * -1.6;
    group.add(tape);
  } else {
    const pin = new THREE.Mesh(
      new THREE.SphereGeometry(0.011, 14, 10),
      new THREE.MeshStandardMaterial({ color: 0xa8452f, roughness: 0.35, envMapIntensity: 0.7 })
    );
    pin.position.set(0, note.h / 2 - 0.02, 0.01);
    pin.castShadow = true;
    group.add(pin);
  }

  group.position.set(...note.pos);
  group.rotation.y = note.ry;
  group.rotation.z = note.tilt;
  return { group, mat };
}

function createReadingCard(onClose) {
  const root = document.createElement('div');
  root.className = 'note-card-wrap';
  root.hidden = true;
  root.innerHTML =
    '<div class="note-card"><p class="note-card__text"></p>' +
    '<button class="note-card__close" type="button">看完了</button></div>';
  document.body.appendChild(root);
  const textEl = root.querySelector('.note-card__text');
  const cardEl = root.querySelector('.note-card');
  root.querySelector('.note-card__close').addEventListener('click', onClose);
  return {
    show(note) {
      textEl.textContent = note.text;
      cardEl.style.background = note.color;
      cardEl.style.transform = `rotate(${note.tilt * 0.7}rad)`;
      root.hidden = false;
      requestAnimationFrame(() => root.classList.add('is-open'));
    },
    hide() {
      root.classList.remove('is-open');
      root.hidden = true;
    },
  };
}

/**
 * @param {object} THREE
 * @param {{scene: object, interact: object}} deps
 * @returns {{group: object, openById: (id: string) => boolean, list: Array}}
 */
export function createStickyNotes(THREE, { scene, interact }) {
  const group = new THREE.Group();
  group.name = 'stage3-sticky-notes';
  scene.add(group);

  const card = createReadingCard(() => interact.closeActive());

  for (const note of NOTES) {
    const { group: noteGroup, mat } = buildNoteMesh(THREE, note);
    group.add(noteGroup);
    const basePos = noteGroup.position.clone();
    const normal = new THREE.Vector3(...note.normal);
    const lookAt = basePos.clone();
    const camPos = basePos.clone().addScaledVector(normal, 0.62);
    if (note.camLift) camPos.y += note.camLift;

    interact.register({
      id: note.id,
      object: noteGroup,
      onHoverChange(on) {
        mat.emissiveIntensity = on ? 0.24 : 0.05;
        noteGroup.position.copy(basePos).addScaledVector(normal, on ? 0.01 : 0);
      },
      onClick() {
        interact.focusCamera({ position: camPos, lookAt, fov: 40 });
        card.show(note);
      },
      onClose() {
        card.hide();
        mat.emissiveIntensity = 0.05;
        noteGroup.position.copy(basePos);
      },
    });
  }

  return {
    group,
    list: NOTES.map(({ id, where, hidden }) => ({ id, where, hidden: Boolean(hidden) })),
    openById(id) {
      return typeof interact.open === 'function' ? interact.open(id) : false;
    },
  };
}
