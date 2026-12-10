/*!
 * Boo — the Unfold mascot: a little Ink + Lime ghost that lives on the prompt box.
 * Floats and glides along the prompt box's top edge, follows your caret while you type, reacts to
 * generating / finished designs / errors, and drags each new page onto the screen on navigation.
 * Zero dependencies, client-only, renders in its own Shadow DOM, makes no network requests.
 *
 *   <script src="/boo-mascot.js" defer></script>
 *
 * Hard rules: Boo never covers text, images, icons, controls or the design (it only settles in
 * clear space and moves away when content appears under it), and it has no speech bubbles.
 *
 * Optional config — define BEFORE the script loads:
 *   window.UnfoldMascotConfig = { watchNetwork: true, pageTransitions: true, zIndex: 45 };
 * Optional hooks (most things are detected automatically):
 *   UnfoldMascot.working() / .done(ok) // generation started / finished
 *   UnfoldMascot.ask()                 // points at the prompt with a "?"
 *   UnfoldMascot.home()                // fly back to the prompt box
 *   UnfoldMascot.play('celebrate')     // see UnfoldMascot.gestures
 *   UnfoldMascot.hide() / .show()
 * The old names from before the rebrand (SightlineMascot, SightlineMascotConfig, the 'sightline:mascot'
 * event) still work as aliases.
 * Markup hints: data-boo-prompt (prompt card), data-boo-working (busy state), data-boo-canvas (preview).
 */
(function () {
  'use strict';
  if (typeof window === 'undefined' || window.UnfoldMascot || window.SightlineMascot) return;
  const W = window, D = document;
  const CFG = Object.assign({ watchNetwork: true, pageTransitions: true, zIndex: 45 }, W.SightlineMascotConfig || {}, W.UnfoldMascotConfig || {});
  // the visible viewport: ignores horizontal overflow (innerWidth grows with it on phones) and the on-screen keyboard
  const VV = W.visualViewport;
  const vwOf = () => Math.min(W.innerWidth, D.documentElement.clientWidth || W.innerWidth);
  const vhOf = () => {
    const h = Math.min(W.innerHeight, D.documentElement.clientHeight || W.innerHeight);
    return VV && VV.height > 100 ? Math.min(h, VV.offsetTop + VV.height) : h;
  };
  const RM = !!(W.matchMedia && W.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const M = RM ? 0.35 : 1;
  const PI = Math.PI, PI2 = PI * 2;
  const FONT = '"Google Sans Flex Variable","Google Sans Flex","Google Sans",ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];
  const ease = (x) => x * x * (3 - 2 * x);
  const env = (p, a, b) => (p < a ? ease(p / a) : p > 1 - b ? ease(clamp((1 - p) / b, 0, 1)) : 1);
  const now = () => performance.now() / 1000;
  const store = {
    get(k, d) {
      try {
        let v = localStorage.getItem('unfold-boo:' + k);
        if (v == null) v = localStorage.getItem('sightline-boo:' + k); // saved before the rebrand
        return v == null ? d : JSON.parse(v);
      } catch (e) { return d; }
    },
    set(k, v) { try { localStorage.setItem('unfold-boo:' + k, JSON.stringify(v)); localStorage.removeItem('sightline-boo:' + k); } catch (e) { /* private mode */ } },
  };

  /* ---------------------------------------------------------------- palette */
  const C = {
    cheek: 'var(--unfold-boo-cheek)', ink: 'var(--unfold-boo-face)',
    heart: 'var(--unfold-link)', tongue: 'var(--unfold-boo-tongue)',
    ghost: 'var(--unfold-boo-paper)', ghostLine: 'var(--unfold-boo-line)', glow: 'var(--unfold-boo-glow)',
    shine: 'var(--unfold-boo-shine)', eyeShine: 'var(--unfold-boo-eye-shine)',
  };

  /* ---------------------------------------------------------------- physics */
  class Spring {
    constructor(x, k, c) { this.x = x; this.t = x; this.v = 0; this.k = k; this.c = c; }
    step(dt) {
      const n = Math.ceil(dt / 0.008), h = dt / n;
      for (let i = 0; i < n; i++) { this.v += (this.k * (this.t - this.x) - this.c * this.v) * h; this.x += this.v * h; }
    }
  }
  const S = {
    lookX: new Spring(0, 230, 26), lookY: new Spring(0, 230, 26),
    open: new Spring(1, 420, 32), blush: new Spring(0.3, 60, 14),
    armL: new Spring(24, 160, 12), armR: new Spring(24, 160, 12),
    extL: new Spring(1, 180, 18), extR: new Spring(1, 180, 18),
    sx: new Spring(1, 420, 13), sy: new Spring(1, 420, 13), rot: new Spring(0, 130, 12),
    sit: new Spring(0, 110, 15), peek: new Spring(0, 150, 17),
    face: new Spring(0, 130, 17), faceY: new Spring(0, 240, 18),
    ant: new Spring(0, 70, 4.5), legL: new Spring(0, 160, 14), legR: new Spring(0, 160, 14),
    glow: new Spring(0, 60, 12),
  };
  const kick = (k, v) => { S[k].v += v; };
  let hy = 0, hv = 0; // jump height above the ground (svg units) & velocity
  const G = 1150;

  /* ---------------------------------------------------------------- DOM */
  const VB = { x: -10, y: 0, w: 120, h: 128 }, GROUND = 100;
  const host = D.createElement('div');
  host.setAttribute('data-unfold-mascot', '');
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
<style>
:host{all:initial;color-scheme:inherit;filter:var(--unfold-boo-filter,none);touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
*{box-sizing:border-box}
.stage{position:absolute;inset:0;pointer-events:none;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible;display:block;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
.hit{pointer-events:auto;cursor:grab;touch-action:none;-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
.drag .hit{cursor:grabbing}
.fx{position:absolute;left:50%;top:48%;width:0;height:0;pointer-events:none;overflow:visible}
.p{position:absolute;left:0;top:0;pointer-events:none;will-change:transform,opacity;line-height:0}
.glyph{font:800 17px/1 ${FONT};color:var(--unfold-link);line-height:1}
.zz{font:700 12px/1 ${FONT};color:var(--unfold-link);line-height:1}
</style>
<div class="stage">
<svg viewBox="${VB.x} ${VB.y} ${VB.w} ${VB.h}" aria-hidden="true">
 <ellipse id="shadow" cx="50" cy="101" rx="21" ry="3.2" fill="${C.ink}" opacity=".13"/>
 <g id="all">
  <g id="body" class="hit">
   <circle id="halo" cx="50" cy="66" r="36" fill="${C.glow}" opacity="0"/>
   <path id="ghost" fill="${C.ghost}" stroke="${C.ghostLine}" stroke-width="1.5" stroke-linejoin="round"/>
   <path id="stem" fill="none" stroke="${C.ghostLine}" stroke-width="2.4" stroke-linecap="round"/>
   <path d="M33 54Q36.5 43.5 46 40.5" fill="none" stroke="${C.shine}" stroke-width="3.2" stroke-linecap="round"/>
   <ellipse id="ckL" cx="35" cy="69" rx="4.8" ry="2.9" fill="${C.cheek}"/>
   <ellipse id="ckR" cx="65" cy="69" rx="4.8" ry="2.9" fill="${C.cheek}"/>
   <g id="face">
    <g id="eyeL" transform="translate(42 62)"><path class="e"/><circle class="c1" cx="1.5" cy="-2.3" r="1.6" fill="${C.eyeShine}"/><circle class="c2" cx="-1.4" cy="2" r=".8" fill="${C.eyeShine}" opacity=".7"/><path class="br" fill="none" stroke="${C.ink}" stroke-width="2" stroke-linecap="round"/></g>
    <g id="eyeR" transform="translate(58 62)"><path class="e"/><circle class="c1" cx="1.5" cy="-2.3" r="1.6" fill="${C.eyeShine}"/><circle class="c2" cx="-1.4" cy="2" r=".8" fill="${C.eyeShine}" opacity=".7"/><path class="br" fill="none" stroke="${C.ink}" stroke-width="2" stroke-linecap="round"/></g>
    <g id="mouthG" transform="translate(50 71.5)"><path id="mouth" stroke-linecap="round" stroke-linejoin="round"/><ellipse id="tongue" cx="0" cy="2.6" rx="2.1" ry="1.3" fill="${C.tongue}"/></g>
   </g>
   <path id="armLo" fill="none" stroke="${C.ghostLine}" stroke-width="8.6" stroke-linecap="round"/>
   <path id="armL" fill="none" stroke="${C.ghost}" stroke-width="5.8" stroke-linecap="round"/>
   <path id="armRo" fill="none" stroke="${C.ghostLine}" stroke-width="8.6" stroke-linecap="round"/>
   <path id="armR" fill="none" stroke="${C.ghost}" stroke-width="5.8" stroke-linecap="round"/>
  </g>
 </g>
</svg>
<div class="fx"></div>
</div>`;

  const $ = (s) => root.querySelector(s);
  const stage = $('.stage'), svg = $('svg'), fx = $('.fx');
  const allG = $('#all'), bodyG = $('#body'), faceG = $('#face'), shadowE = $('#shadow');
  const ghostP = $('#ghost'), armLo = $('#armLo'), armRo = $('#armRo');
  const armLE = $('#armL'), armRE = $('#armR'), stem = $('#stem'), halo = $('#halo');
  const ckL = $('#ckL'), ckR = $('#ckR'), mouthE = $('#mouth'), tongue = $('#tongue');
  const eyes = ['#eyeL', '#eyeR'].map((s) => { const g = $(s); return { g, e: g.querySelector('.e'), c1: g.querySelector('.c1'), c2: g.querySelector('.c2'), br: g.querySelector('.br') }; });

  /* ---------------------------------------------------------------- shapes */
  const f2 = (n) => n.toFixed(2);
  const ell = (cx, cy, rx, ry) => `M${f2(cx - rx)} ${f2(cy)}a${f2(rx)} ${f2(ry)} 0 1 0 ${f2(2 * rx)} 0a${f2(rx)} ${f2(ry)} 0 1 0 ${f2(-2 * rx)} 0Z`;
  const SPIRAL = (() => { let d = ''; for (let i = 0; i <= 48; i++) { const a = (i / 48) * 2.4 * PI2, r = (5.2 * i) / 48; d += (i ? 'L' : 'M') + f2(Math.cos(a) * r) + ' ' + f2(Math.sin(a) * r); } return d; })();
  function eyeShape(style, open, side) {
    switch (style) {
      case 'wide': return open < 0.18 ? { d: 'M-4.6 -0.4Q0 3.6 4.6 -0.4', s: 1 } : { d: ell(0, 0, 5, 6.9 * open), f: C.ink, cl: open > 0.55 };
      case 'dot': return open < 0.18 ? { d: 'M-3.6 0.6Q0 3 3.6 0.6', s: 1 } : { d: ell(0, 1, 3, 3.7 * open), f: C.ink };
      case 'happy': return { d: 'M-4.6 1.8Q0 -4.6 4.6 1.8', s: 1 };
      case 'closed': return { d: 'M-4.6 -0.6Q0 3.8 4.6 -0.6', s: 1 };
      case 'squint': return { d: side < 0 ? 'M-3.4 -3.4L2.8 0L-3.4 3.4' : 'M3.4 -3.4L-2.8 0L3.4 3.4', s: 1 };
      case 'heart': return { d: 'M0 4.8C-6.6 .4-5.6-5.2-2.7-5.2C-1.3-5.2-.4-4.3 0-3.1C.4-4.3 1.3-5.2 2.7-5.2C5.6-5.2 6.6 .4 0 4.8Z', f: C.heart };
      case 'spiral': return { d: SPIRAL, s: 1, spin: true };
      default: return open < 0.18 ? { d: 'M-4.4 -0.4Q0 3.4 4.4 -0.4', s: 1 } : { d: ell(0, 0, 4.4, 6 * open), f: C.ink, cl: open > 0.55 };
    }
  }
  const BROW = {
    angry: ['M-4.2 -10L3.4 -7.2', 'M4.2 -10L-3.4 -7.2'],
    sad: ['M-4.2 -7.4L3.4 -10', 'M4.2 -7.4L-3.4 -10'],
    up: ['M-3.8 -10.6Q0 -12.4 3.8 -10.6', 'M-3.8 -10.6Q0 -12.4 3.8 -10.6'],
  };
  const MOUTH = {
    smile: { d: 'M-3.4 -0.6Q0 3 3.4 -0.6' },
    cat: { d: 'M-4.6 -0.9Q-2.3 2.9 0 -0.2Q2.3 2.9 4.6 -0.9' },
    grin: { d: 'M-4.9 -1.3Q0 7.4 4.9 -1.3Z', f: 1, tg: 1 },
    o: { d: ell(0, 1, 2.3, 2.9), f: 1 },
    yawn: { d: ell(0, 1.8, 3.6, 4.9), f: 1, tg: 1 },
    frown: { d: 'M-3.4 1.9Q0 -1.7 3.4 1.9' },
    flat: { d: 'M-2.8 0.6L2.8 0.6' },
    wavy: { d: 'M-4.8 0.5Q-3.6 -1.4 -2.4 0.5T0 0.5T2.4 0.5T4.8 0.5' },
  };

  /* ---------------------------------------------------------------- state */
  let t = now(), last = t;
  let mode = 'idle', act = null, overlays = [];
  const hist = [];
  let blinks = [], nextBlink = t + 1.5, nextMicro = t + 1, micro = { x: 0, y: 0 };
  let lastActivity = t, lastType = -9, caret = null, typeCount = 0;
  let gazeOv = null, scrollLook = { dir: 0, until: 0 };
  let hoverSelf = false, petDist = 0, lastLove = -99;
  let coverEyes = false, working = false, workT0 = 0;
  let dragging = false, drag = null, dragVx = 0, dragPos = null;
  let hidden = !!store.get('hidden', false);
  const pointer = { x: -1, y: -1, seen: false, inside: true, movedAt: -9, leftAt: 0 };
  let lonelyDone = true, lastHoverEl = null, hiddenAt = 0, lastDownload = -9;
  const hoverSeen = new WeakMap();

  // walking on the anchor (prompt box edge, or the bottom of the screen as a fallback "dock")
  let anc = null, cx = 60, vx = 0, phase = 0, tx = null, walkSpeed = 70, facing = 1, sitting = false;
  let leap = null, nextThink = t + 3, pendingPoint = null, lastPointText = '', paceDir = 1, paceStop = 0;
  let X = 0, Y = 0, prevAY = null, lastAsk = -99, entranceDone = false;
  let promptEl = null, cardEl = null, lastFind = -9, ghostPhase = 0;
  // where Boo lives: the prompt box, perched on another element, or floating freely in the window
  let home = store.get('home', null);
  if (!home || home.type !== 'free') home = { type: 'box' };
  function setHome(h) { home = h; store.set('home', h.type === 'free' ? h : { type: 'box' }); }
  const elIds = new WeakMap(); let elSeq = 0;
  const elId = (el) => { if (!elIds.has(el)) elIds.set(el, ++elSeq); return elIds.get(el); };

  const size = () => { const w = vwOf(); return w < 400 ? 64 : w < 640 ? 70 : 84; };
  let SW = size(), SH = (SW * VB.h) / VB.w, FEET = (SH * (GROUND - VB.y)) / VB.h;
  function applySize() {
    SW = size(); SH = (SW * VB.h) / VB.w; FEET = (SH * (GROUND - VB.y)) / VB.h;
    Object.assign(host.style, { width: SW + 'px', height: SH + 'px' });
  }
  Object.assign(host.style, {
    position: 'fixed', left: '0', top: '0', zIndex: String(CFG.zIndex), pointerEvents: 'none', margin: '0', padding: '0', border: '0',
    display: hidden ? 'none' : 'block', willChange: 'transform',
  });
  applySize();

  /* ---------------------------------------------------------------- the prompt box */
  function isOpaque(bg) { return bg && bg !== 'transparent' && !/rgba?\([^)]*,\s*0\)$/.test(bg); }
  function findPrompt() {
    lastFind = t;
    let best = null, area = 0;
    for (const el of D.querySelectorAll('[data-boo-prompt], textarea')) {
      if (host.contains(el)) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const a = r.width * r.height * (el.hasAttribute('data-boo-prompt') ? 10 : 1);
      if (a > area) { area = a; best = el; }
    }
    promptEl = best && best.tagName === 'TEXTAREA' ? best : best ? best.querySelector('textarea') || null : null;
    cardEl = null;
    if (best) {
      if (best.hasAttribute('data-boo-prompt')) cardEl = best;
      else {
        let e = best;
        for (let i = 0; i < 4 && e && e !== D.body; i++) {
          const cs = getComputedStyle(e);
          if ((isOpaque(cs.backgroundColor) && parseFloat(cs.borderTopLeftRadius) >= 6) || parseFloat(cs.borderTopWidth) >= 1) { cardEl = e; break; }
          e = e.parentElement;
        }
        cardEl = cardEl || best;
      }
    }
  }
  const visibleTop = (r) => r.top > FEET * 0.8 && r.top < vhOf() - 30 && r.right > 20 && r.left < vwOf() - 20;
  function edgeAnchor(r, kind, el) {
    const inset = Math.min(22, r.width * 0.1);
    let left = r.left + inset, width = r.width - inset * 2;
    if (width < 36) { left = r.left + r.width / 2 - 18; width = 36; }
    return { kind, left, top: r.top + 1, width, key: kind + ':' + elId(el), el, ox: left - r.left };
  }
  /* keeping clear of content: Boo never settles on top of text, images, controls or the design */
  let blockers = [], blockersAt = -9, blockersDirty = true, lastPlace = -9;
  const MEDIA = 'img,picture,video,canvas,iframe,svg,input,textarea,select,button,[role="img"],[style*="background-image"],' +
    '[role="dialog"],[role="alertdialog"],[role="menu"],[role="listbox"],[data-radix-popper-content-wrapper],dialog[open]';
  function collectBlockers() {
    const out = [], vw = vwOf(), vh = vhOf();
    const add = (r) => { if (r.width > 1 && r.height > 1 && r.bottom > -60 && r.top < vh + 60 && r.right > 0 && r.left < vw) out.push(r); };
    if (D.body) {
      const walker = D.createTreeWalker(D.body, NodeFilter.SHOW_TEXT), range = D.createRange();
      let n, count = 0;
      while ((n = walker.nextNode()) && count < 5000) {
        if (!n.nodeValue || !n.nodeValue.trim()) continue;
        const par = n.parentElement;
        if (!par || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|TEXTAREA|OPTION)$/.test(par.tagName)) continue;
        count++;
        range.selectNodeContents(n);
        for (const r of range.getClientRects()) add(r);
      }
      const huge = vw * vh * 0.25;
      for (const el of D.querySelectorAll(MEDIA)) {
        if (el.parentElement && el.parentElement.closest('svg')) continue; // parts of an icon
        const r = el.getBoundingClientRect();
        // a page-sized invisible control (e.g. a pan/drag surface behind a canvas) is background, not content;
        // its text and children still count
        if (el.tagName === 'BUTTON' && r.width * r.height > huge) continue;
        add(r);
      }
    }
    blockers = out; blockersAt = t; blockersDirty = false;
  }
  // rescan when the page changed (at most 4×/s), and every 2 s anyway to catch CSS-only moves (menus sliding away, etc.)
  function ensureBlockers(force) { if (force || (blockersDirty && t - blockersAt > 0.25) || t - blockersAt > 2) collectBlockers(); }
  function clearAt(x, y, clip) {
    const k = SH / VB.h, vw = vwOf();
    let l = x - 30 * k, r = x + 30 * k;
    const top = y - 80 * k, bot = y - 1;
    if (clip) { l = Math.max(l, 0); r = Math.min(r, vw); if (r - l < 8) return false; }
    else if (l < 0 || r > vw || top < 0) return false;
    for (const b of blockers) if (b.left < r && b.right > l && b.top < bot && b.bottom > top) return false;
    return true;
  }
  function clearSpots(a) {
    const out = [], clip = /^(peek|tuck)/.test(a.kind);
    const minX = Math.min(18, a.width / 2), maxX = Math.max(minX, a.width - minX);
    const step = Math.max(4, Math.min(8, (maxX - minX) / 12 || 4));
    for (let x = minX; x <= maxX + 0.1; x += step) if (clearAt(a.left + x, a.top, clip)) out.push(x);
    return out;
  }
  function nearestSpot(a, x) {
    if (!a || !a.clear || !a.clear.length) return x;
    let best = a.clear[0];
    for (const s2 of a.clear) if (Math.abs(s2 - x) < Math.abs(best - x)) best = s2;
    return best;
  }
  const pointAnchor = (kind, x, y, key) => ({ kind, left: x - 16, top: y, width: 32, key });
  // places Boo may live, best first: its chosen home, then fallbacks that are always out of the way
  function candidates(h) {
    const vw = vwOf(), vh = vhOf(), k = SH / VB.h, list = [];
    if (h.type === 'free') list.push(pointAnchor('free', clamp(h.fx * vw, 30 * k, vw - 30 * k), clamp(h.fy * vh, FEET + 6, vh - 6), 'free'));
    else if (h.type === 'perch' && h.el && h.el.isConnected) {
      const r = h.el.getBoundingClientRect();
      if (r.width > 16 && visibleTop(r)) list.push(edgeAnchor(r, 'perch', h.el));
    }
    let py = vh * 0.6;
    if (cardEl) {
      const r = cardEl.getBoundingClientRect();
      if (r.width > 150 && visibleTop(r)) list.push(edgeAnchor(r, 'box', cardEl));
      if (r.bottom > 0 && r.top < vh) {
        py = clamp(r.top + Math.min(r.height, 110) * 0.75, FEET + 6, vh - 6);
        list.push(pointAnchor('gutter', r.right + 36 * k, py, 'gutterR'), pointAnchor('gutter', r.left - 36 * k, py, 'gutterL'));
      }
    }
    const w = 160;
    list.push({ kind: 'dock', left: vw - w - 10, top: vh - 8, width: w, key: 'dockR' }, { kind: 'dock', left: 10, top: vh - 8, width: w, key: 'dockL' });
    [py, vh * 0.72, vh * 0.45, vh * 0.86, vh * 0.3].forEach((y, i) => {
      const yy = clamp(y, FEET + 6, vh - 6);
      list.push(pointAnchor('peekR', vw + 4 * k, yy, 'peekR' + i), pointAnchor('peekL', -4 * k, yy, 'peekL' + i));
    });
    list.push({ kind: 'roam', lazy: true }); // computed only if everything above is taken
    return list;
  }
  // last resort before tucking away: the clear empty spot closest to the bottom-right (e.g. an empty canvas)
  function roamAnchor() {
    const vw = vwOf(), vh = vhOf(), k = SH / VB.h;
    if (anc && anc.kind === 'roam' && anc.top < vh - 6 && clearAt(anc.left + 16, anc.top)) return pointAnchor('roam', anc.left + 16, anc.top, anc.key);
    const step = Math.max(24, Math.round(Math.min(vw, vh) / 14));
    for (let y = vh - 12; y > Math.max(FEET + 6, vh * 0.25); y -= step) {
      for (let x = vw - 34 * k; x > 34 * k; x -= step) if (clearAt(x, y)) return pointAnchor('roam', x, y, 'roam:' + Math.round(x) + ',' + Math.round(y));
    }
    return pointAnchor('roam', -999, -999, 'roam');
  }
  function placement(h) {
    if (t - lastFind > 1 || (cardEl && !cardEl.isConnected)) findPrompt();
    if (h.type === 'perch' && (!h.el || !h.el.isConnected)) { home = h = { type: 'box' }; }
    ensureBlockers();
    for (let a of candidates(h)) {
      if (a.lazy) a = roamAnchor();
      const spots = clearSpots(a);
      if (spots.length) { a.clear = spots; return a; }
    }
    const k = SH / VB.h, a = pointAnchor('tuck', vwOf() - 40 * k, vhOf() + FEET * 0.55, 'tuck');
    a.clear = [16];
    return a;
  }
  // what did you drop Boo on? → the prompt box, another element's top edge, or nothing (float freely)
  function perchAt(x, y) {
    const seen = new Set();
    for (const dy of [4, 16, 34, 56]) {
      for (const hitEl of D.elementsFromPoint(x, y + dy)) {
        if (hitEl === host || hitEl === D.documentElement || hitEl === D.body) continue;
        for (let e = hitEl, i = 0; e && e !== D.body && i < 6; e = e.parentElement, i++) {
          if (seen.has(e)) continue;
          seen.add(e);
          const r = e.getBoundingClientRect();
          if (r.width < 40 || r.height < 14) continue;
          if (r.width > vwOf() * 0.92 && r.height > vhOf() * 0.6) continue; // page-sized wrappers
          if (r.top < y - 28 || r.top > y + 60) continue;
          const cs = getComputedStyle(e);
          const solid = isOpaque(cs.backgroundColor) || parseFloat(cs.borderTopWidth) >= 1 || cs.boxShadow !== 'none' ||
            /^(IMG|IFRAME|VIDEO|CANVAS|BUTTON|TEXTAREA|INPUT|SELECT|H1|H2|H3|H4|P|LABEL|A|svg)$/.test(e.tagName);
          if (!solid) continue;
          if (cardEl && (e === cardEl || cardEl.contains(e))) return 'box';
          return e;
        }
      }
    }
    return null;
  }
  function submitBtn() {
    if (!cardEl) return null;
    return cardEl.querySelector('button[type="submit"]') || [...cardEl.querySelectorAll('button')].find((x) => /start|generate|create|send|build/i.test(x.textContent || '')) || null;
  }

  /* ---------------------------------------------------------------- inviting you to type (no dialogue, just gestures) */
  function invite() {
    if (hidden || !promptEl || working) return;
    lastAsk = now();
    const r = promptEl.getBoundingClientRect();
    glyph('?');
    run('point', { x: r.left + Math.min(r.width * 0.3, 140), y: r.top + Math.min(r.height / 2, 28) });
  }

  /* ---------------------------------------------------------------- particles */
  function particle(html, cls, sz, frames, dur, color, easing) {
    if (hidden) return;
    const el = D.createElement('div');
    el.className = 'p ' + (cls || '');
    el.innerHTML = html;
    if (sz) { el.style.width = sz + 'px'; el.style.height = sz + 'px'; el.style.margin = -sz / 2 + 'px 0 0 ' + -sz / 2 + 'px'; }
    if (color) el.style.color = color;
    fx.appendChild(el);
    const an = el.animate(frames, { duration: dur, easing: easing || 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' });
    an.onfinish = () => el.remove();
  }
  const CONF = [C.cheek, C.glow, C.ghostLine, C.heart];
  function confetti(n) {
    const k = SW / 84;
    for (let i = 0; i < (RM ? 6 : n); i++) {
      const a = -PI / 2 + rand(-1.1, 1.1), v = rand(55, 105) * k;
      const dx = Math.cos(a) * v, dy = Math.sin(a) * v, w = rand(4, 7) * k, round = Math.random() < 0.4, spin = rand(-540, 540);
      particle(`<svg viewBox="0 0 10 10" width="100%" height="100%">${round ? '<circle cx="5" cy="5" r="5" fill="currentColor"/>' : '<rect x="0" y="2" width="10" height="6" rx="1.5" fill="currentColor"/>'}</svg>`, '', w, [
        { transform: 'translate(0,0) rotate(0deg) scale(.4)', opacity: 1 },
        { transform: `translate(${dx}px,${dy}px) rotate(${spin * 0.5}deg) scale(1)`, opacity: 1, offset: 0.35 },
        { transform: `translate(${dx * 1.3}px,${dy * 0.2 + 70 * k}px) rotate(${spin}deg) scale(.9)`, opacity: 0 },
      ], rand(1100, 1600), pick(CONF), 'cubic-bezier(.15,.6,.45,1)');
    }
  }
  const HEART = '<svg viewBox="0 0 10 9" width="100%" height="100%"><path d="M5 8.6C2.2 6.6.3 4.9.3 2.8.3 1.3 1.4.3 2.7.3c1 0 1.8.5 2.3 1.3C5.5.8 6.3.3 7.3.3c1.3 0 2.4 1 2.4 2.5 0 2.1-1.9 3.8-4.7 5.8Z" fill="currentColor"/></svg>';
  function hearts(n) {
    const k = SW / 84;
    for (let i = 0; i < n; i++) setTimeout(() => {
      const x = rand(-26, 26) * k, s = rand(8, 13) * k;
      particle(HEART, '', s, [
        { transform: `translate(${x * 0.3}px,0) scale(.2)`, opacity: 0 },
        { transform: `translate(${x * 0.8}px,${-28 * k}px) scale(1)`, opacity: 1, offset: 0.3 },
        { transform: `translate(${x}px,${-68 * k}px) scale(.8)`, opacity: 0 },
      ], 1400, C.heart);
    }, i * 140);
  }
  function glyph(ch) {
    const k = SW / 84;
    particle('<span>' + ch + '</span>', 'glyph', 0, [
      { transform: `translate(${18 * k}px,${-30 * k}px) scale(0) rotate(-20deg)`, opacity: 0 },
      { transform: `translate(${22 * k}px,${-46 * k}px) scale(1.25) rotate(8deg)`, opacity: 1, offset: 0.25 },
      { transform: `translate(${22 * k}px,${-46 * k}px) scale(1)`, opacity: 1, offset: 0.75 },
      { transform: `translate(${24 * k}px,${-54 * k}px) scale(.9)`, opacity: 0 },
    ], 1300);
  }
  function floaty(ch, dir) {
    const k = SW / 84, s = rand(0.85, 1.2);
    particle('<span>' + ch + '</span>', 'zz', 0, [
      { transform: `translate(${dir * 16 * k}px,${-22 * k}px) scale(${0.5 * s})`, opacity: 0 },
      { transform: `translate(${dir * 24 * k}px,${-38 * k}px) scale(${0.9 * s}) rotate(-8deg)`, opacity: 1, offset: 0.35 },
      { transform: `translate(${dir * 36 * k}px,${-62 * k}px) scale(${1.2 * s}) rotate(6deg)`, opacity: 0 },
    ], 2400);
  }

  /* ---------------------------------------------------------------- gaze */
  function eyePoint() { const k = SH / VB.h; return { x: X + S.face.x * k, y: Y - (GROUND - 56) * k - hy * k }; }
  function gazeAt(px, py) {
    const c = eyePoint(), dx = px - c.x, dy = py - c.y;
    return { x: dx / (Math.abs(dx) + 110), y: dy / (Math.abs(dy) + 90) };
  }
  function blink(at, dur) { blinks.push({ at: at == null ? t : at, dur: dur || 0.15 }); }
  function blinkMul() {
    let m = 1;
    blinks = blinks.filter((b) => t - b.at < b.dur);
    for (const b of blinks) {
      const p = (t - b.at) / b.dur;
      if (p < 0) continue;
      m = Math.min(m, clamp(p < 0.45 ? 1 - p / 0.45 : (p - 0.45) / 0.55, 0, 1));
    }
    return m;
  }
  function gaze() {
    let g;
    if (gazeOv && t < gazeOv.until) g = gazeAt(gazeOv.x, gazeOv.y);
    else if (mode === 'reading' && caret) g = gazeAt(caret.x, caret.y);
    else if (pointer.seen) g = gazeAt(pointer.x, pointer.y);
    else g = { x: 0, y: 0.2 };
    return { x: g.x + micro.x, y: g.y + micro.y };
  }

  /* ---------------------------------------------------------------- gestures */
  function jump(p) { overlay('crouch', { p: p || 1 }); }
  // how high Boo can hop (svg units) without its head bumping into text or media above it
  function headroom() {
    const k = SH / VB.h, l = X - 30 * k, r = X + 30 * k, top = Y - 80 * k;
    let room = Math.max(0, top);
    for (const b of blockers) if (b.left < r && b.right > l && b.bottom <= top + 2) room = Math.min(room, top - b.bottom);
    return Math.max(0, room) / k;
  }
  function armToward(px, py, side) {
    // arm angle (0 = hanging down, + = outward/up) that points at a page coordinate
    const k = SH / VB.h, sx = X + ((side < 0 ? 27.5 : 72.5) - 50) * k, sy = Y - (GROUND - 64) * k - hy * k;
    const dx = px - sx, dy = py - sy;
    return (Math.atan2(side < 0 ? -dx : dx, dy) * 180) / PI;
  }
  const A = {
    wave: { dur: 2, prio: 2, fn(p, T, e) {
      const r = env(p, 0.1, 0.2);
      T.armR = lerp(T.armR, 150 + Math.sin(e * 13) * 22, r); T.extR = 1 + 0.15 * r;
      T.eyes = 'happy'; T.mouth = 'grin'; T.rot += Math.sin(e * 6) * 3 * r * M; T.blush = Math.max(T.blush, 0.6);
    } },
    curious: { dur: 1.6, prio: 1, start() { jump(0.45); }, fn(p, T, e) {
      const r = env(p, 0.1, 0.3);
      T.rot += 7 * r; T.eyes = 'wide'; if (p < 0.6) T.armR = lerp(T.armR, 140 + Math.sin(e * 12) * 18, r);
    } },
    celebrate: { dur: 1.9, prio: 3, start(o) { sitting = false; jump(1.15); confetti(18); o.j2 = false; }, fn(p, T, e, o) {
      if (!o.j2 && e > 0.75) { o.j2 = true; jump(0.8); confetti(10); }
      const r = env(p, 0.08, 0.2);
      T.armL = lerp(T.armL, 162 + Math.sin(e * 20) * 9, r); T.armR = lerp(T.armR, 162 + Math.sin(e * 20 + 1) * 9, r);
      T.extL = T.extR = 1 + 0.12 * r; T.eyes = 'happy'; T.mouth = 'grin'; T.blush = 0.8; T.sit = 0;
    } },
    giggle: { dur: 1.2, prio: 3, start() { kick('sy', -3); kick('sx', 2.4); }, fn(p, T, e) {
      const r = env(p, 0.06, 0.3);
      T.eyes = 'squint'; T.mouth = 'grin'; T.blush = 1; T.rot += Math.sin(e * 26) * 6 * (1 - p) * M;
      T.armL = lerp(T.armL, -48, r); T.armR = lerp(T.armR, -48, r); T.extL = T.extR = 1.15;
    } },
    grumpy: { dur: 1.8, prio: 3, start() { jump(0.35); setTimeout(() => jump(0.3), 380); }, fn(p, T) {
      const r = env(p, 0.08, 0.2);
      T.brow = 'angry'; T.open = 0.85; T.mouth = 'flat'; T.blush = 0.15;
      T.armL = lerp(T.armL, -62, r); T.armR = lerp(T.armR, -62, r); T.extL = T.extR = 1.25; T.face += -2 * r;
    } },
    dizzy: { dur: 2.8, prio: 4, fn(p, T, e) {
      const r = env(p, 0.05, 0.2);
      T.eyes = 'spiral'; T.mouth = 'wavy'; T.rot += Math.sin(e * 4.6) * 10 * r * M; T.ant += Math.sin(e * 4.6) * 25 * r;
      T.armL = lerp(T.armL, 50 + Math.sin(e * 5) * 30, r); T.armR = lerp(T.armR, 50 + Math.sin(e * 5 + 2) * 30, r);
    } },
    startle: { dur: 1.5, prio: 4, start() { jump(1.3); glyph('!'); sitting = false; }, fn(p, T, e) {
      const r1 = e < 0.5 ? 1 : Math.max(0, 1 - (e - 0.5) * 2.2);
      if (r1 > 0.2) { T.eyes = 'wide'; T.mouth = 'o'; T.brow = 'up'; }
      T.armL = lerp(T.armL, 95, r1); T.armR = lerp(T.armR, 95, r1); T.sit = 0;
      if (e > 0.6 && e < 1.3) { const k = (e - 0.6) / 0.7; T.lookX = Math.sin(k * 11) * 0.6 * (1 - k); T.face = T.lookX * 4; }
    }, end() { blink(); } },
    lookAround: { dur: 2.6, prio: 1, start() { blink(t + 0.3); blink(t + 1.2); }, fn(p, T) {
      const gx = p < 0.1 ? T.lookX : p < 0.45 ? -0.9 : p < 0.82 ? 0.9 : T.lookX;
      T.lookX = gx; T.lookY = -0.1; T.face = gx * 4;
    } },
    stretch: { dur: 2.4, prio: 1, start() { sitting = false; }, fn(p, T) {
      const r = Math.sin(Math.min(1, p / 0.85) * PI);
      T.armL = lerp(T.armL, 168, r); T.armR = lerp(T.armR, 168, r); T.extL = T.extR = 1 + 0.25 * r;
      T.sy *= 1 + 0.1 * r * M; T.sx *= 1 - 0.06 * r * M; if (r > 0.3) { T.eyes = 'closed'; T.mouth = r > 0.6 ? 'yawn' : 'o'; }
    }, end() { kick('sy', -1.8); } },
    hum: { dur: 3.4, prio: 1, start() { floaty('♪', -1); setTimeout(() => floaty('♫', 1), 900); setTimeout(() => floaty('♪', -1), 1900); }, fn(p, T, e) {
      const r = env(p, 0.12, 0.2), s = Math.sin(e * 3.4);
      T.eyes = 'happy'; T.mouth = 'cat'; T.blush = 0.55; T.rot += s * 7 * r * M; T.face += s * 2 * r;
      T.armL += s * 22 * r; T.armR -= s * 22 * r;
    } },
    yawn: { dur: 2.4, prio: 1, fn(p, T) {
      const r = Math.sin(Math.min(1, p / 0.9) * PI);
      if (r > 0.25) { T.eyes = 'closed'; T.mouth = 'yawn'; }
      T.sy *= 1 + 0.06 * r * M; T.armR = lerp(T.armR, 158, r * 0.9); T.extR = 1 + 0.15 * r; T.faceY -= 1.5 * r;
    } },
    thumbs: { dur: 1.5, prio: 2, start() { overlay('nod'); }, fn(p, T) {
      const r = env(p, 0.1, 0.25);
      T.armR = lerp(T.armR, 150, r); T.extR = 1 + 0.1 * r; T.eyes = 'happy'; T.mouth = 'grin';
    } },
    nod: { dur: 0.8, prio: 1, start() { overlay('nod'); }, fn(p, T) { T.mouth = 'smile'; } },
    sad: { dur: 3, prio: 3, fn(p, T) {
      const r = env(p, 0.1, 0.2);
      T.eyes = 'dot'; T.brow = 'sad'; T.mouth = 'frown'; T.lookY = lerp(T.lookY, 0.6, r); T.faceY += 2 * r;
      T.armL = lerp(T.armL, 6, r); T.armR = lerp(T.armR, 6, r); T.sy *= 1 - 0.05 * r; T.ant = lerp(T.ant, 28, r); T.blush = 0.1;
    } },
    read: { dur: 2.1, prio: 1, fn(p, T, e, o) {
      const lines = 2, lp = (p * lines) % 1, line = Math.min(lines - 1, Math.floor(p * lines));
      const g = gazeAt(o.rect.left + o.rect.width * ease(lp), o.rect.top + (o.rect.height * (line + 0.5)) / lines);
      T.lookX = g.x; T.lookY = g.y; T.face = g.x * 3; T.mouth = 'cat'; T.open = 0.85;
    } },
    excited: { dur: 0.9, prio: 1, start() { jump(0.55); }, fn(p, T) {
      const r = env(p, 0.1, 0.4); T.eyes = 'wide'; T.mouth = 'grin'; T.armL += 50 * r; T.armR += 50 * r;
    } },
    love: { dur: 2, prio: 2, start() { hearts(5); }, fn(p, T, e) {
      const r = env(p, 0.1, 0.2);
      T.eyes = 'heart'; T.mouth = 'cat'; T.blush = 1; T.rot += Math.sin(e * 5) * 4 * r * M;
      T.armL = lerp(T.armL, -58, r); T.armR = lerp(T.armR, -58, r); T.extL = T.extR = 1.2;
    } },
    perk: { dur: 0.9, prio: 1, start() { jump(0.55); blink(t + 0.05); }, fn(p, T) { T.eyes = 'wide'; T.mouth = 'smile'; } },
    lonely: { dur: 3, prio: 1, start() { glyph('?'); blink(t + 0.6); }, fn(p, T) {
      const r = env(p, 0.1, 0.2), gx = p < 0.4 ? -0.8 : p < 0.8 ? 0.8 : 0;
      T.lookX = lerp(T.lookX, gx, r); T.face = T.lookX * 4; T.brow = 'sad'; T.mouth = 'flat';
    } },
    peek: { dur: 2.6, prio: 1, start() { sitting = false; }, fn(p, T) {
      let pk;
      if (p < 0.12) pk = ease(p / 0.12) * 1.3; else if (p < 0.3) pk = 1.3; else if (p < 0.85) pk = 0.8; else pk = 0;
      T.peek = pk; T.sit = 0;
      if (p > 0.3 && p < 0.85) { const k = (p - 0.3) / 0.55; T.lookX = k < 0.5 ? -0.8 : 0.8; T.face = T.lookX * 3; T.eyes = 'wide'; }
    }, end() { jump(0.9); } },
    twirl: { dur: 1.3, prio: 1, start() { sitting = false; jump(0.45); }, fn(p, T) {
      const r = env(p, 0.05, 0.08); T.spin = lerp(1, Math.cos(ease(p) * PI2 * 2), r);
      T.eyes = 'happy'; T.mouth = 'cat'; T.armL += 40 * r; T.armR += 40 * r; T.blush = 0.6;
    } },
    boo: { dur: 1.6, prio: 2, start() { jump(0.4); }, fn(p, T) {
      const r = env(p, 0.08, 0.3);
      T.sx *= 1 + 0.14 * r; T.sy *= 1 + 0.12 * r; T.armL = lerp(T.armL, 150, r); T.armR = lerp(T.armR, 150, r);
      T.extL = T.extR = 1 + 0.2 * r; T.eyes = 'wide'; T.mouth = 'grin'; T.brow = 'up';
    } },
    point: { dur: 2.4, prio: 2, start() { sitting = false; }, fn(p, T, e, o) {
      const r = env(p, 0.12, 0.2), side = o.x < X ? -1 : 1, a = armToward(o.x, o.y, side);
      if (side < 0) { T.armL = lerp(T.armL, a, r); T.extL = 1 + 0.35 * r; } else { T.armR = lerp(T.armR, a, r); T.extR = 1 + 0.35 * r; }
      const g = gazeAt(o.x, o.y); T.lookX = g.x; T.lookY = g.y; T.face = g.x * 3; T.eyes = 'wide'; T.mouth = 'grin'; T.sit = 0;
    } },
    nope: { dur: 1.1, prio: 3, start() { blink(); }, fn(p, T, e) {
      const r = env(p, 0.08, 0.25); T.lookX = Math.sin(e * 14) * 0.7 * r; T.face = T.lookX * 4; T.brow = 'sad'; T.mouth = 'flat';
      T.rot += Math.sin(e * 14) * 4 * r * M;
    } },
    flinch: { dur: 0.7, prio: 2, start() { kick('sy', -2.5); }, fn(p, T) { T.eyes = 'squint'; T.mouth = 'o'; T.armL = 100; T.armR = 100; } },
  };
  const O = {
    crouch: { dur: 0.11, fn(p, T) { T.sy *= 0.84; T.sx *= 1.12; }, end(o) { hv = Math.min(300 * Math.sqrt(o.p) * (RM ? 0.5 : 1), Math.sqrt(2 * G * Math.max(0, headroom() - 4))); kick('sy', 2.8 * o.p); kick('sx', -2 * o.p); } },
    nod: { dur: 0.75, fn(p, T) { const v = Math.sin(p * PI2) * (1 - p); T.faceY += v * 3.4; T.lookY += v * 0.3; } },
    tick: { dur: 0.22, fn(p, T) { T.faceY += Math.sin(p * PI) * 1.4; } },
  };
  function run(name, o) {
    const d = A[name];
    if (!d || hidden) return;
    if (name === 'point' && !(o && Number.isFinite(o.x) && Number.isFinite(o.y))) return;
    if (act && act.prio > d.prio) return;
    act = Object.assign({}, d, { name, o: o || {}, t0: t });
    hist.push(name); if (hist.length > 14) hist.shift();
    if (d.start) d.start(act.o);
  }
  function overlay(name, o) { const d = O[name]; if (d) overlays.push(Object.assign({}, d, { o: o || {}, t0: t })); }

  /* ---------------------------------------------------------------- brain: where to walk, when to sit */
  function walkTo(x, speed) { tx = nearestSpot(anc, x); walkSpeed = speed || 70; sitting = false; }
  function think() {
    const w = anc.width, minX = 18, maxX = Math.max(minX, w - 18);
    if (working) {
      if (paceStop > t) return;
      if (tx == null) {
        if (Math.random() < 0.3) { paceStop = t + rand(1.6, 2.8); return; } // stop and think, hand on chin
        paceDir *= -1;
        walkTo(paceDir > 0 ? lerp(minX, maxX, rand(0.65, 0.9)) : lerp(minX, maxX, rand(0.1, 0.35)), 48);
      }
      return;
    }
    if (mode === 'reading') {
      if (caret && anc.kind === 'box') {
        const target = clamp(caret.x - anc.left, minX, maxX);
        if (Math.abs(target - cx) > 34) walkTo(target, 95);
      }
      return;
    }
    if (mode === 'asleep' || mode === 'drowsy') { if (!sitting && tx == null) sitting = true; return; }
    if (mode !== 'idle' || act || tx != null) return;
    if (pendingPoint) {
      const b = pendingPoint.el.getBoundingClientRect();
      if (anc.kind === 'box') {
        const target = clamp(b.left + b.width / 2 - anc.left - 22, minX, maxX);
        if (Math.abs(target - cx) > 8) { walkTo(target, 80); return; }
      }
      run('point', { x: b.left + b.width / 2, y: b.top + b.height / 2 });
      pendingPoint = null; return;
    }
    if (t < nextThink) return;
    nextThink = t + rand(4.5, 9.5);
    const r = Math.random(), recent = t - pointer.movedAt < 2;
    const edge = /^(box|perch|dock)$/.test(anc.kind), spots = anc.clear || [];
    if (r < 0.28) { if (spots.length > 2) { let nx = pick(spots); if (Math.abs(nx - cx) < 40) nx = pick(spots); walkTo(nx, rand(45, 70)); } }
    else if (r < 0.44) sitting = !sitting;
    else if (r < 0.52) run('lookAround');
    else if (r < 0.58) run('stretch');
    else if (r < 0.66) run('hum');
    else if (r < 0.73) run(edge ? 'peek' : 'twirl');
    else if (r < 0.80) run('twirl');
    else if (r < 0.86 && recent) run('wave');
    else if (r < 0.90) run('boo');
  }
  function maybePoint() {
    if (!promptEl || working || pendingPoint || mode !== 'idle') return;
    const v = (promptEl.value || '').trim();
    if (v.length < 12 || v === lastPointText || t - lastType < 6) return;
    const b = submitBtn();
    if (!b || b.disabled) return;
    lastPointText = v; pendingPoint = { el: b };
  }

  /* ---------------------------------------------------------------- targets */
  function targets(walking) {
    const T = {
      lookX: 0, lookY: 0, open: 1, blush: 0.3, armL: 24, armR: 24, extL: 1, extR: 1, sx: 1, sy: 1, rot: 0,
      sit: sitting ? 1 : 0, peek: 0, face: 0, faceY: 0, ant: 0, legL: 0, legR: 0, glow: 0,
      eyes: 'open', mouth: 'smile', brow: '', spin: 1,
    };
    const br = Math.sin((t * PI2) / (mode === 'asleep' ? 5 : 3.4));
    T.sy = 1 + br * 0.02 * M; T.sx = 1 - br * 0.012 * M;
    T.armL = 24 + Math.sin(t * 1.3) * 3 * M; T.armR = 24 + Math.sin(t * 1.3 + 0.8) * 3 * M;
    const g = gaze(); T.lookX = g.x; T.lookY = g.y; T.face = g.x * 2.4;
    if (T.sit > 0.5) { T.legL = Math.sin(t * 2.1) * 7 * M; T.legR = Math.sin(t * 2.1 + 1.5) * 7 * M; }
    if (walking) {
      T.armL = 34 + Math.sin(t * 9) * 9; T.armR = 34 + Math.sin(t * 9 + 1.3) * 9; // little flutters while gliding
      T.rot = clamp(vx * 0.1, -11, 11); T.face = facing * 3 + g.x; T.ant = -vx * 0.25;
    }
    switch (mode) {
      case 'reading': T.mouth = 'cat'; T.glow = 0.7; T.sit = 0; break;
      case 'working':
        T.glow = 0.6 + 0.4 * Math.sin(t * 6); T.mouth = 'flat'; T.sit = 0;
        if (!walking) { T.armR = -78; T.extR = 1.55; T.lookX = -0.45; T.lookY = -0.6; T.face = -2; T.brow = 'up'; }
        else T.lookY = 0.5;
        break;
      case 'drowsy': T.open = 0.42 + Math.sin(t * 0.7) * 0.06; T.mouth = 'flat'; T.lookX *= 0.4; T.lookY = 0.3; T.ant = 14; break;
      case 'asleep':
        T.eyes = 'closed'; T.mouth = 'o'; T.sit = 1; T.lookX = 0; T.face = 0; T.rot = Math.sin(t * 0.6) * 3 * M; T.ant = 24;
        T.armL = 14; T.armR = 14; T.legL = T.legR = 0; break;
      case 'covering': {
        const peek = t % 4.6 > 3.3;
        T.armL = -116; T.armR = peek ? 40 : -116; T.extL = 1.6; T.extR = peek ? 1 : 1.6;
        T.eyes = peek ? 'open' : 'happy'; T.mouth = 'cat'; T.blush = 0.9; T.lookX = peek ? 0.5 : 0; T.face = peek ? 2 : 0; T.sit = 0;
        break;
      }
    }
    if (hoverSelf && !dragging && mode !== 'asleep') { if (T.eyes === 'open') T.eyes = 'happy'; T.blush = 0.95; T.mouth = 'grin'; }
    if (dragging) {
      const fl = Math.sin(t * 18);
      T.rot = clamp(-dragVx * 0.03, -30, 30); T.eyes = 'wide'; T.mouth = 'o'; T.sit = 0;
      T.armL = 140 + fl * 22; T.armR = 140 - fl * 22; T.legL = fl * 14; T.legR = -fl * 14; T.ant = clamp(dragVx * 0.06, -35, 35);
    }
    if (leap) { T.armL = 150; T.armR = 150; T.eyes = 'wide'; T.mouth = 'grin'; T.sit = 0; }
    if (anc && anc.kind === 'peekR') { T.rot -= 14; T.lookX = Math.min(T.lookX, -0.3); }
    if (anc && anc.kind === 'peekL') { T.rot += 14; T.lookX = Math.max(T.lookX, 0.3); }
    if (swipe) { // zooming in, then hauling the new page onto the screen
      const p = swipeProgress();
      T.sit = 0; T.spin = 1;
      if (p < 0.25) { T.eyes = 'wide'; T.mouth = 'o'; T.brow = 'up'; T.armL = 150; T.armR = 150; }
      else if (!swipe.pull) { T.eyes = 'wide'; T.mouth = 'smile'; T.armR = 96; T.extR = 1.5; T.armL = -96; T.extL = 1.7; T.lookX = 0.6; T.face = 3; } // grabbing the edge, ready
      else if (p < 0.88) { T.eyes = 'squint'; T.mouth = 'grin'; T.armR = 96; T.extR = 1.5; T.armL = -96; T.extL = 1.7; T.rot = -14; T.lookX = 0.6; T.face = 3; }
      else { T.eyes = 'happy'; T.mouth = 'grin'; T.blush = 0.9; }
    }
    if (scrollLook.until > t) T.lookY += scrollLook.dir * 0.35;

    if (act) {
      const e = t - act.t0, p = e / act.dur;
      if (p >= 1) { const a = act; act = null; if (a.end) a.end(a.o); } else act.fn(p, T, e, act.o);
    }
    overlays = overlays.filter((ov) => {
      const e = t - ov.t0, p = e / ov.dur;
      if (p >= 1) { if (ov.end) ov.end(ov.o); return false; }
      ov.fn(p, T, e, ov.o); return true;
    });
    // secondary motion: antenna & arms lag behind jumps
    T.ant += clamp(hv * 0.05, -20, 20);
    const lag = clamp(hv * 0.07, -25, 25); T.armL += lag; T.armR += lag;
    return T;
  }

  /* ---------------------------------------------------------------- render */
  function render(T, bm, walking) {
    host.style.transform = 'translate3d(' + f2(X - SW / 2) + 'px,' + f2(Y - FEET) + 'px,0)';
    const pk = clamp(S.peek.x, 0, 1.4);
    // while peeking, everything below the edge is hidden so Boo ducks "behind" the prompt box
    stage.style.clipPath = pk > 0.02 && !dragging && !leap ? 'inset(-300px -300px ' + f2(SH - FEET) + 'px -300px)' : 'none';

    const sit = clamp(S.sit.x, 0, 1), free = !anc || !/^(box|perch|dock)$/.test(anc.kind);
    // hovering: floats a little above the edge, settles onto it when "sitting"
    const hover = lerp(6 + Math.sin((t * PI2) / 3.2) * 2.4 * M, 0.5, sit);
    allG.setAttribute('transform', 'translate(0 ' + f2(-hy - hover + pk * 36) + ')');
    stage.style.opacity = f2(1 - Math.min(1, pk) * 0.35);
    bodyG.setAttribute('transform', 'translate(50 96) rotate(' + f2(S.rot.x) + ') scale(' + f2(S.sx.x * T.spin) + ' ' + f2(S.sy.x * (1 - sit * 0.05)) + ') translate(-50 -96)');

    // the wavy hem trails behind movement
    const sway = clamp(-vx * 0.06 - dragVx * 0.008 + (swipe && swipeProgress() > 0.3 ? 7 : 0), -9, 9) + Math.sin(t * 1.3) * 0.6;
    const base = 95 + sit * 3, xs = [74, 62, 50, 38, 26], ys = xs.map((_, i) => base + Math.sin(ghostPhase + i * 1.35) * 2.2);
    let gd = 'M' + f2(26 + sway) + ' ' + f2(ys[4]) + 'L26 64C26 47 37 36 50 36C63 36 74 47 74 64L' + f2(74 + sway) + ' ' + f2(ys[0]);
    for (let i = 1; i < 5; i++) gd += 'Q' + f2(xs[i] + 6 + sway) + ' ' + f2(base - 6) + ' ' + f2(xs[i] + sway) + ' ' + f2(ys[i]);
    ghostP.setAttribute('d', gd + 'Z');

    const sh = clamp(1 - (hy + hover) / 40, 0.3, 1);
    shadowE.setAttribute('rx', f2(17 * sh)); shadowE.setAttribute('opacity', f2(0.12 * sh * (pk > 0.05 || dragging || leap || free ? 0 : 1)));

    // a little wisp on top that bounces around
    const a = (clamp(S.ant.x, -60, 60) * PI) / 180;
    stem.setAttribute('d', 'M49 37Q' + f2(47 + Math.sin(a) * 3) + ' 30.5 ' + f2(53.5 + Math.sin(a) * 6) + ' ' + f2(30 + Math.abs(Math.sin(a)) * 1.6));
    const gl = clamp(S.glow.x, 0, 1);
    halo.setAttribute('opacity', f2(gl * 0.45 * (0.6 + 0.4 * Math.sin(t * 5))));
    halo.setAttribute('r', f2(34 + gl * 4 * (0.5 + 0.5 * Math.sin(t * 5))));

    // face
    const fxo = S.face.x + S.lookX.x * 3.4, fyo = S.faceY.x + S.lookY.x * 2.6;
    faceG.setAttribute('transform', 'translate(' + f2(fxo) + ' ' + f2(fyo) + ')');
    const open = Math.max(0, S.open.x) * bm;
    eyes.forEach((ey, i) => {
      const side = i ? 1 : -1, es = eyeShape(T.eyes, open, side);
      ey.e.setAttribute('d', es.d);
      ey.e.setAttribute('fill', es.f || 'none');
      ey.e.setAttribute('stroke', es.s ? C.ink : 'none');
      ey.e.setAttribute('stroke-width', es.s ? '2.4' : '0');
      ey.e.setAttribute('stroke-linecap', 'round'); ey.e.setAttribute('stroke-linejoin', 'round');
      ey.e.setAttribute('transform', es.spin ? 'rotate(' + f2((t * 400 * side) % 360) + ')' : '');
      ey.c1.setAttribute('opacity', es.cl ? '1' : '0'); ey.c2.setAttribute('opacity', es.cl ? '.7' : '0');
      const b = BROW[T.brow];
      ey.br.setAttribute('d', b ? b[i] : '');
    });
    const m = MOUTH[T.mouth] || MOUTH.smile;
    mouthE.setAttribute('d', m.d);
    mouthE.setAttribute('fill', m.f ? C.ink : 'none');
    mouthE.setAttribute('stroke', C.ink); mouthE.setAttribute('stroke-width', m.f ? '1' : '2');
    tongue.setAttribute('opacity', m.tg ? '1' : '0');
    const bl = clamp(S.blush.x, 0, 1);
    ckL.setAttribute('opacity', f2(0.18 + bl * 0.55)); ckR.setAttribute('opacity', f2(0.18 + bl * 0.55));
    ckL.setAttribute('cx', f2(35 + fxo * 0.6)); ckR.setAttribute('cx', f2(65 + fxo * 0.6));

    // arms (0° = hanging down, positive = outward/up)
    const dL = 'M0 0L0 ' + f2(10 * S.extL.x), dR = 'M0 0L0 ' + f2(10 * S.extR.x);
    const tL = 'translate(27.5 70) rotate(' + f2(S.armL.x) + ')', tR = 'translate(72.5 70) rotate(' + f2(-S.armR.x) + ')';
    armLE.setAttribute('d', dL); armLo.setAttribute('d', dL); armLE.setAttribute('transform', tL); armLo.setAttribute('transform', tL);
    armRE.setAttribute('d', dR); armRo.setAttribute('d', dR); armRE.setAttribute('transform', tR); armRo.setAttribute('transform', tR);

    stage.style.transform = swipeZoom > 1.001 ? 'scale(' + f2(swipeZoom) + ')' : '';
  }

  /* ---------------------------------------------------------------- main loop */
  function setMode(m) {
    if (m === mode) return;
    const prev = mode; mode = m;
    if (prev === 'asleep' && m !== 'asleep') { sitting = false; run('startle'); }
    else if (prev === 'drowsy' && m === 'idle') { blink(); blink(t + 0.25); sitting = false; run('perk'); }
    if (m === 'working') { sitting = false; tx = null; }
    if (m === 'drowsy') run('yawn');
  }
  function afterEntrance() {
    store.set('met', true);
    setTimeout(() => {
      run('wave');
      if (promptEl && !(promptEl.value || '').trim()) setTimeout(invite, 1900);
    }, 250);
  }
  function leapTo(a2, dur) {
    const toCx = nearestSpot(a2, X - a2.left);
    leap = { fx: X, fy: Y, t0: t, dur: dur || 0.6, cx: toCx };
    anc = a2; cx = toCx; tx = null; sitting = false;
  }
  let watchdog = 0, nextZ = 0;
  function tick() {
    t = now();
    const dt = clamp(t - last, 0, 1 / 30); last = t;
    if (hidden) return;

    // where to live: re-checked a few times a second so Boo moves out of the way when content shows up
    if (!anc || (t - lastPlace > 0.3 && !swipe)) {
      lastPlace = t;
      const a2 = placement(home);
      if (!anc) {
        anc = a2; cx = nearestSpot(a2, a2.width * 0.7); X = anc.left + cx; Y = anc.top; hy = RM || swipe ? 0 : 150; hv = 0;
        if (RM) { entranceDone = true; afterEntrance(); }
      } else if (a2.key !== anc.key) { if (!dragging && !leap) leapTo(a2); }
      else { anc.clear = a2.clear; anc.left = a2.left; anc.top = a2.top; anc.width = a2.width; }
      // content appeared under Boo: glide (or hop, if it's far) to the nearest clear spot
      if (!dragging && !leap && anc.clear && anc.clear.length) {
        const ns = nearestSpot(anc, cx);
        if (Math.abs(ns - cx) > 10 && (tx == null || Math.abs(nearestSpot(anc, tx) - tx) > 1)) {
          if (Math.abs(ns - cx) > 120) leapTo(anc, 0.45); else walkTo(ns, 90);
        }
      }
    } else if (anc.el && anc.el.isConnected && !swipe) { // ride along with the element between checks (scrolling)
      const r = anc.el.getBoundingClientRect();
      anc.left = r.left + anc.ox; anc.top = r.top + 1;
    }
    if (prevAY != null && /^(box|perch)$/.test(anc.kind) && !leap) { const dy = anc.top - prevAY; if (Math.abs(dy) > 0.5) kick('ant', clamp(dy * 6, -260, 260)); }
    prevAY = anc.top;

    // gliding along the edge
    const spots = anc.clear && anc.clear.length ? anc.clear : [Math.min(18, anc.width / 2)];
    const minX = spots[0], maxX = spots[spots.length - 1];
    let desired = 0;
    if (tx != null) tx = clamp(tx, minX, maxX);
    if (tx != null && !dragging && !leap && S.peek.x < 0.2) {
      if (S.sit.x > 0.35) desired = 0; // stand up first
      else { const d = tx - cx; if (Math.abs(d) < 2.5) tx = null; else desired = clamp(d * 5, -walkSpeed, walkSpeed); }
    }
    vx = lerp(vx, desired, 1 - Math.exp(-dt * 9));
    if (Math.abs(vx) < 0.5 && desired === 0) vx = 0;
    cx = clamp(cx + vx * dt, minX - 10, maxX + 10);
    const walking = Math.abs(vx) > 7 && !dragging && !leap;
    if (walking) { phase += (Math.abs(vx) * dt * PI) / 15; facing = Math.sign(vx); }
    ghostPhase += dt * (3.2 + Math.min(6, Math.abs(vx) * 0.06 + Math.abs(dragVx) * 0.01));

    // where the feet are
    if (swipe) swipeTick();
    else if (dragging && dragPos) { X = dragPos.x; Y = dragPos.y; }
    else if (leap) {
      const p = clamp((t - leap.t0) / leap.dur, 0, 1), e = ease(p);
      const toX = anc.left + leap.cx, toY = anc.top;
      X = lerp(leap.fx, toX, e); Y = lerp(leap.fy, toY, e) - Math.sin(p * PI) * Math.min(120, 40 + Math.abs(toY - leap.fy) * 0.25);
      if (p >= 1) { leap = null; kick('sy', -3.5); kick('sx', 2.6); }
    } else { X = anc.left + cx; Y = anc.top; }

    // jumps with gravity
    if (hy > 0 || hv !== 0) {
      hv -= G * dt; hy += hv * dt;
      if (hy <= 0) {
        const impact = -hv; hy = 0; hv = 0;
        if (impact > 60) { kick('sy', -impact * 0.0105); kick('sx', impact * 0.008); }
        if (!entranceDone) { entranceDone = true; afterEntrance(); }
      }
    }

    if (working) lastActivity = t;
    const idleFor = t - lastActivity;
    setMode(coverEyes ? 'covering' : working ? 'working' : t - lastType < 1.6 ? 'reading'
      : idleFor > 70 ? 'asleep' : idleFor > 40 ? 'drowsy' : 'idle');

    if (t > nextBlink && mode !== 'asleep') {
      const slow = mode === 'drowsy';
      blink(t, slow ? 0.4 : 0.15);
      if (!slow && Math.random() < 0.2) blink(t + 0.22);
      nextBlink = t + (slow ? rand(1.3, 2.8) : rand(2.2, 5.5));
    }
    if (t > nextMicro) { micro = { x: rand(-0.05, 0.05), y: rand(-0.04, 0.04) }; nextMicro = t + rand(0.5, 1.8); }
    if (mode === 'asleep' && t > nextZ) { floaty('z', 1); nextZ = t + 1.8; }
    if (!pointer.inside && pointer.leftAt && t - pointer.leftAt > 3.2 && !lonelyDone && mode === 'idle') { lonelyDone = true; run('lonely'); }
    petDist *= Math.exp(-dt * 1.3);
    dragVx *= Math.exp(-dt * 5);

    if (entranceDone && !dragging && !leap && !swipe) { think(); if (watchdog % 30 === 0) maybePoint(); }

    const T = targets(walking);
    for (const key in S) {
      const sp = S[key];
      if (Number.isFinite(T[key])) sp.t = T[key];
      sp.step(dt);
      if (!Number.isFinite(sp.x)) { sp.x = sp.t; sp.v = 0; }
    }
    render(T, blinkMul(), walking);
    if (++watchdog % 120 === 0 && !host.isConnected) D.documentElement.appendChild(host);
  }
  function frame() { tick(); requestAnimationFrame(frame); }

  /* ---------------------------------------------------------------- interaction: Boo itself */
  const hitOf = (e) => e.target && e.target.closest && e.target.closest('.hit');
  svg.addEventListener('pointerover', (e) => { if (hitOf(e)) hoverSelf = true; });
  svg.addEventListener('pointerleave', () => { hoverSelf = false; });
  svg.addEventListener('pointerout', (e) => { if (!e.relatedTarget || !svg.contains(e.relatedTarget)) hoverSelf = false; });
  svg.addEventListener('pointerdown', (e) => {
    if (!hitOf(e) || e.button > 0) return;
    e.preventDefault();
    drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: e.clientX - X, oy: e.clientY - Y, moved: false, lx: e.clientX, lt: performance.now(), touch: e.pointerType !== 'mouse' };
    if (drag.touch) {
      const d0 = drag;
      d0.pet = setTimeout(() => { if (drag === d0 && !d0.moved) { d0.petted = true; lastLove = now(); run('love'); } }, 550);
    }
    try { svg.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
  });
  svg.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > (drag.touch ? 10 : 5)) {
      clearTimeout(drag.pet); drag.moved = true; dragging = true; stage.classList.add('drag'); act = null; tx = null; sitting = false; hy = 0; hv = 0; blink();
      drag.oy = -SH * 0.12; // hold it by the head
    }
    if (drag.moved) {
      const n = performance.now(), dtm = Math.max(8, n - drag.lt);
      dragVx = lerp(dragVx, ((e.clientX - drag.lx) / dtm) * 1000, 0.35);
      drag.lx = e.clientX; drag.lt = n;
      dragPos = { x: e.clientX - drag.ox, y: e.clientY - drag.oy };
    }
  });
  let lastTap = 0;
  function endDrag(e) {
    if (!drag) return;
    clearTimeout(drag.pet);
    if (drag.petted) { try { svg.releasePointerCapture(drag.id); } catch (err) { /* noop */ } drag = null; return; }
    const touch = drag.touch;
    try { svg.releasePointerCapture(drag.id); } catch (err) { /* noop */ }
    const moved = drag.moved; drag = null;
    if (!moved) {
      const n = performance.now();
      if (touch && e && e.type === 'pointerup' && n - lastTap < 380) { lastTap = 0; if (home.type === 'box') run('twirl'); else goHome(); return; }
      lastTap = n; poke(); return;
    }
    dragging = false; stage.classList.remove('drag'); dragPos = null;
    // settle where it was dropped (prompt box, on top of another element, or in the air) if that spot is clear
    ensureBlockers(true);
    const target = perchAt(X, Y);
    let h, a = null;
    if (target === 'box') h = { type: 'box' };
    else if (target) h = { type: 'perch', el: target };
    else {
      const vw = vwOf(), vh = vhOf();
      outer: for (const rad of [0, 18, 36, 60, 90]) {
        for (let i = 0; i < (rad ? 8 : 1); i++) {
          const x = X + Math.cos((i / 8) * PI2) * rad, y = Y + Math.sin((i / 8) * PI2) * rad;
          if (clearAt(x, y)) { h = { type: 'free', fx: x / vw, fy: y / vh }; break outer; }
        }
      }
    }
    if (h) { a = candidates(h)[0]; if (a && a.kind === (h.type === 'free' ? 'free' : h.type)) a.clear = clearSpots(a); else a = null; }
    if (a && a.clear.length) { setHome(h); leapTo(a, 0.45); lastPlace = t; }
    else { run('nope'); leapTo(placement(home), 0.55); lastPlace = t; } // would cover content: shake head, go back
  }
  function flyTo(dur) { leapTo(placement(home), dur); lastPlace = t; }
  function goHome() {
    if (home.type === 'box') return;
    setHome({ type: 'box' }); flyTo(0.75);
    setTimeout(() => run('wave'), 800);
  }
  svg.addEventListener('dblclick', (e) => { if (hitOf(e) && performance.now() - lastTap > 500) { e.preventDefault(); goHome(); } });
  svg.addEventListener('pointerup', endDrag);
  svg.addEventListener('pointercancel', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (drag.moved) endDrag(e);
    else { clearTimeout(drag.pet); drag = null; }
  });
  // phones: stop the browser from turning a touch on Boo into a scroll, zoom, long-press menu or text selection,
  // which would cancel the drag/hold (touch-action alone isn't honoured on SVG content by every browser)
  svg.addEventListener('touchstart', (e) => { if (hitOf(e)) e.preventDefault(); }, { passive: false });
  svg.addEventListener('touchmove', (e) => { if (drag || hitOf(e)) e.preventDefault(); }, { passive: false });
  svg.addEventListener('contextmenu', (e) => { if (hitOf(e)) e.preventDefault(); });

  let pokes = [];
  function poke() {
    activity();
    const tt = now();
    pokes = pokes.filter((x) => tt - x < 1.8); pokes.push(tt);
    sitting = false;
    const n = pokes.length;
    if (n >= 5) { pokes = []; run('dizzy'); }
    else if (n >= 3) run('grumpy');
    else if (n === 1 && promptEl && !(promptEl.value || '').trim() && tt - lastAsk > 8) invite();
    else run('giggle');
  }

  /* ---------------------------------------------------------------- interaction: the page */
  function activity() { lastActivity = now(); }
  const isMine = (e) => e.composedPath && e.composedPath().indexOf(host) !== -1;
  const isTextField = (el) => !!el && (el.tagName === 'TEXTAREA' || el.isContentEditable ||
    (el.tagName === 'INPUT' && /^(text|search|email|url|tel|number|)$/i.test(el.getAttribute('type') || '')));

  W.addEventListener('pointermove', (e) => {
    const n = now();
    if (pointer.seen && hoverSelf && !drag) {
      petDist += Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y);
      if (petDist > 520 && n - lastLove > 5) { lastLove = n; petDist = 0; run('love'); }
    }
    pointer.x = e.clientX; pointer.y = e.clientY; pointer.seen = true; pointer.inside = true; pointer.movedAt = n;
    activity();
  }, { passive: true });
  D.documentElement.addEventListener('mouseleave', () => { pointer.inside = false; pointer.leftAt = now(); lonelyDone = false; });
  D.documentElement.addEventListener('mouseenter', () => {
    const gone = pointer.leftAt ? now() - pointer.leftAt : 0;
    pointer.inside = true; lonelyDone = true;
    if (gone > 2.5 && mode === 'idle') run('perk');
  });
  W.addEventListener('keydown', activity, { passive: true });
  W.addEventListener('touchstart', activity, { passive: true });

  function isPrimary(el) {
    try {
      const m = getComputedStyle(el).backgroundColor.match(/[\d.]+/g);
      if (!m) return false;
      const [r, g, b, a = 1] = m.map(Number);
      return a > 0.5 && r > 140 && g < 110 && r - g > 90 && b > 40;
    } catch (err) { return false; }
  }
  D.addEventListener('pointerover', (e) => {
    if (isMine(e)) return;
    const el = e.target && e.target.closest && e.target.closest('button,a,[role="button"]');
    if (!el || el === lastHoverEl) return;
    lastHoverEl = el;
    const tt = now();
    if ((isPrimary(el) || el === submitBtn()) && !el.disabled && tt - (hoverSeen.get(el) || -99) > 8 && mode === 'idle' && !act) { hoverSeen.set(el, tt); run('excited'); }
  }, { passive: true });

  D.addEventListener('click', (e) => {
    if (isMine(e)) return;
    const el = e.target && e.target.closest && e.target.closest('a,button,[role="button"]');
    if (!el) { gazeOv = { x: e.clientX, y: e.clientY, until: now() + 0.6 }; return; }
    const label = ((el.getAttribute('aria-label') || '') + ' ' + (el.textContent || '')).trim().toLowerCase();
    if (el.hasAttribute('download') || /download|export|save as|\.html\b/.test(label)) { onDownload(); return; }
    const r = el.getBoundingClientRect();
    gazeOv = { x: r.left + r.width / 2, y: r.top + r.height / 2, until: now() + 0.9 };
    if (mode === 'working') return;
    if (/^use idea/.test(label)) {
      run('excited');
    } else if (/^new design|^new chat|^new conversation/.test(label)) {
      run('perk'); setTimeout(invite, 900);
    } else if (el.type === 'submit' || /^(start design|generate|build|create|send|submit|render)\b/.test(label)) { pendingPoint = null; run('excited'); }
  }, true);
  function onDownload() {
    const tt = now();
    if (tt - lastDownload < 1.5) return;
    lastDownload = tt;
    setTimeout(() => run('celebrate'), 250);
  }
  try {
    const ac = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { try { if (this.hasAttribute('download')) onDownload(); } catch (e) { /* noop */ } return ac.apply(this, arguments); };
  } catch (e) { /* noop */ }

  // typing: walks along the box to follow the caret, little nods
  const longPrompt = new WeakSet();
  function caretPoint(el) {
    const r = el.getBoundingClientRect();
    if (el.isContentEditable) {
      const s = W.getSelection();
      if (s && s.rangeCount) { const cr = s.getRangeAt(0).getClientRects()[0]; if (cr) return { x: cr.right, y: cr.top + cr.height / 2 }; }
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }
    const val = el.value || '', posi = el.selectionStart == null ? val.length : el.selectionStart;
    const cs = getComputedStyle(el), fsz = parseFloat(cs.fontSize) || 14, cw = fsz * 0.5;
    const lh = parseFloat(cs.lineHeight) || fsz * 1.4, pl = parseFloat(cs.paddingLeft) || 0, pt = parseFloat(cs.paddingTop) || 0;
    const cpl = Math.max(8, Math.floor((r.width - pl * 2) / cw));
    const lines = val.slice(0, posi).split('\n');
    let row = 0;
    for (let i = 0; i < lines.length - 1; i++) row += Math.floor(lines[i].length / cpl) + 1;
    const lastL = lines[lines.length - 1], ta = el.tagName === 'TEXTAREA';
    row += ta ? Math.floor(lastL.length / cpl) : 0;
    const col = ta ? lastL.length % cpl : lastL.length;
    return { x: clamp(r.left + pl + col * cw - el.scrollLeft, r.left, r.right), y: clamp(r.top + pt + row * lh + lh / 2 - el.scrollTop, r.top, r.bottom) };
  }
  D.addEventListener('input', (e) => {
    const el = e.target;
    if (!isTextField(el) || isMine(e)) return;
    lastType = now(); activity();
    try { caret = caretPoint(el); } catch (err) { caret = null; }
    if (++typeCount % 3 === 0) overlay('tick');
    const len = (el.value != null ? el.value : el.textContent || '').length;
    if (len > 90 && !longPrompt.has(el)) { longPrompt.add(el); run('excited'); }
    if (len === 0) { longPrompt.delete(el); lastPointText = ''; }
  }, true);
  D.addEventListener('keyup', (e) => { const el = e.target; if (isTextField(el) && now() - lastType < 1.6) { try { caret = caretPoint(el); } catch (err) { /* noop */ } } }, true);

  // passwords: hands over the eyes (with the occasional peek)
  D.addEventListener('focusin', (e) => {
    const el = e.target;
    if (el && el.tagName === 'INPUT' && (el.getAttribute('type') || '').toLowerCase() === 'password') coverEyes = true;
    else if (isTextField(el)) { const r = el.getBoundingClientRect(); gazeOv = { x: r.left + r.width / 2, y: r.top + r.height / 2, until: now() + 0.8 }; }
  }, true);
  D.addEventListener('focusout', (e) => {
    const el = e.target;
    if (el && el.tagName === 'INPUT' && (el.getAttribute('type') || '').toLowerCase() === 'password') { coverEyes = false; blink(now() + 0.15); }
  }, true);

  const scrollPos = new WeakMap();
  D.addEventListener('scroll', (e) => {
    const el = e.target === D ? D.scrollingElement : e.target;
    if (!el || typeof el.scrollTop !== 'number') return;
    const y = el.scrollTop, prev = scrollPos.get(el);
    scrollPos.set(el, y);
    if (prev == null || y === prev) return;
    activity();
    scrollLook = { dir: Math.sign(y - prev), until: now() + 0.45 };
    blockersDirty = true;
  }, { capture: true, passive: true });

  let selTO = 0, lastSel = '';
  D.addEventListener('selectionchange', () => {
    clearTimeout(selTO);
    selTO = setTimeout(() => {
      const s = W.getSelection();
      if (!s || s.isCollapsed || !s.rangeCount) return;
      const txt = String(s).trim();
      if (txt.length < 3 || txt === lastSel || isTextField(D.activeElement)) return;
      lastSel = txt;
      const r = s.getRangeAt(0).getBoundingClientRect();
      if (r.width) run('read', { rect: r });
    }, 380);
  });

  function onCopy() { run('thumbs'); }
  D.addEventListener('copy', (e) => { if (!isMine(e)) onCopy(); });
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      const cw = navigator.clipboard.writeText.bind(navigator.clipboard);
      navigator.clipboard.writeText = function (txt) { const p = cw(txt); p.then(onCopy, () => {}); return p; };
    }
  } catch (e) { /* noop */ }

  D.addEventListener('visibilitychange', () => {
    if (D.hidden) { hiddenAt = now(); return; }
    const away = hiddenAt ? now() - hiddenAt : 0;
    activity(); last = now();
    if (away > 10) setTimeout(() => run('wave'), 350);
  });
  const onViewport = () => { applySize(); blockersDirty = true; lastPlace = -9; };
  W.addEventListener('resize', onViewport, { passive: true });
  if (VV) VV.addEventListener('resize', onViewport, { passive: true });

  /* ---------------------------------------------------------------- generation awareness */
  const jobs = new Set();
  const shownJobs = () => { for (const j of jobs) if (j.shown) return true; return false; };
  function startJob() {
    const j = { t0: now(), shown: false };
    jobs.add(j);
    j.to = setTimeout(() => { if (jobs.has(j)) { j.shown = true; beginWork(); } }, 650);
    return j;
  }
  const PREVIEW_SEL = 'iframe[title*="design" i], iframe[srcdoc], [data-boo-canvas]';
  function previewSig() {
    const f = D.querySelector(PREVIEW_SEL);
    if (!f) return null;
    const sd = f.getAttribute('srcdoc');
    return (sd ? sd.length + ':' + sd.slice(-200) : f.getAttribute('src') || '') + '|' + D.querySelectorAll(PREVIEW_SEL).length;
  }
  let sig0 = null;
  function beginWork() {
    if (working) return;
    working = true; workT0 = now(); act = null; sig0 = previewSig(); pendingPoint = null;
  }
  function afterQuiet(cb) {
    if (!D.body) return cb();
    let lastM = performance.now();
    const start = lastM, mo2 = new MutationObserver(() => { lastM = performance.now(); });
    mo2.observe(D.body, { subtree: true, childList: true, characterData: true });
    (function chk() {
      const n = performance.now();
      if (n - lastM > 700 || n - start > 20000) { mo2.disconnect(); cb(); } else setTimeout(chk, 150);
    })();
  }
  function endJob(j, ok, status) {
    if (!jobs.has(j)) return;
    clearTimeout(j.to); jobs.delete(j);
    if (j.shown) { if (!shownJobs()) afterQuiet(() => { if (!shownJobs()) finishWork(ok); }); }
    else if (ok === false && status >= 500) run('sad');
  }
  function finishWork(ok) {
    if (domBusy || !working) return;
    const long = now() - workT0 > 1.5;
    working = false; paceStop = 0; tx = null;
    if (ok === false) { run('sad'); return; }
    if (!ok || !long) return;
    const sig = previewSig();
    if (sig0 !== null || sig !== null) {
      if (sig !== null && sig !== sig0) {
        run('celebrate');
        setTimeout(() => {
          const f = D.querySelector(PREVIEW_SEL), r = f && f.getBoundingClientRect();
          if (r && r.width) run('point', { x: r.left + r.width / 2, y: clamp(r.top + 40, 0, vhOf() - 10) });
        }, 2000);
      } else run('nod'); // the AI asked a follow-up instead of drawing
    } else run('celebrate');
  }
  function trackable(method, url) {
    method = String(method || 'GET').toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return false;
    try { return new URL(url, location.href).origin === location.origin; } catch (e) { return false; }
  }
  if (CFG.watchNetwork && W.fetch) {
    const of = W.fetch;
    W.fetch = function (input, init) {
      const p = of.apply(this, arguments);
      let track = false;
      try {
        const method = (init && init.method) || (input && typeof input === 'object' && input.method) || 'GET';
        const url = typeof input === 'string' ? input : (input && (input.url || input.href)) || String(input);
        track = trackable(method, url);
      } catch (e) { track = false; }
      if (!track) return p;
      const j = startJob();
      p.then((res) => {
        let c = null;
        try { c = res.clone(); } catch (e) { c = null; }
        if (c && c.body && c.body.getReader) {
          const rd = c.body.getReader();
          const pump = () => rd.read().then((r) => (r.done ? endJob(j, res.ok, res.status) : pump()), () => endJob(j, res.ok, res.status));
          pump();
        } else endJob(j, res.ok, res.status);
      }, (err) => endJob(j, err && err.name === 'AbortError' ? null : false, 599));
      return p;
    };
  }
  if (CFG.watchNetwork) try {
    const XO = XMLHttpRequest.prototype.open, XS = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function (m, u) { this.__booTrack = trackable(m, u); return XO.apply(this, arguments); };
    XMLHttpRequest.prototype.send = function () {
      if (this.__booTrack) {
        const j = startJob(), x = this;
        x.addEventListener('loadend', () => endJob(j, x.status >= 200 && x.status < 400 ? true : x.status === 0 ? null : false, x.status));
      }
      return XS.apply(this, arguments);
    };
  } catch (e) { /* noop */ }

  // the app's own "generating" screen and its toasts
  const BUSY_TEXT = ['Generating your mockup', 'Generating your design'];
  let domBusy = false, busyTO = 0;
  function checkBusy() {
    const txt = D.body ? D.body.textContent || '' : '';
    const busy = !!D.querySelector('[data-boo-working]') || BUSY_TEXT.some((s) => txt.indexOf(s) !== -1);
    if (busy === domBusy) return;
    domBusy = busy;
    if (busy) beginWork();
    else if (working && !shownJobs()) afterQuiet(() => { if (!domBusy && !shownJobs()) finishWork(true); });
  }
  function watchToast(node) {
    if (!(node instanceof Element) || host.contains(node)) return;
    const vp = node.parentElement;
    if (!vp || !vp.matches('[data-slot="toast-viewport"],[aria-label="Notifications"],[data-sonner-toaster]')) return;
    const txt = (node.textContent || '').toLowerCase(), type = (node.getAttribute('data-type') || '').toLowerCase();
    if (type === 'error' || /error|failed|couldn.t|could not|try again|wrong/.test(txt)) run('sad');
    else if (type === 'success' || /saved|copied|ready|done|success/.test(txt)) run('thumbs');
    else run('lookAround');
  }
  function startPageWatch() {
    if (!D.body) return;
    new MutationObserver((list) => {
      clearTimeout(busyTO); busyTO = setTimeout(checkBusy, 250);
      blockersDirty = true;
      for (const m of list) for (const n of m.addedNodes) if (n.nodeType === 1) watchToast(n);
    }).observe(D.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['data-state', 'hidden', 'open', 'aria-expanded'] });
    checkBusy();
  }

  /* ---------------------------------------------------------------- page changes: zoom in and drag the new screen on */
  let swipe = null, swipeZoom = 1, lastPath = location.pathname;
  const ZOOM_MS = 420, PULL_MS = 900, MAX_WAIT_MS = 3000;
  // 0 → 0.3: Boo zooms in while the new page waits off-screen; 0.3 → 1: Boo pulls it onto the screen
  function swipeProgress() {
    if (!swipe) return 0;
    if (!swipe.pull) return 0.3 * clamp((performance.now() - swipe.start) / ZOOM_MS, 0, 1);
    return 0.3 + 0.7 * clamp((swipe.pull.currentTime || 0) / PULL_MS, 0, 1);
  }
  function pageSwipe(arrival) {
    if (!CFG.pageTransitions || RM || hidden || swipe || (!booted && !arrival) || !D.body || D.hidden || !D.body.animate) return;
    const de = D.documentElement, body = D.body;
    const saved = { ox: de.style.overflowX, bg: de.style.backgroundColor };
    de.style.overflowX = 'hidden';
    if (!isOpaque(getComputedStyle(de).backgroundColor)) {
      const bb = getComputedStyle(body).backgroundColor;
      de.style.backgroundColor = isOpaque(bb) ? bb : '#ffffff';
    }
    // park the page off-screen right away so the old screen never slides back in
    const park = body.animate([{ transform: 'translateX(100%)' }, { transform: 'translateX(100%)' }], { duration: MAX_WAIT_MS + PULL_MS, fill: 'forwards' });
    swipe = { start: performance.now(), park, pull: null, fx: arrival ? vwOf() + 60 : X, fy: arrival ? vhOf() * 0.62 : Y, arrival: !!arrival };
    act = null; tx = null; sitting = false; hy = 0; hv = 0; leap = null; dragging = false; drag = null;

    // wait until the router has actually rendered the new screen: DOM changed, then went quiet
    let changed = false, lastMut = performance.now();
    const mo2 = new MutationObserver((list) => {
      for (const m of list) if (m.addedNodes.length || m.removedNodes.length) { changed = true; break; }
      lastMut = performance.now();
    });
    mo2.observe(body, { subtree: true, childList: true, characterData: true });
    const startPull = () => {
      mo2.disconnect();
      if (!swipe || swipe.pull) return;
      const pull = body.animate([{ transform: 'translateX(100%)' }, { transform: 'translateX(0)' }], { duration: PULL_MS, easing: 'cubic-bezier(.3,.85,.3,1)' });
      try { park.cancel(); } catch (e) { /* noop */ }
      swipe.pull = pull;
      pull.onfinish = done; pull.oncancel = done;
      clearTimeout(swipe.timer);
      swipe.timer = setTimeout(done, PULL_MS + 600); // a backgrounded tab can freeze animations
    };
    (function waitReady() {
      if (!swipe) return mo2.disconnect();
      const n = performance.now(), el = n - swipe.start, quiet = n - lastMut;
      const ready = swipe.arrival ? booted && anc && el > ZOOM_MS + 150 : el > ZOOM_MS && quiet > 160 && (changed || el > 1200);
      if (ready || el > MAX_WAIT_MS) startPull();
      else setTimeout(waitReady, 60);
    })();
    const done = () => {
      if (!swipe || swipe.ending) return;
      swipe.ending = true;
      clearTimeout(swipe.timer);
      for (const an of [swipe.park, swipe.pull]) { try { if (an) an.cancel(); } catch (e) { /* noop */ } }
      de.style.overflowX = saved.ox; de.style.backgroundColor = saved.bg;
      const arrived = swipe.arrival;
      swipe = null; swipeZoom = 1; blockersDirty = true; findPrompt();
      if (anc) flyTo(0.6);
      if (arrived && !entranceDone) { entranceDone = true; setTimeout(afterEntrance, 650); }
      else setTimeout(() => run('perk'), 650);
    };
    swipe.timer = setTimeout(done, MAX_WAIT_MS + PULL_MS + 800);
  }
  function swipeTick() {
    const p = swipeProgress(), vw = vwOf(), vh = vhOf();
    let edge = vw;
    try { edge = new DOMMatrixReadOnly(getComputedStyle(D.body).transform).m41; } catch (e) { /* noop */ }
    if (!Number.isFinite(edge)) edge = p < 0.3 ? vw : 0;
    const zoomIn = p < 0.3 ? ease(p / 0.3) : p < 0.85 ? 1 : 1 - ease((p - 0.85) / 0.15);
    swipeZoom = 1 + 1.3 * zoomIn;
    // just left of the incoming page's edge, but never off-screen: Boo lets go at the left side
    const hold = { x: Math.max(SW * 0.4 * swipeZoom, Math.min(edge, vw) - SW * 0.3 * swipeZoom), y: vh * 0.62 };
    if (p < 0.3) { const q = ease(p / 0.3); X = lerp(swipe.fx, hold.x, q); Y = lerp(swipe.fy, hold.y, q); }
    else { X = hold.x; Y = hold.y; }
    dragVx = p > 0.3 ? -500 : dragVx;
  }
  function onRoute() {
    if (location.pathname === lastPath) return;
    lastPath = location.pathname;
    pageSwipe();
  }
  try {
    for (const m of ['pushState', 'replaceState']) {
      const orig = history[m];
      history[m] = function () { const res = orig.apply(this, arguments); try { onRoute(); } catch (e) { /* noop */ } return res; };
    }
  } catch (e) { /* noop */ }
  W.addEventListener('popstate', onRoute);

  /* ---------------------------------------------------------------- public API */
  const API = W.UnfoldMascot = W.SightlineMascot = {
    ask: () => invite(),
    home: () => goHome(),
    play: (name) => { if (A[name]) run(name); else if (O[name]) overlay(name); },
    working: () => { beginWork(); },
    done: (ok) => { if (working) finishWork(ok !== false); },
    hide: () => { hidden = true; host.style.display = 'none'; store.set('hidden', true); },
    show: () => { hidden = false; host.style.display = 'block'; store.set('hidden', false); hy = 120; hv = 0; run('wave'); },
    gestures: Object.keys(A),
  };
  const onEvent = (e) => {
    const d = (e && e.detail) || {};
    if (d.play) API.play(d.play);
    if (d.ask) invite();
    if (d.working === true) beginWork();
    if (d.done != null) API.done(d.done);
  };
  W.addEventListener('unfold:mascot', onEvent);
  W.addEventListener('sightline:mascot', onEvent);

  /* ---------------------------------------------------------------- boot */
  let booted = false;
  function boot() {
    if (booted) return;
    booted = true;
    D.documentElement.appendChild(host);
    findPrompt();
    requestAnimationFrame(frame);
    startPageWatch();
  }
  // arriving from another page of the same site (a full page load): hold the new page off-screen
  // straight away, boot early, and let Boo drag it on
  let arriving = false;
  try {
    const ref = D.referrer ? new URL(D.referrer) : null, nav = performance.getEntriesByType('navigation')[0];
    arriving = CFG.pageTransitions && !RM && !hidden && D.readyState !== 'complete' && !!ref && ref.origin === location.origin &&
      ref.pathname !== location.pathname && (!nav || nav.type === 'navigate');
  } catch (e) { arriving = false; }
  if (arriving) {
    const arrive = () => { pageSwipe(true); setTimeout(boot, 30); };
    if (D.body) arrive(); else D.addEventListener('DOMContentLoaded', arrive, { once: true });
  }
  // start after load, but never wait forever: some pages keep loading (streams, broken assets)
  if (D.readyState === 'complete') setTimeout(boot, 150);
  else {
    W.addEventListener('load', () => setTimeout(boot, 150), { once: true });
    const soon = () => setTimeout(boot, 2500);
    if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', soon, { once: true }); else soon();
  }
})();
