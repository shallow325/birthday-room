/* ==========================================================================
   生日旧报纸 · 阅读界面模块
   用法（经典 <script> 引入，file:// 也能用）：
     <script src="newspaper-data.js"></script>
     <script src="newspaper.js"></script>
     <script> BirthdayNewspaper.open({ year: 2008, onClose: function () { ... } }); </script>

   对外 API（window.BirthdayNewspaper）：
     open(opts)      打开。opts: { year, onOpen, onClose, onYearChange }
     close()         合上（带动画，结束后触发 onClose）
     toggle(opts)    开关切换
     isOpen()        当前是否打开
     getYear()       当前年份
     setYear(year, opts)   翻到指定年份（opts.animate=false 可跳过翻页动效）
     next() / prev() 下一期 / 上一期
     getYears()      全部年份数组 [2000 ... 2025]
     getData()       取报纸数据
     setData(data)   替换数据并重绘
     renderCover(year, opts)   生成头版贴图 <canvas>（供 3D 报纸做 CanvasTexture）
     getCoverDataURL(year, opts)  同上，返回 dataURL
   事件（document 上派发）：bday:paper-open / bday:paper-close / bday:paper-year
   ========================================================================== */
(function (global) {
  'use strict';

  var doc = global.document;
  var scriptSrc = (doc.currentScript && doc.currentScript.src) || '';
  if (!scriptSrc && doc) {
    // fallback for ESM side-effect imports: locate our own <script src="...newspaper.js">
    var _scripts = doc.querySelectorAll('script[src]');
    for (var _i = 0; _i < _scripts.length; _i += 1) {
      if (/newspaper\.js(\?.*)?$/.test(_scripts[_i].getAttribute('src') || '')) {
        scriptSrc = _scripts[_i].src;
        break;
      }
    }
  }
  var BASE = global.BDAY_CSS_BASE || (scriptSrc ? scriptSrc.replace(/[^/]*$/, '') : '');

  var INK = '#17140f';
  var FACE = '#f7f0df';
  var PAPER = '#efe6d1';
  var AMBER = '#e0912f';

  /* ---------- helpers ---------- */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function ensureCss(key, file) {
    if (!doc || !doc.head) return;
    if (doc.querySelector('link[data-bday-css="' + key + '"]')) return;
    var link = doc.createElement('link');
    link.rel = 'stylesheet';
    link.href = BASE + file;
    link.setAttribute('data-bday-css', key);
    doc.head.appendChild(link);
  }

  function getData() {
    var d = global.BIRTHDAY_NEWSPAPER_DATA;
    if (!d) {
      console.warn('[BirthdayNewspaper] 缺少 newspaper-data.js（window.BIRTHDAY_NEWSPAPER_DATA）');
      return { years: {}, startYear: 2000, endYear: 2025, birthYear: 2008, birthHeadline: '神的出生' };
    }
    return d;
  }

  function getYears() {
    var d = getData();
    var out = [];
    for (var y = d.startYear; y <= d.endYear; y += 1) out.push(y);
    return out;
  }

  function clampYear(year) {
    var d = getData();
    var n = Math.round(Number(year));
    if (isNaN(n)) n = d.birthYear;
    return Math.min(d.endYear, Math.max(d.startYear, n));
  }

  function dispatch(name, detail) {
    try {
      doc.dispatchEvent(new CustomEvent(name, { detail: detail || {} }));
    } catch (e) {}
  }

  function prefersReducedMotion() {
    return !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  /* ======================================================================
     Hair spot illustrations — thin black ink line art, one per year
     viewBox 0 0 120 150
     ====================================================================== */
  var HAIR = {
    straight: function () {
      return {
        back: '<path d="M26 78 C24 44 42 26 60 26 C78 26 96 44 94 78 L97 130 L84 126 L82 76 C80 52 72 44 60 44 C48 44 40 52 38 76 L36 126 L23 130 Z" fill="' + INK + '"/>',
        front:
          '<path d="M33 72 C35 46 46 33 60 33 C74 33 85 46 87 72 C78 60 70 56 60 56 C50 56 42 60 33 72 Z" fill="' + INK + '"/>' +
          '<path d="M40 58 L38 98 M52 56 L51 92 M68 56 L69 92 M80 58 L82 98" stroke="' + PAPER + '" stroke-width="1.6" opacity="0.35" fill="none"/>',
      };
    },
    pineapple: function () {
      return {
        back: '',
        front:
          '<path d="M30 78 C28 56 36 42 46 36 L40 22 L52 32 L56 14 L64 30 L72 16 L74 34 L88 26 L84 44 C90 52 92 64 90 78 C84 66 76 58 60 58 C44 58 36 66 30 78 Z" fill="' + INK + '"/>' +
          '<path d="M34 76 q-3 12 0 20 M86 76 q3 12 0 20" stroke="' + INK + '" stroke-width="4" stroke-linecap="round" fill="none"/>',
      };
    },
    curly: function () {
      return {
        back: '<path d="M28 82 C22 62 28 46 38 38 C40 28 52 24 60 26 C70 22 82 28 84 38 C94 46 98 62 92 82 C96 96 92 110 90 118 C86 108 84 100 84 92 C82 78 76 64 60 64 C44 64 38 78 36 92 C36 100 34 108 30 118 C28 110 24 96 28 82 Z" fill="' + INK + '"/>',
        front:
          '<path d="M34 70 C34 50 44 36 60 36 C76 36 86 50 86 70 C82 62 78 60 74 64 C72 56 66 54 60 60 C56 54 48 56 46 64 C42 60 38 62 34 70 Z" fill="' + INK + '"/>' +
          '<path d="M30 64 q4 -6 8 0 M46 48 q4 -6 8 0 M66 46 q4 -6 8 0 M82 60 q4 -6 8 0" stroke="' + PAPER + '" stroke-width="1.5" opacity="0.4" fill="none"/>',
      };
    },
    fluffy: function () {
      return {
        back: '<path d="M26 80 C18 64 22 46 32 40 L24 30 L38 34 C42 24 52 20 60 24 C68 18 80 22 84 32 L96 28 L88 42 C98 48 102 64 94 80 C98 92 96 106 92 114 L86 100 C84 84 78 66 60 66 C42 66 36 84 34 100 L28 114 C24 106 22 92 26 80 Z" fill="' + INK + '"/>',
        front:
          '<path d="M34 72 C34 52 44 38 60 38 C76 38 86 52 86 72 C82 64 78 62 74 66 C72 58 66 56 60 62 C56 56 48 58 46 66 C42 62 38 64 34 72 Z" fill="' + INK + '"/>',
      };
    },
    sideSweep: function () {
      return {
        back: '<path d="M30 80 C28 50 42 32 60 32 C78 32 92 50 90 80 C90 92 88 100 86 106 C84 92 82 82 80 74 C72 60 58 56 46 62 C40 68 36 78 34 92 C32 84 30 84 30 80 Z" fill="' + INK + '"/>',
        front:
          '<path d="M33 76 C34 48 46 33 60 33 C76 33 88 47 89 76 C88 90 86 98 84 104 C82 86 76 72 62 66 C52 62 41 66 33 76 Z" fill="' + INK + '"/>' +
          '<path d="M44 54 q14 -8 28 2 M42 62 q16 -8 34 4" stroke="' + PAPER + '" stroke-width="1.5" opacity="0.35" fill="none"/>',
      };
    },
    short: function () {
      return {
        back: '',
        front:
          '<path d="M31 78 C30 52 42 34 56 32 L50 24 L58 30 L64 20 L70 30 L80 26 L78 38 C86 46 90 60 89 78 C87 70 84 64 80 60 C74 54 64 52 56 54 C46 56 38 64 34 76 Z" fill="' + INK + '"/>' +
          '<path d="M34 78 q-2 8 -1 14 M86 78 q2 8 1 14" stroke="' + INK + '" stroke-width="4" stroke-linecap="round" fill="none"/>',
      };
    },
    bob: function () {
      return {
        back: '<path d="M29 80 C27 48 42 30 60 30 C78 30 93 48 91 80 C93 94 92 104 88 112 C84 108 82 102 82 96 L38 96 C38 102 36 108 32 112 C28 104 27 94 29 80 Z" fill="' + INK + '"/>',
        front: '<path d="M34 72 C35 48 46 34 60 34 C74 34 85 48 86 72 C80 64 72 60 60 60 C48 60 40 64 34 72 Z" fill="' + INK + '"/>',
      };
    },
    threeStrands: function () {
      return {
        back: '',
        front:
          '<path d="M52 40 q-4 -14 2 -20 M60 38 q1 -16 7 -22 M67 40 q6 -10 13 -12" fill="none" stroke="' + INK + '" stroke-width="3.2" stroke-linecap="round"/>' +
          '<path d="M36 62 C40 46 50 38 60 38 C70 38 80 46 84 62" fill="none" stroke="' + INK + '" stroke-width="2" stroke-dasharray="2 3" opacity="0.5"/>',
      };
    },
    bald: function () {
      return {
        back: '',
        front:
          '<path d="M36 62 C40 46 50 38 60 38 C70 38 80 46 84 62" fill="none" stroke="' + INK + '" stroke-width="2" stroke-dasharray="2 3" opacity="0.45"/>' +
          '<g fill="' + INK + '" opacity="0.6"><circle cx="44" cy="50" r="1.4"/><circle cx="52" cy="44" r="1.4"/><circle cx="61" cy="42" r="1.4"/><circle cx="70" cy="45" r="1.4"/><circle cx="77" cy="52" r="1.4"/></g>' +
          '<path d="M46 44 q5 -5 11 -5" stroke="' + PAPER + '" stroke-width="2.4" stroke-linecap="round" fill="none" opacity="0.85"/>',
      };
    },
    mushroom: function () {
      return {
        back: '<path d="M28 86 C26 50 40 28 60 28 C80 28 94 50 92 86 C90 98 88 106 86 110 L84 84 C80 70 72 62 60 62 C48 62 40 70 36 84 L34 110 C32 106 30 98 28 86 Z" fill="' + INK + '"/>',
        front: '<path d="M34 74 C35 48 46 33 60 33 C74 33 85 48 86 74 C80 66 72 62 60 62 C48 62 40 66 34 74 Z" fill="' + INK + '"/>',
      };
    },
    bowl: function () {
      return {
        back: '<path d="M30 82 C28 50 42 30 60 30 C78 30 92 50 90 82 L88 96 L84 80 C80 68 72 62 60 62 C48 62 40 68 36 80 L32 96 Z" fill="' + INK + '"/>',
        front:
          '<path d="M34 72 C35 46 46 32 60 32 C74 32 85 46 86 72 Z" fill="' + INK + '"/>' +
          '<path d="M60 32 C60 18 68 12 74 18" fill="none" stroke="' + INK + '" stroke-width="4" stroke-linecap="round"/>',
      };
    },
    bowlClip: function () {
      return {
        back: '<path d="M30 82 C28 50 42 30 60 30 C78 30 92 50 90 82 L88 96 L84 80 C80 68 72 62 60 62 C48 62 40 68 36 80 L32 96 Z" fill="' + INK + '"/>',
        front:
          '<path d="M34 72 C35 46 46 32 60 32 C74 32 85 46 86 72 Z" fill="' + INK + '"/>' +
          '<rect x="66" y="52" width="15" height="5" rx="2.2" transform="rotate(-18 73 54)" fill="' + AMBER + '" stroke="' + INK + '" stroke-width="1.4"/>' +
          '<rect x="67" y="61" width="15" height="5" rx="2.2" transform="rotate(-18 74 63)" fill="' + AMBER + '" stroke="' + INK + '" stroke-width="1.4"/>',
      };
    },
    buzz: function () {
      return {
        back: '',
        front:
          '<path d="M32 70 C33 48 45 35 60 35 C75 35 87 48 88 70 C84 60 74 54 60 54 C46 54 36 60 32 70 Z" fill="' + INK + '"/>' +
          '<path d="M33 74 q-2 8 0 14 M87 74 q2 8 0 14" stroke="' + INK + '" stroke-width="3.4" stroke-linecap="round" fill="none"/>',
      };
    },
    student: function () {
      return {
        back: '<path d="M29 82 C27 48 42 30 60 30 C78 30 93 48 91 82 C92 92 91 100 88 106 L84 100 L84 78 C82 62 74 54 60 54 C46 54 38 62 36 78 L36 100 L32 106 C29 100 28 92 29 82 Z" fill="' + INK + '"/>',
        front: '<path d="M34 76 C35 48 46 33 60 33 C74 33 85 48 86 76 Z" fill="' + INK + '"/>',
      };
    },
    ponytail: function () {
      return {
        back:
          '<path d="M84 58 C100 54 110 70 108 90 C107 102 100 112 94 118 C98 104 96 90 92 80 C89 72 86 66 84 58 Z" fill="' + INK + '"/>' +
          '<path d="M32 78 C31 50 44 34 60 34 C76 34 89 50 88 78 C86 68 80 60 60 60 C40 60 34 68 32 78 Z" fill="' + INK + '"/>',
        front:
          '<path d="M35 72 C36 48 46 34 60 34 C74 34 84 48 85 72 C78 64 70 60 60 60 C50 60 42 64 35 72 Z" fill="' + INK + '"/>' +
          '<circle cx="86" cy="60" r="5" fill="' + AMBER + '" stroke="' + INK + '" stroke-width="1.6"/>',
      };
    },
    twinTail: function () {
      return {
        back:
          '<path d="M36 58 C20 54 10 70 12 90 C13 102 20 112 26 118 C22 104 24 90 28 80 C31 72 34 66 36 58 Z" fill="' + INK + '"/>' +
          '<path d="M84 58 C100 54 110 70 108 90 C107 102 100 112 94 118 C98 104 96 90 92 80 C89 72 86 66 84 58 Z" fill="' + INK + '"/>' +
          '<path d="M32 78 C31 50 44 34 60 34 C76 34 89 50 88 78 C86 68 80 60 60 60 C40 60 34 68 32 78 Z" fill="' + INK + '"/>',
        front:
          '<path d="M35 72 C36 48 46 34 60 34 C74 34 84 48 85 72 C78 64 70 60 60 60 C50 60 42 64 35 72 Z" fill="' + INK + '"/>' +
          '<circle cx="35" cy="59" r="5" fill="' + AMBER + '" stroke="' + INK + '" stroke-width="1.6"/>' +
          '<circle cx="85" cy="59" r="5" fill="' + AMBER + '" stroke="' + INK + '" stroke-width="1.6"/>',
      };
    },
    highPony: function () {
      return {
        back:
          '<path d="M78 40 C96 30 112 44 112 66 C112 80 106 92 100 100 C102 86 100 72 94 60 C90 52 84 46 78 40 Z" fill="' + INK + '"/>' +
          '<path d="M32 78 C31 50 44 34 60 34 C76 34 89 50 88 78 C86 68 80 60 60 60 C40 60 34 68 32 78 Z" fill="' + INK + '"/>',
        front:
          '<path d="M36 66 C40 52 50 44 60 44 C70 44 80 52 84 66" fill="none" stroke="' + INK + '" stroke-width="2.2" stroke-linecap="round"/>' +
          '<path d="M42 66 q2 6 0 12 M52 62 q1 6 -1 12 M68 62 q-1 6 1 12 M78 66 q-2 6 0 12" fill="none" stroke="' + INK + '" stroke-width="1.6" opacity="0.75"/>' +
          '<circle cx="82" cy="41" r="5.5" fill="' + AMBER + '" stroke="' + INK + '" stroke-width="1.6"/>',
      };
    },
    shoulder: function () {
      return {
        back: '<path d="M27 80 C25 48 42 28 60 28 C78 28 95 48 93 80 L95 116 L82 112 L80 78 C80 62 76 54 66 50 L60 40 L54 50 C44 54 40 62 40 78 L38 112 L25 116 Z" fill="' + INK + '"/>',
        front:
          '<path d="M33 76 C34 50 46 33 60 33 C58 46 54 58 44 70 C40 74 36 76 33 76 Z" fill="' + INK + '"/>' +
          '<path d="M87 76 C86 50 74 33 60 33 C62 46 66 58 76 70 C80 74 84 76 87 76 Z" fill="' + INK + '"/>' +
          '<path d="M60 31 L60 46" stroke="' + PAPER + '" stroke-width="2.6" stroke-linecap="round"/>',
      };
    },
    curtain: function () {
      return {
        back: '<path d="M27 80 C25 48 42 28 60 28 C78 28 95 48 93 80 L95 114 L82 110 L80 78 C80 62 76 54 66 50 L60 40 L54 50 C44 54 40 62 40 78 L38 110 L25 114 Z" fill="' + INK + '"/>',
        front:
          '<path d="M60 32 C46 34 36 46 33 72 C38 66 44 62 48 54 C50 46 54 38 60 32 Z" fill="' + INK + '"/>' +
          '<path d="M60 32 C74 34 84 46 87 72 C82 66 76 62 72 54 C70 46 66 38 60 32 Z" fill="' + INK + '"/>' +
          '<path d="M60 30 L60 44" stroke="' + PAPER + '" stroke-width="2.4" stroke-linecap="round"/>',
      };
    },
    diaryBangs: function () {
      return {
        back: '<path d="M29 80 C27 48 42 30 60 30 C78 30 93 48 91 80 C93 94 92 104 88 112 C84 108 82 102 82 96 L38 96 C38 102 36 108 32 112 C28 104 27 94 29 80 Z" fill="' + INK + '"/>',
        front:
          '<path d="M34 64 C36 44 46 32 60 32 C74 32 84 44 86 64 L80 56 L76 68 L70 55 L65 67 L59 54 L53 66 L47 55 L42 67 L37 58 Z" fill="' + INK + '"/>',
      };
    },
    wolf: function () {
      return {
        back: '<path d="M28 80 C26 48 42 28 60 28 C78 28 94 48 92 80 C94 92 93 104 90 114 L85 104 L82 84 C80 68 74 58 60 58 C46 58 40 68 38 84 L35 104 L30 114 C27 104 26 92 28 80 Z" fill="' + INK + '"/>',
        front:
          '<path d="M34 72 C36 48 46 34 60 34 C74 34 84 48 86 72 C80 64 74 62 70 66 C68 58 62 58 58 64 C54 58 46 60 44 68 C40 64 36 66 34 72 Z" fill="' + INK + '"/>',
      };
    },
    wolfStreak: function () {
      return {
        back: '<path d="M28 80 C26 48 42 28 60 28 C78 28 94 48 92 80 C94 92 93 104 90 114 L85 104 L82 84 C80 68 74 58 60 58 C46 58 40 68 38 84 L35 104 L30 114 C27 104 26 92 28 80 Z" fill="' + INK + '"/>',
        front:
          '<path d="M34 72 C36 48 46 34 60 34 C74 34 84 48 86 72 C80 64 74 62 70 66 C68 58 62 58 58 64 C54 58 46 60 44 68 C40 64 36 66 34 72 Z" fill="' + INK + '"/>' +
          '<path d="M85 66 C88 82 88 100 86 114" stroke="#d8b07a" stroke-width="4.2" fill="none" stroke-linecap="round"/>',
      };
    },
    longStraight: function () {
      return {
        back: '<path d="M25 80 C23 44 42 26 60 26 C78 26 97 44 95 80 L97 134 L83 130 L81 78 C80 56 72 46 60 46 C48 46 40 56 39 78 L37 130 L23 134 Z" fill="' + INK + '"/>',
        front:
          '<path d="M33 74 C35 48 46 33 60 33 C58 48 54 60 44 72 C40 76 36 76 33 74 Z" fill="' + INK + '"/>' +
          '<path d="M87 74 C85 48 74 33 60 33 C62 48 66 60 76 72 C80 76 84 76 87 74 Z" fill="' + INK + '"/>' +
          '<path d="M60 31 L60 44" stroke="' + PAPER + '" stroke-width="2.4" stroke-linecap="round"/>',
      };
    },
    longBun: function () {
      return {
        back:
          '<circle cx="60" cy="20" r="14" fill="' + INK + '"/>' +
          '<path d="M26 80 C24 50 40 34 60 34 C80 34 96 50 94 80 L96 128 L83 124 L81 78 C80 58 72 48 60 48 C48 48 40 58 39 78 L37 124 L24 128 Z" fill="' + INK + '"/>',
        front:
          '<path d="M33 74 C35 50 46 36 60 36 C58 50 54 60 44 72 C40 76 36 76 33 74 Z" fill="' + INK + '"/>' +
          '<path d="M87 74 C85 50 74 36 60 36 C62 50 66 60 76 72 C80 76 84 76 87 74 Z" fill="' + INK + '"/>' +
          '<path d="M47 35 q13 6 26 0" stroke="' + AMBER + '" stroke-width="3.4" fill="none" stroke-linecap="round"/>' +
          '<path d="M36 88 q-2 12 0 24 M84 88 q2 12 0 24" stroke="' + INK + '" stroke-width="2" fill="none" stroke-linecap="round"/>',
      };
    },
  };

  function hairSVG(style, label) {
    var h = (HAIR[style] || HAIR.bob)();
    return (
      '<svg viewBox="0 0 120 150" role="img" aria-label="' + esc(label || '发型') + '">' +
      h.back +
      '<path d="M51 102 h18 v20 h-18 z" fill="' + FACE + '" stroke="' + INK + '" stroke-width="2.2"/>' +
      '<path d="M20 150 C22 129 38 121 60 121 C82 121 98 129 100 150 Z" fill="' + FACE + '" stroke="' + INK + '" stroke-width="2.4" stroke-linejoin="round"/>' +
      '<path d="M31 77 C31 52 43 38 60 38 C77 38 89 52 89 77 C89 100 77 118 60 118 C43 118 31 100 31 77 Z" fill="' + FACE + '" stroke="' + INK + '" stroke-width="2.4"/>' +
      '<path d="M31 76 q-6 2 -5 9 q1 6 6 6 M89 76 q6 2 5 9 q-1 6 -6 6" fill="none" stroke="' + INK + '" stroke-width="2.2" stroke-linecap="round"/>' +
      '<circle cx="49.5" cy="80" r="2.3" fill="' + INK + '"/>' +
      '<circle cx="70.5" cy="80" r="2.3" fill="' + INK + '"/>' +
      '<path d="M54 96 Q60 101 66 96" fill="none" stroke="' + INK + '" stroke-width="2" stroke-linecap="round"/>' +
      h.front +
      '</svg>'
    );
  }

  /* ---------- vinyl spot icon ---------- */
  var VINYL_SVG =
    '<svg viewBox="0 0 48 48" aria-hidden="true">' +
    '<circle cx="24" cy="24" r="22" fill="' + INK + '"/>' +
    '<circle cx="24" cy="24" r="18" fill="none" stroke="' + PAPER + '" stroke-opacity="0.28" stroke-width="1"/>' +
    '<circle cx="24" cy="24" r="14.5" fill="none" stroke="' + PAPER + '" stroke-opacity="0.22" stroke-width="1"/>' +
    '<circle cx="24" cy="24" r="10" fill="' + AMBER + '"/>' +
    '<circle cx="24" cy="24" r="2.2" fill="' + PAPER + '"/>' +
    '<path d="M24 24 L24 7" stroke="' + PAPER + '" stroke-opacity="0.35" stroke-width="1"/>' +
    '</svg>';

  var EQ_HTML = '<span class="bp-eq" aria-hidden="true"><i></i><i></i><i></i><i></i></span>';

  /* ======================================================================
     Paper HTML
     ====================================================================== */
  function renderPaper(year) {
    var data = getData();
    var y = clampYear(year);
    var d = data.years[y];
    var total = data.endYear - data.startYear + 1;
    var idx = y - data.startYear + 1;

    if (!d) {
      return (
        '<header class="bp-masthead"><div class="bp-masthead__side"></div><div class="bp-masthead__title"><h2>' +
        esc(data.paperName || '生日旧报') +
        '</h2></div><div class="bp-masthead__side bp-masthead__side--r"></div></header>' +
        '<div class="bp-rule"></div><div class="bp-birth"><h3 class="bp-birth__title">本期缺版</h3></div>'
      );
    }

    var masthead =
      '<header class="bp-masthead">' +
      '<div class="bp-masthead__side bp-masthead__side--l"><span>VOL. ' + y + '</span><span>第 ' + idx + ' 期 / 共 ' + total + ' 期</span></div>' +
      '<div class="bp-masthead__title"><h2>' + esc(data.paperName) + '</h2><p>' + esc(data.paperEn) + '</p></div>' +
      '<div class="bp-masthead__side bp-masthead__side--r"><span>' + esc(data.seal || '') + '</span><span>' + esc(data.reporter || '') + '</span></div>' +
      '</header>' +
      '<div class="bp-rule"></div>';

    /* ----- 2008: headline only ----- */
    if (d.era === 'birth') {
      return (
        masthead +
        '<div class="bp-birth">' +
        '<span class="bp-birth__extra">' + esc(data.birthExtra || '号外') + '</span>' +
        '<div class="bp-birth__rule"></div>' +
        '<h3 class="bp-birth__title">' + esc(d.headline || data.birthHeadline) + '</h3>' +
        '<div class="bp-birth__rule"></div>' +
        '</div>'
      );
    }

    /* ----- normal year ----- */
    var isPre = d.era === 'pre';
    var hairLabel = isPre ? '时代发型' : '年度发型';
    var eraLabel = isPre ? '前传 · 神尚未降临' : '成长档案 · ' + (y - data.birthYear) + ' 岁';
    var chip = d.chip ? '<span class="bp-year__chip">' + esc(d.chip) + '</span>' : '';

    var newsHtml = (d.news || [])
      .map(function (n) {
        return (
          '<div class="bp-news__item">' +
          (n.kicker ? '<span class="bp-news__kicker">' + esc(n.kicker) + '</span>' : '') +
          '<h5 class="bp-news__title">' + esc(n.title) + '</h5>' +
          '<p class="bp-news__text">' + esc(n.text) + '</p>' +
          '</div>'
        );
      })
      .join('');

    var hair = d.hair || {};
    var music = d.music || {};
    var album = d.album || {};

    return (
      masthead +
      '<div class="bp-dateline">' +
      '<span><b>' + y + ' 年</b> · 第 ' + idx + ' 期</span>' +
      '<span>本期关键词：' + esc((d.keywords || []).join(' / ')) + '</span>' +
      '<span>' + esc(d.weather || '') + '</span>' +
      '</div>' +
      '<div class="bp-rule bp-rule--under"></div>' +
      '<div class="bp-lead">' +
      '<div class="bp-year"><span class="bp-year__num">' + y + '</span><span class="bp-year__era">' + esc(eraLabel) + '</span>' + chip + '</div>' +
      '<div class="bp-head"><h3>' + esc(d.headline || '') + '</h3><p>' + esc(d.deck || '') + '</p></div>' +
      '</div>' +
      '<div class="bp-rule bp-rule--double"></div>' +
      '<div class="bp-cols">' +
      /* column 1 — hair */
      '<section class="bp-col bp-col--hair" aria-label="' + hairLabel + '">' +
      '<h4 class="bp-kicker"><span>' + hairLabel + '</span><em>HAIR OF THE YEAR</em></h4>' +
      '<div class="bp-hair">' +
      '<div class="bp-hair__art">' + hairSVG(hair.style, hair.name) + '</div>' +
      '<div><h5 class="bp-hair__name">' + esc(hair.name || '') + '</h5><p class="bp-hair__note">' + esc(hair.note || '') + '</p></div>' +
      '</div>' +
      (hair.review ? '<p class="bp-review"><b>本报造型观察</b>' + esc(hair.review.replace(/^本报造型观察：/, '')) + '</p>' : '') +
      '</section>' +
      /* column 2 — sound */
      '<section class="bp-col bp-col--sound" aria-label="年度之声">' +
      '<h4 class="bp-kicker"><span>年度之声</span><em>ON REPEAT</em></h4>' +
      '<div class="bp-track">' +
      '<p class="bp-track__label">年度单曲 · BGM</p>' +
      '<h5 class="bp-track__title">《' + esc(music.title || '') + '》' + EQ_HTML + '</h5>' +
      '<p class="bp-track__artist">' + esc(music.artist || '') + '</p>' +
      '</div>' +
      '<div class="bp-track">' +
      '<p class="bp-track__label">年度专辑 · ALBUM</p>' +
      '<div class="bp-album">' +
      VINYL_SVG +
      '<div class="bp-album__txt"><h5 class="bp-track__title">' + esc(album.title || '') + '</h5><p class="bp-track__artist">' + esc(album.artist || '') + '</p></div>' +
      '</div>' +
      '<p class="bp-track__memo">循环次数：无法统计</p>' +
      '</div>' +
      '</section>' +
      /* column 3 — news */
      '<section class="bp-col bp-col--news" aria-label="年度新闻">' +
      '<h4 class="bp-kicker"><span>年度新闻</span><em>IN THE NEWS</em></h4>' +
      newsHtml +
      '</section>' +
      '</div>' +
      '<footer class="bp-foot"><span>下期预告：' + esc(d.next || '') + '</span><span>' + esc(data.editor || '') + '</span></footer>'
    );
  }

  /* ======================================================================
     State + DOM
     ====================================================================== */
  var state = {
    root: null,
    open: false,
    closing: false,
    closeTimer: 0,
    swapTimer: 0,
    opts: {},
    lastFocus: null,
    year: 0,
    printEl: null,
    tlEl: null,
    liveEl: null,
    tlButtons: [],
  };

  function buildTimeline() {
    var data = getData();
    var years = getYears();
    return years
      .map(function (y) {
        var d = data.years[y];
        var isBirth = d && d.era === 'birth';
        var label = isBirth ? y + ' 年，' + (d.headline || '神的出生') : y + ' 年';
        return (
          '<button type="button" class="bp-tl__btn' + (isBirth ? ' is-birth' : '') + '" data-year="' + y + '" aria-label="' + esc(label) + '">' +
          (isBirth ? '<i class="bp-tl__star" aria-hidden="true">✦</i>' : '') +
          y +
          '</button>'
        );
      })
      .join('');
  }

  function buildDom() {
    if (state.root) return state.root;
    var data = getData();
    var label = { no: '贰', zh: '生日旧报纸', en: 'THE BIRTHDAY GAZETTE' };

    var root = doc.createElement('div');
    root.className = 'bday bday--paper';
    root.id = 'bday-paper-root';
    root.hidden = true;
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', '生日旧报纸');
    root.setAttribute('tabindex', '-1');

    root.innerHTML =
      '<div class="bday__bg" data-bday-dismiss></div>' +
      '<div class="bday__frame" data-bday-dismiss></div>' +
      '<header class="bday__bar">' +
      '<div class="bday__tag"><span class="bday__tag-no">' + esc(label.no) + '</span><span class="bday__tag-zh">' + esc(label.zh) + '</span><span class="bday__tag-en">' + esc(label.en) + '</span></div>' +
      '<button type="button" class="bday__close" data-bday-close aria-label="合上报纸"><span>合上报纸</span><span class="bday__close-x" aria-hidden="true">✕</span></button>' +
      '</header>' +
      '<main class="bp-stage">' +
      '<div class="bp-frame" data-bday-dismiss>' +
      '<article class="bp-sheet bday__sheet-shadow">' +
      '<div class="bp-print" role="region" aria-label="报纸头版"></div>' +
      '<div class="bp-mat" aria-hidden="true"></div>' +
      '</article>' +
      '<div class="bday__ledge bp-ledge" aria-hidden="true"></div>' +
      '</div>' +
      '<div class="bp-tl-wrap"><div class="bp-tl" role="group" aria-label="年份时间轴">' + buildTimeline() + '</div>' +
      '<div class="bp-tl__cap"><span>时间轴 2000 — 2025</span><span>共 26 期 · 点击年份翻阅</span></div></div>' +
      '<div class="bp-foot-hint"><span class="bp-hint--desktop">← → 切换年份 · ESC 合上报纸</span><span class="bp-hint--touch">左右滑动时间轴 · 点年份翻阅 · 点空白处合上</span></div>' +
      '</main>' +
      '<div class="bp-sr" aria-live="polite"></div>';

    doc.body.appendChild(root);
    state.root = root;
    state.printEl = root.querySelector('.bp-print');
    state.tlEl = root.querySelector('.bp-tl');
    state.liveEl = root.querySelector('.bp-sr');
    state.tlButtons = Array.prototype.slice.call(root.querySelectorAll('.bp-tl__btn'));

    root.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      if (t.closest('[data-bday-close]')) {
        close();
        return;
      }
      var tl = t.closest('.bp-tl__btn');
      if (tl) {
        setYear(Number(tl.getAttribute('data-year')));
        return;
      }
      if (t.hasAttribute('data-bday-dismiss')) {
        close();
      }
    });

    state.tlEl.addEventListener('keydown', function (e) {
      var idx = state.tlButtons.indexOf(doc.activeElement);
      if (idx < 0) return;
      var next = -1;
      if (e.key === 'ArrowLeft') next = idx - 1;
      else if (e.key === 'ArrowRight') next = idx + 1;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = state.tlButtons.length - 1;
      if (next >= 0 && next < state.tlButtons.length) {
        e.preventDefault();
        e.stopPropagation();
        var btn = state.tlButtons[next];
        btn.focus();
        setYear(Number(btn.getAttribute('data-year')));
      }
    });

    return root;
  }

  function updateTimeline(year) {
    state.tlButtons.forEach(function (b) {
      var on = Number(b.getAttribute('data-year')) === year;
      b.classList.toggle('is-active', on);
      if (on) b.setAttribute('aria-current', 'true');
      else b.removeAttribute('aria-current');
    });
    var active = state.tlButtons.filter(function (b) {
      return b.classList.contains('is-active');
    })[0];
    var wrap = state.root && state.root.querySelector('.bp-tl-wrap');
    if (active && wrap && wrap.scrollWidth > wrap.clientWidth + 4) {
      var target = active.offsetLeft - wrap.clientWidth / 2 + active.offsetWidth / 2;
      try {
        wrap.scrollTo({ left: Math.max(0, target), behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
      } catch (e) {
        wrap.scrollLeft = Math.max(0, target);
      }
    }
  }

  function applyYear(year) {
    var data = getData();
    var d = data.years[year] || {};
    state.printEl.innerHTML = renderPaper(year);
    state.printEl.classList.toggle('is-birth', d.era === 'birth');
    state.printEl.scrollTop = 0;
    state.printEl.classList.remove('is-swapping');
    if (state.liveEl) {
      state.liveEl.textContent =
        '已翻至 ' + year + ' 年' + (d.era === 'birth' ? '：' + (d.headline || '神的出生') : '：' + (d.headline || ''));
    }
  }

  function setYear(year, opts) {
    opts = opts || {};
    if (!state.root) buildDom();
    var y = clampYear(year);
    var changed = y !== state.year;
    state.year = y;
    updateTimeline(y);

    if (opts.animate === false || !state.open || prefersReducedMotion()) {
      applyYear(y);
    } else {
      state.printEl.classList.add('is-swapping');
      clearTimeout(state.swapTimer);
      state.swapTimer = setTimeout(function () {
        global.requestAnimationFrame(function () {
          if (state.open) applyYear(state.year);
        });
      }, 150);
    }

    if (changed || opts.force) {
      dispatch('bday:paper-year', { year: y });
      if (typeof state.opts.onYearChange === 'function') state.opts.onYearChange(y);
    }
    return y;
  }

  function next() {
    var d = getData();
    return setYear(Math.min(d.endYear, state.year + 1));
  }

  function prev() {
    var d = getData();
    return setYear(Math.max(d.startYear, state.year - 1));
  }

  function lockScroll(on) {
    doc.documentElement.classList.toggle('bday-lock', !!on);
    doc.body && doc.body.classList.toggle('bday-lock', !!on);
  }

  function focusables() {
    if (!state.root) return [];
    return Array.prototype.filter.call(
      state.root.querySelectorAll('button, [href], [tabindex]:not([tabindex="-1"])'),
      function (el) {
        return !el.disabled && el.offsetParent !== null;
      }
    );
  }

  function onKeydown(e) {
    if (!state.open) return;
    if (e.key === 'Escape' || e.key === 'Esc') {
      e.preventDefault();
      e.stopPropagation();
      close();
      return;
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      // let the timeline handle its own roving arrows
      var inTl = state.tlEl && state.tlEl.contains(e.target);
      if (!inTl) {
        e.preventDefault();
        if (e.key === 'ArrowLeft') prev();
        else next();
      }
      return;
    }
    if (e.key === 'Tab') {
      var items = focusables();
      if (!items.length) return;
      var first = items[0];
      var last = items[items.length - 1];
      var active = doc.activeElement;
      if (e.shiftKey && (active === first || !state.root.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !state.root.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    }
  }

  /* ---------- public API ---------- */
  function open(opts) {
    opts = opts || {};
    if (!doc || !doc.body) return;
    ensureCss('shared', 'shared.css');
    ensureCss('paper', 'newspaper.css');
    buildDom();
    if (state.closeTimer) {
      clearTimeout(state.closeTimer);
      state.closeTimer = 0;
    }
    if (state.open) {
      state.opts = Object.assign({}, state.opts, opts);
      if (opts.year != null) setYear(opts.year);
      return;
    }
    state.opts = opts;
    state.lastFocus = doc.activeElement;
    var startYear = opts.year != null ? clampYear(opts.year) : state.year || getData().birthYear;
    state.year = startYear;
    lockScroll(true);
    state.root.hidden = false;
    applyYear(startYear);
    updateTimeline(startYear);
    global.requestAnimationFrame(function () {
      global.requestAnimationFrame(function () {
        if (state.root) state.root.classList.add('is-open');
      });
    });
    state.open = true;
    state.closing = false;
    if (opts.focus !== false) {
      setTimeout(function () {
        // focus the dialog itself so no button shows a focus ring on open
        try {
          state.root.focus({ preventScroll: true });
        } catch (e) {}
      }, 90);
    }
    dispatch('bday:paper-open', { year: startYear });
    if (typeof opts.onOpen === 'function') opts.onOpen(startYear);
  }

  function close() {
    if (!state.open || state.closing) return;
    state.closing = true;
    state.root.classList.remove('is-open');
    var finish = function () {
      if (!state.closing) return;
      state.closing = false;
      state.open = false;
      state.closeTimer = 0;
      clearTimeout(state.swapTimer);
      state.root.hidden = true;
      lockScroll(false);
      if (state.lastFocus && state.lastFocus.focus) {
        try {
          state.lastFocus.focus({ preventScroll: true });
        } catch (e) {}
      }
      state.lastFocus = null;
      var cb = state.opts.onClose;
      dispatch('bday:paper-close', { year: state.year });
      if (typeof cb === 'function') cb();
    };
    state.closeTimer = setTimeout(finish, 320);
  }

  function toggle(opts) {
    if (state.open) close();
    else open(opts);
  }

  function isOpen() {
    return state.open;
  }

  function getYear() {
    return state.year || getData().birthYear;
  }

  function setData(data) {
    if (data) global.BIRTHDAY_NEWSPAPER_DATA = data;
    if (state.root) {
      state.tlEl.innerHTML = buildTimeline();
      state.tlButtons = Array.prototype.slice.call(state.root.querySelectorAll('.bp-tl__btn'));
      state.year = clampYear(state.year);
      applyYear(state.year);
      updateTimeline(state.year);
    }
    return getData();
  }

  /* ======================================================================
     Cover texture for the 3D newspaper (canvas 2D, no dependencies)
     ====================================================================== */
  function wrapCJK(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
    var NO_START = '，。、；：？！）》」』”’…·,.;:?!)'; // 不让标点落在行首
    var chars = Array.from(String(text || ''));
    var lines = [];
    var line = '';
    for (var i = 0; i < chars.length; i += 1) {
      var ch = chars[i];
      if (ctx.measureText(line + ch).width > maxWidth && line) {
        if (NO_START.indexOf(ch) >= 0) {
          line += ch; // hanging punctuation
          continue;
        }
        lines.push(line);
        line = ch;
      } else {
        line += ch;
      }
    }
    if (line) lines.push(line);
    if (maxLines && lines.length > maxLines) {
      lines = lines.slice(0, maxLines);
      lines[maxLines - 1] = lines[maxLines - 1].replace(/.$/, '') + '…';
    }
    for (var j = 0; j < lines.length; j += 1) ctx.fillText(lines[j], x, y + j * lineHeight);
    return y + lines.length * lineHeight;
  }

  function spaced(ctx, text, cx, y, gap) {
    var chars = Array.from(String(text));
    var i;
    var total = 0;
    var ws = [];
    for (i = 0; i < chars.length; i += 1) {
      var w = ctx.measureText(chars[i]).width;
      ws.push(w);
      total += w;
    }
    total += gap * Math.max(0, chars.length - 1);
    var x = cx - total / 2;
    ctx.textAlign = 'left';
    for (i = 0; i < chars.length; i += 1) {
      ctx.fillText(chars[i], x, y);
      x += ws[i] + gap;
    }
    ctx.textAlign = 'center';
    return total;
  }

  /**
   * 生成某一年头版的贴图（竖向大报版式）。
   * opts: { width = 1024, height = 1400 }
   */
  function renderCover(year, opts) {
    opts = opts || {};
    var data = getData();
    var y = clampYear(year);
    var d = data.years[y] || {};
    var W = opts.width || 1024;
    var H = opts.height || 1400;
    var canvas = doc.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    var ctx = canvas.getContext('2d');
    var k = W / 1024;
    ctx.scale(k, k);
    var w = 1024;
    var h = H / k;

    var serif = '"Songti SC","Noto Serif SC","Source Han Serif SC","STSong","SimSun","Times New Roman",serif';
    var sans = '"PingFang SC","Microsoft YaHei","Segoe UI",sans-serif';
    var latin = 'Georgia,"Times New Roman",serif';

    // newsprint
    var bg = ctx.createRadialGradient(w / 2, h * 0.3, 80, w / 2, h / 2, h * 0.78);
    bg.addColorStop(0, '#f5eedc');
    bg.addColorStop(0.55, '#efe6d1');
    bg.addColorStop(1, '#ddcfb2');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // fibre speckle
    var seed = 20080808 + y;
    var rnd = function () {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    for (var i = 0; i < 3800; i += 1) {
      ctx.fillStyle = 'rgba(80,58,30,' + (0.015 + rnd() * 0.045) + ')';
      ctx.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2.2, 1);
    }

    // ink frame
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    ctx.strokeRect(26, 26, w - 52, h - 52);

    var total = data.endYear - data.startYear + 1;
    var idx = y - data.startYear + 1;

    // masthead
    ctx.fillStyle = INK;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'center';
    ctx.font = '900 84px ' + serif;
    spaced(ctx, data.paperName || '生日旧报', w / 2, 150, 18);
    ctx.font = '400 19px ' + latin;
    ctx.fillStyle = 'rgba(23,20,15,0.62)';
    spaced(ctx, 'THE BIRTHDAY GAZETTE', w / 2, 188, 7);
    ctx.font = '600 20px ' + sans;
    ctx.fillStyle = 'rgba(23,20,15,0.72)';
    ctx.textAlign = 'left';
    ctx.fillText('VOL. ' + y, 60, 108);
    ctx.fillText('第 ' + idx + ' 期 / 共 ' + total + ' 期', 60, 136);
    ctx.textAlign = 'right';
    ctx.fillText(data.seal || '免费取阅', w - 60, 108);
    ctx.fillText(d.era === 'birth' ? '号外 · EXTRA' : '本报记者 企鹅 发自南极', w - 60, 136);

    // rules
    ctx.fillStyle = INK;
    ctx.fillRect(54, 214, w - 108, 6);
    ctx.fillRect(54, 228, w - 108, 2);

    if (d.era === 'birth') {
      // ---- 2008: headline only ----
      ctx.fillStyle = INK;
      ctx.textAlign = 'center';
      ctx.font = '600 26px ' + sans;
      var extraTxt = data.birthExtra || '号外 · EXTRA';
      var extraGap = 8;
      var extraW = 0;
      var extraChars = Array.from(extraTxt);
      var ei;
      for (ei = 0; ei < extraChars.length; ei += 1) extraW += ctx.measureText(extraChars[ei]).width;
      extraW += extraGap * Math.max(0, extraChars.length - 1);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.strokeRect(w / 2 - extraW / 2 - 28, 436, extraW + 56, 52);
      ctx.fillStyle = INK;
      spaced(ctx, extraTxt, w / 2, 472, extraGap);

      ctx.fillRect(110, 556, w - 220, 7);
      ctx.fillRect(110, 573, w - 220, 2);
      ctx.font = '900 188px ' + serif;
      spaced(ctx, d.headline || data.birthHeadline || '神的出生', w / 2, 838, 24);
      ctx.fillRect(110, 904, w - 220, 7);
      ctx.fillRect(110, 921, w - 220, 2);
      return canvas;
    }

    // dateline
    ctx.fillStyle = INK;
    ctx.textAlign = 'left';
    ctx.font = '600 22px ' + sans;
    ctx.fillText(y + ' 年 · 第 ' + idx + ' 期', 58, 270);
    ctx.font = '400 22px ' + sans;
    ctx.fillStyle = 'rgba(23,20,15,0.68)';
    ctx.textAlign = 'right';
    ctx.fillText(d.weather || '', w - 58, 270);
    ctx.textAlign = 'center';
    ctx.font = '400 21px ' + sans;
    ctx.fillText('本期关键词：' + (d.keywords || []).join(' / '), w / 2, 270, w - 560);
    ctx.fillRect(54, 288, w - 108, 2);

    // year
    var isPre = d.era === 'pre';
    ctx.textAlign = 'left';
    ctx.fillStyle = INK;
    ctx.font = '700 124px ' + latin;
    ctx.fillText(String(y), 56, 454);
    ctx.font = '600 21px ' + sans;
    ctx.fillStyle = 'rgba(23,20,15,0.66)';
    ctx.fillText(isPre ? '前传 · 神尚未降临' : '成长档案 · ' + (y - data.birthYear) + ' 岁', 62, 494);

    // headline + deck
    var hx = 442;
    ctx.fillStyle = INK;
    ctx.font = '800 43px ' + serif;
    var hy = wrapCJK(ctx, d.headline || '', hx, 378, w - hx - 58, 54, 2);
    ctx.font = '400 22px ' + serif;
    ctx.fillStyle = 'rgba(23,20,15,0.72)';
    wrapCJK(ctx, d.deck || '', hx, hy + 2, w - hx - 58, 31, 2);

    // double rule
    ctx.fillStyle = INK;
    ctx.fillRect(54, 590, w - 108, 5);
    ctx.fillRect(54, 603, w - 108, 2);

    // three columns
    var colTop = 634;
    var colX = [58, 392, 692];
    var colW = [304, 268, 272];
    ctx.fillStyle = 'rgba(23,20,15,0.3)';
    ctx.fillRect(374, colTop, 1.5, h - colTop - 118);
    ctx.fillRect(676, colTop, 1.5, h - colTop - 118);

    function kicker(x, wd, zh, en) {
      ctx.textAlign = 'left';
      ctx.fillStyle = INK;
      ctx.font = '800 27px ' + serif;
      ctx.fillText(zh, x, colTop + 20);
      ctx.font = '400 15px ' + latin;
      ctx.fillStyle = 'rgba(23,20,15,0.55)';
      ctx.textAlign = 'right';
      ctx.fillText(en, x + wd, colTop + 20);
      ctx.fillStyle = INK;
      ctx.fillRect(x, colTop + 32, wd, 3);
      ctx.textAlign = 'left';
    }

    // col 1: hair
    kicker(colX[0], colW[0], isPre ? '时代发型' : '年度发型', 'HAIR');
    var hair = d.hair || {};
    ctx.fillStyle = INK;
    ctx.font = '800 33px ' + serif;
    var y1 = wrapCJK(ctx, hair.name || '', colX[0], colTop + 80, colW[0], 42, 2);
    ctx.font = '400 21px ' + serif;
    ctx.fillStyle = 'rgba(23,20,15,0.74)';
    y1 = wrapCJK(ctx, hair.note || '', colX[0], y1 + 6, colW[0], 31, 5);
    ctx.strokeStyle = 'rgba(23,20,15,0.4)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(colX[0], y1 + 6);
    ctx.lineTo(colX[0] + colW[0], y1 + 6);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = '600 16px ' + sans;
    ctx.fillStyle = 'rgba(23,20,15,0.7)';
    ctx.fillText('本报造型观察', colX[0], y1 + 38);
    ctx.font = '400 20px ' + serif;
    ctx.fillStyle = 'rgba(23,20,15,0.74)';
    wrapCJK(ctx, String(hair.review || '').replace(/^本报造型观察：/, ''), colX[0], y1 + 68, colW[0], 30, 6);

    // col 2: sound
    kicker(colX[1], colW[1], '年度之声', 'SOUND');
    var music = d.music || {};
    var album = d.album || {};
    ctx.font = '600 15px ' + sans;
    ctx.fillStyle = 'rgba(23,20,15,0.6)';
    ctx.fillText('年度单曲 · BGM', colX[1], colTop + 64);
    ctx.fillStyle = INK;
    ctx.font = '800 33px ' + serif;
    var y2 = wrapCJK(ctx, '《' + (music.title || '') + '》', colX[1], colTop + 108, colW[1], 42, 2);
    ctx.font = '400 22px ' + serif;
    ctx.fillStyle = 'rgba(23,20,15,0.74)';
    ctx.fillText(music.artist || '', colX[1], y2 + 4);
    ctx.strokeStyle = 'rgba(23,20,15,0.4)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(colX[1], y2 + 32);
    ctx.lineTo(colX[1] + colW[1], y2 + 32);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = '600 15px ' + sans;
    ctx.fillStyle = 'rgba(23,20,15,0.6)';
    ctx.fillText('年度专辑 · ALBUM', colX[1], y2 + 70);
    ctx.fillStyle = INK;
    ctx.font = '800 31px ' + serif;
    var y3 = wrapCJK(ctx, album.title || '', colX[1], y2 + 112, colW[1], 40, 2);
    ctx.font = '400 22px ' + serif;
    ctx.fillStyle = 'rgba(23,20,15,0.74)';
    wrapCJK(ctx, album.artist || '', colX[1], y3 + 4, colW[1], 30, 2);

    // col 3: news
    kicker(colX[2], colW[2], '年度新闻', 'NEWS');
    var ny = colTop + 60;
    (d.news || []).slice(0, 3).forEach(function (n, ni) {
      ctx.fillStyle = INK;
      ctx.font = '600 14px ' + sans;
      ctx.fillText(n.kicker || '', colX[2], ny);
      ctx.font = '800 24px ' + serif;
      ny = wrapCJK(ctx, n.title || '', colX[2], ny + 30, colW[2], 32, 2);
      ctx.font = '400 19px ' + serif;
      ctx.fillStyle = 'rgba(23,20,15,0.74)';
      ny = wrapCJK(ctx, n.text || '', colX[2], ny + 3, colW[2], 28, 3);
      ny += 12;
      if (ni < 2) {
        ctx.strokeStyle = 'rgba(23,20,15,0.35)';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([2, 5]);
        ctx.beginPath();
        ctx.moveTo(colX[2], ny - 8);
        ctx.lineTo(colX[2] + colW[2], ny - 8);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    });

    // footer
    ctx.fillStyle = INK;
    ctx.fillRect(54, h - 100, w - 108, 2);
    ctx.font = '400 20px ' + sans;
    ctx.fillStyle = 'rgba(23,20,15,0.72)';
    ctx.textAlign = 'left';
    ctx.fillText('下期预告：' + (d.next || ''), 58, h - 60, w - 116);
    ctx.textAlign = 'right';
    ctx.font = '400 17px ' + sans;
    ctx.fillStyle = 'rgba(23,20,15,0.55)';
    ctx.fillText(data.editor || '', w - 58, h - 60);

    return canvas;
  }

  function getCoverDataURL(year, opts) {
    try {
      return renderCover(year, opts).toDataURL('image/png');
    } catch (e) {
      return '';
    }
  }

  /* ---------- init ---------- */
  if (doc) {
    ensureCss('shared', 'shared.css');
    ensureCss('paper', 'newspaper.css');
    doc.addEventListener('keydown', onKeydown, true);
  }

  global.BirthdayNewspaper = {
    open: open,
    close: close,
    toggle: toggle,
    isOpen: isOpen,
    getYear: getYear,
    setYear: setYear,
    next: next,
    prev: prev,
    getYears: getYears,
    getData: getData,
    setData: setData,
    renderCover: renderCover,
    getCoverDataURL: getCoverDataURL,
  };
})(typeof window !== 'undefined' ? window : globalThis);
