/* Fable vs Astra (v2): an AI-news comparison Short (1080×1920 design, about 60 s), acted by two mocap
   stickmen. Claude Fable 5.2 (short spiky orange hair) is drawn by the Claude pencil; GPT-6.2 Astra
   (white side part) by the GPT pencil. Every action is keyed to a word of the user's voiceover
   (words.json from bin/align.py), so a re-recorded voiceover re-times the whole video.

   Acting is layered: a mocap stance (its facing locked, so bodies never spin) + mocap gestures on the
   upper body only + procedural poses by IK (arms crossed, hands on hips, facepalm, fist pump, flex,
   head rub, holding props) + head acting (looks to camera, double-takes, dazed wobble, bonk dips) +
   root moves (jumps, pedestals, the forehead lean) with a foot planner that keeps planted feet still.
   Falling pieces (letters, a bar chunk, the crown) are simulated once at init; they bounce off the
   heads they hit, and each hit dips the head and squashes the hair.

   Scenes: A = the stage, B = the desks, C = the stage again. World units are cm: +x right, +y up,
   +z towards the camera; the floor is y = 0. window.FableVsAstra = {init(lib, penFont, words), frame(ctx, t), debug}. */
(function (G) {
  'use strict';
  const K = G.Stickman;
  const W = 1080, H = 1920, GY = 1290, S0 = 2.85, CAMX = 10;
  const C = {bg: '#121417', panel: '#272C33', ink: '#F3EFE6', muted: '#A4A7AF', dim: '#5F636C', line: '#3A3F4A', accent: '#FF7847',
    yellow: '#FFD84D', mint: '#4FE3B0', sky: '#6EC1FF', red: '#FF5A5F', green: '#5EE08A', paper: '#F4EFE3', paperLine: '#B9B2A3', pink: '#FF8FB8',
    note: '#1E1E24', fable: '#EC7B3F', astra: '#E9EDF3', gpt: '#E9EDF2', desk: '#4A3223', term: '#0D1013', gold: '#FFD84D', silver: '#C9D2DE'};
  const FS = '"Bricolage Slam", Impact, sans-serif', FH = '"Shantell Hand", "Comic Sans MS", cursive', FM = '"JetBrains Mono", ui-monospace, monospace';

  // ------------------------------------------------------------------ small helpers
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const sm = u => { u = clamp(u); return u * u * (3 - 2 * u); };
  const lerp = (a, b, u) => a + (b - a) * u;
  const eo = u => 1 - Math.pow(1 - clamp(u), 3), ei = u => Math.pow(clamp(u), 3);
  const eback = u => { u = clamp(u); const c = 1.9; return 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2); };
  const P = (t, a, b) => clamp((t - a) / (b - a));
  const win = (t, a, b, fi = 0.25, fo = 0.25) => sm((t - a) / fi) * (1 - sm((t - b) / fo));
  const rnd = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; h ^= h >>> 16; return ((h >>> 0) % 100000) / 100000; };
  const jit = (seed, k, amp) => (rnd(seed, k) - 0.5) * 2 * amp;
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const L3 = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];
  const len = a => Math.hypot(a[0], a[1], a[2]), norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  // rotate v about the unit axis ax by angle a (Rodrigues)
  const rodr = (v, ax, a) => { const c = Math.cos(a), s = Math.sin(a), k = dot(ax, v), cr = cross(ax, v);
    return [v[0] * c + cr[0] * s + ax[0] * k * (1 - c), v[1] * c + cr[1] * s + ax[1] * k * (1 - c), v[2] * c + cr[2] * s + ax[2] * k * (1 - c)]; };
  function popScale(t, t0) { const u = t - t0; if (u < 0) return 0; return 1 + 0.35 * Math.exp(-u * 7) * Math.sin(u * 18) * (u > 0.02 ? 1 : 0) - (u < 0.12 ? (1 - u / 0.12) : 0); }
  const PT = (V, x, y, z = 0) => K.P3(V, [x, y, z]);
  function sketchy(ctx, pts, seed, amp = 1.1, close = false) { ctx.beginPath(); pts.forEach((q, i) => { const x = q[0] + jit(seed, i * 2, amp), y = q[1] + jit(seed, i * 2 + 1, amp); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); if (close) ctx.closePath(); }
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function boxPts(x, y, w, h, n = 3) { const o = []; const side = (a, b) => { for (let i = 0; i < n; i++) o.push([lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n)]); };
    side([x, y], [x + w, y]); side([x + w, y], [x + w, y + h]); side([x + w, y + h], [x, y + h]); side([x, y + h], [x, y]); return o; }

  // QA registry: with REG.on, every label and prop records its screen box for the overlap checks
  const REG = {on: false, items: [], view: null, scene: null};
  function reg(x0, y0, x1, y1, label, kind = 'text') { if (REG.on) REG.items.push({x0: Math.min(x0, x1), y0: Math.min(y0, y1), x1: Math.max(x0, x1), y1: Math.max(y0, y1), label, kind}); }
  // filled text with a dark keyline (screen px)
  function txt(ctx, s, x, y, o = {}) {
    ctx.save(); ctx.translate(x, y); if (o.rot) ctx.rotate(o.rot); if (o.scale != null) ctx.scale(o.scale, o.scale);
    if (o.alpha != null) ctx.globalAlpha *= clamp(o.alpha);
    ctx.font = `${o.weight || 800} ${o.size}px ${o.font || FS}`; ctx.textAlign = o.align || 'center'; ctx.textBaseline = o.base || 'alphabetic';
    if (REG.on && o.reg !== false && (o.alpha == null || o.alpha > 0.3)) { const w = ctx.measureText(s).width, k = o.scale != null ? o.scale : 1, al = o.align || 'center';
      const xa = al === 'center' ? -w / 2 : al === 'right' ? -w : 0, mid = o.base === 'middle'; reg(x + xa * k, y - (mid ? 0.4 : 0.74) * o.size * k, x + (xa + w) * k, y + (mid ? 0.4 : 0.18) * o.size * k, s); }
    const col = o.color || C.ink, lw = o.sw || Math.max(4, o.size * 0.15), kc = o.strokeColor || 'rgba(9,10,13,0.96)';
    if (o.d3 !== false && o.stroke !== false && (o.font || FS) === FS && o.size >= 24 && HEX(col)) { // 3D: an extruded side, a lit face, a gloss
      const depth = Math.max(2, Math.round(o.size * 0.06)), side = shadeHex(col, -0.58), top = o.base === 'middle' ? -o.size * 0.38 : -o.size * 0.74, bot = o.base === 'middle' ? o.size * 0.36 : 0;
      ctx.lineJoin = 'round'; ctx.lineWidth = lw; ctx.strokeStyle = kc;
      for (let i = depth; i >= 1; i--) { ctx.strokeText(s, i * 0.5, i); ctx.fillStyle = side; ctx.fillText(s, i * 0.5, i); }
      ctx.strokeText(s, 0, 0);
      let g = ctx.createLinearGradient(0, top, 0, bot); g.addColorStop(0, shadeHex(col, 0.45)); g.addColorStop(1, shadeHex(col, -0.08)); ctx.fillStyle = g; ctx.fillText(s, 0, 0);
      g = ctx.createLinearGradient(0, top, 0, top + (bot - top) * 0.5); g.addColorStop(0, 'rgba(255,255,255,0.42)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fillText(s, 0, 0);
    } else {
      if (o.stroke !== false) { ctx.lineJoin = 'round'; ctx.lineWidth = lw; ctx.strokeStyle = kc; ctx.strokeText(s, 0, 0); }
      ctx.fillStyle = col; ctx.fillText(s, 0, 0);
    }
    ctx.restore();
  }
  const HEX = h => { const m = /^#([0-9a-f]{6})$/i.exec(h || ''); return m ? [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16)) : null; };
  const shadeHex = (h, f) => `rgb(${HEX(h).map(v => Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f)).join(',')})`;

  // ------------------------------------------------------------------ lit layers (the 3D polish) on pooled offscreen canvases
  /* Fast enough for every frame: layers are full-frame canvases reused by size; edge light is worked out at half
     resolution (upscaling softens it, no blur filter), cast shadows and the chalk bloom at quarter resolution. */
  const LITS = {k: 1, pools: {}, use: {}};
  function poolCv(w, h) { const key = w + 'x' + h, list = LITS.pools[key] || (LITS.pools[key] = []), i = LITS.use[key] || 0; LITS.use[key] = i + 1;
    let c = list[i]; if (!c) { c = document.createElement('canvas'); c.width = w; c.height = h; list.push(c); }
    const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.filter = 'none'; x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.clearRect(0, 0, w, h); return c; }
  function layerFull() { const k = LITS.k, c = poolCv(Math.round(W * k), Math.round(H * k)), x = c.getContext('2d'); x.setTransform(k, 0, 0, k, 0, 0); return {c, x}; }
  function scaled(src, f) { const c = poolCv(Math.max(1, Math.ceil(src.width * f)), Math.max(1, Math.ceil(src.height * f))); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c; }
  function tintOf(src, col) { const c = poolCv(src.width, src.height), x = c.getContext('2d'); x.drawImage(src, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, c.width, c.height); return c; }
  // light the band of the shapes in the half-res mask Mh that faces (-ux, -uy), laid over layer L's own pixels
  function edgeLight(L, Mh, ux, uy, d, col, a) { const k = LITS.k * Mh.width / L.c.width, E = tintOf(Mh, col), ex = E.getContext('2d'); ex.globalCompositeOperation = 'destination-out'; ex.drawImage(Mh, ux * d * k, uy * d * k);
    const x = L.x; x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-atop'; x.globalAlpha = a; x.imageSmoothingQuality = 'high'; x.drawImage(E, 0, 0, L.c.width, L.c.height); x.restore(); }
  function castOn(ctx, L, dx, dy, a) { const q = scaled(L.c, 0.25), x = q.getContext('2d'); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#020504'; x.fillRect(0, 0, q.width, q.height);
    ctx.save(); ctx.globalAlpha *= a; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(q, dx, dy, W, H); ctx.restore(); }
  const putLayer = (ctx, L) => ctx.drawImage(L.c, 0, 0, W, H);
  /* Props drawn by fn(ctx) as one lit group: a key light from the top left (a highlight along upper-left edges,
     a shade along lower-right ones), a soft falloff to the floor, and a shadow cast on the board. */
  function litGroup(ctx, fn) {
    const L = layerFull(); fn(L.x);
    const Mh = scaled(L.c, 0.5);
    edgeLight(L, Mh, -1, -1, 2.6, '#14101C', 0.3);
    edgeLight(L, Mh, 1, 1, 1.8, '#FFFFFF', 0.62);
    const x = L.x; x.save(); x.globalCompositeOperation = 'source-atop'; const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(255,250,235,0.07)'); g.addColorStop(0.55, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,8,4,0.14)'); x.fillStyle = g; x.fillRect(0, 0, W, H); x.restore();
    castOn(ctx, L, 9, 7, 0.42);
    putLayer(ctx, L);
  }
  // handwriting goes to a chalk layer: flat (chalk is not shiny), broken up by dust, with a faint dust bloom
  const CHALK = {on: false, L: null};
  function chalkBegin() { CHALK.L = layerFull(); CHALK.on = true; }
  function chalkEnd(ctx) { CHALK.on = false; const L = CHALK.L; CHALK.L = null; if (!L) return;
    if (DUST) { const x = L.x; x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'destination-out'; x.globalAlpha = 0.5; x.drawImage(DUST, 0, 0, L.c.width, L.c.height); x.restore(); }
    const B = scaled(L.c, 0.25); ctx.save(); ctx.globalAlpha *= 0.3; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(B, 0, 0, W, H); ctx.restore();
    putLayer(ctx, L); }
  function fitSize(ctx, s, sizePx, font, weight, maxPx) { if (!maxPx) return sizePx; ctx.save(); ctx.font = `${weight || 800} ${sizePx}px ${font || FS}`; const w = ctx.measureText(s).width; ctx.restore(); return w > maxPx ? sizePx * maxPx / w : sizePx; }
  const wtxt = (ctx, V, s, x, y, sizeCm, o = {}) => { const q = PT(V, x, y); const size = fitSize(ctx, s, sizeCm * V.s, o.font, o.weight, o.maxW ? o.maxW * V.s : 0);
    txt(ctx, s, q[0], q[1], Object.assign({}, o, {size, sw: o.swCm ? o.swCm * V.s * size / (sizeCm * V.s) : undefined})); };

  // ------------------------------------------------------------------ state
  let PEN = null, WORDS = [], DUR = 60, T = {}, CAPS = [], TR = {}, GLY = {}, HIT = {};
  const events = [];
  const MARK = {a: -92, f: 92}, DESK = {a: -78, f: 78}, HX = {a: -94, f: 84}, BASE = {a: 18, f: -18};
  const ASTRA = {hair: 'sweep', hairColor: '#E9EDF3', hairShade: '#AEBBD0', hairShine: '#FFFFFF', blushColor: '#8FB8FF', accent: C.sky};
  const FABLE = {hair: 'spiky', hairColor: '#EC7B3F', hairShade: '#B4471C', hairShine: '#FFC9A0', blushColor: '#FF7847', accent: C.accent};
  // extra expressions (complete faces, so they blend with the named ones)
  const DAZE = K.face({open: 0.55, happy: -0.5, curve: 0.25, mouthOpen: 0.35, shape: 'wave', browTilt: 14, browY: 0.2, sweat: 0.5, wide: 1, gaze: [0, 0.3]});
  const OUT = K.face({happy: -1, curve: -0.2, mouthOpen: 0.6, shape: 'o', browY: 0.6, wide: 1.1, sweat: 0.8});
  const BLOW = K.face({curve: 0.4, mouthOpen: 0.5, shape: 'o', open: 0.8, wide: 0.7, browY: 0.3});
  let textureCv = null, vignetteCv = null, sheets = [], BOARD = null, DUST = null;

  function wt(line, word, k = 0, which = 'start') {
    const nz = s => String(s || '').toLowerCase().replace(/[^a-z0-9%$]/g, '');
    const q = nz(word); let c = 0;
    for (const w of WORDS) if (w.line === line && (nz(w.text).startsWith(q) || nz(w.spoken).startsWith(q))) { if (c++ === k) return w[which]; }
    throw new Error(`FableVsAstra: word "${word}" (${k}) not found in ${line}`);
  }
  const inWord = t => WORDS.some(w => t >= w.start - 0.02 && t <= w.end + 0.02);

  // ------------------------------------------------------------------ init
  function init(lib, penFont, data) {
    K.load(lib); PEN = penFont; WORDS = data.words; DUR = data.duration;
    T = {
      clash: 0.3, draw0: 0.42, drawEnd: 1.85, alive: 2.05,
      same: wt('L1', 'same'), price: wt('L1', 'price'), token: wt('L1', 'token'), yet: wt('L1', 'yet'), one: wt('L1', 'one'),
      six: wt('L1', '6x'), finish: wt('L1', 'finish'), same1b: wt('L1', 'same', 1), job: wt('L1', 'job'),
      astra: wt('L2', 'GPT'), first: wt('L2', 'first'), perfect: wt('L2', 'perfect'), hundred: wt('L2', '100'), arc: wt('L2', 'ARC'),
      so: wt('L3', 'so'), claude: wt('L3', 'Claude'), still: wt('L3', 'still'), ranked: wt('L3', 'ranked'), above: wt('L3', 'above'),
      because: wt('L4', 'Because'), h100: wt('L4', '100'), custom: wt('L4', 'custom'), setup: wt('L4', 'setup'),
      standard: wt('L5', 'standard'), fBeats: wt('L5', 'Fable'), n81: wt('L5', '81'), n70: wt('L5', '70'), overall: wt('L5', 'overall'),
      index: wt('L5', 'Index'), fLeads: wt('L5', 'Fable', 1), n65: wt('L5', '65'), n62: wt('L5', '62'),
      agentic: wt('L6', 'Agentic'), dead: wt('L6', 'Dead'), heat: wt('L6', 'heat'), n49: wt('L6', '49'), each: wt('L6', 'each'), terminal: wt('L6', 'Terminal'), aTakes: wt('L6', 'Astra'),
      weird: wt('L7', 'Here'), fTypes: wt('L7', 'Fable'), twice: wt('L7', 'twice'), yet2: wt('L7', 'yet'), aFin: wt('L7', 'Astra'), first2: wt('L7', 'first'),
      because2: wt('L7', 'because'), overthink: wt('L7', 'overthink'), step: wt('L7', 'step'),
      and2: wt('L8', 'And'), bill: wt('L8', 'bill'), explodes: wt('L8', 'explodes'), max: wt('L8', 'At'), heavy: wt('L8', 'heavy'), fCost: wt('L8', 'Fable'),
      d26: wt('L8', '$26'), aQ: wt('L8', 'Astra'), d4: wt('L8', '$4'),
      hardest: wt('L9', 'Hardest'), vF: wt('L9', 'Fable'), agents: wt('L9', 'Agents'), vA: wt('L9', 'Astra'),
      same2: wt('L10', 'Same'), tag: wt('L10', 'tag'), very: wt('L10', 'very'), receipt: wt('L10', 'receipt'),
    };
    // derived beats
    T.bonkHead = T.heat - 0.02;                        // the foreheads meet on "heat"
    T.crack100 = T.custom + 0.08; T.fall100 = T.custom + 0.15;
    T.wipe1 = T.standard - 0.12;                       // the eraser clears the 100% beat
    T.termFall = T.terminal + 0.42;                    // TERMINAL WORK lets go of its letters
    T.astraUp = T.aFin + 0.2; T.faint = T.receipt - 0.1;
    TR = {ab0: T.weird - 0.12, ab1: T.weird + 0.2, bc0: T.hardest - 0.55, bc1: T.hardest - 0.12};
    HIT = {h100: T.fall100 + 0.22, h100first: T.fall100 + 0.2, chunk: T.n70 + 1.03, term: T.termFall + 0.5};
    measureGlyphs(); buildCast(); buildPieces(); buildSheets(); buildCaptions(); buildEvents(); buildTexture();
    return {duration: DUR, events};
  }
  // glyph centres (in em, from the string's centre) and advances, so falling letters start exactly where the text was
  function measureGlyphs() {
    GLY = {}; let c = null;
    if (typeof document !== 'undefined') { c = document.createElement('canvas').getContext('2d'); c.font = `800 100px ${FS}`; }
    for (const s of ['100%', 'TERMINAL WORK']) {
      const mw = q => c ? c.measureText(q).width / 100 : q.length * 0.6, total = mw(s), arr = [];
      for (let i = 0; i < s.length; i++) { const x0 = mw(s.slice(0, i)), x1 = mw(s.slice(0, i + 1)); arr.push({ch: s[i], c: (x0 + x1) / 2 - total / 2, w: x1 - x0}); }
      GLY[s] = arr;
    }
  }

  // ------------------------------------------------------------------ the cast: body tracks
  let tracks = {};
  /* A track from [[time, segment], ...]. Segments start on `at` (the mark) unless they continue a walk (at: null). */
  function seq(keys, mark, turn, tEnd) {
    const segs = keys.map((k, i) => {
      const t1 = i + 1 < keys.length ? keys[i + 1][0] : tEnd;
      const s = Object.assign({fade: i ? 0.3 : 0, turn}, k[1], {dur: Math.max(0.05, t1 - k[0])});
      if (s.at === undefined) s.at = [mark, 0]; if (s.at === null) delete s.at;
      return s;
    });
    const tr = K.track(segs, {x: mark, z: 0, turn}), t0 = keys[0][0];
    const fn = (t, out) => tr(t - t0, out);
    // the intended facing (degrees), eased over each segment's fade
    fn.facing = t => { const S = tr.segments, u = t - t0; let i = S.findIndex(s => u < s.t1); if (i < 0) i = S.length - 1;
      const s = S[i]; if (i > 0 && u - s.t0 < s.fade) return lerp(S[i - 1].turn, s.turn, sm((u - s.t0) / s.fade)); return s.turn; };
    return fn;
  }
  function buildCast() {
    const endA = TR.ab1 + 0.2, endB = TR.bc1 + 0.2, tIn = T.agentic - 0.12, tb = T.bonkHead, tBack = T.terminal - 0.02;
    const stageA = (who, rateIn, rate) => { const m = MARK[who], b = BASE[who], dir = who === 'a' ? 1 : -1, f0 = who === 'a' ? 0.3 : 1.4;
      return seq([
        [0, {move: 'idle', from: f0, rate: 0}],
        [T.alive, {move: 'idle', from: f0}],
        ...(who === 'f' ? [[T.fBeats - 0.1, {move: 'charleston', from: 0.1, fade: 0.25}], [T.fBeats + 1.45, {move: 'idle', from: 2.4, fade: 0.3}]] : []),
        [tIn, {move: 'walk', turn: 90 * dir, rate: rateIn, fade: 0.25}],
        [tIn + 0.62, {move: 'idle', from: who === 'a' ? 1.0 : 2.2, turn: 90 * dir, at: null, fade: 0.3}],
        [tb + 0.45, {move: 'idle', from: who === 'a' ? 2.2 : 3.0, turn: b, at: null, fade: 0.35}],
        [tBack, {move: 'walk', turn: -90 * dir, rate, at: null, fade: 0.25}],
        [tBack + 0.68, {move: 'idle', from: who === 'a' ? 0.6 : 1.6, turn: b, fade: 0.3}],
      ], m, b, endA); };
    // march in 34 cm (they stop face to face with room to shrug), then walk back exactly as far: measure what a
    // rate-1 walk covers and scale the rates
    for (const who of ['a', 'f']) {
      const p = K.newPose(), xAt = (tr, t) => { tr(t, p); return p.p[0]; };
      const tr1 = stageA(who, 1, 1), Din = Math.abs(xAt(tr1, tIn + 0.95) - xAt(tr1, tIn)), rIn = clamp(34 / Math.max(1, Din), 0.4, 1.3);
      const tr2 = stageA(who, rIn, 1), x0 = xAt(tr2, tBack), D1 = Math.abs(xAt(tr2, tBack + 0.68) - x0);
      tracks[who + 'A'] = stageA(who, rIn, clamp(Math.abs(MARK[who] - x0) / Math.max(1, D1), 0.3, 1.4));
    }
    tracks.aB = seq([
      [TR.ab0, {move: 'sit_chair', from: 1.79, rate: 0}],
      [T.astraUp, {move: 'sit_chair', reverse: true, fade: 0}],
      [T.astraUp + 1.8, {move: 'idle', from: 0.5, fade: 0.25}],
    ], DESK.a, 0, endB);
    tracks.fB = seq([[TR.ab0, {move: 'sit_chair', from: 1.79, rate: 0}]], DESK.f, 0, endB);
    tracks.aC = seq([[TR.bc0, {move: 'idle', from: 0.5}]], MARK.a, BASE.a, DUR + 1);
    tracks.fC = seq([[TR.bc0, {move: 'idle', from: 2.0}]], MARK.f, BASE.f, DUR + 1);
    buildLayers();
    // the foreheads must meet exactly on "heat": measure the gap between the leaning heads and close it
    LEAN.dx = 0; const ha = headCircle(pose('a', 'A', tb, K.newPose())), hf = headCircle(pose('f', 'A', tb, K.newPose()));
    LEAN.dx = clamp(((hf.c[0] - hf.r) - (ha.c[0] + ha.r)) / 2, -30, 30);
    for (const k in PLANS) delete PLANS[k];
    // where they stand while "49%" pops (the labels go above them)
    for (const who of ['a', 'f']) { const p = pose(who, 'A', T.n49 + 0.2, K.newPose()); STAND49[who] = p.p[0]; }
  }
  const LEAN = {dx: 0}, STAND49 = {a: -40, f: 40};

  // ------------------------------------------------------------------ acting layers
  let GEST = [], PROC = [];
  function buildLayers() {
    const tb = T.bonkHead;
    // upper-body mocap gestures over the stance: [who, scene, t0, t1, move, from, rate, mirror]
    GEST = [
      ['a', 'A', T.astra - 0.3, T.astra + 1.9, 'wave', 0.25, 1, false],
      ['a', 'A', T.hundred - 0.42, T.hundred + 0.75, 'cheer', 0, 1, false],
      ['a', 'A', T.each - 0.55, T.each + 0.85, 'shrug', 0, 1.05, false],
      ['f', 'A', T.each - 0.55, T.each + 0.85, 'shrug', 0, 1.05, true],
      ['a', 'B', T.d4 + 0.12, T.d4 + 0.95, 'cheer', 0, 1.1, false],
      ['a', 'C', T.very + 0.1, DUR + 1, 'shrug', 0, 0.9, false],
    ].map(g => ({who: g[0], sc: g[1], t0: g[2], t1: g[3], move: g[4], from: g[5], rate: g[6], mirror: g[7], fi: 0.22, fo: 0.28}));
    // procedural poses by IK: [who, scene, kind, t0, t1, side, fade in, fade out]
    PROC = [
      ['a', 'A', 'headRub', T.price + 0.1, T.price + 0.85, 'r'], ['f', 'A', 'headRub', T.price + 0.12, T.price + 0.85, 'l'],
      ['a', 'A', 'handsUp', T.six - 0.04, T.six + 0.42], ['f', 'A', 'handsUp', T.six - 0.04, T.six + 0.42],
      ['a', 'A', 'pointAt', T.six + 0.42, T.job - 0.2, 'l'], ['f', 'A', 'pointAt', T.six + 0.42, T.job - 0.2, 'r'],
      ['a', 'A', 'fistPump', T.first - 0.12, T.first + 0.9, 'r'],
      ['f', 'A', 'armsCrossed', T.hundred + 0.75, T.so + 0.1],
      ['f', 'A', 'pointUp', T.claude - 0.2, T.claude + 1.3, 'l'],
      ['f', 'A', 'handsHips', T.ranked + 0.15, T.above + 0.95],
      ['a', 'A', 'headRub', T.fall100 + 0.35, T.fall100 + 1.1, 'r'],
      ['f', 'A', 'flex', T.fLeads - 0.1, T.n62 - 0.05],
      ['a', 'A', 'facepalm', T.n62 + 0.18, T.n62 + 1.0, 'r'],
      ['a', 'A', 'forehead', tb + 0.04, tb + 0.62, 'r'], ['f', 'A', 'forehead', tb + 0.04, tb + 0.62, 'l'],
      ['a', 'A', 'holdTerm', T.aTakes - 0.1, TR.ab1 + 0.3, 'r', 0.2],
      ['f', 'A', 'headRub', T.termFall + 0.62, TR.ab1 + 0.3, 'l'],
      ['a', 'B', 'stretch', T.astraUp + 1.8, T.astraUp + 2.75],
      ['a', 'B', 'handsHips', T.astraUp + 2.75, T.aQ - 0.2],
      ['a', 'B', 'palmUp', T.aQ - 0.15, T.d4 + 0.1, 'l'],
      ['f', 'C', 'holdHigh', T.vF - 0.05, T.same2 - 0.3],
      ['a', 'C', 'holdPiggy', T.vA - 0.05, T.same2 - 0.3],
      ['a', 'C', 'headRub', T.tag + 0.06, T.tag + 0.75, 'r'], ['f', 'C', 'headRub', T.tag + 0.06, T.tag + 0.75, 'l'],
    ].map(p => ({who: p[0], sc: p[1], kind: p[2], t0: p[3], t1: p[4], side: p[5] || 'r', fi: p[6] || 0.18, fo: p[7] || 0.24}));
  }

  // facing (radians, 0 = +Z, positive towards +X) from the hips
  function facingOf(p) { const L = K.get(p, K.I.lHip), R = K.get(p, K.I.rHip); return Math.atan2(-(L[2] - R[2]), L[0] - R[0]); }
  function rotY(p, deg, cx, cz) { const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    for (let j = 0; j < K.J; j++) { const x = p.p[j * 3] - cx, z = p.p[j * 3 + 2] - cz; p.p[j * 3] = cx + x * c + z * s; p.p[j * 3 + 2] = cz - x * s + z * c; }
    const hx = p.hf[0], hz = p.hf[2]; p.hf[0] = hx * c + hz * s; p.hf[2] = -hx * s + hz * c; return p; }
  function lockFacing(p, deg, k = 0.9) { const f = facingOf(p) * 180 / Math.PI; let d = deg - f; d = ((d + 540) % 360) - 180; return rotY(p, d * k, p.p[0], p.p[2]); }
  function shift(p, dx, dy, dz) { for (let j = 0; j < K.J; j++) { p.p[j * 3] += dx; p.p[j * 3 + 1] += dy; p.p[j * 3 + 2] += dz; } return p; }
  // bend the upper body forward about the hips (the forehead bonk)
  function leanFwd(p, ang) {
    const L = K.get(p, K.I.lHip), R = K.get(p, K.I.rHip), piv = L3(L, R, 0.5); let ax = sub(L, R); ax = norm([ax[0], 0, ax[2]]);
    for (let j = K.I.spine; j < K.J; j++) K.set(p, j, add(piv, rodr(sub(K.get(p, j), piv), ax, ang)));
    const h = rodr([p.hf[0], p.hf[1], p.hf[2]], ax, ang); p.hf[0] = h[0]; p.hf[1] = h[1]; p.hf[2] = h[2];
  }
  function leanAt(sc, t) {
    if (sc !== 'A') return 0; const tb = T.bonkHead, A = 0.42;
    if (t < tb - 0.32 || t > tb + 0.6) return 0;
    if (t < tb) return A * Math.pow(P(t, tb - 0.32, tb), 2);
    if (t < tb + 0.14) return lerp(A, -0.1, eo(P(t, tb, tb + 0.14)));
    return lerp(-0.1, 0, sm(P(t, tb + 0.14, tb + 0.6)));
  }

  // pedestals (scene A): Fable rides up on #1, Astra on a stubby #2
  function pedH(who, t) { const up = eback(P(t, T.ranked - 0.02, T.ranked + 0.34)), down = sm(P(t, T.wipe1, T.wipe1 + 0.3)); return (who === 'f' ? 34 : 10) * up * (1 - down); }
  // root offsets: the startle jump on "6×", the double-take jolt, the pedestals, the lean that makes the foreheads meet, the heavy trophy
  function rootOff(who, sc, t) {
    let dx = 0, dy = 0; const out = who === 'a' ? -1 : 1;
    if (sc === 'A') {
      const u = (t - T.six) / 0.42; if (u > 0 && u < 1) dy += 15 * Math.sin(Math.PI * u);
      dx += out * 9 * sm(P(t, T.six, T.six + 0.3)) * (1 - sm(P(t, T.six + 0.9, T.six + 1.7)));
      dy += pedH(who, t);
      if (who === 'f') { const v = (t - (T.hundred + 0.26)) / 0.22; if (v > 0 && v < 1) dy += 5 * Math.sin(Math.PI * v); }
      const tb = T.bonkHead, lw = sm(P(t, tb - 0.32, tb - 0.04)) * (1 - sm(P(t, tb + 0.05, tb + 0.42)));
      dx += (who === 'a' ? 1 : -1) * LEAN.dx * lw;
    } else if (sc === 'C' && who === 'f') {
      const w = win(t, T.vF + 0.15, T.same2 - 0.35, 0.3, 0.3); if (w > 0) dy -= w * (3 + 2 * Math.sin((t - T.vF) * 7.5));
    }
    return [dx, dy];
  }
  const floorAt = (who, sc, t) => sc === 'A' ? pedH(who, t) : 0;

  const TMP = {g: K.newPose(), b: K.newPose()};
  /* The body before feet, hands and head: stance track, facing lock, root moves, upper-body gestures, lean. */
  function raw(who, sc, t, out) {
    const tr = tracks[who + sc]; tr(t, out);
    lockFacing(out, tr.facing(t), 0.9);
    const [dx, dy] = rootOff(who, sc, t); if (dx || dy) shift(out, dx, dy, 0);
    for (const g of GEST) {
      if (g.who !== who || g.sc !== sc || t < g.t0 || t > g.t1 + g.fo) continue;
      const w = sm((t - g.t0) / g.fi) * (1 - sm((t - g.t1) / g.fo)); if (w <= 0.001) continue;
      const q = K.sample(g.move, g.from + (t - g.t0) * g.rate, {ground: false}, TMP.g);
      if (g.mirror) K.xform(q, {mirror: true});
      lockFacing(q, tr.facing(t), 1); shift(q, out.p[0] - q.p[0], out.p[1] - q.p[1], out.p[2] - q.p[2]);
      K.copyPose(out, TMP.b); K.mix(TMP.b, q, w, out, K.MASK.upper);
    }
    straightenHead(out, 0.75);
    const la = leanAt(sc, t); if (la) leanFwd(out, la);
    return out;
  }
  // the recorded heads droop forward (the performers watched the floor); stand them up so the face, not the crown, meets the camera
  function straightenHead(p, k) { const hd = K.get(p, K.I.head), ht = K.get(p, K.I.headTop), L = len(sub(ht, hd)), u = norm(sub(ht, hd));
    K.set(p, K.I.headTop, add(hd, mul(norm([u[0] * (1 - k), u[1] * (1 - k) + k, u[2] * (1 - k)]), L))); }
  // tilt the head with the gaze: down when looking down, back when looking up (the eyes do the rest)
  function pitchHead(p, amount) {
    const hd = K.get(p, K.I.head), ht = K.get(p, K.I.headTop), L = len(sub(ht, hd)), up = norm(sub(ht, hd)), hz = Math.hypot(p.hf[0], p.hf[2]); if (hz < 1e-3) return;
    const fwd = [p.hf[0] / hz, 0, p.hf[2] / hz], lat = norm(cross(up, fwd)), e = Math.asin(clamp(p.hf[1], -1, 1));
    K.set(p, K.I.headTop, add(hd, mul(norm(rodr(up, lat, -e * amount)), L)));
  }
  const RAW = {A: {a: (t, o) => raw('a', 'A', t, o), f: (t, o) => raw('f', 'A', t, o)}, B: {a: (t, o) => raw('a', 'B', t, o), f: (t, o) => raw('f', 'B', t, o)},
    C: {a: (t, o) => raw('a', 'C', t, o), f: (t, o) => raw('f', 'C', t, o)}};

  /* Foot planner for the standing scenes (precomputed at 60 Hz). A foot that touches down is pinned where
     it landed, even while moves cross-fade under it; if the motion pulls it more than 9 cm away (or turns
     it a lot) it takes a quick lifted step there instead of skating; when the motion lifts it, the pin lets
     go over 0.15 s. Pins are stored relative to the floor, so a foot rides up and down with a pedestal. */
  const PLANS = {};
  function footPlan(who, sc) {
    const key = who + sc; if (PLANS[key]) return PLANS[key];
    const rf = RAW[sc][who], t0 = sc === 'A' ? 0 : TR.bc0 - 0.3, t1 = sc === 'A' ? TR.ab1 + 0.3 : DUR + 0.3, dt = 1 / 60;
    const n = Math.ceil((t1 - t0) / dt) + 2, p = K.newPose(), plan = {t0, dt, n, l: [], r: []}, st = {l: {pin: null, sh: null, rel: null}, r: {pin: null, sh: null, rel: null}};
    const footOf = (sd, fl) => { const A = K.get(p, K.I[sd + 'Ankle']), To = K.get(p, K.I[sd + 'Toe']), E = K.get(p, K.I[sd + 'ToeTip']); return [A[0], A[1] - fl, A[2], To[0] - A[0], To[1] - A[1], To[2] - A[2], E[0] - A[0], E[1] - A[1], E[2] - A[2]]; };
    const mixFoot = (a, b, e) => a.map((v, k) => v + (b[k] - v) * e);
    for (let i = 0; i < n; i++) {
      const t = t0 + i * dt; rf(t, p); const fl = floorAt(who, sc, t);
      for (const sd of 'lr') {
        const S = st[sd], so = K.soleOf(p, sd), low = Math.min(so.heel[1], so.ball[1], so.tip[1]) - 1.65 - fl < 2.5, F = footOf(sd, fl);
        if (!low) {
          if (S.pin) { S.rel = {t, at: S.pin.slice()}; S.pin = null; S.sh = null; }
          const k = S.rel ? 1 - (t - S.rel.t) / 0.15 : 0;
          plan[sd].push(k > 0 ? {f: S.rel.at, lift: 0, w: k * k * (3 - 2 * k)} : null); if (k <= 0) S.rel = null; continue;
        }
        if (!S.pin) { S.pin = S.rel && t - S.rel.t < 0.15 ? S.rel.at.slice() : F; S.rel = null; }
        if (S.sh) {
          const u = (t - S.sh.t0) / 0.3;
          if (u >= 1) { S.pin = F; S.sh = null; }
          else { const e = u * u * (3 - 2 * u); plan[sd].push({f: mixFoot(S.sh.from, F, e), lift: Math.sin(Math.PI * u) * 5.5, w: 1, step: true}); continue; }
        }
        const turn = Math.abs(Math.atan2(F[3], F[5]) - Math.atan2(S.pin[3], S.pin[5]));
        if (Math.hypot(F[0] - S.pin[0], F[2] - S.pin[2]) > 9 || Math.min(turn, 2 * Math.PI - turn) > 0.45) S.sh = {t0: t, from: S.pin.slice()};
        plan[sd].push({f: S.pin, lift: 0, w: 1});
      }
    }
    return PLANS[key] = plan;
  }
  function plantFeet(who, sc, t, out) {
    const pl = footPlan(who, sc), fr = (t - pl.t0) / pl.dt, i = Math.max(0, Math.min(pl.n - 2, Math.floor(fr))), u = clamp(fr - i);
    const fl = floorAt(who, sc, t);
    for (const sd of 'lr') {
      const a = pl[sd][i], b = pl[sd][i + 1]; if (!a && !b) continue;
      const jA = K.I[sd + 'Ankle'], jT = K.I[sd + 'Toe'], jE = K.I[sd + 'ToeTip'], A = K.get(out, jA), To = K.get(out, jT), E = K.get(out, jE);
      const cur = [A[0], A[1] - fl, A[2], To[0] - A[0], To[1] - A[1], To[2] - A[2], E[0] - A[0], E[1] - A[1], E[2] - A[2]];
      const fa = a ? a.f : cur, fb = b ? b.f : cur, w = lerp(a ? a.w : 0, b ? b.w : 0, u), lift = lerp(a ? a.lift : 0, b ? b.lift : 0, u);
      if (w < 0.001) continue;
      const pin = fa.map((v, k) => v + (fb[k] - v) * u), f = cur.map((v, k) => v + (pin[k] - v) * w);
      K.legTo(out, sd, [f[0], f[1] + fl + lift * w, f[2]]);
      const A2 = K.get(out, jA); K.set(out, jT, [A2[0] + f[3], A2[1] + f[4], A2[2] + f[5]]); K.set(out, jE, [A2[0] + f[6], A2[1] + f[7], A2[2] + f[8]]);
    }
    K.groundFeet(out, fl);
  }

  // body frame for the IK poses
  function frameOf(p) { const pel = L3(K.get(p, K.I.lHip), K.get(p, K.I.rHip), 0.5), ne = K.get(p, K.I.neck), ch = K.get(p, K.I.chest);
    const up = norm(sub(ne, pel)), Lr = sub(K.get(p, K.I.lShoulder), K.get(p, K.I.rShoulder)), L = norm(sub(Lr, mul(up, dot(Lr, up)))), f = norm(cross(L, up));
    return {pel, ne, ch, up, L, f, lS: K.get(p, K.I.lShoulder), rS: K.get(p, K.I.rShoulder)}; }
  // the drawn head circle (same centre as the engine's)
  function headCircle(p) { const hd = K.get(p, K.I.head), ht = K.get(p, K.I.headTop), up = norm(sub(ht, hd));
    let hf = [p.hf[0], p.hf[1], p.hf[2]]; hf = norm(sub(hf, mul(up, dot(hf, up))));
    return {c: add(add(L3(hd, ht, 0.52), mul(hf, 1.6)), mul(up, 0.5)), up, hf, r: 16}; }
  const reachW = (p, sd, T3, w, pole) => K.reach(p, sd, T3, pole ? {weight: w, pole} : {weight: w});
  /* Procedural poses (IK) on top of the body. */
  function procPose(p, who, sc, t) {
    for (const L of PROC) {
      if (L.who !== who || L.sc !== sc || t < L.t0 || t > L.t1 + L.fo) continue;
      const w = sm((t - L.t0) / L.fi) * (1 - sm((t - L.t1) / L.fo)); if (w <= 0.001) continue;
      const F = frameOf(p), u = t - L.t0, s = L.side, k = s === 'l' ? 1 : -1, S = s === 'l' ? F.lS : F.rS, hc = headCircle(p);
      if (L.kind === 'armsCrossed') {
        reachW(p, 'l', add(add(add(F.ch, mul(F.f, 17)), mul(F.L, -10)), mul(F.up, -2)), w, add(mul(F.L, 1), mul(F.up, -0.7)));
        reachW(p, 'r', add(add(add(F.ch, mul(F.f, 21)), mul(F.L, 10)), mul(F.up, 2)), w, add(mul(F.L, -1), mul(F.up, -0.7)));
      } else if (L.kind === 'handsHips') {
        for (const sd of 'lr') { const kk = sd === 'l' ? 1 : -1; reachW(p, sd, add(add(add(F.pel, mul(F.L, kk * 17)), mul(F.up, 8)), mul(F.f, -1)), w, add(mul(F.L, kk), mul(F.f, -0.4))); }
      } else if (L.kind === 'handsUp') {
        for (const sd of 'lr') { const kk = sd === 'l' ? 1 : -1, SS = sd === 'l' ? F.lS : F.rS; reachW(p, sd, add(add(add(SS, mul(F.up, 25)), mul(F.L, kk * 25)), mul(F.f, 8)), w, add(mul(F.L, kk), mul(F.up, -0.5))); }
      } else if (L.kind === 'pointAt') { // at the other one's head (a fixed point: they stand still on their marks here)
        const other = [who === 'a' ? MARK.f : MARK.a, 160, 0], d = norm(sub(other, S));
        reachW(p, s, add(add(S, mul(d, 50)), mul(F.up, -2 + 3 * Math.sin(u * 9) * Math.exp(-u * 2))), w, add(mul(F.up, -1), mul(F.L, k * 0.3)));
      } else if (L.kind === 'fistPump') {
        const pump = 7 * Math.max(0, Math.sin(u * 12)) * Math.exp(-u * 1.5);
        reachW(p, s, add(add(add(S, mul(F.up, 40 + pump)), mul(F.L, k * 15)), mul(F.f, 6)), w, add(mul(F.L, k), mul(F.up, -0.6)));
      } else if (L.kind === 'pointUp') {
        const jab = 3 * Math.sin(u * 10) * Math.exp(-u * 3);
        reachW(p, s, add(add(add(S, mul(F.up, 46 + jab)), mul(F.L, k * 17)), mul(F.f, 7)), w, add(mul(F.L, k), mul(F.f, -0.3)));
      } else if (L.kind === 'flex') {
        const pump = 3 * Math.sin(u * 8);
        for (const sd of 'lr') { const kk = sd === 'l' ? 1 : -1, SS = sd === 'l' ? F.lS : F.rS; reachW(p, sd, add(add(add(SS, mul(F.L, kk * 24)), mul(F.up, 22 + pump)), mul(F.f, 3)), w, add(mul(F.L, kk), mul(F.up, -1))); }
      } else if (L.kind === 'headRub' || L.kind === 'forehead') {
        const rub = L.kind === 'headRub' ? [Math.sin(u * 13) * 4, Math.cos(u * 13) * 2] : [Math.sin(u * 11) * 2.5, 0];
        const spot = L.kind === 'headRub' ? add(add(hc.c, mul(hc.up, hc.r + 3)), mul(F.L, k * 5 + rub[0])) : add(add(hc.c, mul(hc.hf, hc.r + 2.5)), mul(hc.up, 6 + rub[1]));
        reachW(p, s, add(spot, mul(F.L, rub[0] * 0.2)), w, add(mul(F.L, k), mul(F.up, 0.4)));
      } else if (L.kind === 'facepalm') {
        reachW(p, s, add(add(hc.c, mul(hc.hf, hc.r + 3)), mul(hc.up, -1)), w, add(mul(F.L, k * 0.8), mul(F.up, -1)));
      } else if (L.kind === 'holdTerm' || L.kind === 'holdPiggy') {
        const pig = L.kind === 'holdPiggy', shake = pig && u > 0.55 ? Math.sin(u * 34) * 3.5 * Math.exp(-(u - 0.55) * 1.2) : 0;
        const c = add(add(F.ch, mul(F.f, 26)), mul(F.up, (pig ? -4 : 4) + shake));
        for (const sd of 'lr') { const kk = sd === 'l' ? 1 : -1; reachW(p, sd, add(c, mul(F.L, kk * (pig ? 11 : 24))), w, add(mul(F.L, kk), mul(F.up, -0.8))); }
      } else if (L.kind === 'holdHigh') {
        const wob = Math.sin(u * 7.5) * 4 * clamp(u - 0.5, 0, 1), top = add(add(F.ne, mul(F.up, 46)), mul(F.L, wob));
        for (const sd of 'lr') { const kk = sd === 'l' ? 1 : -1; reachW(p, sd, add(top, mul(F.L, kk * 9)), w, add(mul(F.L, kk), mul(F.up, -0.3))); }
      } else if (L.kind === 'stretch') {
        const yawn = 4 * Math.sin(u * 5);
        for (const sd of 'lr') { const kk = sd === 'l' ? 1 : -1, SS = sd === 'l' ? F.lS : F.rS; reachW(p, sd, add(add(SS, mul(F.up, 50 + yawn)), mul(F.L, kk * 6)), w, add(mul(F.L, kk), mul(F.f, -0.3))); }
      } else if (L.kind === 'palmUp') {
        const blowT = T.d4 - 0.22, toMouth = sm(P(t, blowT - 0.25, blowT)) * (1 - sm(P(t, blowT + 0.3, blowT + 0.5)));
        const palm = add(add(add(F.ch, mul(F.f, 30)), mul(F.up, -8)), mul(F.L, k * 9)), mouth = add(add(hc.c, mul(hc.hf, hc.r + 9)), mul(hc.up, -7));
        reachW(p, s, L3(palm, mouth, toMouth), w, add(mul(F.L, k), mul(F.up, -1)));
      }
    }
  }
  /* Head acting after lookAt: bonk dips, a dazed wobble, nods and head shakes. */
  let BONKS = {a: [], f: []}, DAZED = {a: [], f: []}, NODS = {a: [], f: []};
  function headActs(p, who, sc, t) {
    const hd = K.get(p, K.I.head), ht = K.get(p, K.I.headTop), L = len(sub(ht, hd));
    let up = norm(sub(ht, hd)), hf = norm([p.hf[0], p.hf[1], p.hf[2]]), moved = false;
    const side = () => { const lf = cross(up, hf); return len(lf) > 1e-4 ? norm(lf) : [1, 0, 0]; };
    const turn = (ax, a) => { up = norm(rodr(up, ax, a)); hf = norm(rodr(hf, ax, a)); moved = true; };
    for (const tb of BONKS[who]) { const v = t - tb; if (v > 0 && v < 0.6) turn(side(), 0.38 * Math.exp(-v * 8) * Math.sin(v * 22)); }
    for (const [w0, w1] of DAZED[who]) { const a = win(t, w0, w1, 0.12, 0.35); if (a > 0) { const ph = t * 5.5; turn(hf, Math.sin(ph) * 0.16 * a); turn(side(), Math.cos(ph) * 0.1 * a); } }
    for (const [n0, n1, amp, kind] of NODS[who]) { if (t < n0 || t > n1) continue; const e = Math.sin(Math.PI * (t - n0) / (n1 - n0));
      if (kind === 'shake') turn(up, Math.sin((t - n0) * 20) * amp * e); else turn(side(), Math.abs(Math.sin((t - n0) * 14)) * amp * e); }
    if (!moved) return;
    K.set(p, K.I.headTop, add(hd, mul(up, L))); p.hf[0] = hf[0]; p.hf[1] = hf[1]; p.hf[2] = hf[2];
  }

  // where each of them looks: keys of [time, point] (cm), eased over 0.22 s
  const CAM = x => [x, 150, 520];
  function lookKeys(who, sc) {
    const me = MARK[who], other = who === 'a' ? [MARK.f, 158, 40] : [MARK.a, 158, 40], tb = T.bonkHead;
    if (sc === 'A') return who === 'a' ? [
      [0, null], [T.alive, CAM(me)], [T.same - 0.1, [me, 262, 180]], [T.price + 0.25, CAM(me)], [T.yet, other], [T.six, CAM(me)], [T.six + 0.4, other],
      [T.finish, [0, 25, 120]], [T.astra - 0.25, CAM(me)], [T.hundred - 0.25, [me, 262, 180]], [T.hundred + 0.6, CAM(me)], [T.so, other], [T.ranked + 0.1, [MARK.f, 230, 120]],
      [T.above + 0.5, CAM(me)], [T.custom - 0.1, [me, 262, 180]], [HIT.h100 + 0.25, CAM(me)], [T.standard, [-92, 262, 180]], [T.n70 + 0.4, [-113, 262, 180]],
      [HIT.chunk + 0.15, CAM(me)], [T.overall, other], [T.n62 - 0.1, [71, 250, 120]], [T.agentic - 0.2, other], [tb + 0.45, CAM(me)], [T.terminal, [0, 236, 120]],
      [T.aTakes + 0.45, CAM(me)]]
      : [
      [0, null], [T.alive, CAM(me)], [T.same - 0.05, [me, 262, 180]], [T.price + 0.3, CAM(me)], [T.yet, other], [T.six, CAM(me)], [T.six + 0.4, other],
      [T.finish, [0, 25, 120]], [T.astra - 0.2, other], [T.hundred - 0.15, [-92, 262, 100]], [T.hundred + 0.1, CAM(me)], [T.hundred + 0.27, [-92, 262, 100]],
      [T.hundred + 0.8, CAM(me)], [T.custom, [-92, 262, 100]], [HIT.h100 + 0.2, [MARK.a, 165, 30]], [T.standard, CAM(me)], [T.overall, [92, 262, 180]],
      [T.fLeads - 0.15, CAM(me)], [T.agentic - 0.2, other], [tb + 0.45, CAM(me)], [T.terminal, [0, 236, 120]], [T.termFall + 0.08, [82, 330, 220]],
      [HIT.term + 0.25, CAM(me)], [T.aTakes + 0.3, [MARK.a, 170, 30]], [T.aTakes + 0.75, CAM(me)]];
    if (sc === 'B') return who === 'a' ? [
      [0, [DESK.a, 90, 70]], [T.aFin, CAM(DESK.a)], [T.astraUp + 2.75, [DESK.f * 0.35, 150, 300]], [T.explodes, [DESK.f * 0.5, 150, 260]], [T.aQ - 0.2, [DESK.a + 14, 112, 120]],
      [T.d4 - 0.05, CAM(DESK.a)]]
      : [
      [0, [DESK.f, 90, 70]], [T.aFin + 0.3, [DESK.a * 0.4, 140, 260]], [T.aFin + 1.4, [DESK.f, 90, 70]], [T.because2 + 0.3, [DESK.f, 240, 200]], [T.explodes, CAM(DESK.f)],
      [T.aQ, [DESK.a * 0.4, 150, 240]]];
    return who === 'a' ? [[0, CAM(me)], [T.hardest, [MARK.f, 230, 30]], [T.agents, CAM(me)], [T.vA + 0.6, [me + 10, 120, 80]], [T.vA + 1.0, CAM(me)], [T.tag - 0.35, [me, 262, 180]],
      [T.tag + 0.3, CAM(me)], [T.very, [MARK.f + 20, 60, 30]], [T.faint + 0.3, [MARK.f + 90, 20, 30]], [T.faint + 0.65, CAM(me)]]
      : [[0, CAM(me)], [T.vF + 0.3, [me, 240, 180]], [T.vF + 1.0, CAM(me)], [T.agents, [MARK.a, 150, 30]], [T.tag - 0.35, [me, 262, 180]], [T.tag + 0.3, CAM(me)],
      [T.very, [MARK.f + 24, 60, 120]]];
  }
  const LOOK = {};
  function lookAtTime(who, sc, t) {
    const key = who + sc; const ks = LOOK[key] || (LOOK[key] = lookKeys(who, sc).sort((x, y) => x[0] - y[0]));
    let i = 0; while (i < ks.length - 1 && ks[i + 1][0] <= t) i++;
    const a = ks[i][1]; if (!a) return null;
    if (i === 0) return a;
    const b = ks[i - 1][1], u = sm((t - ks[i][0]) / 0.22);
    return b ? L3(b, a, u) : a;
  }

  // the final pose: body + planted feet + head straightened for the front view + look + hands + head acting (+ the faint)
  const tmp = {a: K.newPose(), f: K.newPose()};
  function pose(who, sc, t, out = K.newPose()) {
    RAW[sc][who](t, out);
    if (sc !== 'B') plantFeet(who, sc, t, out);
    if (sc === 'B') { const hd = K.get(out, K.I.head), ht = K.get(out, K.I.headTop), L = len(sub(ht, hd)), u = norm(sub(ht, hd)), k = 0.8;
      K.set(out, K.I.headTop, add(hd, mul(norm([u[0] * (1 - k), u[1] * (1 - k) + k, u[2] * (1 - k)]), L))); }
    const lk = lookAtTime(who, sc, t); if (lk) { K.lookAt(out, lk, 0.88); steadyLook(out); }
    pitchHead(out, 0.6);
    if (sc === 'B') handsB(who, t, out);
    procPose(out, who, sc, t);
    headActs(out, who, sc, t);
    if (sc === 'C' && who === 'f' && t > T.faint) faint(out, t);
    return out;
  }
  /* Never look so steeply up or down that the face turns away from the camera: keep at least 0.62 of the
     look horizontal, heading the camera's way. */
  function steadyLook(p) {
    const h = [p.hf[0], p.hf[1], p.hf[2]], hz = Math.hypot(h[0], h[2]), m = 0.62; if (hz >= m) return;
    const d = hz > 0.08 ? norm([h[0] / hz, 0, Math.max(h[2] / hz, 0.3)]) : [0, 0, 1], v = Math.sign(h[1]) * Math.sqrt(1 - m * m);
    p.hf[0] = d[0] * m; p.hf[1] = v; p.hf[2] = d[2] * m;
  }
  /* Fable faints like a plank: the whole body tips over sideways round his outer foot and lands flat on his receipt. */
  function faint(p, t) {
    const v = t - T.faint, u = v / 0.42, end = -Math.PI / 2 + 0.08;
    const th = u < 1 ? end * ei(u) : end + 0.06 * Math.exp(-(v - 0.42) * 9) * Math.sin((v - 0.42) * 30);
    const lT = K.get(p, K.I.lToe), rT = K.get(p, K.I.rToe), piv = lT[0] > rT[0] ? lT : rT, c = Math.cos(th), s = Math.sin(th);
    for (let j = 0; j < K.J; j++) { const x = p.p[j * 3] - piv[0], y = p.p[j * 3 + 1] - piv[1]; p.p[j * 3] = piv[0] + x * c - y * s; p.p[j * 3 + 1] = piv[1] + x * s + y * c; }
    const hx = p.hf[0], hy = p.hf[1]; p.hf[0] = hx * c - hy * s; p.hf[1] = hx * s + hy * c;
    let lo = 1e9; for (let j = 0; j < K.J; j++) lo = Math.min(lo, p.p[j * 3 + 1]);
    for (const sd of 'lr') { const so = K.soleOf(p, sd); lo = Math.min(lo, so.heel[1] - 1.65, so.ball[1] - 1.65, so.tip[1] - 1.65); }
    lo = Math.min(lo, headCircle(p).c[1] - 17);
    if (lo < 0.5) shift(p, 0, 0.5 - lo, 0);
  }
  const KEYZ = 42;
  function handsB(who, t, p) {
    const cx = DESK[who], rz = p.p[2];
    const typing = who === 'a' ? 1 - sm((t - (T.astraUp - 0.35)) / 0.35) : 1;
    if (typing <= 0) return;
    const shock = who === 'f' ? sm(P(t, T.explodes - 0.05, T.explodes + 0.13)) : 0;
    for (const sd of 'lr') {
      const k = sd === 'l' ? 1 : -1, sp = who === 'f' ? 8.5 : 2.6, amp = who === 'f' ? 3.4 : 1.6;
      const ph = t * sp * 2 * Math.PI + (sd === 'l' ? 0 : 2.1);
      const tap = (who === 'f' && t > T.explodes - 0.05) || t < T.fTypes - 0.6 ? 0 : 1;
      const key = [cx + k * 9 + Math.sin(ph * 0.37) * amp * 0.8 * tap, 80 + Math.max(0, Math.sin(ph)) * amp * tap, rz + KEYZ];
      const up = [cx + k * 27 + Math.sin(t * 9 + k) * 1.5, 134 + Math.sin(t * 7) * 2, rz + 6];
      K.reach(p, sd, L3(key, up, shock), {weight: typing});
    }
  }

  // ------------------------------------------------------------------ faces
  const FACES = {};
  function faceKeys(who, sc) {
    const tb = T.bonkHead;
    if (sc === 'A') return who === 'a' ? [[0, 'neutral'], [T.alive, 'happy', 0.15], [T.price - 0.04, 'shocked', 0.06], [T.price + 0.3, 'nervous'], [T.token, 'happy'], [T.yet, 'skeptical'],
      [T.six - 0.03, 'shocked', 0.06], [T.six + 0.5, 'angry'], [T.finish, 'thinking'], [T.astra, 'happy'], [T.first - 0.1, 'excited', 0.1], [T.perfect, 'joy'], [T.hundred, 'excited', 0.1],
      [T.so, 'happy'], [T.still, 'surprised', 0.1], [T.above + 0.2, 'skeptical'], [T.custom + 0.05, 'nervous', 0.1], [HIT.h100first - 0.04, 'shocked', 0.05], [HIT.h100 + 0.12, DAZE, 0.12],
      [HIT.h100 + 1.0, 'nervous'], [T.fBeats, 'sad'], [T.n70 + 0.62, 'surprised', 0.08], [HIT.chunk - 0.02, 'shocked', 0.04], [HIT.chunk + 0.14, DAZE, 0.1],
      [T.overall - 0.2, 'angry'], [T.overall + 0.4, 'neutral'], [T.n62 + 0.1, 'sad'], [T.agentic, 'focused'], [T.agentic + 0.55, 'angry', 0.15], [tb - 0.06, 'shocked', 0.05], [tb + 0.12, DAZE, 0.1],
      [T.each - 0.6, 'neutral'], [T.terminal, 'thinking'], [T.aTakes, 'joy', 0.1], [T.aTakes + 0.6, 'proud']]
      : [[0, 'neutral'], [T.alive, 'happy', 0.15], [T.price - 0.04, 'shocked', 0.06], [T.price + 0.3, 'nervous'], [T.token, 'happy'], [T.yet, 'skeptical'],
      [T.six - 0.03, 'shocked', 0.06], [T.six + 0.5, 'angry'], [T.finish, 'thinking'], [T.astra, 'neutral'], [T.hundred - 0.1, 'skeptical'], [T.hundred + 0.25, 'shocked', 0.05],
      [T.hundred + 0.85, 'angry'], [T.so, 'thinking'], [T.claude, 'proud'], [T.ranked + 0.1, 'smug'], [T.standard, 'focused'], [T.fBeats, 'joy', 0.1],
      [T.overall, 'happy'], [T.fLeads, 'proud'], [T.agentic, 'focused'], [T.agentic + 0.55, 'angry', 0.15], [tb - 0.06, 'shocked', 0.05], [tb + 0.12, DAZE, 0.1], [T.each - 0.6, 'neutral'],
      [T.terminal, 'thinking'], [T.termFall + 0.12, 'surprised', 0.08], [HIT.term - 0.02, 'shocked', 0.04], [HIT.term + 0.15, DAZE, 0.1], [T.aTakes + 0.45, 'sad', 0.2]];
    if (sc === 'B') return who === 'a' ? [[0, 'focused'], [T.aFin, 'happy'], [T.first2, 'proud'], [T.astraUp + 1.8, 'sleepy'], [T.astraUp + 2.75, 'smug'], [T.explodes, 'surprised', 0.1],
      [T.explodes + 0.4, 'joy'], [T.d26, 'smug'], [T.aQ, 'happy'], [T.d4 - 0.25, BLOW, 0.1], [T.d4 + 0.05, 'wink', 0.1]]
      : [[0, 'focused'], [T.twice, 'excited'], [T.aFin + 0.2, 'surprised', 0.1], [T.because2, 'nervous'], [T.explodes, 'shocked', 0.08], [T.d26, 'cry', 0.15], [T.aQ, 'sad']];
    return who === 'a' ? [[0, 'happy'], [T.hardest, 'neutral'], [T.agents, 'happy'], [T.vA, 'joy', 0.1], [T.vA + 0.6, 'wink', 0.1], [T.tag - 0.02, 'shocked', 0.05], [T.tag + 0.3, 'nervous'],
      [T.very, 'smug'], [T.faint + 0.3, 'surprised', 0.1], [T.faint + 0.65, 'smug']]
      : [[0, 'happy'], [T.hardest, 'focused'], [T.vF, 'proud', 0.1], [T.vF + 0.9, 'nervous', 0.2], [T.agents, 'nervous'], [T.tag - 0.02, 'shocked', 0.05], [T.tag + 0.3, 'nervous'],
      [T.very, 'shocked', 0.1], [T.faint + 0.1, OUT, 0.08]];
  }
  const faceAt = (who, sc, t) => K.faceAt(FACES[who + sc] || (FACES[who + sc] = faceKeys(who, sc).sort((x, y) => x[0] - y[0])), t, {seed: who === 'a' ? 1 : 4, blink: !(sc === 'A' && t < T.alive)});
  function hairFx(who, t) { // squash on every hit, springing back; Astra's flick on "first"
    let sq = 0; for (const tb of BONKS[who]) { const v = t - tb; if (v > 0 && v < 0.9) sq = Math.max(sq, Math.exp(-v * 5) * (1 + 0.3 * Math.cos(v * 22))); }
    const v = t - T.first - 0.1, fl = who === 'a' && v > 0 ? 40 * Math.exp(-v * 4) * Math.sin(v * 13) : 0;
    return {hairSquash: clamp(sq, 0, 1), hairFlick: fl};
  }

  // ------------------------------------------------------------------ camera
  function camera(t, sc) {
    const A = [[0, CAMX, 1], [T.astra - 0.35, CAMX, 1], [T.astra + 0.25, -52, 1.12], [T.so - 0.08, -52, 1.12], [T.so + 0.2, 60, 1.12],
      [T.above, 60, 1.12], [T.above + 0.55, CAMX, 1], [T.dead - 0.55, CAMX, 1], [T.dead - 0.1, 0, 1.18], [T.each - 0.3, 0, 1.18], [T.each + 0.25, CAMX, 1], [DUR, CAMX, 1]];
    const B = [[0, 0, 1.45], [T.explodes - 0.06, 0, 1.45], [T.explodes + 0.1, DESK.f + 26, 1.56], [T.max, DESK.f + 26, 1.5], [T.aQ - 0.15, DESK.f + 26, 1.5],
      [T.aQ + 0.25, DESK.a - 10, 1.5], [DUR, DESK.a - 10, 1.5]];
    const Cc = [[0, CAMX, 1], [T.faint - 0.05, CAMX, 1], [T.faint + 0.5, 90, 0.68], [DUR, 90, 0.68]];
    sc = sc || (t < TR.ab0 + 0.01 ? 'A' : t < TR.bc1 ? 'B' : 'C'); const keys = sc === 'A' ? A : sc === 'B' ? B : Cc;
    let i = 0; while (i < keys.length - 1 && keys[i + 1][0] <= t) i++;
    const a = keys[i], b = keys[Math.min(keys.length - 1, i + 1)], u = b[0] > a[0] ? sm((t - a[0]) / (b[0] - a[0])) : 0;
    let x = lerp(a[1], b[1], u), z = lerp(a[2], b[2], u), sx = 0, sy = 0;
    const shakes = [[T.custom + 0.02, 9], [T.explodes, 16], [T.d26, 10], [T.six, 7], [T.bonkHead, 8], [T.faint + 0.42, 6]].concat(BONKS.a.concat(BONKS.f).map(tb => [tb, 3.5]));
    for (const [t0, amp] of shakes) { const v = t - t0; if (v > 0 && v < 0.35) { const k = amp * Math.exp(-v * 12); sx += Math.sin(v * 90) * k; sy += Math.cos(v * 77) * k; } }
    return {x, zoom: z, sx, sy};
  }
  const view = (cam, dx = 0) => ({x: W / 2 - cam.x * S0 * cam.zoom + cam.sx + dx, y: GY + cam.sy, s: S0 * cam.zoom, yaw: 0});

  // ------------------------------------------------------------------ texture, floor, pencils
  function buildTexture() {
    if (typeof document === 'undefined') return;
    textureCv = document.createElement('canvas'); textureCv.width = W / 2; textureCv.height = H / 2;
    const x = textureCv.getContext('2d'), img = x.createImageData(W / 2, H / 2);
    for (let i = 0; i < img.data.length; i += 4) { const r = rnd(i, 17); const v = r < 0.5 ? 255 : 0; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = Math.round(Math.abs(r - 0.5) * 2 * 14); }
    x.putImageData(img, 0, 0);
    vignetteCv = document.createElement('canvas'); vignetteCv.width = W; vignetteCv.height = H;
    const v = vignetteCv.getContext('2d'), g = v.createRadialGradient(W / 2, H * 0.45, H * 0.25, W / 2, H * 0.5, H * 0.72);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.42)'); v.fillStyle = g; v.fillRect(0, 0, W, H);
    // chalk dust: a fine grain that breaks up the handwriting
    DUST = document.createElement('canvas'); DUST.width = W; DUST.height = H; const dx = DUST.getContext('2d'), di = dx.createImageData(W, H);
    for (let i = 0; i < di.data.length; i += 4) { const r = rnd(i, 23); di.data[i + 3] = r > 0.5 ? Math.round(255 * Math.pow((r - 0.5) / 0.5, 1.4)) : 0; } dx.putImageData(di, 0, 0);
  }
  function background(ctx) { if (!BOARD || BOARD.width !== Math.round(W * LITS.k)) buildBoard(); ctx.drawImage(BOARD, 0, 0, W, H); }
  /* The blackboard (drawn once per resolution): near-black slate with soft dark mottling, the faintest chalk
     residue, a few dust specks, a light from above, and a wooden frame with a chalk tray. */
  function buildBoard() {
    const k = LITS.k, c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k); const x = c.getContext('2d'); x.setTransform(k, 0, 0, k, 0, 0);
    let g = x.createRadialGradient(W / 2, H * 0.42, 60, W / 2, H * 0.5, H * 0.78); g.addColorStop(0, '#1C1F24'); g.addColorStop(0.6, '#141619'); g.addColorStop(1, '#0B0C0E'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 40; i++) { const cx = rnd(i, 301) * W, cy = rnd(i, 302) * H, r = 140 + rnd(i, 303) * 380, light = rnd(i, 304) > 0.6;
      const q = x.createRadialGradient(cx, cy, 0, cx, cy, r); q.addColorStop(0, light ? 'rgba(220,226,232,0.018)' : 'rgba(0,0,0,0.16)'); q.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = q; x.fillRect(cx - r, cy - r, 2 * r, 2 * r); }
    x.save(); x.filter = `blur(${(14 * k).toFixed(1)}px)`; x.lineCap = 'round';
    for (let i = 0; i < 8; i++) { const cx = rnd(i, 311) * W, cy = 150 + rnd(i, 312) * (H - 300), R = 160 + rnd(i, 313) * 270, a0 = rnd(i, 314) * 6.28, sw = 1.1 + rnd(i, 315) * 1.7;
      x.strokeStyle = `rgba(225,230,236,${(0.008 + rnd(i, 316) * 0.01).toFixed(3)})`; x.lineWidth = 80 + rnd(i, 317) * 100; x.beginPath(); x.arc(cx, cy, R, a0, a0 + sw); x.stroke(); }
    x.restore();
    for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(230,234,238,${(0.02 + rnd(i, 331) * 0.04).toFixed(3)})`; x.beginPath(); x.arc(rnd(i, 333) * W, rnd(i, 334) * H, 0.6 + rnd(i, 332) * 1.3, 0, 7); x.fill(); }
    if (textureCv) { x.globalAlpha = 0.55; x.drawImage(textureCv, 0, 0, W, H); x.globalAlpha = 1; }
    g = x.createRadialGradient(W / 2, -100, 40, W / 2, 240, 1150); g.addColorStop(0, 'rgba(255,248,230,0.08)'); g.addColorStop(1, 'rgba(255,248,230,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    // the wooden frame (left, right, top) and a chalk tray at the foot, with a soft inner shadow on the board
    const F = 16, wood = (x0, y0, w, h, vert) => { const q = vert ? x.createLinearGradient(x0, 0, x0 + w, 0) : x.createLinearGradient(0, y0, 0, y0 + h); q.addColorStop(0, '#7A5537'); q.addColorStop(0.35, '#5C3D26'); q.addColorStop(1, '#3A2516');
      x.fillStyle = q; x.fillRect(x0, y0, w, h); x.save(); x.globalAlpha = 0.18; x.strokeStyle = '#2A190E'; x.lineWidth = 1.2; for (let i = 0; i < 6; i++) { x.beginPath(); if (vert) { x.moveTo(x0 + 2 + i * (w - 4) / 5, y0); x.lineTo(x0 + 2 + i * (w - 4) / 5 + Math.sin(i) * 2, y0 + h); } else { x.moveTo(x0, y0 + 2 + i * (h - 4) / 5); x.lineTo(x0 + w, y0 + 2 + i * (h - 4) / 5 + Math.sin(i) * 2); } x.stroke(); } x.restore(); };
    x.save(); x.shadowColor = 'rgba(0,0,0,0.6)'; x.shadowBlur = 18; x.strokeStyle = 'rgba(0,0,0,0.6)'; x.lineWidth = 6; x.strokeRect(F - 3, F - 3, W - 2 * F + 6, H - 2 * F + 6); x.restore();
    wood(0, 0, W, F, false); wood(0, 0, F, H, true); wood(W - F, 0, F, H, true);
    const TY = H - 52; wood(0, TY, W, 52, false); x.fillStyle = 'rgba(255,230,200,0.18)'; x.fillRect(0, TY, W, 3); x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(0, TY - 6, W, 6);
    [[300, '#F3EFE6', 120], [470, '#FFD84D', 84], [600, '#FF8FB8', 66], [760, '#F3EFE6', 54]].forEach(([cx, col, L]) => { x.save(); x.translate(cx, TY + 20); x.rotate(-0.04); x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(-L / 2 + 3, 6, L, 12);
      const q = x.createLinearGradient(0, -7, 0, 7); q.addColorStop(0, '#FFFFFF'); q.addColorStop(0.4, col); q.addColorStop(1, shadeHex(col, -0.35)); x.fillStyle = q; x.beginPath(); x.roundRect(-L / 2, -7, L, 14, 7); x.fill(); x.restore(); });
    x.save(); x.translate(160, TY + 10); x.fillStyle = 'rgba(0,0,0,0.4)'; x.fillRect(-58, 14, 120, 18); x.fillStyle = '#2E3440'; x.fillRect(-60, -10, 120, 24); x.fillStyle = '#C9B79A'; x.fillRect(-60, 8, 120, 10); x.fillStyle = 'rgba(255,255,255,0.15)'; x.fillRect(-60, -10, 120, 4); x.restore();
    BOARD = c;
  }
  function floor(ctx, V, n) {
    const x0 = (0 - V.x) / V.s - 40, x1 = (W - V.x) / V.s + 40, pts = [];
    for (let x = Math.floor(x0 / 30) * 30; x <= x1; x += 30) { const q = PT(V, x, 0); pts.push([q[0], q[1] + 1]); }
    ctx.save(); ctx.strokeStyle = 'rgba(222,236,228,0.42)'; ctx.lineWidth = Math.max(2, V.s * 0.75); ctx.lineCap = 'round'; sketchy(ctx, pts, n * 5, 0.6); ctx.stroke();
    ctx.globalAlpha = 0.3; ctx.lineWidth = Math.max(1, V.s * 0.4);
    for (let x = Math.floor(x0 / 55) * 55; x < x1; x += 55) { const q = PT(V, x, 0); ctx.beginPath(); ctx.moveTo(q[0] + 4, q[1] + 6 * V.s * 0.3); ctx.lineTo(q[0] - 10, q[1] + 24 * V.s * 0.3); ctx.stroke(); }
    ctx.restore();
  }
  const BRAND = {gpt: {color: C.gpt, text: 'TEAM GPT', textColor: '#15171C'}, claude: {color: C.fable, text: 'TEAM CLAUDE', textColor: '#FFF4E0'}};
  function brandPencil(ctx, x, y, ang, L, s, b) {
    const thick = 1.5; K.pencil(ctx, x, y, ang, L, {s, ink: C.ink, bg: C.bg, color: b.color, thick});
    const w = 5.2 * s * thick, cone = w * 2.1, ferr = w * 1.3, eras = w * 1.2, body = Math.max(w * 3, L - cone - ferr - eras);
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.translate(cone + body * 0.52, 0); if (Math.cos(ang) < 0) ctx.rotate(Math.PI);
    ctx.font = `800 ${w * 0.56}px ${FS}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = b.textColor; ctx.fillText(b.text, 0, w * 0.05);
    ctx.restore();
  }

  // ------------------------------------------------------------------ pen writing (world space, cm)
  const penCache = new Map();
  function penLay(text, size, t0, dur, align = 'center') {
    const key = [text, size, t0, dur, align].join('|'); let lay = penCache.get(key); if (lay) return lay;
    const probe = K.penText(PEN, text, {x: 0, y: 0, size, speed: 1e6, lift: 0}), w = probe.box.x1 - probe.box.x0;
    const total = probe.strokes.reduce((s, st) => s + st.len, 0), n = probe.strokes.length;
    const speed = total / Math.max(0.12, dur - 0.025 * n);
    const x0 = align === 'center' ? -w / 2 - probe.box.x0 : align === 'right' ? -w - probe.box.x0 : -probe.box.x0;
    lay = K.penText(PEN, text, {x: x0, y: 0, size, speed, t0, lift: 0.025}); lay.w = w; penCache.set(key, lay); return lay;
  }
  function pen(ctx, V, text, x, y, size, t, t0, dur, o = {}) {
    if (t < t0) return null;
    if (o.maxW) { const w0 = penLay(text, size, t0, dur, o.align).w; if (w0 > o.maxW) size = size * o.maxW / w0; }
    const lay = penLay(text, size, t0, dur, o.align), q = PT(V, x, y);
    if (o.alpha == null || o.alpha > 0.3) reg(q[0] + lay.box.x0 * V.s, q[1] + lay.box.y0 * V.s, q[0] + lay.box.x1 * V.s, q[1] + lay.box.y1 * V.s, text);
    const X = CHALK.on && CHALK.L ? CHALK.L.x : ctx, chalk = X !== ctx;
    X.save(); if (chalk) X.globalAlpha = ctx.globalAlpha; X.translate(q[0], q[1]); X.scale(V.s, V.s); if (o.alpha != null) X.globalAlpha *= clamp(o.alpha);
    if (o.halo !== false && !chalk) { X.save(); X.globalAlpha *= 0.9; K.penInk(X, lay, t, {color: C.bg, width: size * (o.weight || 0.15) + 1.6, seed: o.seed || 3}); X.restore(); }
    K.penInk(X, lay, t, {color: o.color || C.ink, width: size * (o.weight || 0.15) * (chalk ? 1.12 : 1), seed: o.seed || 3});
    X.restore(); return lay;
  }
  function underline(ctx, V, x0, x1, y, t, t0, dur, color, seed) {
    const u = eo(P(t, t0, t0 + dur)); if (u <= 0) return;
    const pts = []; for (let i = 0; i <= 8; i++) { const x = lerp(x0, lerp(x0, x1, u), i / 8); const q = PT(V, x, y + Math.sin(i * 1.3 + seed) * 0.8); pts.push([q[0], q[1]]); }
    ctx.save(); ctx.strokeStyle = color; ctx.lineCap = 'round'; ctx.lineWidth = Math.max(3, V.s * 1.6); sketchy(ctx, pts, seed, 0.8); ctx.stroke(); ctx.restore();
  }
  function sparkles(ctx, V, c, t, t0, col = C.yellow, R = 12) {
    const u = t - t0; if (u < 0 || u > 0.6) return; const q = PT(V, c[0], c[1]), a = 1 - u / 0.6, r0 = (R + u * 60) * V.s;
    ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = Math.max(2, V.s * 0.8) * a; ctx.lineCap = 'round'; ctx.globalAlpha = a;
    for (let i = 0; i < 8; i++) { const an = i / 8 * Math.PI * 2 + 0.3; ctx.beginPath(); ctx.moveTo(q[0] + Math.cos(an) * r0, q[1] + Math.sin(an) * r0); ctx.lineTo(q[0] + Math.cos(an) * (r0 + 8 * V.s * a), q[1] + Math.sin(an) * (r0 + 8 * V.s * a)); ctx.stroke(); }
    ctx.restore();
  }
  function dust(ctx, V, c, t, t0, wid = 30) { const u = t - t0; if (u < 0 || u > 0.5) return; const q = PT(V, c[0], c[1]); ctx.save(); ctx.strokeStyle = C.muted; ctx.globalAlpha = 1 - u / 0.5; ctx.lineWidth = Math.max(1.5, V.s * 0.6);
    for (const sg of [-1, 1]) { ctx.beginPath(); ctx.arc(q[0] + sg * (wid * 0.5 + u * 40) * V.s, q[1] - 3 * V.s, (4 + u * 10) * V.s, Math.PI, Math.PI * 2); ctx.stroke(); } ctx.restore(); }
  function check(ctx, V, x, y, size, t, t0, col = C.green) {
    const u = P(t, t0, t0 + 0.25); if (u <= 0) return; const q = PT(V, x, y), s = size * V.s, sc = popScale(t, t0) || 0;
    ctx.save(); ctx.translate(q[0], q[1]); ctx.scale(sc, sc); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const pts = [[-0.5, 0], [-0.15, 0.38], [0.55, -0.5]].map(p => [p[0] * s, p[1] * s]);
    ctx.strokeStyle = C.bg; ctx.lineWidth = s * 0.3; ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = s * 0.17; ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke();
    ctx.restore();
  }
  function star(ctx, x, y, r, col) { ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 - Math.PI / 2, r2 = i % 2 ? r * 0.45 : r; i ? ctx.lineTo(x + Math.cos(a) * r2, y + Math.sin(a) * r2) : ctx.moveTo(x + Math.cos(a) * r2, y + Math.sin(a) * r2); } ctx.closePath();
    ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(2, r * 0.35); ctx.strokeStyle = C.bg; ctx.stroke(); ctx.fillStyle = col; ctx.fill(); }
  function dazedStars(ctx, V, p, t, w0, w1) { // little stars circling a dazed head
    const a = win(t, w0, w1, 0.12, 0.3); if (a <= 0) return; const h = headCircle(p), c = PT(V, h.c[0], h.c[1] + 23, h.c[2]);
    ctx.save(); ctx.globalAlpha *= a;
    for (let i = 0; i < 3; i++) { const an = t * 5.2 + i * 2.09, x = c[0] + Math.cos(an) * 24 * V.s, y = c[1] + Math.sin(an) * 6 * V.s; star(ctx, x, y, 4.4 * V.s, i === 1 ? C.yellow : '#FFF4B8'); }
    ctx.restore();
  }
  function bubbleMark(ctx, V, x, y, t, t0, t1, ch, col) { // a "?" or "!?" popping beside a head
    const a = win(t, t0, t1, 0.1, 0.2); if (a <= 0) return; const q = PT(V, x, y);
    txt(ctx, ch, q[0], q[1] + Math.sin(t * 8) * 2, {size: 30 * V.s, color: col, alpha: a, scale: popScale(t, t0) || 1, sw: 2.4 * V.s, reg: false});
  }

  // ------------------------------------------------------------------ falling pieces (simulated once)
  let PIECES = [];
  const headAt = (who, sc, t) => { const h = headCircle(pose(who, sc, t, K.newPose())); return {x: h.c[0], y: h.c[1], r: 19.5}; };
  /* A piece falls with gravity; if it meets the head of `who` it bounces off, away from the head's centre
     (and the head registers a bonk); then it lands on the floor (or a pedestal), bounces and settles. */
  function simulate(pc) {
    const out = [], g = 980, dt = 1 / 120; let x = pc.x, y = pc.y, vx = pc.vx || 0, vy = pc.vy || 0, ang = pc.ang || 0, va = pc.spin || 0, hit = !pc.who, rest = false, tl = 0;
    const flo = xx => pc.floor ? pc.floor(xx) : 0, half = a => Math.abs(Math.cos(a)) * pc.h / 2 + Math.abs(Math.sin(a)) * pc.w / 2;
    pc.dt = dt;
    for (let k = 0; k < 480; k++) {
      const t = pc.t0 + k * dt;
      if (!rest) {
        vy -= g * dt; x += vx * dt; y += vy * dt; ang += va * dt;
        if (!hit && vy < 0) { const h = headAt(pc.who, pc.sc, t), dx = x - h.x, dy = y - h.y, d = Math.hypot(dx, dy), r2 = h.r + pc.h * 0.45;
          if (d < r2) { hit = true; const nx = dx / (d || 1), side = Math.abs(nx) > 0.15 ? Math.sign(nx) : (pc.side || 1);
            x = h.x + nx * r2; y = h.y + Math.max(dy / (d || 1), 0.2) * r2;
            vy = Math.abs(vy) * (pc.bk ? pc.bk[0] : 0.35) + (pc.bk ? pc.bk[1] : 100); vx = side * (80 + Math.abs(vx) * 0.25); va = -side * (7 + rnd(pc.i, 3) * 5);
            BONKS[pc.who].push(t); pc.tHit = t; } }
        const fl = flo(x), he = half(ang);
        if (y - he <= fl && vy < 0) { y = fl + he; if (!pc.tLand) pc.tLand = t;
          if (Math.abs(vy) > 140) { vy = -vy * 0.28; vx *= 0.55; va *= 0.5; } else { rest = true; tl = t; vy = 0; vx = 0; va = 0; } }
      } else { const tgt = Math.round(ang / (Math.PI / 2)) * (Math.PI / 2); ang += (tgt - ang) * 0.25; y = flo(x) + half(ang); }
      out.push([t, x, y, ang]); if (rest && t - tl > 0.4) break;
    }
    pc.path = out; return pc;
  }
  function pieceAt(pc, t) { const P0 = pc.path; if (t <= pc.t0) return {x: pc.x, y: pc.y, ang: pc.ang || 0};
    const q = P0[Math.min(P0.length - 1, Math.round((t - pc.t0) / pc.dt))]; return {x: q[1], y: q[2], ang: q[3]}; }
  function buildPieces() {
    const tb = T.bonkHead;
    BONKS = {a: [T.price, T.tag, tb], f: [T.price, T.tag, tb]}; DAZED = {a: [], f: []}; NODS = {a: [], f: []}; PIECES = [];
    // "100%" breaks into its glyphs and they rain onto Astra's head (she stands on the #2 pedestal)
    const s100 = 46;
    GLY['100%'].forEach((g, i) => PIECES.push(simulate({i, kind: 'glyph', ch: g.ch, size: s100, sw: 3, col: C.mint, x: MARK.a + g.c * s100, y: 240 + 0.35 * s100,
      vx: -g.c * s100 * 0.8 + jit(i, 5, 8), vy: 40, t0: T.fall100 + i * 0.06, spin: jit(i, 7, 3), w: g.w * s100 * 0.9, h: s100 * 0.72, who: 'a', sc: 'A', side: g.c < 0 ? -1 : 1, bk: [0.15, 40],
      floor: x => Math.abs(x - MARK.a) < 33 ? 10 : 0, gone: T.wipe1, showFrom: T.fall100, fadeIn: 0})));
    // the top of Astra's 70 bar snaps off onto her
    PIECES.push(simulate({i: 9, kind: 'chunk', col: '#DCE3EC', x: MARK.a - 21, y: 198 + 70 * 0.98 - 7, vx: 6, vy: 25, t0: T.n70 + 0.62, spin: 2, w: 32, h: 14, who: 'a', sc: 'A', side: -1, bk: [0.3, 80],
      gone: T.agentic - 0.35}));
    // "TERMINAL WORK" hangs over Fable and lets go of its letters
    const sT = 17;
    GLY['TERMINAL WORK'].forEach((g, i) => { if (g.ch === ' ') return; const cx = 82 + g.c * sT, d = Math.abs(cx - 82);
      PIECES.push(simulate({i: 20 + i, kind: 'glyph', ch: g.ch, size: sT, sw: 2, col: C.ink, x: cx, y: 304 + 0.35 * sT, vx: (cx - 82) * 0.15 + jit(i, 9, 6), vy: 0,
        t0: T.termFall + d * 0.0025 + rnd(i, 4) * 0.06, showFrom: T.terminal - 0.25, bk: [0.12, 45], spin: jit(i, 11, 5), w: g.w * sT * 0.9, h: sT * 0.72, who: 'f', sc: 'A', side: cx < 82 ? -1 : 1,
        gone: TR.ab1 + 0.5})); });
    BONKS.a.sort((x, y) => x - y); BONKS.f.sort((x, y) => x - y);
    // when the hits really happened (faces, looks and dazed spells follow them)
    const hits = (who, f) => PIECES.filter(p => p.who === who && p.tHit && f(p)).map(p => p.tHit);
    const h100 = hits('a', p => p.kind === 'glyph'), ch = hits('a', p => p.kind === 'chunk'), tf = hits('f', () => true);
    if (h100.length) { HIT.h100first = Math.min(...h100); HIT.h100 = Math.max(...h100); }
    if (ch.length) HIT.chunk = ch[0];
    if (tf.length) HIT.term = Math.min(...tf);
    DAZED = {a: [[HIT.h100 + 0.05, HIT.h100 + 0.95], [HIT.chunk + 0.05, HIT.chunk + 0.6], [tb + 0.05, tb + 0.9]], f: [[tb + 0.05, tb + 0.9], [HIT.term + 0.05, TR.ab1 + 0.3]]};
    NODS = {a: [[T.n62 + 0.15, T.n62 + 0.95, 0.2, 'shake'], [T.d4 + 0.05, T.d4 + 0.5, 0.35, 'nod']],
      f: [[T.custom + 0.1, T.custom + 0.7, 0.3, 'nod'], [T.n70 + 0.1, T.n70 + 0.6, 0.3, 'nod']]};
    CROWN.off = HIT.h100first; // the first glyph knocks the crown off
    for (const k in LOOK) delete LOOK[k]; for (const k in FACES) delete FACES[k];
  }
  function drawPieces(ctx, V, t) {
    for (const pc of PIECES) {
      const show = pc.showFrom != null ? pc.showFrom : pc.t0; if (t < show || t > pc.gone + 0.3) continue;
      const fi = pc.fadeIn == null ? 0.25 : pc.fadeIn, a = (pc.showFrom != null && fi > 0 ? sm((t - pc.showFrom) / fi) : 1) * (1 - sm((t - pc.gone) / 0.25)); if (a <= 0.01) continue;
      const q0 = pieceAt(pc, t), q = PT(V, q0.x, q0.y);
      ctx.save(); ctx.globalAlpha *= a; ctx.translate(q[0], q[1]); ctx.rotate(q0.ang);
      if (pc.kind === 'glyph') { ctx.font = `800 ${pc.size * V.s}px ${FS}`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round';
        const yb = 0.35 * pc.size * V.s; ctx.lineWidth = pc.sw * V.s; ctx.strokeStyle = 'rgba(9,10,13,0.96)'; ctx.strokeText(pc.ch, 0, yb); ctx.fillStyle = pc.col; ctx.fillText(pc.ch, 0, yb); }
      else { const w = pc.w * V.s, h = pc.h * V.s; ctx.fillStyle = pc.col; ctx.strokeStyle = C.bg; ctx.lineWidth = Math.max(2, V.s * 0.8); ctx.fillRect(-w / 2, -h / 2, w, h); ctx.strokeRect(-w / 2, -h / 2, w, h);
        ctx.beginPath(); ctx.moveTo(-w / 2, h / 2); for (let k = 0; k <= 6; k++) ctx.lineTo(-w / 2 + w * k / 6, h / 2 - (k % 2 ? 3 : 0) * V.s); ctx.stroke(); }
      ctx.restore();
      if (pc.tLand) dust(ctx, V, [q0.x, pc.floor ? pc.floor(q0.x) : 0], t, pc.tLand, 14);
    }
  }

  // ------------------------------------------------------------------ scene A props
  const FOC = {a: 1, f: 1};
  function header(ctx, V, t, a) {
    if (a <= 0) return;
    ctx.save(); ctx.globalAlpha *= a;
    if (FOC.a > 0.01) { ctx.save(); ctx.globalAlpha *= FOC.a;
      wtxt(ctx, V, 'GPT-6.2', HX.a, 318, 11, {font: FH, weight: 700, color: C.muted, stroke: false});
      wtxt(ctx, V, 'ASTRA', HX.a, 288, 30, {color: C.astra, swCm: 2.2, maxW: 120});
      underline(ctx, V, HX.a - 46, HX.a + 46, 281, t, T.astra + 0.05, 0.4, C.astra, 11); ctx.restore(); }
    if (FOC.f > 0.01) { ctx.save(); ctx.globalAlpha *= FOC.f;
      wtxt(ctx, V, 'CLAUDE', HX.f, 318, 11, {font: FH, weight: 700, color: C.muted, stroke: false});
      wtxt(ctx, V, 'FABLE 5.2', HX.f, 288, 30, {color: C.fable, swCm: 2.2, maxW: 124});
      underline(ctx, V, HX.f - 60, HX.f + 60, 281, t, T.claude + 0.25, 0.45, C.fable, 13); ctx.restore(); }
    const q = PT(V, -2, 292); txt(ctx, 'VS', q[0], q[1], {size: 19 * V.s, color: C.yellow, rot: -0.1, sw: 2 * V.s, alpha: Math.min(FOC.a, FOC.f)});
    ctx.restore();
  }
  /* The price tag drops from above onto its owner's head (bonk), springs back and hangs on a string under the name. */
  const HEADTOP = {};
  function priceTag(ctx, V, who, t, t0, tHit, t1, seed, sc) {
    if (t < t0 || t > t1 + 0.3) return;
    const x = MARK[who], hookY = 280, restTop = 252, startTop = 470, hitTop = (HEADTOP[who + sc] || 196) + 46;
    let top;
    if (t < tHit) { const u = P(t, t0, tHit); top = lerp(startTop, hitTop, u * u); }
    else { const v = t - tHit; top = restTop - (restTop - hitTop) * Math.exp(-v * 5) * Math.cos(v * 11); }
    const fade = 1 - eo(P(t, t1, t1 + 0.25)); if (fade <= 0.01) return;
    const u = t - tHit, swing = t > tHit ? 0.22 * Math.exp(-u * 2.6) * Math.sin(u * 8.5 + seed) : 0;
    const hook = PT(V, x, hookY), Wt = 74 * V.s, Ht = 46 * V.s, topP = PT(V, x, top);
    ctx.save(); ctx.globalAlpha *= fade; ctx.translate(hook[0], hook[1]); ctx.rotate(swing); ctx.translate(-hook[0], -hook[1]);
    if (top < hookY - 3) { ctx.strokeStyle = C.muted; ctx.lineWidth = Math.max(1.5, V.s * 0.5); ctx.beginPath(); ctx.moveTo(hook[0], hook[1]); ctx.lineTo(topP[0], topP[1] + 4 * V.s); ctx.stroke(); }
    const x0 = topP[0] - Wt / 2, y0 = topP[1]; if (t > tHit + 0.3) reg(x0, y0, x0 + Wt, y0 + Ht, 'price tag', 'prop');
    ctx.fillStyle = '#FFF4E0'; ctx.strokeStyle = C.bg; ctx.lineWidth = Math.max(3, V.s * 1.1);
    ctx.beginPath(); ctx.moveTo(x0 + Wt * 0.22, y0); ctx.lineTo(x0 + Wt * 0.78, y0); ctx.lineTo(x0 + Wt, y0 + Ht * 0.3); ctx.lineTo(x0 + Wt, y0 + Ht); ctx.lineTo(x0, y0 + Ht); ctx.lineTo(x0, y0 + Ht * 0.3); ctx.closePath();
    ctx.fill(); ctx.stroke(); ctx.strokeStyle = C.ink; ctx.lineWidth = Math.max(1.5, V.s * 0.45); ctx.stroke();
    ctx.fillStyle = C.bg; ctx.beginPath(); ctx.arc(topP[0], y0 + 5 * V.s, 2.6 * V.s, 0, 7); ctx.fill();
    ctx.fillStyle = C.note; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.font = `800 ${15 * V.s}px ${FS}`; ctx.fillText('$8 in', topP[0], y0 + 22 * V.s); ctx.fillText('$40 out', topP[0], y0 + 37 * V.s);
    ctx.font = `700 ${7 * V.s}px ${FH}`; ctx.fillStyle = '#5A554C'; ctx.fillText('per 1M tokens', topP[0], y0 + 45 * V.s);
    ctx.restore();
  }
  function crate(ctx, V, t, n) {
    const t0 = T.finish, tl = T.same1b, gone = T.astra - 0.32;
    if (t < t0 || t > gone + 0.3) return;
    const hgt = t < tl ? lerp(110, 0, ei(P(t, t0, tl))) : 0, sq = t > tl ? 1 - 0.14 * Math.exp(-(t - tl) * 10) * Math.cos((t - tl) * 30) : 1;
    const fade = 1 - sm((t - gone) / 0.22), grow = (1 + 0.25 * sm((t - gone) / 0.22)) * (popScale(t, t0) || 0.01);
    const w = 56 * grow, h = 42 / sq * grow, b = PT(V, -w / 2, hgt), tr = PT(V, w / 2, hgt + h * sq);
    ctx.save(); ctx.globalAlpha *= fade;
    const x = b[0], y = tr[1], ww = tr[0] - b[0], hh = b[1] - tr[1];
    ctx.fillStyle = '#3A2F24'; ctx.strokeStyle = C.ink; ctx.lineWidth = Math.max(2, V.s * 0.75); ctx.lineJoin = 'round';
    sketchy(ctx, boxPts(x, y, ww, hh), n * 3 + 5, 0.9, true); ctx.fill(); ctx.stroke();
    ctx.globalAlpha *= 0.55; ctx.beginPath(); ctx.moveTo(x + ww * 0.06, y + hh * 0.08); ctx.lineTo(x + ww * 0.94, y + hh * 0.92); ctx.moveTo(x + ww * 0.94, y + hh * 0.08); ctx.lineTo(x + ww * 0.06, y + hh * 0.92); ctx.stroke(); ctx.globalAlpha /= 0.55;
    if (t >= T.job - 0.05) { const s = popScale(t, T.job - 0.05); ctx.save(); ctx.translate(x + ww / 2, y + hh * 0.62); ctx.scale(s, s);
      ctx.fillStyle = '#FFF4E0'; rr(ctx, -ww * 0.44, -hh * 0.34, ww * 0.88, hh * 0.42, 4); ctx.fill();
      ctx.font = `800 ${11 * V.s}px ${FS}`; ctx.textAlign = 'center'; ctx.fillStyle = C.note; ctx.fillText('SAME JOB', 0, -hh * 0.04); ctx.restore(); }
    ctx.restore();
    dust(ctx, V, [0, 0], t, tl, 56);
  }
  /* "=" between the tags; on "yet" it cracks and the halves fall; then a red "6×" slams down. */
  function equalsSix(ctx, V, t) {
    const gone = T.astra - 0.3, a = 1 - sm((t - gone) / 0.25); if (a <= 0) return;
    ctx.save(); ctx.globalAlpha *= a;
    if (t >= T.price + 0.1) {
      const snap = T.yet + 0.28;
      if (t < snap) { pen(ctx, V, '=', 0, 226, 34, t, T.price + 0.1, 0.3, {color: C.yellow, weight: 0.2});
        if (t > T.yet) { const q = PT(V, 0, 234); ctx.strokeStyle = C.red; ctx.lineWidth = Math.max(2, V.s * 0.9); ctx.beginPath(); ctx.moveTo(q[0] - 2 * V.s, q[1] - 14 * V.s); ctx.lineTo(q[0] + 3 * V.s, q[1] - 4 * V.s); ctx.lineTo(q[0] - 2 * V.s, q[1] + 4 * V.s); ctx.lineTo(q[0] + 2 * V.s, q[1] + 12 * V.s); ctx.stroke(); } }
      else { // four half-bars fall to the floor
        const u = t - snap;
        [[-9, 238, -40], [9, 238, 45], [-9, 226, -60], [9, 226, 70]].forEach(([dx, y0, vx], i) => {
          const y = Math.max(2.5, y0 + 40 * u - 490 * u * u), ground = y <= 2.5, tf = (40 + Math.sqrt(1600 + 1960 * (y0 - 2.5))) / 980;
          const x = dx + vx * Math.min(u, tf), ang = Math.min(u, tf) * (i % 2 ? 7 : -7);
          const q = PT(V, x, y); ctx.save(); ctx.translate(q[0], q[1]); ctx.rotate(ground ? Math.round(ang / Math.PI) * Math.PI : ang); ctx.fillStyle = C.yellow; ctx.strokeStyle = C.bg; ctx.lineWidth = 3;
          rr(ctx, -8 * V.s, -2.2 * V.s, 16 * V.s, 4.4 * V.s, 2 * V.s); ctx.stroke(); ctx.fill(); ctx.restore(); });
      }
    }
    if (t >= T.six) { const u = t - T.six, s = u < 0.1 ? lerp(2.6, 1, u / 0.1) : 1, q = PT(V, 0, 196); txt(ctx, '6×', q[0], q[1], {size: 58 * V.s, color: C.red, scale: s, rot: -0.06, sw: 3 * V.s, reg: s < 1.05});
      sparkles(ctx, V, [0, 214], t, T.six, C.red, 24); pen(ctx, V, 'the cost', 0, 172, 12, t, T.six + 0.25, 0.5, {color: C.ink}); }
    ctx.restore();
  }
  const CROWN = {w: 26, h: 15, off: 0};
  function crownPts(s) { const w = CROWN.w * s, h = CROWN.h * s; return [[-w / 2, 0], [w / 2, 0], [w / 2, -h], [w * 0.25, -h * 0.45], [0, -h * 1.05], [-w * 0.25, -h * 0.45], [-w / 2, -h]]; }
  function drawCrownAt(ctx, x, y, ang, s, sc = 1, centred = false) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(sc, sc); if (centred) ctx.translate(0, CROWN.h * s / 2);
    const pts = crownPts(s); ctx.lineJoin = 'round';
    ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.lineWidth = 3 * s; ctx.strokeStyle = C.bg; ctx.stroke();
    ctx.fillStyle = C.yellow; ctx.fill(); ctx.strokeStyle = '#7A5A10'; ctx.lineWidth = Math.max(1.5, 0.7 * s); ctx.stroke();
    ctx.fillStyle = C.red; for (const p of [[0, -0.55], [-0.3, -0.25], [0.3, -0.25]]) { ctx.beginPath(); ctx.arc(p[0] * CROWN.w * s * 0.6, p[1] * CROWN.h * s, 1.6 * s, 0, 7); ctx.fill(); }
    ctx.restore();
  }
  function crownOnHead(p, V) { const h = headCircle(p), q = PT(V, h.c[0], h.c[1], h.c[2]), top = add(h.c, mul(h.up, 10)), q2 = PT(V, top[0], top[1], top[2]);
    const ux = q2[0] - q[0], uy = q2[1] - q[1], ul = Math.hypot(ux, uy) || 1, k = 16 * V.s * 1.12; // sits on the hair, not in it
    return {x: q[0] + ux / ul * k, y: q[1] + uy / ul * k, ang: Math.atan2(ux, -uy)}; }
  let CROWN_FALL = null;
  function crownLoose(ctx, V, t) {
    const t0 = CROWN.off; if (!t0 || t < t0 || t > T.wipe1 + 0.3) return;
    if (!CROWN_FALL) { const h = headCircle(pose('a', 'A', t0, K.newPose())); CROWN_FALL = simulate({i: 99, x: h.c[0] + 4, y: h.c[1] + 24, vx: 75, vy: 130, t0, spin: -9, w: 26, h: 15, floor: x => Math.abs(x - MARK.a) < 33 ? 10 : 0}); }
    const a = 1 - sm((t - T.wipe1) / 0.25); if (a <= 0.01) return;
    const q0 = pieceAt(CROWN_FALL, t), q = PT(V, q0.x, q0.y); ctx.save(); ctx.globalAlpha *= a; drawCrownAt(ctx, q[0], q[1], q0.ang, V.s, 1, true); ctx.restore();
    if (CROWN_FALL.tLand) dust(ctx, V, [q0.x, CROWN_FALL.floor(q0.x)], t, CROWN_FALL.tLand, 22);
  }
  /* 100% on ARC-AGI-3 over Astra; the asterisk stamps it, it cracks, and its glyphs fall on her (pieces). */
  function hundred(ctx, V, t) {
    const gone = T.wipe1, a = 1 - sm((t - gone) / 0.25); if (t < T.hundred - 0.02 || a <= 0) return;
    ctx.save(); ctx.globalAlpha *= a;
    if (t < T.fall100) {
      const pulse = 1 + 0.12 * Math.exp(-Math.max(0, t - T.h100) * 6) * (t > T.h100 ? Math.sin((t - T.h100) * 14) : 0);
      const q = PT(V, MARK.a, 240); txt(ctx, '100%', q[0], q[1], {size: 46 * V.s, color: C.mint, scale: popScale(t, T.hundred - 0.02) * pulse, sw: 3 * V.s});
      if (t > T.crack100) { ctx.strokeStyle = C.bg; ctx.lineWidth = Math.max(2.5, V.s * 1.2); ctx.lineCap = 'round';
        for (const [x0, x1] of [[-20, -18], [-4, -1], [14, 17]]) { const a0 = PT(V, MARK.a + x0, 276), a1 = PT(V, MARK.a + x1, 244); ctx.beginPath(); ctx.moveTo(a0[0], a0[1]); ctx.lineTo(lerp(a0[0], a1[0], 0.5) + 4, lerp(a0[1], a1[1], 0.5)); ctx.lineTo(a1[0], a1[1]); ctx.stroke(); } }
    }
    sparkles(ctx, V, [MARK.a, 256], t, T.hundred, C.mint, 30);
    pen(ctx, V, 'on ARC-AGI-3', MARK.a, 217, 11.5, t, T.arc, 0.6, {color: C.ink, maxW: 110});
    if (t >= T.custom) { const u = t - T.custom, s = u < 0.12 ? lerp(3, 1, u / 0.12) : 1;
      if (t < T.fall100) { const st = PT(V, MARK.a + 42, 257); txt(ctx, '*', st[0], st[1] + 30 * V.s, {size: 58 * V.s, color: C.red, scale: s, rot: 0.2, sw: 2.8 * V.s, reg: false}); } // a stamp on the 100%, not a label
      pen(ctx, V, '*custom setup', 0, 232, 12, t, T.custom + 0.2, 0.6, {color: C.red, maxW: 92}); }
    ctx.restore();
  }
  function pedestals(ctx, V, t, n) {
    for (const who of ['a', 'f']) {
      const h = pedH(who, t); if (h < 0.5) continue; const cx = MARK[who], wd = 66, tl = PT(V, cx - wd / 2, h), br = PT(V, cx + wd / 2, 0);
      reg(tl[0], tl[1], br[0], br[1], 'pedestal', 'prop');
      ctx.save(); ctx.fillStyle = C.panel; ctx.strokeStyle = C.ink; ctx.lineWidth = Math.max(2, V.s * 0.75); ctx.lineJoin = 'round';
      sketchy(ctx, boxPts(tl[0], tl[1], br[0] - tl[0], br[1] - tl[1]), n * 3 + (who === 'a' ? 3 : 7), 0.7, true); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.rect(tl[0], tl[1], br[0] - tl[0], br[1] - tl[1]); ctx.clip();
      const q = PT(V, cx, h * 0.5 - (who === 'f' ? 4 : 0)); ctx.font = `800 ${(who === 'f' ? 20 : 8) * V.s}px ${FS}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = who === 'f' ? C.gold : C.silver; ctx.fillText(who === 'f' ? '#1' : '#2', q[0], q[1]);
      if (who === 'f' && h > 26) { ctx.font = `700 ${5.4 * V.s}px ${FH}`; ctx.fillStyle = C.muted; ctx.fillText('ARC-AGI-3', q[0], q[1] + 12 * V.s); }
      ctx.restore();
    }
  }
  function eraserSweep(ctx, V, t, t0) {
    const u = P(t, t0, t0 + 0.38); if (u <= 0 || u >= 1) return;
    const x = lerp(-140, W + 140, eo(u)), y = 520 + Math.sin(u * 30) * 50;
    ctx.save(); ctx.translate(x, y); ctx.rotate(-0.35 + Math.sin(u * 30) * 0.15);
    ctx.fillStyle = '#F2D7DF'; ctx.strokeStyle = C.bg; ctx.lineWidth = 6; rr(ctx, -70, -34, 140, 68, 12); ctx.stroke(); ctx.fill();
    ctx.fillStyle = '#4C6FA8'; rr(ctx, -70, -34, 140, 30, 10); ctx.fill(); ctx.strokeStyle = C.ink; ctx.lineWidth = 2.5; rr(ctx, -70, -34, 140, 68, 12); ctx.stroke();
    ctx.restore();
  }
  /* Bar charts. Astra's 70 bar loses its top (the chunk falls on her); her 62 bar deflates. */
  function chart(ctx, V, t, cx, title, tTitle, tDur, fv, tf, av, ta, gone, n, gag) {
    if (t < tTitle) return; const a = 1 - sm((t - gone) / 0.3); if (a <= 0) return;
    ctx.save(); ctx.globalAlpha *= a;
    pen(ctx, V, title, cx, 302, 14, t, tTitle, tDur, {color: C.ink, maxW: 128});
    const base = 198, bl = PT(V, cx - 50, base), br = PT(V, cx + 50, base);
    ctx.strokeStyle = C.muted; ctx.lineWidth = Math.max(2, V.s * 0.6); ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(bl[0], bl[1]); ctx.lineTo(br[0], br[1]); ctx.stroke();
    const bar = (x, v, t0, col, txtCol, who) => { if (t < t0) return; const u = eback(P(t, t0, t0 + 0.42)); let h = v * 0.98 * u, wob = 0, sag = 0, cut = 0;
      if (who === 'a' && gag === 'snap') { const ts = ta + 0.42; if (t > ts && t < ta + 0.62) wob = Math.sin((t - ts) * 40) * 1.5; if (t > ta + 0.62) cut = 14; }
      if (who === 'a' && gag === 'deflate') { const td = ta + 0.32; if (t > td) sag = eo(P(t, td, td + 0.55)); }
      h = h * (1 - 0.3 * sag) - cut;
      const p0 = PT(V, x - 16, base), p1 = PT(V, x + 16, base + h);
      ctx.save(); ctx.translate(wob * V.s, 0); ctx.fillStyle = col; ctx.strokeStyle = C.bg; ctx.lineWidth = Math.max(2, V.s * 0.8);
      if (sag > 0) { ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p0[0], p1[1] + 6 * sag * V.s); ctx.quadraticCurveTo((p0[0] + p1[0]) / 2, p1[1] + (18 * sag + Math.sin(t * 20) * 2 * sag) * V.s, p1[0], p1[1] + 6 * sag * V.s); ctx.lineTo(p1[0], p0[1]); ctx.closePath(); ctx.fill(); ctx.stroke(); }
      else { sketchy(ctx, boxPts(p0[0], p1[1], p1[0] - p0[0], p0[1] - p1[1], 2), n * 7 + x | 0, 0.5, true); ctx.fill(); ctx.stroke(); }
      if (cut) { ctx.strokeStyle = C.bg; ctx.lineWidth = Math.max(2, V.s); ctx.beginPath(); for (let k = 0; k <= 6; k++) { const xx = p0[0] + (p1[0] - p0[0]) * k / 6, yy = p1[1] + (k % 2 ? 3 : 0) * V.s; k ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy); } ctx.stroke(); }
      else if (who === 'a' && gag === 'snap' && t > ta + 0.42) { ctx.strokeStyle = C.bg; ctx.lineWidth = Math.max(2, V.s); ctx.beginPath(); const y = PT(V, x, base + v * 0.98 - 14)[1]; ctx.moveTo(p0[0], y); for (let k = 1; k <= 6; k++) ctx.lineTo(p0[0] + (p1[0] - p0[0]) * k / 6, y + (k % 2 ? 3 : -2) * V.s); ctx.stroke(); }
      ctx.restore();
      const q = PT(V, x, base + h + 4); txt(ctx, String(Math.round(v * clamp(u, 0, 1))), q[0], q[1], {size: 18 * V.s, color: txtCol, sw: 2.2 * V.s}); };
    bar(cx - 21, av, ta, '#DCE3EC', C.astra, 'a'); bar(cx + 21, fv, tf, C.fable, C.fable, 'f');
    if (gag === 'deflate' && t > ta + 0.35) { const q = PT(V, cx - 21, base + av * 0.6); txt(ctx, 'pfff…', q[0] - 30 * V.s, q[1], {size: 8 * V.s, font: FH, color: C.muted, alpha: win(t, ta + 0.35, ta + 1.3), stroke: false, reg: false}); }
    ctx.restore();
  }
  function terminalWin(ctx, V, x, y, t, s0, n, k = 1) {
    const w = 100 * k, h = 62 * k, tl = PT(V, x - w / 2, y + h / 2), br = PT(V, x + w / 2, y - h / 2), s = s0;
    ctx.save(); const mx = (tl[0] + br[0]) / 2, my = (tl[1] + br[1]) / 2; ctx.translate(mx, my); ctx.scale(s, s); ctx.translate(-mx, -my);
    if (k > 0.9) reg(tl[0], tl[1], br[0], br[1], 'terminal', 'prop'); ctx.fillStyle = C.term; ctx.strokeStyle = C.ink; ctx.lineWidth = Math.max(2, V.s * 0.7); sketchy(ctx, boxPts(tl[0], tl[1], br[0] - tl[0], br[1] - tl[1]), n * 5 + 21, 0.7, true); ctx.fill(); ctx.stroke();
    const bh = 9 * V.s * k; ctx.fillStyle = '#2A2F38'; ctx.fillRect(tl[0] + 2, tl[1] + 2, br[0] - tl[0] - 4, bh);
    [C.red, C.yellow, C.green].forEach((c, i) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(tl[0] + (7 + i * 6) * V.s * k, tl[1] + bh / 2 + 2, 1.9 * V.s * k, 0, 7); ctx.fill(); });
    ctx.font = `600 ${15 * V.s * k}px ${FM}`; ctx.fillStyle = C.mint; ctx.textAlign = 'left'; ctx.fillText('>_', tl[0] + 7 * V.s * k, tl[1] + bh + 20 * V.s * k);
    if (Math.floor(t * 3) % 2 === 0) ctx.fillRect(tl[0] + 31 * V.s * k, tl[1] + bh + 8 * V.s * k, 8 * V.s * k, 14 * V.s * k);
    ctx.font = `600 ${8 * V.s * k}px ${FM}`; ctx.fillStyle = '#8B97A6'; ctx.fillText('tests passed', tl[0] + 7 * V.s * k, tl[1] + bh + 38 * V.s * k);
    ctx.restore();
  }
  function codingRound(ctx, V, t, n) {
    const t0 = T.agentic - 0.05; if (t < t0) return;
    const titleA = 1 - sm((t - (T.terminal - 0.5)) / 0.2);
    if (titleA > 0) { ctx.save(); ctx.globalAlpha *= titleA; pen(ctx, V, 'AGENTIC CODING', 0, 296, 15, t, t0, 0.55, {color: C.ink, maxW: 200}); ctx.restore(); }
    const a49 = 1 - sm((t - (T.terminal - 0.3)) / 0.25);
    if (t >= T.n49 && a49 > 0) { ctx.save(); ctx.globalAlpha *= a49; const s = popScale(t, T.n49);
      const qa = PT(V, STAND49.a, 222), qf = PT(V, STAND49.f, 222);
      txt(ctx, '49%', qa[0], qa[1], {size: 30 * V.s, color: C.astra, scale: s, sw: 2.4 * V.s}); txt(ctx, '49%', qf[0], qf[1], {size: 30 * V.s, color: C.fable, scale: s, sw: 2.4 * V.s});
      if (t > T.each - 0.05) pen(ctx, V, 'dead heat!', 0, 262, 13, t, T.each - 0.05, 0.5, {color: C.yellow});
      ctx.restore(); }
    // Terminal work: the window pops up between them, then flies into Astra's hands (heldTerminal)
    if (t >= T.terminal + 0.05 && t < T.aTakes) terminalWin(ctx, V, 0, 236, t, popScale(t, T.terminal + 0.05), n);
  }
  function heldTerminal(ctx, V, t, p, n) { // drawn as an extra between Astra's hands
    const lw = L3(K.get(p, K.I.lWrist), K.get(p, K.I.lFinger), 0.4), rw = L3(K.get(p, K.I.rWrist), K.get(p, K.I.rFinger), 0.4), c = L3(lw, rw, 0.5);
    const u = eo(P(t, T.aTakes, T.aTakes + 0.15)), k = lerp(1, 0.5, u);
    terminalWin(ctx, V, lerp(0, c[0], u), lerp(236, c[1] + 4, u), t, 1, n, k);
    if (t > T.aTakes + 0.15 && t < T.aTakes + 0.75) sparkles(ctx, V, [c[0], c[1] + 30], t, T.aTakes + 0.15, C.mint, 16);
  }

  // ------------------------------------------------------------------ scene B props
  const DESKW = 92, DESKH = 74, LID = {w: 30, h: 19, y: 77};
  function chairBack(ctx, V, cx, n) {
    const tl = PT(V, cx - 20, 98), br = PT(V, cx + 20, 46);
    ctx.save(); ctx.fillStyle = '#3A3F48'; ctx.strokeStyle = '#7A8290'; ctx.lineWidth = Math.max(2, V.s * 0.7);
    sketchy(ctx, boxPts(tl[0], tl[1], br[0] - tl[0], br[1] - tl[1]), n * 3 + cx | 0, 0.6, true); ctx.fill(); ctx.stroke(); ctx.restore();
  }
  function deskFront(ctx, V, cx, n) {
    const tl = PT(V, cx - DESKW / 2, DESKH), br = PT(V, cx + DESKW / 2, 0), top = PT(V, cx - DESKW / 2 - 4, DESKH + 3);
    ctx.save(); ctx.lineJoin = 'round'; ctx.fillStyle = C.desk; ctx.strokeStyle = C.ink; ctx.lineWidth = Math.max(2, V.s * 0.75);
    sketchy(ctx, boxPts(tl[0], tl[1], br[0] - tl[0], br[1] - tl[1]), n * 3 + 31 + cx | 0, 0.7, true); ctx.fill(); ctx.stroke();
    const tw = (DESKW + 8) * V.s, th = 4 * V.s; ctx.fillStyle = '#7A5538'; sketchy(ctx, boxPts(top[0], top[1], tw, th, 2), n * 3 + 37 + cx | 0, 0.5, true); ctx.fill(); ctx.stroke();
    ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.moveTo(tl[0] + 8 * V.s, tl[1] + 20 * V.s); ctx.lineTo(br[0] - 8 * V.s, tl[1] + 20 * V.s); ctx.stroke(); ctx.globalAlpha = 1;
    ctx.restore();
  }
  function laptop(ctx, V, cx, who, n, t) {
    const tl = PT(V, cx - LID.w / 2, LID.y + LID.h), br = PT(V, cx + LID.w / 2, LID.y);
    ctx.save(); ctx.lineJoin = 'round'; ctx.fillStyle = '#3B414C'; ctx.strokeStyle = C.ink; ctx.lineWidth = Math.max(2, V.s * 0.7);
    rr(ctx, tl[0], tl[1], br[0] - tl[0], br[1] - tl[1], 3 * V.s); ctx.fill(); ctx.stroke();
    const base = PT(V, cx - LID.w / 2 - 5, LID.y); ctx.fillStyle = '#2E333C'; rr(ctx, base[0], base[1] - 1.2 * V.s, (LID.w + 10) * V.s, 2.6 * V.s, 1.2 * V.s); ctx.fill(); ctx.stroke();
    const c = PT(V, cx, LID.y + LID.h * 0.52), b = who === 'a' ? BRAND.gpt : BRAND.claude;
    ctx.fillStyle = b.color; ctx.beginPath(); ctx.arc(c[0], c[1], 7.4 * V.s, 0, 7); ctx.fill();
    ctx.font = `800 ${(who === 'a' ? 5.2 : 3.9) * V.s}px ${FS}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = b.textColor; ctx.fillText(who === 'a' ? 'GPT' : 'CLAUDE', c[0], c[1] + 0.2 * V.s);
    if (who === 'f' && t > T.fTypes - 0.2 && t < T.explodes) { // speed lines and smoke from the overheating laptop
      ctx.strokeStyle = C.yellow; ctx.lineWidth = Math.max(2, V.s * 0.6); ctx.globalAlpha = 0.85;
      for (let i = 0; i < 3; i++) { const ph = (t * 3 + i / 3) % 1, y = tl[1] + (br[1] - tl[1]) * (0.25 + i * 0.25); ctx.beginPath(); ctx.moveTo(tl[0] - (6 + ph * 14) * V.s, y); ctx.lineTo(tl[0] - (14 + ph * 14) * V.s, y); ctx.moveTo(br[0] + (6 + ph * 14) * V.s, y); ctx.lineTo(br[0] + (14 + ph * 14) * V.s, y); ctx.stroke(); }
      ctx.globalAlpha = 1; const heat = clamp((t - T.fTypes) / 2.5);
      for (let i = 0; i < 6; i++) { const ph = (t * 0.9 + i / 6) % 1, sx = cx + LID.w / 2 - 4 + Math.sin(i * 2.3 + t * 2) * 5, sy = LID.y + LID.h + ph * 60; const q = PT(V, sx, sy);
        ctx.fillStyle = `rgba(150,156,170,${0.35 * heat * (1 - ph)})`; ctx.beginPath(); ctx.arc(q[0], q[1], (3 + ph * 9) * V.s, 0, 7); ctx.fill(); }
    }
    ctx.restore();
  }
  function typingBlur(ctx, V, t) { // a blur of extra fingers over Fable's keyboard
    if (t < T.fTypes - 0.1 || t > T.explodes - 0.05) return;
    ctx.save(); ctx.fillStyle = C.ink;
    for (let k = 0; k < 6; k++) { const sd = k % 2 ? 1 : -1, ph = t * 31 + k * 1.7, x = DESK.f + sd * (9 + Math.sin(ph) * 6), y = LID.y + LID.h + 1.5 + Math.abs(Math.sin(ph * 1.3)) * 4; const q = PT(V, x, y);
      ctx.globalAlpha = 0.18 + 0.1 * (k % 3); ctx.beginPath(); ctx.arc(q[0], q[1], 2.9 * V.s, 0, 7); ctx.fill(); }
    ctx.restore();
  }
  function buildSheets() {
    sheets = []; const t0 = T.fTypes + 0.1, t1 = T.explodes - 0.1, cx = DESK.f, heights = new Map(), g = 900;
    let i = 0;
    for (let t = t0; t < t1; t += 0.11, i++) {
      const side = i % 2 ? 1 : -1, vy = 70 + rnd(i, 2) * 90, x0 = cx + side * (LID.w / 2 + 1), y0 = LID.y + 8;
      const xl = cx + side * (30 + rnd(i, 1) * 26), bin = Math.round(xl / 7);
      const hgt = heights.get(bin) || 0; heights.set(bin, hgt + 1.3); heights.set(bin - 1, Math.max(heights.get(bin - 1) || 0, hgt * 0.75)); heights.set(bin + 1, Math.max(heights.get(bin + 1) || 0, hgt * 0.75));
      const yl = Math.min(30, hgt), tf = (vy + Math.sqrt(vy * vy + 2 * g * (y0 - yl))) / g;
      sheets.push({t0: t, x0, y0, vx: (xl - x0) / tf, vy, tf, xl, yl, rot0: rnd(i, 4) * 6, spin: (rnd(i, 5) - 0.5) * 14, rest: (rnd(i, 6) - 0.5) * 0.5, g});
    }
  }
  function drawSheets(ctx, V, t) {
    for (const s of sheets) {
      if (t < s.t0) break;
      const u = t - s.t0, flying = u < s.tf;
      const x = flying ? s.x0 + s.vx * u : s.xl, y = flying ? s.y0 + s.vy * u - 0.5 * s.g * u * u : s.yl, ang = flying ? s.rot0 + s.spin * u : s.rest;
      const q = PT(V, x, y + (flying ? 0 : 1.2)), w = 13 * V.s, h = (flying ? 9 : 2.6) * V.s;
      ctx.save(); ctx.translate(q[0], q[1]); ctx.rotate(ang); ctx.fillStyle = C.paper; ctx.strokeStyle = C.bg; ctx.lineWidth = Math.max(1.2, V.s * 0.45);
      ctx.fillRect(-w / 2, -h / 2, w, h); ctx.strokeRect(-w / 2, -h / 2, w, h);
      if (flying) { ctx.strokeStyle = C.paperLine; ctx.beginPath(); for (let k = 0; k < 3; k++) { ctx.moveTo(-w * 0.35, -h * 0.25 + k * h * 0.25); ctx.lineTo(w * 0.35, -h * 0.25 + k * h * 0.25); } ctx.stroke(); }
      ctx.restore();
    }
  }
  function gauge(ctx, V, x, y, val, t, t0, t1, col, label) {
    const a = win(t, t0, t1, 0.2, 0.25); if (a <= 0) return; const q = PT(V, x, y), R = 22 * V.s, s = popScale(t, t0);
    if (a > 0.3) reg(q[0] - R, q[1] - R, q[0] + R, q[1] + 12 * V.s, 'gauge ' + label, 'prop');
    ctx.save(); ctx.globalAlpha *= a; ctx.translate(q[0], q[1]); ctx.scale(s, s); ctx.lineCap = 'round';
    ctx.fillStyle = C.panel; ctx.strokeStyle = C.ink; ctx.lineWidth = Math.max(2, V.s * 0.7); ctx.beginPath(); ctx.arc(0, 0, R, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    [[C.green, Math.PI, Math.PI * 1.45], [C.yellow, Math.PI * 1.45, Math.PI * 1.72], [C.red, Math.PI * 1.72, Math.PI * 2]].forEach(([c, a0, a1]) => { ctx.strokeStyle = c; ctx.lineWidth = 3.2 * V.s; ctx.beginPath(); ctx.arc(0, 0, R * 0.78, a0, a1); ctx.stroke(); });
    const ang = Math.PI + val * Math.PI; ctx.strokeStyle = C.ink; ctx.lineWidth = Math.max(2, V.s * 0.9); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(ang) * R * 0.86, Math.sin(ang) * R * 0.86); ctx.stroke();
    ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(0, 0, 2.2 * V.s, 0, 7); ctx.fill();
    ctx.font = `800 ${8 * V.s}px ${FH}`; ctx.textAlign = 'center'; ctx.fillStyle = col; ctx.fillText(label, 0, 10 * V.s);
    ctx.restore();
  }
  function stopwatch(ctx, V, x, y, text, col, t, t0, t1, done) {
    const a = win(t, t0, t1, 0.15, 0.25); if (a <= 0) return; const q = PT(V, x, y), R = 9 * V.s, s = popScale(t, t0);
    ctx.save(); ctx.globalAlpha *= a; ctx.translate(q[0], q[1]); ctx.scale(s, s);
    ctx.fillStyle = C.panel; ctx.strokeStyle = C.ink; ctx.lineWidth = Math.max(2, V.s * 0.7); ctx.beginPath(); ctx.arc(-R * 2.2, 0, R, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillRect(-R * 2.2 - 2 * V.s, -R - 4 * V.s, 4 * V.s, 4 * V.s); ctx.strokeRect(-R * 2.2 - 2 * V.s, -R - 4 * V.s, 4 * V.s, 4 * V.s);
    const ang = done ? -Math.PI / 2 + 0.9 : -Math.PI / 2 + t * 9; ctx.beginPath(); ctx.moveTo(-R * 2.2, 0); ctx.lineTo(-R * 2.2 + Math.cos(ang) * R * 0.75, Math.sin(ang) * R * 0.75); ctx.stroke();
    ctx.font = `800 ${14 * V.s}px ${FS}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineWidth = 2.2 * V.s; ctx.strokeStyle = C.bg; ctx.strokeText(text, -R * 0.9, 0); ctx.fillStyle = col; ctx.fillText(text, -R * 0.9, 0);
    ctx.restore();
  }
  /* Overthinking: a cloud of steps over Fable that darkens into a rain cloud raining "?" on his head. */
  function rainCloud(ctx, V, t, pf) {
    const t0 = T.because2, t1 = T.explodes - 0.02, a = win(t, t0, t1, 0.15, 0.15); if (a <= 0) return;
    const dark = sm(P(t, T.overthink - 0.1, T.overthink + 0.4)), cx = DESK.f, cy = 200, R = 24, s = popScale(t, t0) * (1 + 0.5 * sm((t - t1) / 0.15));
    const c = PT(V, cx, cy); reg(c[0] - R * V.s * 1.6, c[1] - R * V.s * 1.15, c[0] + R * V.s * 1.6, c[1] + R * V.s * 1.15, 'cloud', 'prop');
    const head = headCircle(pf), top = head.c[1] + head.r + 4;
    if (dark > 0.5) for (let i = 0; i < 9; i++) { // question marks rain onto his head, each vanishing as it lands
      const ph = ((t - T.overthink) * 1.6 + i / 9) % 1; if (ph < 0) continue; const x = head.c[0] + (rnd(i, 3) - 0.5) * 30, y = lerp(cy - 16, top, ph); if (y < top + 1) continue;
      const q = PT(V, x, y); txt(ctx, '?', q[0], q[1], {size: 9 * V.s, color: C.sky, alpha: a * (1 - ph * 0.3), stroke: false, reg: false}); }
    ctx.save(); ctx.globalAlpha *= a; ctx.lineWidth = Math.max(2, V.s * 0.7); ctx.strokeStyle = C.ink;
    ctx.fillStyle = dark > 0.01 ? `rgb(${Math.round(lerp(31, 70, dark))},${Math.round(lerp(35, 74, dark))},${Math.round(lerp(42, 86, dark))})` : C.panel;
    for (let i = 0; i < 2; i++) { const p = L3([head.c[0], top, 0], [cx, cy - R * 0.8, 0], 0.35 + i * 0.3), q = PT(V, p[0], p[1]); ctx.beginPath(); ctx.arc(q[0], q[1], (2.2 + i * 1.6) * V.s * s, 0, 7); ctx.fill(); ctx.stroke(); }
    ctx.translate(c[0], c[1]); ctx.scale(s, s); ctx.beginPath(); const lobes = 9; for (let i = 0; i < lobes; i++) { const an = i / lobes * Math.PI * 2, r = R * V.s * (1 + 0.1 * Math.sin(i * 2.3)); const x = Math.cos(an) * r * 1.25, y = Math.sin(an) * r * 0.82; ctx.moveTo(x + r * 0.42, y); ctx.arc(x, y, r * 0.42, 0, 7); }
    ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.ellipse(0, 0, R * V.s * 1.25, R * V.s * 0.82, 0, 0, 7); ctx.fill(); ctx.restore();
    const steps = ['STEP 1?', 'STEP 2?', 'STEP 3?!', 'STEP 47?!'];
    steps.forEach((st, i) => { const s0 = T.because2 + 0.15 + i * 0.42, s1 = i < 3 ? s0 + 0.42 : T.explodes; if (t >= s0 && t < s1) { const q = PT(V, cx, cy - 4); txt(ctx, st, q[0], q[1], {size: 11 * V.s, color: i === 3 ? C.red : (dark > 0.5 ? C.ink : C.note), scale: popScale(t, s0), stroke: false}); } });
  }
  /* The bill: paper pours out of the laptop and piles up until Fable is buried to the neck. */
  function billPile(ctx, V, t) {
    if (t < T.explodes - 0.04) return; const g = eo(P(t, T.explodes - 0.04, T.explodes + 1.0)), cx = DESK.f, Hmax = 104, half = 60;
    if (t < T.explodes + 1.2) { const q0 = PT(V, cx + LID.w / 2, LID.y + 8), q1 = PT(V, cx + 34, Hmax * g); ctx.save(); ctx.strokeStyle = C.paper; ctx.globalAlpha = 1 - sm((t - T.explodes - 0.9) / 0.3); ctx.lineWidth = 12 * V.s; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(q0[0], q0[1]); ctx.quadraticCurveTo(q0[0] + 30 * V.s, q0[1] - 40 * V.s, q1[0], q1[1]); ctx.stroke(); ctx.restore(); }
    const pts = []; for (let k = 0; k <= 24; k++) { const u = k / 24, x = cx - half + 2 * half * u, hh = Hmax * g * Math.pow(Math.sin(Math.PI * clamp(u * 1.08 - 0.04)), 0.6) + Math.sin(k * 2.7 + t * 2) * 1.2 * g; pts.push(PT(V, x, Math.max(0, hh))); }
    ctx.save(); ctx.lineJoin = 'round'; ctx.fillStyle = C.paper; ctx.strokeStyle = C.bg; ctx.lineWidth = Math.max(2.5, V.s);
    ctx.beginPath(); const b0 = PT(V, cx - half, 0), b1 = PT(V, cx + half, 0); ctx.moveTo(b0[0], b0[1]); pts.forEach(q => ctx.lineTo(q[0], q[1])); ctx.lineTo(b1[0], b1[1]); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.save(); ctx.clip(); ctx.strokeStyle = C.paperLine; ctx.lineWidth = Math.max(1, V.s * 0.5);
    for (let k = 0; k < 18; k++) { const x = cx - half + 6 + rnd(k, 1) * (2 * half - 12), y = 4 + rnd(k, 2) * Hmax * g * 0.85, q = PT(V, x, y); ctx.beginPath(); ctx.moveTo(q[0] - 6 * V.s, q[1]); ctx.quadraticCurveTo(q[0], q[1] - 3 * V.s, q[0] + 6 * V.s, q[1]); ctx.stroke(); }
    ctx.restore(); ctx.restore();
    if (t >= T.d26 - 0.03) { const u = t - (T.d26 - 0.03), s = u < 0.12 ? lerp(2.4, 1, u / 0.12) : 1, q = PT(V, cx, 54); txt(ctx, '$26', q[0], q[1], {size: 30 * V.s, color: C.red, scale: s, rot: -0.12, sw: 2.4 * V.s, reg: s < 1.05}); }
  }
  /* "Astra? Four bucks.": a tiny receipt flutters into her palm and she blows it away. */
  function tinyReceipt(ctx, V, t, pa) {
    const t0 = T.aQ + 0.05, tLand = T.d4 - 0.45, tBlow = T.d4 - 0.22; if (t < t0 || t > T.d4 + 1.2) return;
    const lw = L3(K.get(pa, K.I.lWrist), K.get(pa, K.I.lFinger), 0.45), palm = [lw[0], lw[1] + 3, lw[2] + 2];
    let x, y, ang;
    if (t < tLand) { const u = P(t, t0, tLand); x = lerp(DESK.a + 6, palm[0], u) + Math.sin(u * 9) * 8 * (1 - u); y = lerp(LID.y + LID.h + 30, palm[1], eo(u)); ang = Math.sin(u * 10) * 0.6 * (1 - u); }
    else if (t < tBlow + 0.08) { x = palm[0]; y = palm[1]; ang = 0.1; }
    else { const u = t - tBlow - 0.08; x = palm[0] - 90 * u - 40 * u * u; y = palm[1] + 60 * u + Math.sin(u * 14) * 4; ang = 0.1 - u * 6; }
    const q = PT(V, x, y, palm[2]); ctx.save(); ctx.translate(q[0], q[1]); ctx.rotate(ang); ctx.fillStyle = C.paper; ctx.strokeStyle = C.bg; ctx.lineWidth = Math.max(1.5, V.s * 0.5);
    ctx.fillRect(-4.5 * V.s, -7 * V.s, 9 * V.s, 14 * V.s); ctx.strokeRect(-4.5 * V.s, -7 * V.s, 9 * V.s, 14 * V.s); ctx.font = `800 ${4.6 * V.s}px ${FS}`; ctx.textAlign = 'center'; ctx.fillStyle = '#1E8F68'; ctx.fillText('$4', 0, 2 * V.s); ctx.restore();
    if (t > tBlow && t < tBlow + 0.5) { ctx.save(); ctx.strokeStyle = C.sky; ctx.globalAlpha = 1 - (t - tBlow) / 0.5; ctx.lineWidth = Math.max(1.5, V.s * 0.6); for (let k = 0; k < 3; k++) { const a0 = PT(V, palm[0] + 4 - (t - tBlow) * 60, palm[1] + 10 + k * 3); ctx.beginPath(); ctx.moveTo(a0[0], a0[1]); ctx.lineTo(a0[0] - 14 * V.s, a0[1] - 2 * V.s); ctx.stroke(); } ctx.restore(); }
  }

  // ------------------------------------------------------------------ scene C props
  function trophyHeld(ctx, V, t, p) { // the big trophy over Fable's head, his hands on its base
    const lw = L3(K.get(p, K.I.lWrist), K.get(p, K.I.lFinger), 0.4), rw = L3(K.get(p, K.I.rWrist), K.get(p, K.I.rFinger), 0.4), c = L3(lw, rw, 0.5), q = PT(V, c[0], c[1] + 14, c[2]);
    const s = (popScale(t, T.vF - 0.05) || 0) * V.s * 1.5, fade = 1 - sm(P(t, T.same2 - 0.35, T.same2 - 0.15));
    if (fade <= 0 || s <= 0) return; ctx.save(); ctx.globalAlpha *= fade; ctx.translate(q[0], q[1]); ctx.scale(s, s); ctx.lineJoin = 'round';
    const cup = () => { ctx.beginPath(); ctx.moveTo(-11, -18); ctx.lineTo(11, -18); ctx.quadraticCurveTo(11, 0, 0, 2); ctx.quadraticCurveTo(-11, 0, -11, -18); ctx.closePath(); };
    ctx.lineWidth = 4; ctx.strokeStyle = C.bg; cup(); ctx.stroke(); ctx.fillStyle = C.gold; ctx.lineWidth = 1.6; ctx.strokeStyle = '#7A5A10'; cup(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(-12, -11, 5, Math.PI * 0.5, Math.PI * 1.5); ctx.moveTo(12, -16); ctx.arc(12, -11, 5, -Math.PI * 0.5, Math.PI * 0.5); ctx.stroke();
    ctx.fillRect(-2.5, 2, 5, 6); ctx.fillRect(-8, 8, 16, 4); ctx.strokeRect(-8, 8, 16, 4); ctx.fillStyle = C.fable; ctx.beginPath(); ctx.arc(0, -10, 3, 0, 7); ctx.fill();
    ctx.restore(); sparkles(ctx, V, [c[0], c[1] + 34], t, T.vF, C.yellow, 16);
  }
  function piggyHeld(ctx, V, t, p) { // a pink piggy bank in Astra's hands
    const lw = L3(K.get(p, K.I.lWrist), K.get(p, K.I.lFinger), 0.45), rw = L3(K.get(p, K.I.rWrist), K.get(p, K.I.rFinger), 0.45), c = L3(lw, rw, 0.5), q = PT(V, c[0], c[1] + 4, c[2]);
    const s = (popScale(t, T.vA - 0.05) || 0) * V.s, fade = 1 - sm(P(t, T.same2 - 0.35, T.same2 - 0.15)); if (fade <= 0 || s <= 0) return;
    ctx.save(); ctx.globalAlpha *= fade; ctx.translate(q[0], q[1]); ctx.scale(s, s); ctx.lineJoin = 'round';
    ctx.fillStyle = C.pink; ctx.strokeStyle = C.bg; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(0, 0, 13, 9.5, 0, 0, 7); ctx.stroke(); ctx.fill(); ctx.strokeStyle = '#B0466E'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = C.pink; ctx.beginPath(); ctx.ellipse(12, 1, 3.5, 3, 0, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#B0466E'; ctx.beginPath(); ctx.arc(11.5, 0.5, 0.8, 0, 7); ctx.arc(13, 1.6, 0.8, 0, 7); ctx.fill();
    ctx.fillStyle = C.pink; ctx.beginPath(); ctx.moveTo(4, -8); ctx.lineTo(7, -13); ctx.lineTo(9, -7); ctx.closePath(); ctx.fill(); ctx.stroke();
    for (const lx of [-7, 6]) { ctx.fillRect(lx - 1.6, 8, 3.2, 4); ctx.strokeRect(lx - 1.6, 8, 3.2, 4); }
    ctx.fillStyle = C.bg; ctx.fillRect(-3, -9.4, 6, 1.4); ctx.fillStyle = '#1E1E24'; ctx.beginPath(); ctx.arc(7.5, -2.5, 0.9, 0, 7); ctx.fill();
    ctx.restore();
    if (t > T.vA + 0.5 && t < T.vA + 1.2) for (let k = 0; k < 3; k++) { const u = ((t - T.vA - 0.5) * 2 + k / 3) % 1, x = c[0] + (k - 1) * 6, y = c[1] - 8 - u * 30, qq = PT(V, x, y, c[2]); ctx.save(); ctx.globalAlpha = 1 - u; ctx.fillStyle = C.gold; ctx.strokeStyle = C.bg; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(qq[0], qq[1], 2.4 * V.s, 1.4 * V.s, 0, 0, 7); ctx.fill(); ctx.stroke(); ctx.restore(); }
  }
  function strip(ctx, V, pts, wid, seed, marks = true) {
    if (pts.length < 2) return; const sp = pts.map(p => { const q = PT(V, p[0], p[1]); return [q[0], q[1]]; });
    ctx.save(); ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
    ctx.strokeStyle = C.bg; ctx.lineWidth = (wid + 2.6) * V.s; ctx.beginPath(); sp.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.stroke();
    ctx.strokeStyle = C.ink; ctx.lineWidth = (wid + 1.0) * V.s; ctx.stroke(); ctx.strokeStyle = C.paper; ctx.lineWidth = wid * V.s; ctx.stroke();
    if (marks) { ctx.strokeStyle = C.paperLine; ctx.lineWidth = Math.max(1, V.s * 0.5); let acc = 0;
      for (let i = 1; i < sp.length; i++) { const a = sp[i - 1], b = sp[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / (d || 1), ny = (b[0] - a[0]) / (d || 1);
        for (let k = (6 * V.s - acc % (6 * V.s)); k < d; k += 6 * V.s) { const x = a[0] + (b[0] - a[0]) * k / d, y = a[1] + (b[1] - a[1]) * k / d, l = wid * V.s * (0.18 + 0.22 * rnd(seed, (acc + k) | 0));
          ctx.beginPath(); ctx.moveTo(x - nx * l, y - ny * l); ctx.lineTo(x + nx * l * 0.6, y + ny * l * 0.6); ctx.stroke(); }
        acc += d; } }
    ctx.restore();
  }
  function receipts(ctx, V, t) { // very different receipts: Fable's runs to the floor and piles up, Astra's is a stub
    if (t < T.very - 0.05) return;
    const g = (t - (T.very - 0.05)) * 380, xf = MARK.f + 24, yf = 207;
    const pts = [[xf, yf]]; const segs = [[xf + 4, 160], [xf + 8, 100], [xf + 10, 40], [xf + 12, 9], [xf + 34, 8], [xf + 60, 9], [xf + 40, 14], [xf + 66, 17], [xf + 44, 22]];
    let acc = 0; for (const s of segs) { const pr = pts[pts.length - 1], d = Math.hypot(s[0] - pr[0], s[1] - pr[1]); if (acc + d >= g) { const u = (g - acc) / d; pts.push([lerp(pr[0], s[0], u), lerp(pr[1], s[1], u)]); break; } acc += d; pts.push(s); }
    strip(ctx, V, pts, 14, 13);
    if (g > 120) { const q = PT(V, xf + 6, 140); txt(ctx, '$26', q[0], q[1], {size: 14 * V.s, color: C.red, rot: -Math.PI / 2 + 0.05, stroke: false, reg: false}); }
    const ga = Math.min(22, g * 0.4), xa = MARK.a - 24; strip(ctx, V, [[xa, 207], [xa - 1, 207 - ga]], 14, 17);
    if (ga > 16) { const q = PT(V, xa - 0.5, 190); txt(ctx, '$4', q[0], q[1], {size: 10 * V.s, color: '#1E8F68', stroke: false, reg: false}); }
  }

  // ------------------------------------------------------------------ characters
  // depth (projected, px) for a prop held in front of the chest: in front of the torso, behind the arms
  function heldZ(p, V) { const g = n => K.get(p, K.I[n]); const zt = (g('chest')[2] + (g('lHip')[2] + g('rHip')[2]) / 2) / 2;
    const za = Math.min((g('lElbow')[2] + g('lWrist')[2]) / 2, (g('rElbow')[2] + g('rWrist')[2]) / 2);
    return (za > zt ? (zt + za) / 2 : za - 1) * V.s; }
  function handShapeAt(who, sc, t) { const o = {};
    for (const L of PROC) if (L.who === who && L.sc === sc && (L.kind === 'pointUp' || L.kind === 'pointAt') && t > L.t0 + L.fi * 0.6 && t < L.t1 + L.fo * 0.4) o[L.side] = 'point';
    return o; }
  function drawCharacter(ctx, V, t, who, sc, n, build) {
    const p = pose(who, sc, t, tmp[who]);
    if (sc === 'A' && t < T.draw0) return {o: {}, p};
    const dyn = sc === 'A' && t < T.drawEnd + 0.05 ? null : K.dynamics(RAW[sc][who], t);
    if (dyn) {
      if (sc === 'A') { const al = t - T.alive; if (al > 0 && al < 0.8) dyn.squash *= 1 - 0.16 * Math.exp(-al * 5.5) * Math.cos(al * 24); }
      for (const tb of BONKS[who]) { const v = t - tb; if (v > 0 && v < 0.4) dyn.squash *= 1 - 0.06 * Math.exp(-v * 10) * Math.cos(v * 30); }
    }
    const extras = build ? build(p) : [];
    const st = Object.assign({}, who === 'a' ? ASTRA : FABLE, hairFx(who, t), {face: faceAt(who, sc, t), time: t, extras, floor: floorAt(who, sc, t), handShape: handShapeAt(who, sc, t), bg: C.bg, shadow: false});
    if (sc === 'A' && t < T.drawEnd) st.reveal = clamp((t - T.draw0) / (T.drawEnd - T.draw0), 0, 0.999);
    // the figure's box on screen, generous enough for hair, hands and held props
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let j = 0; j < K.J; j++) { const q = PT(V, p.p[j * 3], p.p[j * 3 + 1], p.p[j * 3 + 2]); x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); }
    const m = (extras.length ? 140 : 62) * V.s; x0 = Math.max(0, Math.floor(x0 - m)); y0 = Math.max(0, Math.floor(y0 - m)); x1 = Math.min(W, Math.ceil(x1 + m)); y1 = Math.min(H, Math.ceil(y1 + m * 0.6));
    if (st.reveal == null || st.reveal > 0.6) floorShadows(ctx, V, p, st.floor, st.reveal == null ? 1 : (st.reveal - 0.6) / 0.4);
    if (x1 - x0 < 2 || y1 - y0 < 2) return {o: {}, p};
    const seed = n + (who === 'f' ? 7 : 0), L = layerFull(), M = layerFull();
    const o = K.draw(L.x, p, V, st, seed, dyn);
    K.draw(M.x, p, V, Object.assign({}, st, {gap: 0}), seed, dyn); // the bare strokes: where the light falls
    const Mh = scaled(M.c, 0.5);
    edgeLight(L, Mh, -1, -1, 2.8, '#140F1C', 0.3);   // tubes: a soft shade on the lower right
    edgeLight(L, Mh, 1, 1, 1.8, '#FFFFFF', 0.85);    // and a highlight on the upper left
    edgeLight(L, Mh, -1, 0, 2.2, '#A9E6D3', 0.32);   // a cool chalk-light rim from the right
    if (o.head && !(st.reveal != null && st.reveal < 0.5)) headSphere(L.x, o.head, V);
    castOn(ctx, L, 10, 6, 0.32);
    putLayer(ctx, L);
    for (const [w0, w1] of DAZED[who]) dazedStars(ctx, V, p, t, w0, w1);
    return {o, p};
  }
  // a matte sphere: soft key light from the top left, falloff to the lower right, one small glint
  function headSphere(X, h, V) { const r = h.r - 1.75 * V.s; if (r <= 2) return;
    X.save(); X.beginPath(); X.arc(h.x, h.y, r, 0, 7); X.clip();
    const q = X.createRadialGradient(h.x - r * 0.38, h.y - r * 0.42, r * 0.05, h.x - r * 0.1, h.y - r * 0.1, r * 1.25); q.addColorStop(0, 'rgba(255,255,255,0.15)'); q.addColorStop(0.45, 'rgba(255,255,255,0.03)'); q.addColorStop(1, 'rgba(0,0,0,0.3)');
    X.fillStyle = q; X.fillRect(h.x - r, h.y - r, 2 * r, 2 * r); X.restore();
    X.save(); X.translate(h.x - r * 0.52, h.y + r * 0.04); X.rotate(-0.9); X.scale(1, 0.55); const gl = X.createRadialGradient(0, 0, 0, 0, 0, r * 0.13); gl.addColorStop(0, 'rgba(255,255,255,0.6)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
    X.fillStyle = gl; X.beginPath(); X.arc(0, 0, r * 0.13, 0, 7); X.fill(); X.restore(); }
  function softEllipse(ctx, x, y, rx, ry, a) { if (a <= 0.005 || rx < 0.5) return; ctx.save(); ctx.translate(x, y); ctx.scale(1, ry / rx); const q = ctx.createRadialGradient(0, 0, 0, 0, 0, rx); q.addColorStop(0, `rgba(2,4,3,${a.toFixed(3)})`); q.addColorStop(0.55, `rgba(2,4,3,${(a * 0.6).toFixed(3)})`); q.addColorStop(1, 'rgba(2,4,3,0)'); ctx.fillStyle = q; ctx.beginPath(); ctx.arc(0, 0, rx, 0, 7); ctx.fill(); ctx.restore(); }
  // soft contact shadows on the floor: one under the body, one under each sole, darker the closer it is to the floor
  function floorShadows(ctx, V, p, fl, a0) {
    const lift = Math.min(K.get(p, K.I.lToe)[1], K.get(p, K.I.rToe)[1]) - fl, kk = Math.max(0.35, Math.min(1, 1 - lift / 70));
    const mid = PT(V, (K.get(p, K.I.lAnkle)[0] + K.get(p, K.I.rAnkle)[0]) / 2, fl, 0);
    softEllipse(ctx, mid[0], mid[1] + 2, 34 * V.s * kk, 5.5 * V.s * kk, 0.42 * kk * a0);
    for (const sd of 'lr') { const so = K.soleOf(p, sd), h = Math.min(so.heel[1], so.ball[1]) - fl, a = 0.6 * Math.max(0, 1 - h / 16) * a0; if (a <= 0.01) continue;
      const q = PT(V, (so.heel[0] + so.tip[0]) / 2, fl, 0); softEllipse(ctx, q[0], q[1] + 1.5, 13 * V.s, 2.8 * V.s, a); }
  }
  function sceneA(ctx, V, t, n) {
    REG.view = V; REG.scene = 'A'; background(ctx); floor(ctx, V, n); chalkBegin();
    const cx = camera(t, 'A').x; FOC.a = 1 - sm((cx - CAMX) / 40); FOC.f = 1 - sm((CAMX - cx) / 50);
    litGroup(ctx, c => {
      header(c, V, t, 1 - sm((t - T.wipe1) / 0.2));
      if (FOC.a > 0.01) { c.save(); c.globalAlpha *= FOC.a; hundred(c, V, t); c.restore(); }
      chart(c, V, t, MARK.a, 'STANDARD TEST', T.standard + 0.15, 0.6, 81, T.n81, 70, T.n70, T.agentic - 0.35, n, 'snap');
      chart(c, V, t, MARK.f, 'INTELLIGENCE INDEX', T.overall, 0.85, 65, T.n65, 62, T.n62, T.agentic - 0.35, n, 'deflate');
      codingRound(c, V, t, n);
      equalsSix(c, V, t);
      pedestals(c, V, t, n);
      priceTag(c, V, 'a', t, T.price - 0.5, T.price, T.astra - 0.5, 0.3, 'A'); priceTag(c, V, 'f', t, T.price - 0.5, T.price, T.astra - 0.45, 1.7, 'A');
    });
    // Astra wears the crown until a falling glyph knocks it off; later she holds the terminal
    const A = drawCharacter(ctx, V, t, 'a', 'A', n, p => { const ex = [];
      if (t >= T.first && t < CROWN.off) ex.push({z: headCircle(p).c[2] * V.s + 1, draw: c => { const cr = crownOnHead(p, V); drawCrownAt(c, cr.x, cr.y, cr.ang, V.s, popScale(t, T.first)); }});
      if (t >= T.aTakes) ex.push({z: heldZ(p, V), draw: c => heldTerminal(c, V, t, p, n)});
      return ex; });
    const F = drawCharacter(ctx, V, t, 'f', 'A', n);
    if (t >= T.first && t < T.first + 0.6) sparkles(ctx, V, [MARK.a, 215], t, T.first, C.yellow, 14);
    confetti(ctx, V, t);
    bubbleMark(ctx, V, MARK.a + 34, 196, t, T.ranked + 0.3, T.above + 0.9, '?', C.sky);
    bubbleMark(ctx, V, MARK.f - 2, 222, t, T.hundred + 0.27, T.hundred + 0.9, '!?', C.yellow);
    litGroup(ctx, c => {
      crownLoose(c, V, t);
      drawPieces(c, V, t);
      crate(c, V, t, n);
      pencils(c, V, t, A.o.pen, F.o.pen);
      eraserSweep(c, V, t, T.wipe1);
      eraserSweep(c, V, t, T.agentic - 0.4);
    });
    chalkEnd(ctx);
  }
  function confetti(ctx, V, t) { // a pop of confetti over Astra on "100%"
    const t0 = T.hundred; if (t < t0 || t > t0 + 1.8) return; const u = t - t0, cols = [C.mint, C.yellow, C.pink, C.sky, C.accent];
    ctx.save(); for (let i = 0; i < 26; i++) { const vx = (rnd(i, 1) - 0.5) * 160, vy = 120 + rnd(i, 2) * 140, x = MARK.a + vx * u, y = 250 + vy * u - 300 * u * u; if (y < 0) continue;
      const q = PT(V, x + Math.sin(u * 8 + i) * 4, y); ctx.globalAlpha = 1 - u / 1.8; ctx.fillStyle = cols[i % 5]; ctx.save(); ctx.translate(q[0], q[1]); ctx.rotate(u * 7 + i); ctx.fillRect(-2 * V.s, -1 * V.s, 4 * V.s, 2 * V.s); ctx.restore(); }
    ctx.restore();
  }
  // the team pencils clash like swords, draw the two of them, then fly away
  const PENPOS = {};
  function penPosAt(who, V, rev) {
    const key = who + rev + ':' + V.x.toFixed(1) + ':' + V.s.toFixed(3) + ':' + V.y.toFixed(1);
    if (!PENPOS[key]) { const c = document.createElement('canvas'); c.width = W; c.height = H;
      const o = K.draw(c.getContext('2d'), pose(who, 'A', rev > 0.5 ? T.drawEnd - 0.002 : T.draw0, K.newPose()), V, Object.assign({}, who === 'a' ? ASTRA : FABLE, {reveal: rev, face: 'neutral'}), 0, null);
      PENPOS[key] = o.pen || PT(V, MARK[who], 175); }
    return PENPOS[key];
  }
  function pencils(ctx, V, t, penA, penF) {
    if (t > T.drawEnd + 0.32) return;
    const L = 128 * V.s * 0.9, s = V.s * 0.9 * 1.9, wob = Math.sin(t * 11) * 0.05, drawA = -Math.PI + 1.08 + wob, drawF = -1.08 - wob;
    const clA = [W / 2 + 150, 700], clF = [W / 2 - 150, 700], angClA = Math.PI - 0.6, angClF = 0.6; // crossed blades up, erasers as handles
    let a, f, angA, angF;
    if (t < T.clash) { // crossed like swords, knocking twice
      const k = Math.sin(t * 40) * 6 * (1 - t / T.clash);
      a = [clA[0] + k, clA[1]]; f = [clF[0] - k, clF[1]]; angA = angClA + Math.sin(t * 40) * 0.06; angF = angClF - Math.sin(t * 40) * 0.06;
      if (Math.sin(t * 40) > 0.85) star(ctx, W / 2, 803, 20, C.yellow);
    } else if (t < T.draw0) { const u = eo(P(t, T.clash, T.draw0)), sa = penPosAt('a', V, 0), sf = penPosAt('f', V, 0);
      a = [lerp(clA[0], sa[0], u), lerp(clA[1], sa[1], u)]; f = [lerp(clF[0], sf[0], u), lerp(clF[1], sf[1], u)]; angA = lerp(angClA, drawA + 2 * Math.PI, u); angF = lerp(angClF, drawF, u);
    } else { const drawing = t < T.drawEnd, fly = ei(P(t, T.drawEnd, T.drawEnd + 0.32));
      const pa = drawing && penA ? penA : penPosAt('a', V, 0.999), pf = drawing && penF ? penF : penPosAt('f', V, 0.999);
      a = [lerp(pa[0], -260, fly), lerp(pa[1], -160, fly)]; f = [lerp(pf[0], W + 260, fly), lerp(pf[1], -160, fly)]; angA = drawA - 0.5 * fly; angF = drawF + 0.5 * fly; }
    brandPencil(ctx, a[0], a[1], angA, L, s, BRAND.gpt);
    brandPencil(ctx, f[0], f[1], angF, L, s, BRAND.claude);
  }
  function sceneB(ctx, V, t, n) {
    REG.view = V; REG.scene = 'B'; background(ctx); floor(ctx, V, n); chalkBegin();
    litGroup(ctx, c => { chairBack(c, V, DESK.a, n); chairBack(c, V, DESK.f, n); });
    drawCharacter(ctx, V, t, 'a', 'B', n, p => t > T.aQ && t < T.d4 + 1.3 ? [{z: 1e3, draw: c => tinyReceipt(c, V, t, p)}] : []);
    const F = drawCharacter(ctx, V, t, 'f', 'B', n);
    litGroup(ctx, c => {
      for (const who of ['a', 'f']) { deskFront(c, V, DESK[who], n); laptop(c, V, DESK[who], who, n, t); }
      typingBlur(c, V, t);
      drawSheets(c, V, t); billPile(c, V, t);
      const tsA = 1 - sm((t - T.yet2) / 0.25);
      if (tsA > 0) pen(c, V, 'TYPING SPEED', 0, 216, 12, t, T.fTypes + 0.15, 0.5, {color: C.ink, alpha: tsA, maxW: 96});
      const fv = clamp(0.93 + Math.sin(t * 37) * 0.04 + Math.sin(t * 13) * 0.03, 0, 1) * eo(P(t, T.fTypes, T.fTypes + 0.5)), av = 0.34 * eo(P(t, T.fTypes, T.fTypes + 0.9));
      gauge(c, V, DESK.f, 172, fv, t, T.fTypes, T.yet2 + 0.15, C.red, 'FAST'); gauge(c, V, DESK.a, 172, av, t, T.fTypes + 0.15, T.yet2 + 0.15, C.green, 'CALM');
      stopwatch(c, V, DESK.a + 10, 214, '17 MIN', C.mint, t, T.first2 - 0.1, T.explodes - 0.3, true);
      if (t < T.explodes - 0.05) check(c, V, DESK.a + 44, 232, 15, t, T.first2 + 0.1);
      const mins = Math.min(40, Math.round(17 + (t - (T.first2 - 0.1)) * 20));
      stopwatch(c, V, DESK.f + 10, 184, (t < T.first2 + 1.0 ? mins : 40) + ' MIN', C.fable, t, T.first2 - 0.1, T.because2, false);
      rainCloud(c, V, t, F.p);
      pen(c, V, 'MAX EFFORT', DESK.f + 16, 232, 10, t, T.max - 0.05, 0.5, {color: C.yellow});
      pen(c, V, '1 heavy task =', DESK.f + 16, 214, 9, t, T.heavy, 0.6, {color: C.ink});
      if (t >= T.d4 - 0.03) { const q = PT(V, DESK.a - 8, 214); txt(c, '$4', q[0], q[1], {size: 34 * V.s, color: C.mint, scale: popScale(t, T.d4 - 0.03), rot: 0.06, sw: 2.4 * V.s}); sparkles(c, V, [DESK.a - 8, 226], t, T.d4, C.mint, 22); }
      const ta = win(t, T.weird - 0.05, T.fTypes - 0.1, 0.12, 0.2);
      if (ta > 0) { c.save(); c.globalAlpha *= ta; const wob = Math.sin(t * 9) * 0.05; txt(c, "HERE'S THE", 500, 430, {size: 70, color: C.ink, rot: wob, sw: 11}); txt(c, 'WEIRD PART', 500, 560, {size: 128, color: C.yellow, rot: -wob, sw: 15, scale: popScale(t, T.weird - 0.05) || 1}); c.restore(); }
    });
    chalkEnd(ctx);
  }
  function sceneC(ctx, V, t, n) {
    REG.view = V; REG.scene = 'C'; background(ctx); floor(ctx, V, n); FOC.a = FOC.f = 1; chalkBegin();
    litGroup(ctx, c => {
      header(c, V, t, sm((t - (TR.bc0 + 0.25)) / 0.3));
      const vg = 1 - sm((t - (T.same2 - 0.38)) / 0.22);
      if (vg > 0) { c.save(); c.globalAlpha *= vg;
        pen(c, V, 'HARDEST', HX.f, 266, 14, t, T.hardest - 0.05, 0.32, {color: C.ink}); pen(c, V, 'REASONING', HX.f, 248, 14, t, T.hardest + 0.25, 0.4, {color: C.ink, maxW: 110});
        pen(c, V, 'AGENTS ON', HX.a, 266, 14, t, T.agents - 0.05, 0.3, {color: C.ink}); pen(c, V, 'A BUDGET', HX.a, 248, 14, t, T.agents + 0.22, 0.32, {color: C.ink});
        c.restore(); }
      priceTag(c, V, 'a', t, T.tag - 0.5, T.tag, DUR + 1, 0.9, 'C'); priceTag(c, V, 'f', t, T.tag - 0.5, T.tag, DUR + 1, 2.3, 'C');
      receipts(c, V, t);
    });
    drawCharacter(ctx, V, t, 'a', 'C', n, p => t > T.vA - 0.05 && t < T.same2 - 0.1 ? [{z: heldZ(p, V), draw: c => piggyHeld(c, V, t, p)}] : []);
    drawCharacter(ctx, V, t, 'f', 'C', n, p => { if (!(t > T.vF - 0.05 && t < T.same2 - 0.1)) return [];
      const g = n2 => K.get(p, K.I[n2]), za = Math.min((g('lElbow')[2] + g('lWrist')[2]) / 2, (g('rElbow')[2] + g('rWrist')[2]) / 2);
      return [{z: za * V.s - 0.5, draw: c => trophyHeld(c, V, t, p)}]; });
    if (t > T.faint + 0.42 && t < T.faint + 0.95) dust(ctx, V, [MARK.f + 90, 0], t, T.faint + 0.42, 70);
    chalkEnd(ctx);
  }

  // ------------------------------------------------------------------ captions (word-synced)
  function buildCaptions() {
    CAPS = []; let cur = null;
    WORDS.forEach(w0 => { const w = Object.assign({}, w0, {text: w0.text.replace(/(\d)x\b/g, '$1×')});
      const tl = cur ? cur.words.map(x => x.text).join(' ').length : 0;
      if (!cur || cur.words.length >= 3 || tl + w.text.length > 20 || w.line !== cur.line) { cur = {start: w.start, end: w.end, line: w.line, words: []}; CAPS.push(cur); }
      cur.words.push(w); cur.end = w.end; if (/[.?!,:;…—]$/.test(w.text)) cur = null; });
    for (let i = 0; i < CAPS.length - 1; i++) { const c = CAPS[i], nx = CAPS[i + 1]; const chars = c.words.concat(nx.words).map(x => x.text).join(' ').length;
      if (c.line === nx.line && (nx.start - c.start < 0.5 || nx.end - nx.start < 0.35) && c.words.length + nx.words.length <= 4 && chars <= 26) { c.words = c.words.concat(nx.words); c.end = nx.end; CAPS.splice(i + 1, 1); i--; } }
    CAPS.forEach((c, i) => { const nx = CAPS[i + 1]; c.end = nx ? Math.min(nx.start, c.end + 0.9) : c.end + 0.8; if (nx && nx.start - c.end < 0.25) c.end = nx.start; });
  }
  function drawCaptions(ctx, t) {
    const ck = CAPS.find(c => t >= c.start && t < c.end); if (!ck) return;
    const size = 64, cx = 490, yb = 1392; ctx.save(); ctx.font = `800 ${size}px ${FH}`; const sp = ctx.measureText(' ').width, maxW = 820;
    const rows = []; let row = [], rw = 0; for (const w of ck.words) { const ww = ctx.measureText(w.text).width; if (row.length && rw + sp + ww > maxW) { rows.push({row, rw}); row = []; rw = 0; } rw += (row.length ? sp : 0) + ww; row.push(Object.assign({}, w, {ww})); } if (row.length) rows.push({row, rw});
    const intro = eo(P(t, ck.start, ck.start + 0.14)); let cur = -1; ck.words.forEach((w, i) => { if (w.start <= t) cur = i; });
    ctx.translate(cx, yb); const s = lerp(0.86, 1, eback(intro)); ctx.scale(s, s); ctx.rotate(-0.02); ctx.translate(-cx, -yb); ctx.globalAlpha *= clamp(intro * 1.5);
    let k = 0; const lh = size * 1.2;
    rows.forEach((r, ri) => { let x = cx - r.rw / 2; const y = yb + (ri - (rows.length - 1) / 2) * lh + size * 0.34;
      for (const w of r.row) { const on = k === cur;
        ctx.lineJoin = 'round'; ctx.lineWidth = 12; ctx.strokeStyle = 'rgba(8,9,12,0.94)'; ctx.strokeText(w.text, x, y); ctx.fillStyle = C.ink; ctx.fillText(w.text, x, y);
        if (on) { const u = eo(P(t, w.start, w.start + 0.12)); ctx.save(); ctx.translate(x + w.ww / 2, y - size * 0.32); ctx.rotate(-0.025);
          rr(ctx, -(w.ww / 2 + 12), -size * 0.52, (w.ww + 24) * u, size * 1.0, 10); ctx.fillStyle = C.accent; ctx.fill(); ctx.clip();
          ctx.rotate(0.025); ctx.translate(-(x + w.ww / 2), -(y - size * 0.32)); ctx.fillStyle = '#16181D'; ctx.fillText(w.text, x, y); ctx.restore(); }
        x += w.ww + sp; k++; } });
    ctx.restore();
  }

  // ------------------------------------------------------------------ sound cues (no pencil scribbles; busy sounds only between words)
  function buildEvents() {
    events.length = 0; const ev = (t, type, p = 1) => { if (t >= 0 && t < DUR) events.push({t, type, p}); };
    const gap = (t, type, p) => { if (!inWord(t)) ev(t, type, p); };
    const tb = T.bonkHead;
    ev(Math.PI / 80, 'clink', 1); ev(Math.PI / 80 + Math.PI / 20, 'clink', 1.08); ev(T.clash + 0.02, 'whoosh', 0.9);
    ev(T.drawEnd, 'whoosh', 1.2); ev(T.drawEnd + 0.06, 'whoosh', 0.9); ev(T.alive, 'boing', 1.1);
    ev(T.price - 0.3, 'whoosh', 1.3); ev(T.price, 'bonk', 1.0); ev(T.price + 0.03, 'bonk', 1.15); ev(T.price + 0.08, 'boing', 1.25);
    ev(T.yet, 'crack', 1.0); ev(T.yet + 0.28, 'crack', 1.2); gap(T.yet + 1.0, 'tick', 1.2);
    ev(T.six, 'hit', 1.0); ev(T.six + 0.05, 'boing', 1.3); ev(T.six + 0.42, 'swish', 1.2);
    ev(T.finish, 'whoosh', 1.4); ev(T.same1b, 'thud', 1.1); ev(T.job - 0.05, 'pop', 1.2);
    ev(T.astra - 0.32, 'poof', 1); ev(T.first, 'ding', 1.25); ev(T.first + 0.1, 'swish', 1.4);
    ev(T.hundred - 0.02, 'pop', 1.3); ev(T.hundred, 'rise', 1.1); ev(T.hundred + 0.04, 'pop', 1.6); ev(T.hundred + 0.27, 'boing', 0.9);
    ev(T.so, 'whip', 1.0); ev(T.ranked - 0.02, 'rise', 0.9); ev(T.ranked + 0.3, 'thud', 1.2); ev(T.ranked + 0.35, 'ding', 1.4);
    ev(T.custom, 'stamp', 1.0); ev(T.crack100, 'crack', 1.0);
    // every head hit by a falling piece bonks; every piece that lands ticks (between words)
    for (const who of ['a', 'f']) for (const b of BONKS[who]) if (![T.price, T.tag, tb].some(s => Math.abs(s - b) < 0.05)) ev(b, 'bonk', 0.95 + rnd(b * 100 | 0, 3) * 0.3);
    for (const pc of PIECES) if (pc.tLand) gap(pc.tLand, 'tick', 1.1 + rnd(pc.i, 8) * 0.4);
    ev(CROWN.off + 0.01, 'clink', 0.9);
    ev(T.wipe1, 'erase', 1.0);
    ev(T.n81, 'rise', 1.2); ev(T.n81 + 0.05, 'pop', 1.1); ev(T.n70, 'pop', 0.9); ev(T.n70 + 0.62, 'crack', 1.1);
    ev(T.fBeats - 0.1, 'boing', 1.3); ev(T.n65, 'rise', 1.25); ev(T.n65 + 0.05, 'pop', 1.15); ev(T.n62, 'pop', 0.95); ev(T.n62 + 0.32, 'poof', 0.8);
    ev(T.agentic - 0.4, 'erase', 1.05); for (let t = T.agentic - 0.1; t < T.agentic + 0.85; t += 0.27) gap(t, 'step', 0.8);
    ev(tb, 'bonk', 0.85); ev(tb + 0.02, 'clink', 0.6); ev(T.n49, 'pop', 1.2); ev(T.n49 + 0.03, 'pop', 1.0);
    for (let t = T.terminal - 0.02; t < T.terminal + 0.7; t += 0.34) gap(t, 'step', 0.9);
    ev(T.terminal + 0.05, 'pop', 1.2); ev(T.termFall, 'crack', 1.2); ev(T.aTakes, 'whoosh', 1.1); ev(T.aTakes + 0.15, 'slap', 1.3);
    ev(TR.ab0, 'whip', 1.1); ev(T.weird, 'boing', 0.8);
    for (let t = T.fTypes - 0.1; t < T.explodes - 0.05; t += 0.12) gap(t, 'type', 1.6);
    ev(T.astraUp, 'swish', 0.9); ev(T.first2 - 0.1, 'pop', 1.1); ev(T.first2 + 0.1, 'ding', 1.2);
    ev(T.because2, 'pop', 1.0); for (let i = 0; i < 4; i++) ev(T.because2 + 0.15 + i * 0.42, 'pop', 1.3 + i * 0.12); ev(T.overthink, 'whistle', 1.6);
    ev(T.explodes - 0.04, 'hit', 1.0); ev(T.explodes, 'rise', 0.8); ev(T.explodes + 0.05, 'whoosh', 1.3); for (let t = T.explodes; t < T.explodes + 1.2; t += 0.11) gap(t, 'slot', 1.4);
    ev(T.d26 - 0.03, 'stamp', 1.0); ev(T.aQ - 0.15, 'swish', 0.9); ev(T.d4 - 0.45, 'tick', 1.4); ev(T.d4 - 0.22, 'whoosh', 1.6); ev(T.d4, 'ding', 1.4);
    ev(TR.bc0, 'erase', 1.0); ev(TR.bc0 + 0.25, 'erase', 1.1);
    ev(T.vF - 0.04, 'ding', 1.15); ev(T.vF + 0.9, 'boing', 0.7); ev(T.vA - 0.04, 'pop', 1.3); ev(T.vA + 0.55, 'jingle', 1.0); ev(T.vA + 0.85, 'jingle', 1.1);
    ev(T.same2 - 0.35, 'poof', 0.9); ev(T.tag - 0.3, 'whoosh', 1.2); ev(T.tag, 'bonk', 1.0); ev(T.tag + 0.03, 'bonk', 1.15); ev(T.tag + 0.08, 'boing', 1.2);
    ev(T.very - 0.05, 'slot', 1.2); ev(T.very + 0.25, 'slot', 1.3); ev(T.faint - 0.05, 'whistle', 1.0); ev(T.faint + 0.42, 'thud', 1.2);
    events.sort((a, b) => a.t - b.t);
  }

  // ------------------------------------------------------------------ the frame
  function frame(ctx, t) {
    t = clamp(t, 0, DUR - 1e-3);
    LITS.k = Math.abs(ctx.getTransform().a) || 1; LITS.use = {};
    const n = Math.floor(t * 12);
    // where the heads are when the price tags drop on them (cached)
    if (!HEADTOP.aA) for (const [who, sc, tt] of [['a', 'A', T.price], ['f', 'A', T.price], ['a', 'C', T.tag], ['f', 'C', T.tag]]) { const h = headAt(who, sc, tt); HEADTOP[who + sc] = h.y + 20; }
    ctx.save();
    if (t < TR.ab0) sceneA(ctx, view(camera(t, 'A')), t, n);
    else if (t < TR.ab1) { // whip: the stage slides out to the left, the desks come in from the right
      const u = eo(P(t, TR.ab0, TR.ab1)), dx = -u * W * 1.05;
      ctx.save(); sceneA(ctx, view(camera(TR.ab0 - 0.001, 'A'), dx), TR.ab0 - 0.001, n); ctx.restore();
      ctx.save(); ctx.beginPath(); ctx.rect(W + dx + W * 0.05, 0, W, H); ctx.clip(); sceneB(ctx, view(camera(t, 'B'), W * 1.05 + dx), t, n); ctx.restore();
      ctx.save(); ctx.globalAlpha = 0.5 * Math.sin(u * Math.PI); ctx.strokeStyle = C.ink; ctx.lineCap = 'round';
      for (let i = 0; i < 14; i++) { const y = 120 + rnd(i, 41) * (H - 400), L = 120 + rnd(i, 43) * 260, x = W * (rnd(i, 47) * 1.2 - 0.1); ctx.lineWidth = 2 + rnd(i, 49) * 3; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + L, y); ctx.stroke(); }
      ctx.restore();
    } else if (t < TR.bc0) sceneB(ctx, view(camera(t, 'B')), t, n);
    else if (t < TR.bc1) { // the eraser wipes the desks away and the stage is back
      const u = P(t, TR.bc0, TR.bc1), front = lerp(-140, W + 160, eo(u));
      sceneB(ctx, view(camera(TR.bc0 - 0.001, 'B')), TR.bc0 - 0.001, n);
      ctx.save(); ctx.beginPath(); ctx.moveTo(0, 0); for (let y = 0; y <= H; y += 60) ctx.lineTo(front + Math.sin(y * 0.02 + t * 8) * 40, y); ctx.lineTo(0, H); ctx.closePath(); ctx.clip();
      sceneC(ctx, view(camera(t, 'C')), t, n); ctx.restore();
      const ey = H * 0.5 + Math.sin(t * 14) * 360; ctx.save(); ctx.translate(front + 20, ey); ctx.rotate(-0.4); ctx.fillStyle = '#F2D7DF'; ctx.strokeStyle = C.bg; ctx.lineWidth = 6; rr(ctx, -80, -40, 160, 80, 14); ctx.stroke(); ctx.fill(); ctx.fillStyle = '#4C6FA8'; rr(ctx, -80, -40, 160, 34, 12); ctx.fill(); ctx.strokeStyle = C.ink; ctx.lineWidth = 2.5; rr(ctx, -80, -40, 160, 80, 14); ctx.stroke(); ctx.restore();
    } else sceneC(ctx, view(camera(t, 'C')), t, n);
    if (vignetteCv) ctx.drawImage(vignetteCv, 0, 0);
    drawCaptions(ctx, t);
    ctx.restore();
  }

  // ------------------------------------------------------------------ the Shorts cover (thumbnail), 1080×1920 design space
  /* Modelled on the reference channel's custom covers: a glowing brand-colour gradient, the model names big and
     centred (a serif for Claude, a heavy geometric sans for GPT, like each brand), and a handwritten yellow
     kicker with a scribbled underline. Ours adds the two characters acting out the joke.
     Rendered as lit layers so it reads as 3D: extruded glossy type, tube-shaded limbs and sphere-shaded
     heads (a bevel from a top-left key light), colour bounced from each side, cast and contact shadows on a
     stage floor, light rays, bokeh and a bloom pass. Resolution-independent: the caller scales ctx. */
  function thumbnail(ctx) {
    const SER = '"Bitstream Charter", "Liberation Serif", serif', SAN = '"Inter Display", "Inter", sans-serif';
    const k = Math.abs(ctx.getTransform().a) || 1, DW = Math.round(W * k), DH = Math.round(H * k), bl = px => `blur(${(px * k).toFixed(2)}px)`;
    const layer = () => { const c = document.createElement('canvas'); c.width = DW; c.height = DH; const x = c.getContext('2d'); x.setTransform(k, 0, 0, k, 0, 0); return {c, x}; };
    const put = (L, op = 'source-over', a = 1, filter = 'none', dx = 0, dy = 0) => { ctx.save(); ctx.globalCompositeOperation = op; ctx.globalAlpha = a; ctx.filter = filter; ctx.drawImage(L.c, dx, dy, W, H); ctx.restore(); };
    const tint = (L, col) => { const S = layer(); S.x.setTransform(1, 0, 0, 1, 0, 0); S.x.drawImage(L.c, 0, 0); S.x.globalCompositeOperation = 'source-in'; S.x.fillStyle = col; S.x.fillRect(0, 0, DW, DH); return S; };
    // edge light: the band of a layer's shapes that faces direction (-ux, -uy), coloured, laid over the shapes themselves
    const edge = (L, ux, uy, d, col, a, soft = 0.6) => { const E = tint(L, col); E.x.globalCompositeOperation = 'destination-out'; E.x.drawImage(L.c, ux * d * k, uy * d * k);
      L.x.save(); L.x.setTransform(1, 0, 0, 1, 0, 0); L.x.globalCompositeOperation = 'source-atop'; L.x.globalAlpha = a; L.x.filter = `blur(${(soft * d * k).toFixed(2)}px)`; L.x.drawImage(E.c, 0, 0); L.x.restore(); };
    const bevel = (L, d, hi = 0.55, sh = 0.45) => { edge(L, 1, 1, d, '#FFFFFF', hi); edge(L, -1, -1, d, '#000010', sh); };
    const shadeOver = (L, x0, y0, x1, y1, stops) => { L.x.save(); L.x.globalCompositeOperation = 'source-atop'; const g = L.x.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, c]) => g.addColorStop(o, c)); L.x.fillStyle = g; L.x.fillRect(0, 0, W, H); L.x.restore(); };
    const cast = (L, dx, dy, blur, a, col = '#03040C') => put(tint(L, col), 'source-over', a, bl(blur), dx, dy);
    const glowOf = (L, col, blur, a) => put(tint(L, col), 'screen', a, bl(blur));
    const mix = (a, b, u) => { const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), A = p(a), B = p(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * u)).join(',')})`; };
    /* 3D type: an extruded side (light to dark with depth), an outlined face with a vertical gradient, a glossy top band. */
    function text3D(str, x, y, o) {
      const Ls = layer(), Lf = layer(), setup = X => { X.translate(x, y); X.rotate(o.rot || 0); X.font = o.font; let sc = 1; if (o.maxW) { const w = X.measureText(str).width; if (w > o.maxW) sc = o.maxW / w; } X.scale(sc, sc); X.textAlign = 'center'; X.textBaseline = 'alphabetic'; X.lineJoin = 'round'; };
      Ls.x.save(); setup(Ls.x); for (let i = o.depth; i >= 1; i--) { const c = mix(o.side[0], o.side[1], i / o.depth); Ls.x.fillStyle = c; Ls.x.fillText(str, i * 0.55, i); if (o.outline) { Ls.x.lineWidth = o.ow; Ls.x.strokeStyle = o.outline; Ls.x.strokeText(str, i * 0.55, i); } }
      if (o.outline) { Ls.x.lineWidth = o.ow; Ls.x.strokeStyle = o.outline; Ls.x.strokeText(str, 0, 0); } Ls.x.restore();
      const cap = o.cap; Lf.x.save(); setup(Lf.x); const g = Lf.x.createLinearGradient(0, -cap, 0, 0); g.addColorStop(0, o.face[0]); g.addColorStop(1, o.face[1]); Lf.x.fillStyle = g; Lf.x.fillText(str, 0, 0);
      Lf.x.globalCompositeOperation = 'source-atop'; const gl = Lf.x.createLinearGradient(0, -cap * 1.05, 0, -cap * 0.35); gl.addColorStop(0, `rgba(255,255,255,${o.gloss == null ? 0.6 : o.gloss})`); gl.addColorStop(1, 'rgba(255,255,255,0)');
      Lf.x.fillStyle = gl; Lf.x.fillRect(-3000, -cap * 1.4, 6000, cap * 1.05); const gs = Lf.x.createLinearGradient(0, -cap * 0.3, 0, cap * 0.05); gs.addColorStop(0, 'rgba(0,0,20,0)'); gs.addColorStop(1, 'rgba(0,0,20,0.22)'); Lf.x.fillStyle = gs; Lf.x.fillRect(-3000, -cap * 0.3, 6000, cap * 0.6); Lf.x.restore();
      bevel(Lf, Math.max(1.2, cap * 0.02), 0.55, 0.14);
      if (o.glow) glowOf(Lf, o.glow, cap * 0.35, o.glowA || 0.5);
      cast(Ls, cap * 0.06, cap * 0.12, cap * 0.1, 0.5);
      put(Ls); put(Lf);
    }

    // ---- the stage: two brand gradients split on a diagonal, light leaks, rays, bokeh, a floor with spotlight pools
    const seam = y => lerp(790, 300, y / H), FLOOR = 1450, s = 3.3;
    let g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#4C86FF'); g.addColorStop(0.5, '#1E46C4'); g.addColorStop(1, '#081650'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    { const O = layer(); g = O.x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#FF9A5C'); g.addColorStop(0.5, '#D0562A'); g.addColorStop(1, '#5A1A0C'); O.x.fillStyle = g;
      O.x.beginPath(); O.x.moveTo(seam(0), 0); O.x.lineTo(W, 0); O.x.lineTo(W, H); O.x.lineTo(seam(H), H); O.x.closePath(); O.x.fill(); put(O, 'source-over', 1, bl(46)); }
    const glow = (x, y, r, col, op = 'screen') => { ctx.save(); ctx.globalCompositeOperation = op; const q = ctx.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, col); q.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = q; ctx.fillRect(0, 0, W, H); ctx.restore(); };
    glow(540, 60, 700, 'rgba(255,255,255,0.45)'); glow(150, 320, 560, 'rgba(120,180,255,0.5)'); glow(950, 280, 560, 'rgba(255,180,120,0.5)');
    { const R = layer(); R.x.fillStyle = '#FFFFFF'; [[-0.42, 70, 0.07], [-0.2, 110, 0.09], [0.02, 60, 0.06], [0.22, 120, 0.08], [0.44, 80, 0.06]].forEach(([a, w, al]) => {
        R.x.save(); R.x.translate(540, -160); R.x.rotate(a); R.x.globalAlpha = al; R.x.beginPath(); R.x.moveTo(-w * 0.3, 0); R.x.lineTo(w * 0.3, 0); R.x.lineTo(w * 1.6, 2100); R.x.lineTo(-w * 1.6, 2100); R.x.closePath(); R.x.fill(); R.x.restore(); });
      put(R, 'screen', 1, bl(22)); }
    { const B = layer(); for (let i = 0; i < 34; i++) { const x = rnd(i, 61) * W, y = 80 + rnd(i, 62) * 1250, r = 6 + rnd(i, 63) * 30, warm = x > seam(y);
        B.x.globalAlpha = 0.05 + rnd(i, 64) * 0.13; B.x.fillStyle = warm ? '#FFD2B0' : '#BFD8FF'; B.x.beginPath(); B.x.arc(x, y, r, 0, 7); B.x.fill(); } put(B, 'screen', 1, bl(3)); }
    // the floor: a darker stage below the horizon, lit by a pool under each character
    g = ctx.createLinearGradient(0, FLOOR - 40, 0, H); g.addColorStop(0, 'rgba(4,6,18,0)'); g.addColorStop(0.12, 'rgba(4,6,18,0.32)'); g.addColorStop(1, 'rgba(4,6,18,0.62)'); ctx.fillStyle = g; ctx.fillRect(0, FLOOR - 40, W, H);
    for (const [cx, col] of [[270, 'rgba(150,200,255,0.42)'], [810, 'rgba(255,190,140,0.42)']]) { ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.translate(cx, FLOOR + 10); ctx.scale(1, 0.16); const q = ctx.createRadialGradient(0, 0, 0, 0, 0, 330); q.addColorStop(0, col); q.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = q; ctx.beginPath(); ctx.arc(0, 0, 330, 0, 7); ctx.fill(); ctx.restore(); }
    // a light streak along the seam
    { const Sk = layer(); Sk.x.strokeStyle = 'rgba(255,240,220,0.4)'; Sk.x.lineWidth = 24; Sk.x.beginPath(); Sk.x.moveTo(seam(0), 0); Sk.x.lineTo(seam(H), H); Sk.x.stroke(); put(Sk, 'screen', 1, bl(20)); }

    // ---- the logo slot: our crossed team pencils, lit, with a glow
    { const E = layer(); brandPencil(E.x, 640, 66, Math.PI - 0.6, 230, 3.1, BRAND.gpt); brandPencil(E.x, 440, 66, 0.6, 230, 3.1, BRAND.claude); star(E.x, 540, 135, 17, C.yellow);
      bevel(E, 2.6, 0.6, 0.4); shadeOver(E, 440, 40, 640, 220, [[0, 'rgba(255,255,255,0.18)'], [0.55, 'rgba(255,255,255,0)'], [1, 'rgba(0,0,20,0.25)']]);
      glowOf(E, '#FFFFFF', 22, 0.35); cast(E, 6, 12, 10, 0.55); put(E); }

    // ---- the names
    text3D('Claude Fable 5.2', 540, 345, {font: `700 136px ${SER}`, cap: 98, maxW: 1000, face: ['#FFFFFF', '#FFEBDD'], side: ['#E58F62', '#8A3416'], depth: 9, glow: '#FFE6D4', glowA: 0.4, gloss: 0.35});
    text3D('vs', 540, 452, {font: `800 96px ${FH}`, cap: 60, rot: -0.06, face: ['#FFF7B8', '#FFC21A'], side: ['#C27800', '#5E3300'], depth: 7, outline: '#140E08', ow: 9, glow: '#FFD84D', glowA: 0.45});
    text3D('GPT-6.2 Astra', 540, 600, {font: `900 140px ${SAN}`, cap: 102, maxW: 1000, face: ['#FFFFFF', '#E6EEFF'], side: ['#5F86F0', '#17317E'], depth: 10, glow: '#E8F0FF', glowA: 0.35, gloss: 0.35});

    // ---- the characters, lit: Astra cheering with a wink (blue side), Fable buried in his bill (orange side)
    const pa = K.sample('cheer', 0.9); lockFacing(pa, 8, 1); straightenHead(pa, 0.8); K.lookAt(pa, [pa.p[0] + 20, 155, 520], 0.9); steadyLook(pa); pitchHead(pa, 0.5);
    const Va = {x: 270 - pa.p[0] * s, y: FLOOR, s, yaw: 0};
    const tf = T.d26 + 0.45, pf = pose('f', 'B', tf, K.newPose()), Vf = {x: 810 - pf.p[0] * s, y: FLOOR, s, yaw: 0};
    const sphere = (L, h, warm) => { // a matte sphere: soft key light top-left, falloff and a bounce from the side's colour, one small glint
      const X = L.x, r = h.r - 3.5; X.save(); X.beginPath(); X.arc(h.x, h.y, r, 0, 7); X.clip();
      let q = X.createRadialGradient(h.x - r * 0.38, h.y - r * 0.42, r * 0.05, h.x - r * 0.1, h.y - r * 0.1, r * 1.25); q.addColorStop(0, 'rgba(255,255,255,0.2)'); q.addColorStop(0.45, 'rgba(255,255,255,0.04)'); q.addColorStop(1, 'rgba(0,0,10,0.3)'); X.fillStyle = q; X.fillRect(h.x - r, h.y - r, 2 * r, 2 * r);
      q = X.createRadialGradient(h.x + r * 0.7, h.y + r * 0.6, 0, h.x + r * 0.7, h.y + r * 0.6, r * 0.9); q.addColorStop(0, warm ? 'rgba(255,140,80,0.22)' : 'rgba(110,170,255,0.22)'); q.addColorStop(1, 'rgba(0,0,0,0)'); X.fillStyle = q; X.fillRect(h.x - r, h.y - r, 2 * r, 2 * r);
      X.restore(); X.save(); X.globalAlpha = 0.55; X.filter = bl(1.2); X.fillStyle = '#FFFFFF'; X.beginPath(); X.ellipse(h.x - r * 0.52, h.y + r * 0.02, r * 0.1, r * 0.055, -0.9, 0, 7); X.fill(); X.restore(); };
    const LA = layer(), oa = K.draw(LA.x, pa, Va, Object.assign({}, ASTRA, {face: 'wink', shadow: false, gap: 0, width: 4.3}), 3, null);
    const LF = layer(), of = K.draw(LF.x, pf, Vf, Object.assign({}, FABLE, {face: 'cry', shadow: false, gap: 0, width: 4.3}), 5, null);
    for (const [L, o, warm, cx] of [[LA, oa, false, 270], [LF, of, true, 810]]) {
      edge(L, -1, -1, 3.2, '#3A2A40', 0.26, 0.5);                                               // a soft shade on the lower-right of every tube
      edge(L, 1, 1, 2.0, '#FFFFFF', 0.85, 0.35);                                                // and a crisp highlight along the upper-left
      edge(L, warm ? -1 : 1, 0, 2.6, warm ? '#FFC49A' : '#A8CCFF', 0.6, 0.5);                   // colour bounced in from the outer side
      shadeOver(L, cx - 260, 700, cx + 260, FLOOR, [[0, 'rgba(255,250,240,0.08)'], [0.5, 'rgba(255,255,255,0)'], [1, 'rgba(0,0,20,0.1)']]);
      sphere(L, o.head, warm);
    }
    // contact shadows on the floor, then the cast shadow of each body on the backdrop
    for (const [cx, w] of [[270, 210], [810, 300]]) { ctx.save(); ctx.filter = bl(12); ctx.fillStyle = 'rgba(2,3,12,0.55)'; ctx.beginPath(); ctx.ellipse(cx + 18, FLOOR + 8, w, 20, 0, 0, 7); ctx.fill(); ctx.restore(); }
    cast(LA, 16, 10, 10, 0.4);
    put(LA);
    // Fable's bill: a lit paper mound with a soft shadow
    const hc = headCircle(pf), top = FLOOR - (hc.c[1] - 19) * s, half = 235, PL = layer(), X = PL.x, pts = [];
    for (let i = 0; i <= 28; i++) { const u = i / 28, x = 810 - half + 2 * half * u, hh = (FLOOR - top) * Math.pow(Math.sin(Math.PI * clamp(u * 1.06 - 0.03)), 0.55) + Math.sin(i * 2.7) * 3; pts.push([x, FLOOR - Math.max(0, hh)]); }
    X.lineJoin = 'round'; X.fillStyle = C.paper; X.strokeStyle = '#1C1A22'; X.lineWidth = 6;
    X.beginPath(); X.moveTo(810 - half, FLOOR); pts.forEach(q => X.lineTo(q[0], q[1])); X.lineTo(810 + half, FLOOR); X.closePath(); X.fill(); X.stroke();
    X.save(); X.clip(); X.strokeStyle = C.paperLine; X.lineWidth = 3.5;
    for (let i = 0; i < 24; i++) { const x = 810 - half + 34 + rnd(i, 1) * (2 * half - 68), y = FLOOR - 16 - rnd(i, 2) * (FLOOR - top) * 0.85; X.beginPath(); X.moveTo(x - 20, y); X.quadraticCurveTo(x, y - 10, x + 20, y); X.stroke(); } X.restore();
    const PS = layer(); [[-215, -30, -0.6], [215, -60, 0.5], [-150, -330, -0.3], [175, -360, 0.35], [265, -215, 0.9]].forEach(([dx, dy, a]) => { const x = 810 + dx, y = top + 100 + dy, Y = PS.x;
      Y.save(); Y.translate(x, y); Y.rotate(a); Y.fillStyle = C.paper; Y.strokeStyle = '#1C1A22'; Y.lineWidth = 4; Y.fillRect(-30, -21, 60, 42); Y.strokeRect(-30, -21, 60, 42);
      Y.strokeStyle = C.paperLine; Y.lineWidth = 3; Y.beginPath(); for (let i = 0; i < 3; i++) { Y.moveTo(-20, -10 + i * 10); Y.lineTo(20, -10 + i * 10); } Y.stroke(); Y.restore(); });
    for (const L of [PL, PS]) { bevel(L, 2.6, 0.7, 0.45); shadeOver(L, 600, top, 1020, FLOOR, [[0, 'rgba(255,255,255,0.25)'], [0.45, 'rgba(255,255,255,0)'], [1, 'rgba(60,20,10,0.35)']]); edge(L, -1, 0, 4, '#FFB27A', 0.6); }
    cast(LF, 14, 10, 10, 0.4); put(LF);
    cast(PL, 18, 6, 12, 0.5); put(PL); cast(PS, 12, 16, 8, 0.45); put(PS);

    // ---- the receipts as 3D stickers: $4 held up over Astra, $26 stamped on Fable's pile
    const ha = headCircle(pa), mx = Va.x + ha.c[0] * s, my = FLOOR - (ha.c[1] + ha.r + 12) * s;
    text3D('$4', mx, my - 10, {font: `900 150px ${SAN}`, cap: 110, rot: -0.06, face: ['#DDFFF2', '#1ED99B'], side: ['#139466', '#053A25'], depth: 14, outline: '#06140E', ow: 14, glow: '#4FE3B0', glowA: 0.5});
    text3D('$26', 810, FLOOR - 92, {font: `900 170px ${SAN}`, cap: 124, rot: -0.08, face: ['#FFC4C4', '#FF3E46'], side: ['#B8262C', '#4A0A0D'], depth: 16, outline: '#180405', ow: 15, glow: '#FF5A5F', glowA: 0.45});

    // ---- the kicker, handwritten, with a scribbled underline
    { const kx = 540, ky = 1585, kf = `700 84px ${FH}`; ctx.save(); ctx.font = kf; const kw = ctx.measureText('same price, 6× the bill').width; ctx.restore();
      text3D('same price, 6× the bill', kx, ky, {font: kf, cap: 58, rot: -0.025, face: ['#FFF6B0', '#FFC72C'], side: ['#B97400', '#4E2A00'], depth: 6, outline: '#120C06', ow: 8, glow: '#FFD84D', glowA: 0.35, gloss: 0.5});
      const U = layer(); U.x.translate(kx, ky); U.x.rotate(-0.025); U.x.strokeStyle = '#FFD23F'; U.x.lineCap = 'round'; U.x.lineWidth = 8; U.x.beginPath();
      for (let i = 0; i <= 24; i++) { const x = -kw / 2 + 10 + (kw - 20) * i / 24, y = 36 + Math.sin(i * 0.8) * 3 + i * 0.4; i ? U.x.lineTo(x, y) : U.x.moveTo(x, y); } U.x.stroke();
      bevel(U, 1.6, 0.6, 0.35); glowOf(U, '#FFD84D', 14, 0.4); cast(U, 3, 6, 4, 0.45); put(U); }

    // ---- finish: a bloom on the bright parts, a vignette, fine grain
    { const Bm = layer(); Bm.x.setTransform(1, 0, 0, 1, 0, 0); Bm.x.drawImage(ctx.canvas, 0, 0, DW, DH); put(Bm, 'screen', 0.12, bl(22)); }
    { const q = ctx.createRadialGradient(W / 2, H * 0.42, H * 0.3, W / 2, H * 0.5, H * 0.78); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(1, 'rgba(2,3,10,0.5)'); ctx.fillStyle = q; ctx.fillRect(0, 0, W, H); }
    if (textureCv) { ctx.save(); ctx.globalAlpha = 0.45; ctx.globalCompositeOperation = 'overlay'; ctx.drawImage(textureCv, 0, 0, W, H); ctx.restore(); }
  }

  G.FableVsAstra = {init, frame, thumbnail, get duration() { return DUR; }, events, W, H,
    debug: {get T() { return T; }, get TR() { return TR; }, get HIT() { return HIT; }, get LEAN() { return LEAN; }, pose, camera, view, MARK, DESK, REG,
      headCircle: (p, V) => { const h = headCircle(p), q = PT(V, h.c[0], h.c[1], h.c[2]); return {x: q[0], y: q[1], r: h.r * V.s}; },
      sheets: () => sheets, caps: () => CAPS, pieces: () => PIECES, bonks: () => BONKS,
      touching: t => Math.abs(t - T.bonkHead) < 0.12, // the forehead bonk: heads meet on purpose
      footState(who, sc, t, sd) { if (sc === 'B' || (sc === 'C' && who === 'f' && t > T.faint)) return null;
        const pl = footPlan(who, sc), i = Math.max(0, Math.min(pl.n - 1, Math.round((t - pl.t0) / pl.dt))), e = pl[sd][i]; return e ? {pinned: e.w > 0.999 && !e.step, lift: e.lift, w: e.w} : {pinned: false, free: true}; },
      floorAt}};
})(typeof window !== 'undefined' ? window : globalThis);
