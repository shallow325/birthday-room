/* ==========================================================================
   生日信 · 阅读界面模块
   用法（经典 <script> 引入，file:// 也能用）：
     <script src="letter-data.js"></script>
     <script src="letter.js"></script>
     <script> BirthdayLetter.open({ onClose: function () { ... } }); </script>

   对外 API（window.BirthdayLetter）：
     open(opts)     打开阅读界面。opts: { onOpen, onClose, focus, restoreScroll }
     close()        合上（带动画，结束后触发 onClose）
     toggle()       开关切换
     isOpen()       当前是否打开
     getData()      取当前信件数据
     setData(data)  替换/合并信件数据并重绘
     renderEnvelope(opts)  生成信封贴图用的 <canvas>（供 3D 物件做 CanvasTexture）
   事件（document 上派发）：bday:letter-open / bday:letter-close
   ========================================================================== */
(function (global) {
  'use strict';

  var doc = global.document;
  var scriptSrc = (doc.currentScript && doc.currentScript.src) || '';
  if (!scriptSrc && doc) {
    // fallback for ESM side-effect imports: locate our own <script src="...letter.js">
    var _scripts = doc.querySelectorAll('script[src]');
    for (var _i = 0; _i < _scripts.length; _i += 1) {
      if (/letter\.js(\?.*)?$/.test(_scripts[_i].getAttribute('src') || '')) {
        scriptSrc = _scripts[_i].src;
        break;
      }
    }
  }
  var BASE = global.BDAY_CSS_BASE || (scriptSrc ? scriptSrc.replace(/[^/]*$/, '') : '');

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
    var d = global.BIRTHDAY_LETTER_DATA;
    if (!d) {
      console.warn('[BirthdayLetter] 缺少 letter-data.js（window.BIRTHDAY_LETTER_DATA）');
      return { blocks: [], label: { no: '壹', zh: '生日信', en: 'A LETTER FOR YOU' } };
    }
    return d;
  }

  function dispatch(name, detail) {
    try {
      doc.dispatchEvent(new CustomEvent(name, { detail: detail || {} }));
    } catch (e) {
      /* very old browsers */
    }
  }

  /* ---------- block renderers ---------- */
  var PENGUIN_SVG =
    '<svg class="bl-penguin" viewBox="0 0 40 44" aria-hidden="true">' +
    '<ellipse cx="20" cy="24" rx="12" ry="16" fill="#17140f"/>' +
    '<ellipse cx="20" cy="27.5" rx="8" ry="11.5" fill="#fbf4e2"/>' +
    '<circle cx="15.6" cy="16" r="1.9" fill="#fbf4e2"/>' +
    '<circle cx="24.4" cy="16" r="1.9" fill="#fbf4e2"/>' +
    '<path d="M17 20.2 L20 23.2 L23 20.2 Z" fill="#e0912f"/>' +
    '<path d="M13 39.2 l-3.4 3.6 h6.6 z M27 39.2 l3.4 3.6 h-6.6 z" fill="#e0912f"/>' +
    '<path d="M8.6 22.5 q-3.6 5.6 -1 9.6 M31.4 22.5 q3.6 5.6 1 9.6" stroke="#17140f" stroke-width="3" fill="none" stroke-linecap="round"/>' +
    '</svg>';

  function renderContract(b) {
    var rows = (b.parties || [])
      .map(
        function (r) {
          return '<div class="bl-doc__row"><span class="bl-doc__k">' + esc(r.k) + '</span><span>' + esc(r.v) + '</span></div>';
        }
      )
      .join('');

    var list = '';
    if (b.list && b.list.items && b.list.items.length) {
      list =
        '<div class="bl-doc__list"><div class="bl-doc__list-title">' +
        esc(b.list.label || '') +
        '</div><ol>' +
        b.list.items
          .map(function (t) {
            return '<li><span>' + esc(t) + '</span></li>';
          })
          .join('') +
        '</ol></div>';
    }

    var more = (b.rows || [])
      .map(
        function (r) {
          return '<div class="bl-doc__row"><span class="bl-doc__k">' + esc(r.k) + '</span><span>' + esc(r.v) + '</span></div>';
        }
      )
      .join('');

    var seal = '';
    if (b.seal && b.seal.length) {
      seal = '<span class="bl-seal bl-seal--round" aria-hidden="true">' + b.seal.map(function (c) { return '<i>' + esc(c) + '</i>'; }).join('') + '</span>';
    }

    return (
      '<section class="bl-doc bl-contract" aria-label="' + esc(b.title) + '">' +
      seal +
      '<header class="bl-doc__head">' +
      '<div class="bl-doc__heading">' +
      (b.tag ? '<span class="bl-doc__tag">' + esc(b.tag) + '</span>' : '') +
      '<h3 class="bl-doc__title">' + esc(b.title) + '</h3>' +
      (b.en ? '<p class="bl-doc__en">' + esc(b.en) + '</p>' : '') +
      '</div>' +
      PENGUIN_SVG +
      '</header>' +
      rows +
      list +
      more +
      (b.note ? '<p class="bl-doc__note">' + esc(b.note) + '</p>' : '') +
      '</section>'
    );
  }

  function renderNotice(b) {
    var meta = (b.meta || [])
      .map(function (r) {
        return '<div class="bl-doc__row"><span class="bl-doc__k">' + esc(r.k) + '</span><span>' + esc(r.v) + '</span></div>';
      })
      .join('');

    var days = (b.days || [])
      .map(function (d) {
        return (
          '<div class="bl-day"><span class="bl-day__d">' +
          esc(d.d) +
          '</span><span class="bl-day__k">' +
          esc(d.k) +
          '</span><span class="bl-day__t">' +
          esc(d.t) +
          '</span></div>'
        );
      })
      .join('');

    return (
      '<section class="bl-doc bl-notice" aria-label="' + esc(b.title) + '">' +
      (b.stamp ? '<span class="bl-seal bl-seal--rect" aria-hidden="true">' + esc(b.stamp) + '</span>' : '') +
      '<header class="bl-doc__head">' +
      '<div class="bl-doc__heading">' +
      (b.tag ? '<span class="bl-doc__tag">' + esc(b.tag) + '</span>' : '') +
      '<h3 class="bl-doc__title">' + esc(b.title) + '</h3>' +
      (b.en ? '<p class="bl-doc__en">' + esc(b.en) + '</p>' : '') +
      '</div>' +
      '</header>' +
      (meta ? '<div class="bl-doc__meta">' + meta + '</div>' : '') +
      days +
      (b.verdict ? '<p class="bl-verdict">' + esc(b.verdict) + '</p>' : '') +
      (b.quote ? '<blockquote class="bl-quote">' + esc(b.quote) + '</blockquote>' : '') +
      '</section>'
    );
  }

  function renderBlock(b) {
    if (!b || !b.type) return '';
    switch (b.type) {
      case 'dateline':
        return '<p class="bl-dateline">' + esc(b.text) + '</p>';
      case 'salutation':
        return '<h2 class="bl-salutation">' + esc(b.text) + '</h2>';
      case 'p':
      case 'p-lead':
        return '<p class="bl-p ' + esc(b.cls || '') + '">' + esc(b.text) + '</p>';
      case 'aside':
        return '<p class="bl-aside">' + esc(b.text) + '</p>';
      case 'contract':
        return renderContract(b);
      case 'notice':
        return renderNotice(b);
      case 'highlight':
        return '<p class="bl-highlight">' + esc(b.text) + '</p>';
      case 'signature':
        return (
          '<div class="bl-sign"><p class="bl-sign__name">—— ' +
          esc(b.signer || getData().signer || '') +
          '</p><p class="bl-sign__date">' +
          esc(b.date || getData().date || '') +
          '</p></div>'
        );
      case 'ps':
        return (
          '<div class="bl-ps">' +
          (b.items || [])
            .map(function (t) {
              return '<p>' + esc(t) + '</p>';
            })
            .join('') +
          '</div>'
        );
      case 'html':
        return b.html || '';
      default:
        return '';
    }
  }

  /* ---------- state ---------- */
  var state = {
    root: null,
    open: false,
    closing: false,
    closeTimer: 0,
    opts: {},
    lastFocus: null,
    scrollEl: null,
    fillEl: null,
    pctEl: null,
    hintEl: null,
  };

  function buildDom() {
    if (state.root) return state.root;
    var data = getData();
    var label = data.label || { no: '壹', zh: '生日信', en: 'A LETTER FOR YOU' };

    var root = doc.createElement('div');
    root.className = 'bday bday--letter';
    root.id = 'bday-letter-root';
    root.hidden = true;
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', '生日信');
    root.setAttribute('tabindex', '-1');

    root.innerHTML =
      '<div class="bday__bg" data-bday-dismiss></div>' +
      '<div class="bday__frame" data-bday-dismiss></div>' +
      '<header class="bday__bar">' +
      '<div class="bday__tag"><span class="bday__tag-no">' + esc(label.no) + '</span><span class="bday__tag-zh">' + esc(label.zh) + '</span><span class="bday__tag-en">' + esc(label.en) + '</span></div>' +
      '<button type="button" class="bday__close" data-bday-close aria-label="合上信"><span>合上信</span><span class="bday__close-x" aria-hidden="true">✕</span></button>' +
      '</header>' +
      '<main class="bl-stage" data-bday-dismiss>' +
      '<article class="bl-sheet bday__sheet-shadow">' +
      '<div class="bl-scroll" tabindex="0" role="region" aria-label="生日信正文"></div>' +
      '<div class="bl-hint" aria-hidden="true"><span>向下阅读</span><span class="bl-hint__arrow">↓</span></div>' +
      '<div class="bl-mat" aria-hidden="true"></div>' +
      '</article>' +
      '<div class="bday__ledge bl-ledge" aria-hidden="true"></div>' +
      '</main>' +
      '<footer class="bl-foot">' +
      '<span>已读</span>' +
      '<span class="bl-foot__track"><span class="bl-foot__fill"></span></span>' +
      '<span class="bl-foot__pct">0%</span>' +
      '<span class="bl-foot__dot" aria-hidden="true"></span>' +
      '<span class="bl-foot__esc">ESC 合上 · 滚动阅读</span>' +
      '</footer>';

    doc.body.appendChild(root);
    state.root = root;
    state.scrollEl = root.querySelector('.bl-scroll');
    state.fillEl = root.querySelector('.bl-foot__fill');
    state.pctEl = root.querySelector('.bl-foot__pct');
    state.hintEl = root.querySelector('.bl-hint');

    root.addEventListener('click', function (e) {
      var t = e.target;
      if (t && t.closest && t.closest('[data-bday-close]')) {
        close();
        return;
      }
      // dismiss only when the backdrop itself is hit (not a child of the sheet)
      if (t && t.hasAttribute && t.hasAttribute('data-bday-dismiss')) {
        close();
      }
    });

    state.scrollEl.addEventListener('scroll', updateProgress, { passive: true });
    renderContent();
    return root;
  }

  function renderContent() {
    if (!state.scrollEl) return;
    var data = getData();
    state.scrollEl.innerHTML = (data.blocks || []).map(renderBlock).join('');
    updateProgress();
  }

  function updateProgress() {
    var el = state.scrollEl;
    if (!el) return;
    var max = el.scrollHeight - el.clientHeight;
    var ratio = max > 4 ? Math.min(1, Math.max(0, el.scrollTop / max)) : 1;
    var pct = Math.round(ratio * 100);
    if (state.fillEl) state.fillEl.style.width = pct + '%';
    if (state.pctEl) state.pctEl.textContent = pct + '%';
    if (state.hintEl) state.hintEl.classList.toggle('is-hidden', el.scrollTop > 24 || max <= 4);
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
    ensureCss('letter', 'letter.css');
    buildDom();
    if (state.closeTimer) {
      clearTimeout(state.closeTimer);
      state.closeTimer = 0;
    }
    if (state.open) {
      state.opts = Object.assign({}, state.opts, opts);
      return;
    }
    state.opts = opts;
    state.lastFocus = doc.activeElement;
    lockScroll(true);
    state.root.hidden = false;
    if (!opts.restoreScroll && state.scrollEl) state.scrollEl.scrollTop = 0;
    updateProgress();
    // double rAF so the hidden->visible change is painted before transitioning
    global.requestAnimationFrame(function () {
      global.requestAnimationFrame(function () {
        if (!state.root) return;
        state.root.classList.add('is-open');
      });
    });
    state.open = true;
    state.closing = false;
    if (opts.focus !== false) {
      setTimeout(function () {
        // focus the dialog itself so the close button shows no focus ring on open
        try {
          (state.root || state.root.querySelector('[data-bday-close]')).focus({ preventScroll: true });
        } catch (e) {}
      }, 80);
    }
    dispatch('bday:letter-open', {});
    if (typeof opts.onOpen === 'function') opts.onOpen();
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
      state.root.hidden = true;
      lockScroll(false);
      if (state.lastFocus && state.lastFocus.focus) {
        try {
          state.lastFocus.focus({ preventScroll: true });
        } catch (e) {}
      }
      state.lastFocus = null;
      var cb = state.opts.onClose;
      dispatch('bday:letter-close', {});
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

  function setData(data) {
    if (data) global.BIRTHDAY_LETTER_DATA = data;
    if (state.root) renderContent();
    return getData();
  }

  /* ---------- envelope texture for the 3D object ---------- */
  function drawSpaced(ctx, text, cx, y, spacing) {
    var widths = [];
    var total = 0;
    var i;
    for (i = 0; i < text.length; i += 1) {
      var w = ctx.measureText(text[i]).width;
      widths.push(w);
      total += w;
    }
    total += spacing * (text.length - 1);
    var x = cx - total / 2;
    ctx.textAlign = 'left';
    for (i = 0; i < text.length; i += 1) {
      ctx.fillText(text[i], x, y);
      x += widths[i] + spacing;
    }
    ctx.textAlign = 'center';
  }

  function drawPenguin(ctx, cx, cy, s) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(s, s);
    ctx.fillStyle = '#17140f';
    ctx.beginPath();
    ctx.ellipse(0, 0, 20, 27, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fbf4e2';
    ctx.beginPath();
    ctx.ellipse(0, 6, 13.5, 19, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#17140f';
    ctx.beginPath();
    ctx.arc(-7, -12, 3.2, 0, Math.PI * 2);
    ctx.arc(7, -12, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e0912f';
    ctx.beginPath();
    ctx.moveTo(-5, -5);
    ctx.lineTo(0, 0);
    ctx.lineTo(5, -5);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-11, 26);
    ctx.lineTo(-18, 33);
    ctx.lineTo(-3, 30);
    ctx.closePath();
    ctx.moveTo(11, 26);
    ctx.lineTo(18, 33);
    ctx.lineTo(3, 30);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#17140f';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-18, -4);
    ctx.quadraticCurveTo(-28, 6, -23, 16);
    ctx.moveTo(18, -4);
    ctx.quadraticCurveTo(28, 6, 23, 16);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * 生成信封背面贴图（横向）。主项目可拿去做 3D 信封/信纸的 map。
   * opts: { width = 1200, height = 800, to = '致 · 寿星 收', from = '永远站你这边的我' }
   */
  function renderEnvelope(opts) {
    opts = opts || {};
    var W = opts.width || 1200;
    var H = opts.height || 800;
    var data = getData();
    var canvas = doc.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    var ctx = canvas.getContext('2d');
    var k = W / 1200;

    ctx.scale(k, k);
    var w = 1200;
    var h = 800;

    // paper
    var bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#f6eedc');
    bg.addColorStop(0.55, '#f0e5cf');
    bg.addColorStop(1, '#e6d8bd');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // fibre speckle
    var seed = 20261222;
    var rnd = function () {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    for (var i = 0; i < 2600; i += 1) {
      ctx.fillStyle = 'rgba(90,66,36,' + (0.02 + rnd() * 0.05) + ')';
      ctx.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1);
    }

    // ink border
    ctx.strokeStyle = '#17140f';
    ctx.lineWidth = 3;
    ctx.strokeRect(14, 14, w - 28, h - 28);

    // flap + fold lines
    ctx.strokeStyle = 'rgba(23,20,15,0.5)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(14, 14);
    ctx.lineTo(w / 2, h * 0.54);
    ctx.lineTo(w - 14, 14);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(23,20,15,0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(14, h - 14);
    ctx.lineTo(w * 0.44, h * 0.56);
    ctx.moveTo(w - 14, h - 14);
    ctx.lineTo(w * 0.56, h * 0.56);
    ctx.stroke();

    // wax seal
    var sx = w / 2;
    var sy = h * 0.55;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.fillStyle = 'rgba(60,20,12,0.25)';
    ctx.beginPath();
    ctx.arc(4, 7, 64, 0, Math.PI * 2);
    ctx.fill();
    var seal = ctx.createRadialGradient(-16, -18, 6, 0, 0, 66);
    seal.addColorStop(0, '#c8483a');
    seal.addColorStop(0.65, '#a8322a');
    seal.addColorStop(1, '#7f231c');
    ctx.fillStyle = seal;
    ctx.beginPath();
    for (var a = 0; a < Math.PI * 2; a += Math.PI / 12) {
      var rr = 58 + (a * 17) % 6 - 3;
      ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,220,190,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 46, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#f7e6c8';
    ctx.font = '900 52px "Songti SC","Noto Serif SC","STSong","SimSun",serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('寿', 0, 4);
    ctx.restore();

    // address
    ctx.fillStyle = '#17140f';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'alphabetic';
    ctx.font = '700 58px "Kaiti SC","STKaiti","KaiTi","楷体","Songti SC","SimSun",serif';
    ctx.fillText(opts.to || '致 · 寿星 收', w - 96, h - 190);
    ctx.font = '400 26px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.fillStyle = 'rgba(23,20,15,0.62)';
    ctx.fillText('寄件人：' + (opts.from || data.signer || '我'), w - 98, h - 132);
    ctx.strokeStyle = 'rgba(23,20,15,0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(w - 520, h - 112);
    ctx.lineTo(w - 98, h - 112);
    ctx.stroke();

    // postage stamp (penguin post)
    ctx.save();
    ctx.translate(w - 250, 70);
    ctx.fillStyle = '#fbf4e2';
    ctx.fillRect(0, 0, 150, 186);
    ctx.strokeStyle = '#17140f';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([6, 5]);
    ctx.strokeRect(0, 0, 150, 186);
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(23,20,15,0.55)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(10, 10, 130, 166);
    drawPenguin(ctx, 75, 74, 1.18);
    ctx.fillStyle = '#17140f';
    ctx.textAlign = 'center';
    ctx.font = '700 18px "Songti SC","SimSun",serif';
    ctx.fillText('南极邮政', 75, 146);
    ctx.font = '400 10.5px Georgia,"Times New Roman",serif';
    ctx.fillStyle = 'rgba(23,20,15,0.7)';
    ctx.fillText('PENGUIN POST · 2008', 75, 166);
    ctx.restore();

    // header mark
    ctx.fillStyle = 'rgba(23,20,15,0.72)';
    ctx.textAlign = 'left';
    ctx.font = '400 18px Georgia,"Times New Roman",serif';
    drawSpaced(ctx, 'A LETTER FOR YOU', 150, 92, 5);
    ctx.strokeStyle = 'rgba(23,20,15,0.4)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(76, 112);
    ctx.lineTo(336, 112);
    ctx.stroke();

    return canvas;
  }

  /* ---------- init ---------- */
  if (doc) {
    ensureCss('shared', 'shared.css');
    ensureCss('letter', 'letter.css');
    doc.addEventListener('keydown', onKeydown, true);
    global.addEventListener('resize', function () {
      if (state.open) updateProgress();
    });
  }

  global.BirthdayLetter = {
    open: open,
    close: close,
    toggle: toggle,
    isOpen: isOpen,
    getData: getData,
    setData: setData,
    renderEnvelope: renderEnvelope,
  };
})(typeof window !== 'undefined' ? window : globalThis);
