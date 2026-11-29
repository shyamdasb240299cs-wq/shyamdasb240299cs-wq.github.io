/* Fable vs Astra: an AI-news comparison Short (1080×1920, about 60 s), acted by two mocap stickmen.
   Claude Fable 5.2 (orange spiky hair) is drawn by the Claude pencil; GPT-6.2 Astra (white swoop)
   by the GPT pencil. Every action is keyed to a word of the user's voiceover (words.json from
   bin/align.py), so a re-recorded voiceover re-times the whole video.

   Scenes: A = the stage (both standing, intro to Terminal work), B = the desks (the typing race and
   the bill), C = the stage again (verdict and the receipts). World units are cm: +x right, +y up,
   +z towards the camera; the floor is y = 0.
   window.FableVsAstra = {init(lib, penFont, words), frame(ctx, t), debug}. */
(function (G) {
  'use strict';
  const K = G.Stickman;
  const W = 1080, H = 1920, GY = 1290, S0 = 2.85, CAMX = 10;
  const C = {bg: '#17191E', panel: '#1F232A', ink: '#F3EFE6', muted: '#A4A7AF', dim: '#5F636C', line: '#3A3F4A', accent: '#FF7847',
    yellow: '#FFD84D', mint: '#4FE3B0', sky: '#6EC1FF', red: '#FF5A5F', green: '#5EE08A', paper: '#F4EFE3', paperLine: '#B9B2A3',
    note: '#1E1E24', fable: '#E07A4F', astra: '#E6EEF8', gpt: '#E9EDF2', wood: '#2A2620', desk: '#22262D', term: '#0D1013'};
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
  const L3 = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];
  const len = a => Math.hypot(a[0], a[1], a[2]), norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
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
    if (o.stroke !== false) { ctx.lineJoin = 'round'; ctx.lineWidth = o.sw || Math.max(4, o.size * 0.15); ctx.strokeStyle = o.strokeColor || 'rgba(9,10,13,0.96)'; ctx.strokeText(s, 0, 0); }
    ctx.fillStyle = o.color || C.ink; ctx.fillText(s, 0, 0); ctx.restore();
  }
  function fitSize(ctx, s, sizePx, font, weight, maxPx) { if (!maxPx) return sizePx; ctx.save(); ctx.font = `${weight || 800} ${sizePx}px ${font || FS}`; const w = ctx.measureText(s).width; ctx.restore(); return w > maxPx ? sizePx * maxPx / w : sizePx; }
  const wtxt = (ctx, V, s, x, y, sizeCm, o = {}) => { const q = PT(V, x, y); const size = fitSize(ctx, s, sizeCm * V.s, o.font, o.weight, o.maxW ? o.maxW * V.s : 0);
    txt(ctx, s, q[0], q[1], Object.assign({}, o, {size, sw: o.swCm ? o.swCm * V.s * size / (sizeCm * V.s) : undefined})); };

  // ------------------------------------------------------------------ state
  let PEN = null, WORDS = [], DUR = 60, T = {}, CAPS = [];
  const events = [];
  const MARK = {a: -92, f: 92}, DESK = {a: -78, f: 78}, HX = {a: -94, f: 84};
  // their hair is their team colour, so it has to read at a glance: a white quiff and orange spikes
  K.HAIR.astraQuiff = [
    [[-62, 48, 0.98], [-46, 74, 1.28], [-14, 92, 1.46], [24, 90, 1.52], [52, 72, 1.42]],
    [[-48, 58, 0.98], [-24, 84, 1.34], [12, 96, 1.46], [44, 80, 1.42], [64, 58, 1.3]],
    [[-30, 66, 0.98], [0, 88, 1.3], [34, 84, 1.36], [58, 64, 1.26]],
    [[-76, 36, 0.98], [-66, 60, 1.2], [-46, 80, 1.3]],
    [[150, 50, 0.98], [140, 70, 1.22], [110, 84, 1.3]], [[-150, 50, 0.98], [-140, 70, 1.22], [-110, 84, 1.3]]];
  K.HAIR.fableSpikes = [[[-54, 50, 0.98], [-72, 62, 1.44]], [[-26, 62, 0.98], [-34, 84, 1.58]], [[0, 66, 0.98], [0, 90, 1.64]],
    [[26, 62, 0.98], [34, 84, 1.58]], [[54, 50, 0.98], [72, 62, 1.44]], [[100, 48, 0.98], [120, 58, 1.4]], [[-100, 48, 0.98], [-120, 58, 1.4]], [[180, 52, 0.98], [180, 70, 1.42]]];
  const ASTRA = {hair: 'astraQuiff', hairColor: C.astra, blushColor: '#8FB8FF', accent: C.sky};
  const FABLE = {hair: 'fableSpikes', hairColor: C.fable, blushColor: '#FF7847', accent: C.accent};
  let TR = {}, textureCv = null, vignetteCv = null, sheets = [];

  // the time a word starts (or ends) in a line of the voiceover
  function wt(line, word, k = 0, which = 'start') {
    const nz = s => String(s || '').toLowerCase().replace(/[^a-z0-9%$]/g, '');
    const q = nz(word); let c = 0;
    for (const w of WORDS) if (w.line === line && (nz(w.text).startsWith(q) || nz(w.spoken).startsWith(q))) { if (c++ === k) return w[which]; }
    throw new Error(`FableVsAstra: word "${word}" (${k}) not found in ${line}`);
  }

  // ------------------------------------------------------------------ init
  function init(lib, penFont, data) {
    K.load(lib); PEN = penFont; WORDS = data.words; DUR = data.duration;
    T = {
      drawEnd: 1.7, alive: 1.95,
      same: wt('L1', 'same'), price: wt('L1', 'price'), token: wt('L1', 'token'), yet: wt('L1', 'yet'), one: wt('L1', 'one'),
      six: wt('L1', '6x'), finish: wt('L1', 'finish'), same1b: wt('L1', 'same', 1), job: wt('L1', 'job'),
      astra: wt('L2', 'GPT'), first: wt('L2', 'first'), perfect: wt('L2', 'perfect'), hundred: wt('L2', '100'), arc: wt('L2', 'ARC'),
      so: wt('L3', 'so'), claude: wt('L3', 'Claude'), still: wt('L3', 'still'), ranked: wt('L3', 'ranked'), above: wt('L3', 'above'),
      because: wt('L4', 'Because'), h100: wt('L4', '100'), custom: wt('L4', 'custom'), setup: wt('L4', 'setup'),
      standard: wt('L5', 'standard'), fBeats: wt('L5', 'Fable'), n81: wt('L5', '81'), n70: wt('L5', '70'), overall: wt('L5', 'overall'),
      index: wt('L5', 'Index'), fLeads: wt('L5', 'Fable', 1), n65: wt('L5', '65'), n62: wt('L5', '62'),
      agentic: wt('L6', 'Agentic'), dead: wt('L6', 'Dead'), n49: wt('L6', '49'), each: wt('L6', 'each'), terminal: wt('L6', 'Terminal'), aTakes: wt('L6', 'Astra'),
      weird: wt('L7', 'Here'), fTypes: wt('L7', 'Fable'), twice: wt('L7', 'twice'), yet2: wt('L7', 'yet'), aFin: wt('L7', 'Astra'), first2: wt('L7', 'first'),
      because2: wt('L7', 'because'), overthink: wt('L7', 'overthink'), step: wt('L7', 'step'),
      and2: wt('L8', 'And'), bill: wt('L8', 'bill'), explodes: wt('L8', 'explodes'), max: wt('L8', 'At'), heavy: wt('L8', 'heavy'), fCost: wt('L8', 'Fable'),
      d26: wt('L8', '$26'), aQ: wt('L8', 'Astra'), d4: wt('L8', '$4'),
      hardest: wt('L9', 'Hardest'), vF: wt('L9', 'Fable'), agents: wt('L9', 'Agents'), vA: wt('L9', 'Astra'),
      same2: wt('L10', 'Same'), tag: wt('L10', 'tag'), very: wt('L10', 'very'), receipt: wt('L10', 'receipt'),
    };
    // scene changes: a whip into the desks on "Here's", an eraser back to the stage before "Hardest"
    TR = {ab0: T.weird - 0.12, ab1: T.weird + 0.2, bc0: T.hardest - 0.55, bc1: T.hardest - 0.12};
    buildCast(); buildSheets(); buildCaptions(); buildEvents(); buildTexture();
    return {duration: DUR, events};
  }

  // ------------------------------------------------------------------ cast
  let astraA, fableA, astraB, fableB, astraC, fableC;
  /* A track from [[time, segment], ...] on a mark: each segment starts on the mark (no drift). */
  function seq(keys, mark, turn, tEnd) {
    const segs = keys.map((k, i) => {
      const t0 = k[0], t1 = i + 1 < keys.length ? keys[i + 1][0] : tEnd;
      return Object.assign({fade: i ? 0.3 : 0, turn, at: [mark, 0]}, k[1], {dur: Math.max(0.05, t1 - t0)});
    });
    const tr = K.track(segs, {x: mark, z: 0, turn}), t0 = keys[0][0];
    return (t, out) => tr(t - t0, out);
  }
  function buildCast() {
    const endA = TR.ab1 + 0.1, endB = TR.bc1 + 0.1;
    astraA = seq([
      [0, {move: 'idle', from: 0.3, rate: 0}],
      [T.alive, {move: 'idle', from: 0.3}],
      [T.one - 0.3, {move: 'point', from: 0.3}],
      [T.one + 1.3, {move: 'idle', from: 1.2}],
      [T.astra - 0.3, {move: 'wave', from: 0.25}],
      [T.astra + 2.0, {move: 'idle', from: 2.2}],
      [T.hundred - 0.4, {move: 'cheer'}],
      [T.hundred + 0.8, {move: 'idle', from: 0.4}],
      [T.fBeats + 0.25, {move: 'sad', from: 0.6}],
      [T.fBeats + 2.55, {move: 'idle', from: 3.0}],
      [T.n62 - 0.25, {move: 'shrug'}],
      [T.n62 + 1.35, {move: 'idle', from: 1.0}],
      [T.each - 0.5, {move: 'shrug'}],
      [T.each + 1.1, {move: 'idle', from: 2.0}],
      [T.aTakes - 0.3, {move: 'cheer'}],
      [T.aTakes + 0.9, {move: 'idle', from: 0.8}],
    ], MARK.a, 50, endA);
    fableA = seq([
      [0, {move: 'idle', from: 1.4, rate: 0}],
      [T.alive, {move: 'idle', from: 1.4}],
      [T.one - 0.3, {move: 'point', from: 0.3, mirror: true}],
      [T.one + 1.3, {move: 'idle', from: 2.0}],
      [T.claude - 0.3, {move: 'point_up', from: 0.15, mirror: true}],
      [T.claude + 1.45, {move: 'idle', from: 0.5}],
      [T.fBeats - 0.2, {move: 'cheer'}],
      [T.fBeats + 1.0, {move: 'idle', from: 3.3}],
      [T.fLeads - 0.25, {move: 'point_up', from: 0.15, mirror: true}],
      [T.fLeads + 1.5, {move: 'idle', from: 1.0}],
      [T.agentic - 0.2, {move: 'explain', from: 0.2, mirror: true}],
      [T.each - 0.5, {move: 'shrug', mirror: true}],
      [T.each + 1.1, {move: 'idle', from: 2.6}],
    ], MARK.f, -50, endA);
    // the desks: both seated (the end of sit_chair, held); Astra stands up once she is done
    const tUp = T.aFin + 0.2;
    astraB = seq([
      [TR.ab0, {move: 'sit_chair', from: 1.79, rate: 0}],
      [tUp, {move: 'sit_chair', reverse: true, fade: 0.0}],
      [tUp + 1.8, {move: 'idle', from: 0.5, fade: 0.25}],
      [T.d4 - 0.3, {move: 'cheer'}],
      [T.d4 + 0.9, {move: 'idle', from: 1.0}],
    ], DESK.a, 0, endB);
    fableB = seq([[TR.ab0, {move: 'sit_chair', from: 1.79, rate: 0}]], DESK.f, 0, endB);
    T.astraUp = tUp;
    astraC = seq([
      [TR.bc0, {move: 'idle', from: 0.5}],
      [T.vA - 0.35, {move: 'cheer'}],
      [T.vA + 0.85, {move: 'idle', from: 1.5}],
    ], MARK.a, 50, DUR + 1);
    fableC = seq([
      [TR.bc0, {move: 'idle', from: 2.0}],
      [T.vF - 0.3, {move: 'point_up', from: 0.15, mirror: true}],
      [T.vF + 1.45, {move: 'idle', from: 0.8}],
      [T.very - 0.1, {move: 'sad', from: 0.8}],
    ], MARK.f, -50, DUR + 1);
  }
  const RAW = {A: {a: (t, o) => astraA(t, o), f: (t, o) => fableA(t, o)}, B: {a: (t, o) => astraB(t, o), f: (t, o) => fableB(t, o)},
    C: {a: (t, o) => astraC(t, o), f: (t, o) => fableC(t, o)}};

  // where each of them looks: keys of [time, point] (points in cm), eased over 0.3 s
  const HEAD = {a: [MARK.a, 158, 0], f: [MARK.f, 158, 0]}, CAM = x => [x, 150, 420];
  function lookKeys(who, sc) {
    const me = who === 'a' ? MARK.a : MARK.f, other = who === 'a' ? HEAD.f : HEAD.a;
    if (sc === 'A') return who === 'a' ? [
      [0, null], [T.alive, other], [T.same - 0.1, [me, 232, 10]], [T.token + 0.2, other], [T.finish, [0, 20, 10]],
      [T.astra - 0.2, CAM(me)], [T.hundred - 0.2, [me, 250, 10]], [T.hundred + 0.6, CAM(me)], [T.so, other], [T.ranked, [95, 255, 0]],
      [T.because, [me, 250, 10]], [T.standard, [-92, 260, 0]], [T.fBeats, other], [T.overall, [92, 260, 0]], [T.agentic, other],
      [T.terminal, [0, 236, 0]], [T.aTakes + 0.2, CAM(me)]]
      : [
      [0, null], [T.alive, other], [T.same - 0.05, [me, 232, 10]], [T.token + 0.25, other], [T.finish, [0, 20, 10]],
      [T.astra - 0.2, other], [T.hundred - 0.1, [-92, 250, 0]], [T.claude - 0.3, CAM(me)], [T.ranked, [95, 255, 0]], [T.above + 0.3, other],
      [T.custom, [-92, 250, 0]], [T.standard, [-92, 260, 0]], [T.fBeats, CAM(me)], [T.overall, [92, 260, 0]], [T.agentic, other],
      [T.terminal, [0, 236, 0]], [T.aTakes + 0.1, [-92, 236, 0]]];
    if (sc === 'B') return who === 'a' ? [
      [0, [DESK.a, 90, 70]], [T.aFin, CAM(DESK.a)], [T.astraUp + 1.6, [DESK.f * 0.35, 150, 300]], [T.d26, [DESK.f * 0.5, 150, 260]], [T.aQ, CAM(DESK.a)]]
      : [
      [0, [DESK.f, 90, 70]], [T.aFin + 0.3, [DESK.a * 0.4, 140, 260]], [T.aFin + 1.4, [DESK.f, 90, 70]], [T.explodes, [DESK.f + 45, 170, 160]],
      [T.d26, CAM(DESK.f)], [T.aQ, [DESK.a, 160, 100]]];
    return who === 'a' ? [[0, other], [T.hardest, [92, 250, 0]], [T.agents, CAM(me)], [T.same2, [me, 232, 10]], [T.very, other]]
      : [[0, other], [T.hardest, CAM(me)], [T.agents, [-92, 250, 0]], [T.same2, [me, 232, 10]], [T.very + 0.2, [MARK.f + 30, 60, 10]]];
  }
  const LOOK = {};
  function lookAtTime(who, sc, t) {
    const key = who + sc; const ks = LOOK[key] || (LOOK[key] = lookKeys(who, sc));
    let i = 0; while (i < ks.length - 1 && ks[i + 1][0] <= t) i++;
    const a = ks[i][1]; if (!a) return null;
    if (i === 0) return a;
    const b = ks[i - 1][1], u = sm((t - ks[i][0]) / 0.3);
    return b ? L3(b, a, u) : a;
  }

  /* Foot planner for the standing scenes (precomputed at 60 Hz). A foot that touches down is pinned
     where it landed, even while two moves cross-fade under it; if the motion pulls it more than 9 cm
     away it takes a quick lifted step there instead of skating; when the motion lifts it, the pin lets
     go over 0.15 s. Entries: [x, lift, z, weight] or null (free). */
  const PLANS = {};
  function footPlan(who, sc) {
    const key = who + sc; if (PLANS[key]) return PLANS[key];
    const raw = RAW[sc][who], t0 = sc === 'A' ? 0 : TR.bc0 - 0.3, t1 = sc === 'A' ? TR.ab1 + 0.3 : DUR + 0.3, dt = 1 / 60;
    const n = Math.ceil((t1 - t0) / dt) + 2, p = K.newPose(), plan = {t0, dt, n, l: [], r: []}, st = {l: {pin: null, sh: null, rel: null}, r: {pin: null, sh: null, rel: null}};
    // a foot pin: the ankle (x, y, z) and the toe and toe-tip offsets from it (the foot's orientation)
    const footOf = sd => { const A = K.get(p, K.I[sd + 'Ankle']), To = K.get(p, K.I[sd + 'Toe']), E = K.get(p, K.I[sd + 'ToeTip']); return [A[0], A[1], A[2], To[0] - A[0], To[1] - A[1], To[2] - A[2], E[0] - A[0], E[1] - A[1], E[2] - A[2]]; };
    const mixFoot = (a, b, e) => a.map((v, k) => v + (b[k] - v) * e);
    for (let i = 0; i < n; i++) {
      const t = t0 + i * dt; raw(t, p);
      for (const sd of 'lr') {
        const S = st[sd], so = K.soleOf(p, sd), low = Math.min(so.heel[1], so.ball[1], so.tip[1]) - 1.65 < 2.5, F = footOf(sd);
        if (!low) { // free: let go of a pin smoothly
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
        // drifted too far (or turned too much): take a quick step to where the motion wants the foot
        const turn = Math.abs(Math.atan2(F[3], F[5]) - Math.atan2(S.pin[3], S.pin[5]));
        if (Math.hypot(F[0] - S.pin[0], F[2] - S.pin[2]) > 9 || Math.min(turn, 2 * Math.PI - turn) > 0.45) S.sh = {t0: t, from: S.pin.slice()};
        plan[sd].push({f: S.pin, lift: 0, w: 1});
      }
    }
    return PLANS[key] = plan;
  }
  function plantFeet(who, sc, t, out) {
    const pl = footPlan(who, sc), fr = (t - pl.t0) / pl.dt, i = Math.max(0, Math.min(pl.n - 2, Math.floor(fr))), u = clamp(fr - i);
    for (const sd of 'lr') {
      const a = pl[sd][i], b = pl[sd][i + 1]; if (!a && !b) continue;
      const jA = K.I[sd + 'Ankle'], jT = K.I[sd + 'Toe'], jE = K.I[sd + 'ToeTip'], A = K.get(out, jA), To = K.get(out, jT), E = K.get(out, jE);
      const cur = [A[0], A[1], A[2], To[0] - A[0], To[1] - A[1], To[2] - A[2], E[0] - A[0], E[1] - A[1], E[2] - A[2]];
      const fa = a ? a.f : cur, fb = b ? b.f : cur, wa = a ? a.w : 0, wb = b ? b.w : 0, w = lerp(wa, wb, u), lift = lerp(a ? a.lift : 0, b ? b.lift : 0, u);
      if (w < 0.001) continue;
      const pin = fa.map((v, k) => v + (fb[k] - v) * u), f = cur.map((v, k) => v + (pin[k] - v) * w);
      K.legTo(out, sd, [f[0], f[1] + lift * w, f[2]]);
      const A2 = K.get(out, jA); K.set(out, jT, [A2[0] + f[3], A2[1] + f[4], A2[2] + f[5]]); K.set(out, jE, [A2[0] + f[6], A2[1] + f[7], A2[2] + f[8]]);
    }
    K.groundFeet(out);
  }
  // the final pose: track + planted feet + head + hands
  const tmp = {a: K.newPose(), f: K.newPose()};
  function pose(who, sc, t, out = K.newPose()) {
    const raw = RAW[sc][who]; raw(t, out);
    if (sc !== 'B') plantFeet(who, sc, t, out);
    if (sc === 'B') { // front view: a head bowed towards the camera shows its crown, so stand it up (the gaze still follows lookAt)
      const hd = K.get(out, K.I.head), ht = K.get(out, K.I.headTop), L = len(sub(ht, hd)), u = norm(sub(ht, hd)), k = 0.8;
      K.set(out, K.I.headTop, add(hd, mul(norm([u[0] * (1 - k), u[1] * (1 - k) + k, u[2] * (1 - k)]), L)));
    }
    const lk = lookAtTime(who, sc, t); if (lk) K.lookAt(out, lk, 0.85);
    if (sc === 'B') handsB(who, t, out);
    return out;
  }
  const KEYZ = 42; // the keyboard, in front of the seated chest
  function handsB(who, t, p) {
    const cx = who === 'a' ? DESK.a : DESK.f, rz = p.p[2];
    const typing = who === 'a' ? 1 - sm((t - (T.astraUp - 0.35)) / 0.35) : 1;
    if (typing <= 0) return;
    let fast = who === 'f' ? 1 : 0.25;
    const shock = who === 'f' ? win(t, T.explodes - 0.05, T.max + 0.4, 0.18, 0.5) : 0;
    const limp = who === 'f' ? sm((t - T.max) / 0.6) : 0; // after the shock the hands just rest
    for (const sd of 'lr') {
      const k = sd === 'l' ? 1 : -1, sp = who === 'f' ? 8.5 : 2.6, amp = who === 'f' ? 3.4 : 1.6;
      const ph = t * sp * 2 * Math.PI + (sd === 'l' ? 0 : 2.1);
      const tap = (who === 'f' && t > T.explodes - 0.05) || t < T.fTypes - 0.6 ? 0 : 1;
      const key = [cx + k * 9 + Math.sin(ph * 0.37) * amp * 0.8 * tap, 80 + Math.max(0, Math.sin(ph)) * amp * tap * (1 - limp), rz + KEYZ];
      const up = [cx + k * 27, 134, rz + 6];
      K.reach(p, sd, L3(key, up, shock), {weight: typing * (who === 'f' ? 1 : 0.95)});
    }
  }

  // ------------------------------------------------------------------ faces
  const FACES = {};
  function faceKeys(who, sc) {
    if (sc === 'A') return who === 'a' ? [[0, 'neutral'], [T.alive, 'happy', 0.15], [T.same + 0.3, 'surprised', 0.1], [T.token, 'happy'], [T.yet, 'skeptical'],
      [T.finish, 'thinking'], [T.astra, 'happy'], [T.first, 'proud'], [T.hundred, 'excited', 0.1], [T.so, 'happy'], [T.still, 'surprised', 0.1],
      [T.above + 0.2, 'skeptical'], [T.custom + 0.08, 'nervous', 0.1], [T.fBeats, 'sad'], [T.overall, 'neutral'], [T.n65, 'sad'],
      [T.agentic, 'focused'], [T.dead, 'surprised'], [T.n49, 'happy'], [T.terminal, 'thinking'], [T.aTakes, 'joy', 0.1]]
      : [[0, 'neutral'], [T.alive, 'happy', 0.15], [T.same + 0.3, 'surprised', 0.1], [T.token, 'happy'], [T.yet, 'skeptical'],
      [T.finish, 'thinking'], [T.astra, 'neutral'], [T.hundred, 'shocked', 0.1], [T.so, 'thinking'], [T.claude, 'proud'], [T.still, 'smug'],
      [T.standard, 'focused'], [T.fBeats, 'joy', 0.1], [T.overall, 'happy'], [T.fLeads, 'proud'], [T.agentic, 'focused'],
      [T.dead, 'surprised'], [T.n49, 'happy'], [T.terminal, 'thinking'], [T.aTakes, 'angry', 0.12]];
    if (sc === 'B') return who === 'a' ? [[0, 'focused'], [T.aFin, 'happy'], [T.first2, 'proud'], [T.overthink, 'smug'], [T.explodes, 'surprised', 0.1],
      [T.d26, 'smug'], [T.d4, 'wink', 0.12]]
      : [[0, 'focused'], [T.twice, 'excited'], [T.aFin + 0.2, 'surprised', 0.1], [T.because2, 'nervous'], [T.explodes, 'shocked', 0.08],
      [T.d26, 'cry', 0.15], [T.aQ, 'sad']];
    return who === 'a' ? [[0, 'happy'], [T.hardest, 'neutral'], [T.agents, 'happy'], [T.vA, 'joy', 0.1], [T.same2, 'happy'], [T.very, 'smug']]
      : [[0, 'happy'], [T.hardest, 'focused'], [T.vF, 'proud', 0.1], [T.agents, 'neutral'], [T.same2, 'neutral'], [T.very, 'nervous', 0.12]];
  }
  const faceAt = (who, sc, t) => K.faceAt(FACES[who + sc] || (FACES[who + sc] = faceKeys(who, sc)), t, {seed: who === 'a' ? 1 : 4, blink: !(sc === 'A' && t < T.alive)});

  // ------------------------------------------------------------------ camera
  function camera(t, sc) {
    // [time, x (cm), zoom]
    const A = [[0, CAMX, 1], [T.astra - 0.35, CAMX, 1], [T.astra + 0.25, -52, 1.12], [T.so - 0.08, -52, 1.12], [T.so + 0.2, 60, 1.12],
      [T.above, 60, 1.12], [T.above + 0.55, CAMX, 1], [DUR, CAMX, 1]];
    const B = [[0, 0, 1.45], [T.explodes - 0.06, 0, 1.45], [T.explodes + 0.1, DESK.f + 26, 1.56], [T.max, DESK.f + 26, 1.5], [T.aQ - 0.15, DESK.f + 26, 1.5],
      [T.aQ + 0.25, DESK.a - 10, 1.5], [DUR, DESK.a - 10, 1.5]];
    const Cc = [[0, CAMX, 1], [T.very + 0.3, CAMX, 1], [DUR, CAMX, 0.94]];
    sc = sc || (t < TR.ab0 + 0.01 ? 'A' : t < TR.bc1 ? 'B' : 'C'); const keys = sc === 'A' ? A : sc === 'B' ? B : Cc;
    let i = 0; while (i < keys.length - 1 && keys[i + 1][0] <= t) i++;
    const a = keys[i], b = keys[Math.min(keys.length - 1, i + 1)], u = b[0] > a[0] ? sm((t - a[0]) / (b[0] - a[0])) : 0;
    let x = lerp(a[1], b[1], u), z = lerp(a[2], b[2], u), sx = 0, sy = 0;
    // shakes: the stamp, the explosion, the $26 stamp
    for (const [t0, amp] of [[T.custom + 0.12, 9], [T.explodes, 16], [T.d26, 10], [T.six, 6]]) { const v = t - t0; if (v > 0 && v < 0.35) { const k = amp * Math.exp(-v * 12); sx += Math.sin(v * 90) * k; sy += Math.cos(v * 77) * k; } }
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
  }
  function background(ctx) { ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H); if (textureCv) ctx.drawImage(textureCv, 0, 0, W, H); }
  function floor(ctx, V, n) {
    const x0 = (0 - V.x) / V.s - 40, x1 = (W - V.x) / V.s + 40, pts = [];
    for (let x = Math.floor(x0 / 30) * 30; x <= x1; x += 30) { const q = PT(V, x, 0); pts.push([q[0], q[1] + 1]); }
    ctx.save(); ctx.strokeStyle = '#4A505C'; ctx.lineWidth = Math.max(2, V.s * 0.75); ctx.lineCap = 'round'; sketchy(ctx, pts, n * 5, 0.6); ctx.stroke();
    ctx.globalAlpha = 0.3; ctx.lineWidth = Math.max(1, V.s * 0.4);
    for (let x = Math.floor(x0 / 55) * 55; x < x1; x += 55) { const q = PT(V, x, 0); ctx.beginPath(); ctx.moveTo(q[0] + 4, q[1] + 6 * V.s * 0.3); ctx.lineTo(q[0] - 10, q[1] + 24 * V.s * 0.3); ctx.stroke(); }
    ctx.restore();
  }
  const BRAND = {gpt: {color: C.gpt, text: 'TEAM GPT', textColor: '#15171C'}, claude: {color: C.fable, text: 'TEAM CLAUDE', textColor: '#FFF4E0'}};
  /* A big branded pencil, tip at (x, y), body along ang (rad), length L (px). */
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
  /* Write text with a marker (pen font), anchored at world (x, y) on its baseline. */
  function pen(ctx, V, text, x, y, size, t, t0, dur, o = {}) {
    if (t < t0) return null;
    if (o.maxW) { const w0 = penLay(text, size, t0, dur, o.align).w; if (w0 > o.maxW) size = size * o.maxW / w0; }
    const lay = penLay(text, size, t0, dur, o.align), q = PT(V, x, y);
    if (o.alpha == null || o.alpha > 0.3) reg(q[0] + lay.box.x0 * V.s, q[1] + lay.box.y0 * V.s, q[0] + lay.box.x1 * V.s, q[1] + lay.box.y1 * V.s, text);
    ctx.save(); ctx.translate(q[0], q[1]); ctx.scale(V.s, V.s); if (o.alpha != null) ctx.globalAlpha *= clamp(o.alpha);
    if (o.halo !== false) { ctx.save(); ctx.globalAlpha *= 0.9; K.penInk(ctx, lay, t, {color: C.bg, width: size * (o.weight || 0.15) + 1.6, seed: o.seed || 3}); ctx.restore(); }
    K.penInk(ctx, lay, t, {color: o.color || C.ink, width: size * (o.weight || 0.15), seed: o.seed || 3});
    ctx.restore(); return lay;
  }
  // a rough marker underline growing over dur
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

  // ------------------------------------------------------------------ scene A and C props
  function header(ctx, V, t, a) {
    if (a <= 0) return;
    ctx.save(); ctx.globalAlpha *= a;
    wtxt(ctx, V, 'GPT-6.2', HX.a, 318, 11, {font: FH, weight: 700, color: C.muted, stroke: false});
    wtxt(ctx, V, 'ASTRA', HX.a, 288, 30, {color: C.astra, swCm: 2.2, maxW: 120});
    wtxt(ctx, V, 'CLAUDE', HX.f, 318, 11, {font: FH, weight: 700, color: C.muted, stroke: false});
    wtxt(ctx, V, 'FABLE 5.2', HX.f, 288, 30, {color: C.fable, swCm: 2.2, maxW: 124});
    const q = PT(V, -2, 292); txt(ctx, 'VS', q[0], q[1], {size: 19 * V.s, color: C.yellow, rot: -0.1, sw: 2 * V.s});
    underline(ctx, V, HX.a - 46, HX.a + 46, 281, t, T.astra + 0.05, 0.4, C.astra, 11);
    underline(ctx, V, HX.f - 60, HX.f + 60, 281, t, T.claude + 0.25, 0.45, C.fable, 13);
    ctx.restore();
  }
  /* The price tag: hangs on a string under the name, pops in at t0, leaves at t1. */
  function priceTag(ctx, V, x, t, t0, t1, seed) {
    if (t < t0 || t > t1 + 0.3) return;
    const sc = popScale(t, t0) * (1 - eo(P(t, t1, t1 + 0.25))); if (sc <= 0.01) return;
    const u = t - t0, swing = 0.3 * Math.exp(-u * 2.6) * Math.sin(u * 8.5 + seed);
    const hook = PT(V, x, 278), Wt = 74 * V.s, Ht = 46 * V.s, top = PT(V, x, 252);
    ctx.save(); ctx.translate(hook[0], hook[1]); ctx.rotate(swing); ctx.scale(sc, sc); ctx.translate(-hook[0], -hook[1]);
    ctx.strokeStyle = C.muted; ctx.lineWidth = Math.max(1.5, V.s * 0.5); ctx.beginPath(); ctx.moveTo(hook[0], hook[1]); ctx.lineTo(top[0], top[1] + 4 * V.s); ctx.stroke();
    const x0 = top[0] - Wt / 2, y0 = top[1]; if (sc > 0.5) reg(x0, y0, x0 + Wt, y0 + Ht, 'price tag', 'prop');
    ctx.fillStyle = '#FFF4E0'; ctx.strokeStyle = C.bg; ctx.lineWidth = Math.max(3, V.s * 1.1);
    ctx.beginPath(); ctx.moveTo(x0 + Wt * 0.22, y0); ctx.lineTo(x0 + Wt * 0.78, y0); ctx.lineTo(x0 + Wt, y0 + Ht * 0.3); ctx.lineTo(x0 + Wt, y0 + Ht); ctx.lineTo(x0, y0 + Ht); ctx.lineTo(x0, y0 + Ht * 0.3); ctx.closePath();
    ctx.fill(); ctx.stroke(); ctx.strokeStyle = C.ink; ctx.lineWidth = Math.max(1.5, V.s * 0.45); ctx.stroke();
    ctx.fillStyle = C.bg; ctx.beginPath(); ctx.arc(top[0], y0 + 5 * V.s, 2.6 * V.s, 0, 7); ctx.fill();
    ctx.fillStyle = C.note; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.font = `800 ${15 * V.s}px ${FS}`; ctx.fillText('$8 in', top[0], y0 + 22 * V.s);
    ctx.font = `800 ${15 * V.s}px ${FS}`; ctx.fillText('$40 out', top[0], y0 + 37 * V.s);
    ctx.font = `700 ${7 * V.s}px ${FH}`; ctx.fillStyle = '#5A554C'; ctx.fillText('per 1M tokens', top[0], y0 + 45 * V.s);
    ctx.restore();
  }
  function crate(ctx, V, t, n) {
    const t0 = T.finish, tl = T.same1b, gone = T.astra - 0.32;
    if (t < t0 || t > gone + 0.3) return;
    const hgt = t < tl ? lerp(300, 0, ei(P(t, t0, tl))) : 0, sq = t > tl ? 1 - 0.14 * Math.exp(-(t - tl) * 10) * Math.cos((t - tl) * 30) : 1;
    const fade = 1 - sm((t - gone) / 0.22), grow = 1 + 0.25 * sm((t - gone) / 0.22);
    const w = 56 * grow, h = 42 / sq * grow, b = PT(V, -w / 2 + 0, hgt), tr = PT(V, w / 2, hgt + h * sq);
    ctx.save(); ctx.globalAlpha *= fade;
    const x = b[0], y = tr[1], ww = tr[0] - b[0], hh = b[1] - tr[1];
    ctx.fillStyle = '#3A2F24'; ctx.strokeStyle = C.ink; ctx.lineWidth = Math.max(2, V.s * 0.75); ctx.lineJoin = 'round';
    sketchy(ctx, boxPts(x, y, ww, hh), n * 3 + 5, 0.9, true); ctx.fill(); ctx.stroke();
    ctx.globalAlpha *= 0.55; ctx.beginPath(); ctx.moveTo(x + ww * 0.06, y + hh * 0.08); ctx.lineTo(x + ww * 0.94, y + hh * 0.92); ctx.moveTo(x + ww * 0.94, y + hh * 0.08); ctx.lineTo(x + ww * 0.06, y + hh * 0.92); ctx.stroke(); ctx.globalAlpha /= 0.55;
    if (t >= T.job - 0.05) { const s = popScale(t, T.job - 0.05); ctx.save(); ctx.translate(x + ww / 2, y + hh * 0.62); ctx.scale(s, s);
      ctx.fillStyle = '#FFF4E0'; ctx.strokeStyle = C.bg; rr(ctx, -ww * 0.44, -hh * 0.34, ww * 0.88, hh * 0.42, 4); ctx.fill();
      ctx.font = `800 ${11 * V.s}px ${FS}`; ctx.textAlign = 'center'; ctx.fillStyle = C.note; ctx.fillText('SAME JOB', 0, -hh * 0.04); ctx.restore(); }
    ctx.restore();
    dust(ctx, V, [0, 0], t, tl, 56);
  }
  function equalsSix(ctx, V, t, n) {
    const gone = T.astra - 0.3, a = 1 - sm((t - gone) / 0.25); if (a <= 0) return;
    ctx.save(); ctx.globalAlpha *= a;
    if (t >= T.price + 0.1) {
      pen(ctx, V, '=', 0, 226, 34, t, T.price + 0.1, 0.3, {color: C.yellow, weight: 0.2});
      if (t >= T.yet) { const u = eo(P(t, T.yet, T.yet + 0.3)); const pts = []; for (let i = 0; i <= 10 * u; i++) { const q = PT(V, -20 + i * 4, 232 + (i % 2 ? 9 : -6)); pts.push([q[0], q[1]]); }
        if (pts.length > 1) { ctx.strokeStyle = C.red; ctx.lineWidth = Math.max(3, V.s * 1.4); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; sketchy(ctx, pts, 77, 0.6); ctx.stroke(); } }
    }
    if (t >= T.six) { const q = PT(V, 0, 178), s = popScale(t, T.six); txt(ctx, '6×', q[0], q[1], {size: 54 * V.s, color: C.red, scale: s, rot: -0.06, sw: 3 * V.s}); sparkles(ctx, V, [0, 196], t, T.six, C.red, 22);
      pen(ctx, V, 'the cost', 0, 156, 12, t, T.six + 0.25, 0.5, {color: C.ink}); }
    ctx.restore();
  }
  // Astra's crown: on her head from "first" until the stamp knocks it off; then it rolls to the floor
  const CROWN = {w: 26, h: 15};
  function crownPts(s) { const w = CROWN.w * s, h = CROWN.h * s; return [[-w / 2, 0], [w / 2, 0], [w / 2, -h], [w * 0.25, -h * 0.45], [0, -h * 1.05], [-w * 0.25, -h * 0.45], [-w / 2, -h]]; }
  function drawCrownAt(ctx, x, y, ang, s, sc = 1) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(sc, sc);
    const pts = crownPts(s); ctx.lineJoin = 'round';
    ctx.fillStyle = C.bg; ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.lineWidth = 3 * s; ctx.strokeStyle = C.bg; ctx.stroke();
    ctx.fillStyle = C.yellow; ctx.fill(); ctx.strokeStyle = '#7A5A10'; ctx.lineWidth = Math.max(1.5, 0.7 * s); ctx.stroke();
    ctx.fillStyle = C.red; for (const p of [[0, -0.55], [-0.3, -0.25], [0.3, -0.25]]) { ctx.beginPath(); ctx.arc(p[0] * CROWN.w * s * 0.6, p[1] * CROWN.h * s, 1.6 * s, 0, 7); ctx.fill(); }
    ctx.restore();
  }
  const CROWN_FALL = {x: -48, start: null, tf: 0};
  function headCircle(pos, V) { // the drawn head (as stickman.js draws it): screen centre, radius, up
    const hd = K.get(pos, K.I.head), ht = K.get(pos, K.I.headTop), up = norm(sub(ht, hd));
    let hf = [pos.hf[0], pos.hf[1], pos.hf[2]]; const d = hf[0] * up[0] + hf[1] * up[1] + hf[2] * up[2]; hf = norm(sub(hf, mul(up, d)));
    const c3 = add(add(L3(hd, ht, 0.52), mul(hf, 1.6)), mul(up, 0.5)), q = PT(V, c3[0], c3[1], c3[2]), q2 = PT(V, c3[0] + up[0] * 10, c3[1] + up[1] * 10, c3[2] + up[2] * 10);
    const ux = q2[0] - q[0], uy = q2[1] - q[1], ul = Math.hypot(ux, uy) || 1;
    return {x: q[0], y: q[1], z: q[2], r: 16 * V.s, ux: ux / ul, uy: uy / ul, c3, up};
  }
  function crownOnHead(pos, V) { // {x, y, ang}: the crown's base sits on top of the head circle
    const h = headCircle(pos, V), k = h.r * 0.9;
    return {x: h.x + h.ux * k, y: h.y + h.uy * k, z: h.z + 1, ang: Math.atan2(h.ux, -h.uy)};
  }
  function crownLoose(ctx, V, t) { // knocked off by the stamp: hops up, tumbles, lands on its side and settles
    const t0 = T.custom + 0.15; if (t < t0) return;
    if (!CROWN_FALL.start) { const h = headCircle(pose('a', 'A', t0, K.newPose()), V);
      CROWN_FALL.start = add(h.c3, mul(h.up, 15)); const y0 = CROWN_FALL.start[1], v0 = 70, g = 980;
      CROWN_FALL.tf = (v0 + Math.sqrt(v0 * v0 + 2 * g * y0)) / g; }
    const st = CROWN_FALL.start, u = t - t0, tf = CROWN_FALL.tf;
    let x, y, ang;
    if (u < tf) { x = lerp(st[0], CROWN_FALL.x, u / tf); y = Math.max(0, st[1] + 70 * u - 490 * u * u); ang = lerp(0, 2 * Math.PI + 0.3, u / tf); }
    else { const v = u - tf; x = CROWN_FALL.x; y = 9 * Math.exp(-v * 6) * Math.abs(Math.sin(v * 12)); ang = 0.3 + 0.22 * Math.exp(-v * 5) * Math.sin(v * 14); }
    // resting tilted on one corner of its base: lift by the corner's drop
    const q = PT(V, x, y + Math.abs(Math.sin(ang)) * CROWN.w * 0.5);
    drawCrownAt(ctx, q[0], q[1], ang, V.s, 1);
    if (u > tf) dust(ctx, V, [x, 0], t, t0 + tf, 22);
  }
  function hundred(ctx, V, t) {
    const gone = T.standard - 0.6, a = 1 - sm((t - gone) / 0.3); if (t < T.hundred - 0.02 || a <= 0) return;
    ctx.save(); ctx.globalAlpha *= a;
    const pulse = 1 + 0.12 * Math.exp(-Math.max(0, t - T.h100) * 6) * (t > T.h100 ? Math.sin((t - T.h100) * 14) : 0);
    const q = PT(V, MARK.a, 240); txt(ctx, '100%', q[0], q[1], {size: 46 * V.s, color: C.mint, scale: popScale(t, T.hundred - 0.02) * pulse, sw: 3 * V.s});
    sparkles(ctx, V, [MARK.a, 256], t, T.hundred, C.mint, 30);
    pen(ctx, V, 'on ARC-AGI-3', MARK.a, 217, 11.5, t, T.arc, 0.6, {color: C.ink, maxW: 110});
    if (t >= T.custom) { const u = t - T.custom, s = u < 0.12 ? lerp(3, 1, u / 0.12) : 1; const st = PT(V, MARK.a + 54, 264);
      txt(ctx, '*', st[0] + 4 * V.s, st[1] + 30 * V.s, {size: 58 * V.s, color: C.red, scale: s, rot: 0.2, sw: 2.8 * V.s, reg: s < 1.05});
      pen(ctx, V, '*custom setup', MARK.a, 201, 12, t, T.custom + 0.2, 0.6, {color: C.red, maxW: 104}); }
    ctx.restore();
  }
  function leaderboard(ctx, V, t, n) {
    const t0 = T.ranked - 0.05, gone = T.standard - 0.6; if (t < t0) return; const a = 1 - sm((t - gone) / 0.3); if (a <= 0) return;
    const cx = 86, s = popScale(t, t0), tl = PT(V, cx - 64, 276), br = PT(V, cx + 64, 200);
    ctx.save(); ctx.globalAlpha *= a; const mx = (tl[0] + br[0]) / 2, my = (tl[1] + br[1]) / 2; ctx.translate(mx, my); ctx.scale(s, s); ctx.translate(-mx, -my);
    if (s > 0.6) reg(tl[0], tl[1], br[0], br[1], 'leaderboard', 'prop'); ctx.fillStyle = C.panel; ctx.strokeStyle = C.ink; ctx.lineWidth = Math.max(2, V.s * 0.7); sketchy(ctx, boxPts(tl[0], tl[1], br[0] - tl[0], br[1] - tl[1]), n * 3 + 9, 0.8, true); ctx.fill(); ctx.stroke();
    const row = (y, rank, name, col, hi) => { const q = PT(V, cx - 56, y); txt(ctx, rank, q[0], q[1], {size: 16 * V.s, color: hi ? C.yellow : C.muted, align: 'left', stroke: false});
      const q2 = PT(V, cx - 36, y); txt(ctx, name, q2[0], q2[1], {size: 16 * V.s, color: col, align: 'left', stroke: false}); };
    const qt = PT(V, cx, 262); txt(ctx, 'ARC-AGI-3 LEADERBOARD', qt[0], qt[1], {size: 8.5 * V.s, font: FH, weight: 800, color: C.muted, stroke: false});
    row(239, '#1', 'FABLE 5.2', C.fable, true); row(214, '#2', 'ASTRA', C.astra, false);
    ctx.restore();
  }
  function eraserSweep(ctx, V, t, t0, y0, y1) { // a block eraser sweeping across the top of the board
    const u = P(t, t0, t0 + 0.38); if (u <= 0 || u >= 1) return;
    const x = lerp(-140, W + 140, eo(u)), y = lerp(PT(V, 0, y0)[1], PT(V, 0, y1)[1], 0.5) + Math.sin(u * 30) * 50;
    ctx.save(); ctx.translate(x, y); ctx.rotate(-0.35 + Math.sin(u * 30) * 0.15);
    ctx.fillStyle = '#F2D7DF'; ctx.strokeStyle = C.bg; ctx.lineWidth = 6; rr(ctx, -70, -34, 140, 68, 12); ctx.stroke(); ctx.fill();
    ctx.fillStyle = '#4C6FA8'; rr(ctx, -70, -34, 140, 30, 10); ctx.fill(); ctx.strokeStyle = C.ink; ctx.lineWidth = 2.5; rr(ctx, -70, -34, 140, 68, 12); ctx.stroke();
    ctx.restore();
    ctx.save(); ctx.fillStyle = '#C9C4BA'; ctx.globalAlpha = 0.6; for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.arc(x - 60 - rnd(i, 3) * 90, y + 40 + rnd(i, 7) * 50, 3 + rnd(i, 9) * 3, 0, 7); ctx.fill(); } ctx.restore();
  }
  function chart(ctx, V, t, cx, title, tTitle, tDur, fv, tf, av, ta, gone, n) {
    if (t < tTitle) return; const a = 1 - sm((t - gone) / 0.3); if (a <= 0) return;
    ctx.save(); ctx.globalAlpha *= a;
    pen(ctx, V, title, cx, 302, 14, t, tTitle, tDur, {color: C.ink, maxW: 128});
    const base = 198, bl = PT(V, cx - 50, base), br = PT(V, cx + 50, base);
    ctx.strokeStyle = C.muted; ctx.lineWidth = Math.max(2, V.s * 0.6); ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(bl[0], bl[1]); ctx.lineTo(br[0], br[1]); ctx.stroke();
    const bar = (x, v, t0, col, txtCol) => { const u = eback(P(t, t0, t0 + 0.42)); if (t < t0) return; const h = v * 0.98 * u;
      const p0 = PT(V, x - 16, base), p1 = PT(V, x + 16, base + h);
      ctx.fillStyle = col; ctx.strokeStyle = C.bg; ctx.lineWidth = Math.max(2, V.s * 0.8); sketchy(ctx, boxPts(p0[0], p1[1], p1[0] - p0[0], p0[1] - p1[1], 2), n * 7 + x | 0, 0.5, true); ctx.fill(); ctx.stroke();
      const q = PT(V, x, base + h + 4); txt(ctx, String(Math.round(v * clamp(u, 0, 1))), q[0], q[1], {size: 18 * V.s, color: txtCol, sw: 2.2 * V.s}); };
    bar(cx - 21, av, ta, '#DCE3EC', C.astra); bar(cx + 21, fv, tf, C.fable, C.fable);
    const la = PT(V, cx - 20, base - 9), lf = PT(V, cx + 20, base - 9);
    ctx.restore();
  }
  function terminalWin(ctx, V, x, y, t, s0, n) {
    const w = 100, h = 62, tl = PT(V, x - w / 2, y + h / 2), br = PT(V, x + w / 2, y - h / 2), s = s0;
    ctx.save(); const mx = (tl[0] + br[0]) / 2, my = (tl[1] + br[1]) / 2; ctx.translate(mx, my); ctx.scale(s, s); ctx.translate(-mx, -my);
    reg(tl[0], tl[1], br[0], br[1], 'terminal', 'prop'); ctx.fillStyle = C.term; ctx.strokeStyle = C.ink; ctx.lineWidth = Math.max(2, V.s * 0.7); sketchy(ctx, boxPts(tl[0], tl[1], br[0] - tl[0], br[1] - tl[1]), n * 5 + 21, 0.7, true); ctx.fill(); ctx.stroke();
    const bh = 9 * V.s; ctx.fillStyle = '#2A2F38'; ctx.fillRect(tl[0] + 2, tl[1] + 2, br[0] - tl[0] - 4, bh);
    [C.red, C.yellow, C.green].forEach((c, i) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(tl[0] + (7 + i * 6) * V.s, tl[1] + bh / 2 + 2, 1.9 * V.s, 0, 7); ctx.fill(); });
    ctx.font = `600 ${15 * V.s}px ${FM}`; ctx.fillStyle = C.mint; ctx.textAlign = 'left'; ctx.fillText('>_', tl[0] + 7 * V.s, tl[1] + bh + 20 * V.s);
    if (Math.floor(t * 3) % 2 === 0) ctx.fillRect(tl[0] + 31 * V.s, tl[1] + bh + 8 * V.s, 8 * V.s, 14 * V.s);
    ctx.font = `600 ${8 * V.s}px ${FM}`; ctx.fillStyle = '#8B97A6'; ctx.fillText('tests passed', tl[0] + 7 * V.s, tl[1] + bh + 38 * V.s);
    ctx.restore();
  }
  function codingRound(ctx, V, t, n) {
    const t0 = T.agentic - 0.05; if (t < t0) return;
    const titleA = 1 - sm((t - (T.terminal - 0.35)) / 0.2);
    if (titleA > 0) { ctx.save(); ctx.globalAlpha *= titleA; pen(ctx, V, 'AGENTIC CODING', 0, 298, 15, t, t0, 0.55, {color: C.ink, maxW: 200}); ctx.restore(); }
    // 49% each
    const a49 = 1 - sm((t - (T.terminal - 0.3)) / 0.25);
    if (t >= T.n49 && a49 > 0) { ctx.save(); ctx.globalAlpha *= a49; const s = popScale(t, T.n49);
      const qa = PT(V, MARK.a, 226), qf = PT(V, MARK.f, 226);
      txt(ctx, '49%', qa[0], qa[1], {size: 38 * V.s, color: C.astra, scale: s, sw: 2.6 * V.s}); txt(ctx, '49%', qf[0], qf[1], {size: 38 * V.s, color: C.fable, scale: s, sw: 2.6 * V.s});
      if (t > T.n49 + 0.25) { const qe = PT(V, 0, 230); txt(ctx, '=', qe[0], qe[1], {size: 38 * V.s, color: C.yellow, scale: popScale(t, T.n49 + 0.25), sw: 2.4 * V.s}); }
      if (t > T.each - 0.05) pen(ctx, V, 'dead heat!', 0, 268, 13, t, T.each - 0.05, 0.5, {color: C.yellow});
      ctx.restore(); }
    // Terminal work: the window pops in the middle, then slides over to Astra
    if (t >= T.terminal - 0.05) {
      pen(ctx, V, 'TERMINAL WORK', 0, 298, 15, t, T.terminal - 0.05, 0.55, {color: C.ink, maxW: 200});
      const u = eback(P(t, T.aTakes, T.aTakes + 0.38)), x = lerp(0, MARK.a, u);
      terminalWin(ctx, V, x, 236, t, popScale(t, T.terminal + 0.05), n);
      check(ctx, V, MARK.a + 56, 270, 22, t, T.aTakes + 0.42);
    }
  }

  // ------------------------------------------------------------------ scene B props
  const DESKW = 92, DESKH = 74, LID = {w: 30, h: 19, y: 77};
  function chairBack(ctx, V, cx, n) {
    const tl = PT(V, cx - 20, 98), br = PT(V, cx + 20, 46);
    ctx.save(); ctx.fillStyle = '#2B2F38'; ctx.strokeStyle = '#59606C'; ctx.lineWidth = Math.max(2, V.s * 0.7);
    sketchy(ctx, boxPts(tl[0], tl[1], br[0] - tl[0], br[1] - tl[1]), n * 3 + cx | 0, 0.6, true); ctx.fill(); ctx.stroke(); ctx.restore();
  }
  function deskFront(ctx, V, cx, n) {
    const tl = PT(V, cx - DESKW / 2, DESKH), br = PT(V, cx + DESKW / 2, 0), top = PT(V, cx - DESKW / 2 - 4, DESKH + 3);
    ctx.save(); ctx.lineJoin = 'round';
    ctx.fillStyle = C.desk; ctx.strokeStyle = C.ink; ctx.lineWidth = Math.max(2, V.s * 0.75);
    sketchy(ctx, boxPts(tl[0], tl[1], br[0] - tl[0], br[1] - tl[1]), n * 3 + 31 + cx | 0, 0.7, true); ctx.fill(); ctx.stroke();
    const tw = (DESKW + 8) * V.s, th = 4 * V.s; ctx.fillStyle = '#343943'; sketchy(ctx, boxPts(top[0], top[1], tw, th, 2), n * 3 + 37 + cx | 0, 0.5, true); ctx.fill(); ctx.stroke();
    // a drawer line and a knob
    ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.moveTo(tl[0] + 8 * V.s, tl[1] + 20 * V.s); ctx.lineTo(br[0] - 8 * V.s, tl[1] + 20 * V.s); ctx.stroke(); ctx.globalAlpha = 1;
    ctx.restore();
  }
  function laptop(ctx, V, cx, who, n, t) {
    const tl = PT(V, cx - LID.w / 2, LID.y + LID.h), br = PT(V, cx + LID.w / 2, LID.y);
    ctx.save(); ctx.lineJoin = 'round'; ctx.fillStyle = '#3B414C'; ctx.strokeStyle = C.ink; ctx.lineWidth = Math.max(2, V.s * 0.7);
    rr(ctx, tl[0], tl[1], br[0] - tl[0], br[1] - tl[1], 3 * V.s); ctx.fill(); ctx.stroke();
    const base = PT(V, cx - LID.w / 2 - 5, LID.y); ctx.fillStyle = '#2E333C'; rr(ctx, base[0], base[1] - 1.2 * V.s, (LID.w + 10) * V.s, 2.6 * V.s, 1.2 * V.s); ctx.fill(); ctx.stroke();
    // the sticker on the lid
    const c = PT(V, cx, LID.y + LID.h * 0.52), b = who === 'a' ? BRAND.gpt : BRAND.claude;
    ctx.fillStyle = b.color; ctx.beginPath(); ctx.arc(c[0], c[1], 7.4 * V.s, 0, 7); ctx.fill();
    ctx.font = `800 ${(who === 'a' ? 5.2 : 3.9) * V.s}px ${FS}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = b.textColor; ctx.fillText(who === 'a' ? 'GPT' : 'CLAUDE', c[0], c[1] + 0.2 * V.s);
    // typing glow and speed lines from the busy laptop
    if (who === 'f' && t > T.fTypes - 0.2 && t < T.explodes) { ctx.strokeStyle = C.yellow; ctx.lineWidth = Math.max(2, V.s * 0.6); ctx.globalAlpha = 0.8;
      for (let i = 0; i < 3; i++) { const ph = (t * 3 + i / 3) % 1, y = tl[1] + (br[1] - tl[1]) * (0.25 + i * 0.25); ctx.beginPath(); ctx.moveTo(tl[0] - (6 + ph * 14) * V.s, y); ctx.lineTo(tl[0] - (14 + ph * 14) * V.s, y); ctx.moveTo(br[0] + (6 + ph * 14) * V.s, y); ctx.lineTo(br[0] + (14 + ph * 14) * V.s, y); ctx.stroke(); } }
    ctx.restore();
  }
  // sheets of tokens flying out of Fable's laptop and piling up in front of his desk
  function buildSheets() {
    sheets = []; const t0 = T.fTypes + 0.1, t1 = T.explodes - 0.1, cx = DESK.f, heights = new Map(), g = 900;
    let i = 0;
    for (let t = t0; t < t1; t += 0.11, i++) {
      const side = i % 2 ? 1 : -1, vy = 70 + rnd(i, 2) * 90, x0 = cx + side * (LID.w / 2 + 1), y0 = LID.y + 8;
      // they land on the floor beside and in front of the desk, stacking up
      let xl = cx + side * (30 + rnd(i, 1) * 26); const bin = Math.round(xl / 7);
      const hgt = heights.get(bin) || 0; heights.set(bin, hgt + 1.3); heights.set(bin - 1, Math.max(heights.get(bin - 1) || 0, hgt * 0.75)); heights.set(bin + 1, Math.max(heights.get(bin + 1) || 0, hgt * 0.75));
      const yl = Math.min(30, hgt);
      const tf = (vy + Math.sqrt(vy * vy + 2 * g * (y0 - yl))) / g;
      sheets.push({t0: t, x0, y0, vx: (xl - x0) / tf, vy, tf, xl, yl, rot0: rnd(i, 4) * 6, spin: (rnd(i, 5) - 0.5) * 14, rest: (rnd(i, 6) - 0.5) * 0.5, g});
    }
  }
  function drawSheets(ctx, V, t, n) {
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
  function thoughtCloud(ctx, V, cx, cy, R, t, t0, t1, from) {
    const a = win(t, t0, t1, 0.15, 0.18); if (a <= 0) return; const s = popScale(t, t0) * (1 + 0.5 * sm((t - t1) / 0.18));
    if (a > 0.3) { const c0 = PT(V, cx, cy); reg(c0[0] - R * V.s * 1.6, c0[1] - R * V.s * 1.15, c0[0] + R * V.s * 1.6, c0[1] + R * V.s * 1.15, 'thought cloud', 'prop'); }
    ctx.save(); ctx.globalAlpha *= a; ctx.lineWidth = Math.max(2, V.s * 0.7); ctx.strokeStyle = C.ink; ctx.fillStyle = C.panel;
    // the little bubbles from the head
    for (let i = 0; i < 2; i++) { const p = L3(from, [cx, cy - R * 0.8, 0], 0.3 + i * 0.3), q = PT(V, p[0], p[1]); ctx.beginPath(); ctx.arc(q[0], q[1], (2.2 + i * 1.6) * V.s * s, 0, 7); ctx.fill(); ctx.stroke(); }
    const c = PT(V, cx, cy); ctx.translate(c[0], c[1]); ctx.scale(s, s);
    ctx.beginPath(); const lobes = 9; for (let i = 0; i < lobes; i++) { const an = i / lobes * Math.PI * 2, r = R * V.s * (1 + 0.1 * Math.sin(i * 2.3)); const x = Math.cos(an) * r * 1.25, y = Math.sin(an) * r * 0.82; ctx.moveTo(x + r * 0.42, y); ctx.arc(x, y, r * 0.42, 0, 7); }
    ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.ellipse(0, 0, R * V.s * 1.25, R * V.s * 0.82, 0, 0, 7); ctx.fill();
    ctx.restore();
  }
  // the receipt: a paper strip printed out of Fable's laptop, arcing out and piling on the floor
  const RCPT = [[0, 0], [14, 6], [30, 11], [46, 10], [58, 0], [66, -24], [70, -52], [71, -70], [94, -69.5], [73, -64.5], [96, -59.5], [75, -54.5], [98, -49.5], [77, -44.5], [99, -39.5]];
  let rcptAcc = null;
  function receiptPath(x0, y0, Lshow) {
    if (!rcptAcc) { rcptAcc = [0]; for (let i = 1; i < RCPT.length; i++) rcptAcc.push(rcptAcc[i - 1] + Math.hypot(RCPT[i][0] - RCPT[i - 1][0], RCPT[i][1] - RCPT[i - 1][1])); }
    const pts = [[x0, y0]];
    for (let i = 1; i < RCPT.length; i++) {
      if (rcptAcc[i] >= Lshow) { const u = (Lshow - rcptAcc[i - 1]) / (rcptAcc[i] - rcptAcc[i - 1]); pts.push([x0 + lerp(RCPT[i - 1][0], RCPT[i][0], u), y0 + lerp(RCPT[i - 1][1], RCPT[i][1], u)]); break; }
      pts.push([x0 + RCPT[i][0], y0 + RCPT[i][1]]);
    }
    return pts;
  }
  function strip(ctx, V, pts, wid, seed, marks = true) {
    if (pts.length < 2) return; const sp = pts.map(p => { const q = PT(V, p[0], p[1]); return [q[0], q[1]]; });
    ctx.save(); ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
    ctx.strokeStyle = C.bg; ctx.lineWidth = (wid + 2.6) * V.s; ctx.beginPath(); sp.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.stroke();
    ctx.strokeStyle = C.ink; ctx.lineWidth = (wid + 1.0) * V.s; ctx.stroke();
    ctx.strokeStyle = C.paper; ctx.lineWidth = wid * V.s; ctx.stroke();
    if (marks) { ctx.strokeStyle = C.paperLine; ctx.lineWidth = Math.max(1, V.s * 0.5); let acc = 0;
      for (let i = 1; i < sp.length; i++) { const a = sp[i - 1], b = sp[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / (d || 1), ny = (b[0] - a[0]) / (d || 1);
        for (let k = (6 * V.s - acc % (6 * V.s)); k < d; k += 6 * V.s) { const x = a[0] + (b[0] - a[0]) * k / d, y = a[1] + (b[1] - a[1]) * k / d, l = wid * V.s * (0.18 + 0.22 * rnd(seed, (acc + k) | 0));
          ctx.beginPath(); ctx.moveTo(x - nx * l, y - ny * l); ctx.lineTo(x + nx * l * 0.6, y + ny * l * 0.6); ctx.stroke(); }
        acc += d; } }
    ctx.restore();
  }
  function bill(ctx, V, t) {
    if (t < T.explodes - 0.04) return; const L = rcptAcc ? rcptAcc[rcptAcc.length - 1] : 400;
    const grow = Math.min(9999, (t - (T.explodes - 0.04)) * 520);
    strip(ctx, V, receiptPath(DESK.f + LID.w / 2 + 1, LID.y + 4, grow), 14, 5);
    if (t < T.explodes + 0.35) sparkles(ctx, V, [DESK.f + 30, LID.y + 12], t, T.explodes, C.yellow, 16);
  }

  // ------------------------------------------------------------------ the scenes
  function drawCharacter(ctx, V, t, who, sc, n, extra = {}) {
    const p = pose(who, sc, t, tmp[who]), raw = RAW[sc][who];
    let dyn = sc === 'A' && t < T.drawEnd + 0.05 ? null : K.dynamics(raw, t);
    if (dyn && sc === 'A') { const al = t - T.alive; if (al > 0 && al < 0.8) dyn.squash *= 1 - 0.16 * Math.exp(-al * 5.5) * Math.cos(al * 24); }
    const st = Object.assign({}, who === 'a' ? ASTRA : FABLE, {face: faceAt(who, sc, t), time: t, extras: extra.extras || [], props: extra.props || []});
    if (sc === 'A' && t < T.drawEnd) st.reveal = clamp(t / T.drawEnd, 0, 0.999);
    const o = K.draw(ctx, p, V, st, n + (who === 'f' ? 7 : 0), dyn);
    return {o, p};
  }
  function sceneA(ctx, V, t, n) {
    REG.view = V; REG.scene = 'A'; background(ctx); floor(ctx, V, n);
    header(ctx, V, t, 1 - sm((t - (T.standard - 0.5)) / 0.3));
    hundred(ctx, V, t); leaderboard(ctx, V, t, n);
    chart(ctx, V, t, MARK.a, 'STANDARD TEST', T.standard - 0.1, 0.6, 81, T.n81, 70, T.n70, T.agentic - 0.35, n);
    chart(ctx, V, t, MARK.f, 'INTELLIGENCE INDEX', T.overall, 0.85, 65, T.n65, 62, T.n62, T.agentic - 0.35, n);
    codingRound(ctx, V, t, n);
    equalsSix(ctx, V, t, n);
    priceTag(ctx, V, MARK.a, t, T.same - 0.1, T.astra - 0.5, 0.3); priceTag(ctx, V, MARK.f, t, T.same, T.astra - 0.45, 1.7);
    // the characters, with Astra's crown riding on her head
    const crownOn = t >= T.first && t < T.custom + 0.15;
    const ex = crownOn ? [{z: 0, draw: c => { const cr = crownOnHead(tmp.a, V); drawCrownAt(c, cr.x, cr.y, cr.ang, V.s, popScale(t, T.first)); }}] : [];
    if (crownOn) ex[0].z = crownOnHead(pose('a', 'A', t, K.newPose()), V).z;
    const A = drawCharacter(ctx, V, t, 'a', 'A', n, {extras: ex});
    const F = drawCharacter(ctx, V, t, 'f', 'A', n);
    if (crownOn) sparkles(ctx, V, [MARK.a, 205], t, T.first, C.yellow, 14);
    crownLoose(ctx, V, t);
    crate(ctx, V, t, n);
    // the two team pencils draw the two of them, then fly away
    pencils(ctx, V, t, A.o.pen, F.o.pen);
    eraserSweep(ctx, V, t, T.standard - 0.62, 330, 200);
    eraserSweep(ctx, V, t, T.agentic - 0.4, 330, 200);
  }
  const PEN_OUT = 0.32, penEnd = {};
  function penEndAt(who, V) { // the screen point where a pencil finishes drawing its character
    const key = who + V.x.toFixed(1) + ':' + V.s.toFixed(3) + ':' + V.y.toFixed(1);
    if (!penEnd[key]) { const c = document.createElement('canvas'); c.width = W; c.height = H;
      const o = K.draw(c.getContext('2d'), pose(who, 'A', T.drawEnd - 0.002, K.newPose()), V, Object.assign({}, who === 'a' ? ASTRA : FABLE, {reveal: 0.999, face: 'neutral'}), 0, null);
      penEnd[key] = o.pen || PT(V, who === 'a' ? MARK.a : MARK.f, 175); }
    return penEnd[key];
  }
  function pencils(ctx, V, t, penA, penF) {
    if (t > T.drawEnd + PEN_OUT) return;
    const L = 128 * V.s * 0.9, s = V.s * 0.9 * 1.9, wob = Math.sin(t * 11) * 0.05;
    const drawing = t < T.drawEnd, fly = ei(P(t, T.drawEnd, T.drawEnd + PEN_OUT));
    const a = drawing && penA ? penA : penEndAt('a', V), f = drawing && penF ? penF : penEndAt('f', V);
    brandPencil(ctx, lerp(a[0], -260, fly), lerp(a[1], -160, fly), -Math.PI + 1.08 + wob - 0.5 * fly, L, s, BRAND.gpt);
    brandPencil(ctx, lerp(f[0], W + 260, fly), lerp(f[1], -160, fly), -1.08 - wob + 0.5 * fly, L, s, BRAND.claude);
  }
  function sceneB(ctx, V, t, n) {
    REG.view = V; REG.scene = 'B'; background(ctx); floor(ctx, V, n);
    // title card for the weird part
    const ta = win(t, T.weird - 0.05, T.fTypes - 0.1, 0.12, 0.2);
    if (ta > 0) { ctx.save(); ctx.globalAlpha *= ta; const wob = Math.sin(t * 9) * 0.05; txt(ctx, "HERE'S THE", 500, 430, {size: 70, color: C.ink, rot: wob, sw: 11}); txt(ctx, 'WEIRD PART', 500, 560, {size: 128, color: C.yellow, rot: -wob, sw: 15, scale: popScale(t, T.weird - 0.05) || 1}); ctx.restore(); }
    chairBack(ctx, V, DESK.a, n); chairBack(ctx, V, DESK.f, n);
    drawCharacter(ctx, V, t, 'a', 'B', n); drawCharacter(ctx, V, t, 'f', 'B', n);
    for (const [cx, who] of [[DESK.a, 'a'], [DESK.f, 'f']]) { deskFront(ctx, V, cx, n); laptop(ctx, V, cx, who, n, t); }
    drawSheets(ctx, V, t, n); bill(ctx, V, t);
    // typing speed, finish times, overthinking, the bill
    const tsA = 1 - sm((t - T.yet2) / 0.25);
    if (tsA > 0) pen(ctx, V, 'TYPING SPEED', 0, 216, 12, t, T.fTypes + 0.15, 0.5, {color: C.ink, alpha: tsA, maxW: 96});
    const fv = clamp(0.93 + Math.sin(t * 37) * 0.04 + Math.sin(t * 13) * 0.03, 0, 1) * eo(P(t, T.fTypes, T.fTypes + 0.5)), av = 0.34 * eo(P(t, T.fTypes, T.fTypes + 0.9));
    gauge(ctx, V, DESK.f, 172, fv, t, T.fTypes, T.yet2 + 0.15, C.red, 'FAST'); gauge(ctx, V, DESK.a, 172, av, t, T.fTypes + 0.15, T.yet2 + 0.15, C.green, 'CALM');
    stopwatch(ctx, V, DESK.a + 10, 214, '17 MIN', C.mint, t, T.first2 - 0.1, T.explodes - 0.3, true);
    if (t < T.explodes - 0.05) check(ctx, V, DESK.a + 44, 232, 15, t, T.first2 + 0.1);
    const mins = Math.min(40, Math.round(17 + (t - (T.first2 - 0.1)) * 20));
    stopwatch(ctx, V, DESK.f + 10, 184, (t < T.first2 + 1.0 ? mins : 40) + ' MIN', C.fable, t, T.first2 - 0.1, T.because2, false);
    // overthinking: one step after another in a cloud over Fable
    thoughtCloud(ctx, V, DESK.f, 194, 24, t, T.because2, T.explodes - 0.02, [DESK.f, 146, 0]);
    const steps = ['STEP 1?', 'STEP 2?', 'STEP 3?!', 'STEP 47?!'];
    steps.forEach((s, i) => { const t0 = T.because2 + 0.15 + i * 0.42, t1 = i < 3 ? t0 + 0.42 : T.explodes; if (t >= t0 && t < t1) { const q = PT(V, DESK.f, 190); txt(ctx, s, q[0], q[1], {size: 11 * V.s, color: i === 3 ? C.red : C.note, scale: popScale(t, t0), stroke: false}); } });
    // the bill
    pen(ctx, V, 'MAX EFFORT', DESK.f + 16, 232, 10, t, T.max - 0.05, 0.5, {color: C.yellow});
    pen(ctx, V, '1 heavy task =', DESK.f + 16, 214, 9, t, T.heavy, 0.6, {color: C.ink});
    if (t >= T.d26 - 0.03) { const u = t - (T.d26 - 0.03), s = u < 0.12 ? lerp(2.4, 1, u / 0.12) : 1, q = PT(V, DESK.f + 16, 170); txt(ctx, '$26', q[0], q[1], {size: 34 * V.s, color: C.red, scale: s, rot: -0.08, sw: 2.4 * V.s, reg: s < 1.05}); }
    if (t >= T.d4 - 0.03) { const q = PT(V, DESK.a - 8, 214); txt(ctx, '$4', q[0], q[1], {size: 34 * V.s, color: C.mint, scale: popScale(t, T.d4 - 0.03), rot: 0.06, sw: 2.4 * V.s}); sparkles(ctx, V, [DESK.a - 8, 226], t, T.d4, C.mint, 22);
      const g = Math.min(24, (t - T.d4 + 0.03) * 160); strip(ctx, V, [[DESK.a - LID.w / 2 - 1, LID.y + 6], [DESK.a - LID.w / 2 - 1 - g * 0.35, LID.y + 6 + g * 0.2], [DESK.a - LID.w / 2 - 1 - g * 0.6, LID.y + 6 - g * 0.3]], 10, 9, true); }
  }
  function sceneC(ctx, V, t, n) {
    REG.view = V; REG.scene = 'C'; background(ctx); floor(ctx, V, n);
    header(ctx, V, t, sm((t - (TR.bc0 + 0.25)) / 0.3));
    const vg = 1 - sm((t - (T.same2 - 0.38)) / 0.22);
    if (vg > 0) { ctx.save(); ctx.globalAlpha *= vg;
      pen(ctx, V, 'HARDEST', HX.f, 266, 14, t, T.hardest - 0.05, 0.32, {color: C.ink}); pen(ctx, V, 'REASONING', HX.f, 248, 14, t, T.hardest + 0.25, 0.4, {color: C.ink, maxW: 110});
      pen(ctx, V, 'AGENTS ON', HX.a, 266, 14, t, T.agents - 0.05, 0.3, {color: C.ink}); pen(ctx, V, 'A BUDGET', HX.a, 248, 14, t, T.agents + 0.22, 0.32, {color: C.ink});
      trophy(ctx, V, MARK.f, 214, t, T.vF - 0.04, C.fable, 1.3); trophy(ctx, V, MARK.a, 214, t, T.vA - 0.04, C.astra, 1.3);
      ctx.restore(); }
    priceTag(ctx, V, MARK.a, t, T.same2 - 0.05, DUR + 1, 0.9); priceTag(ctx, V, MARK.f, t, T.same2 + 0.05, DUR + 1, 2.3);
    drawCharacter(ctx, V, t, 'a', 'C', n); drawCharacter(ctx, V, t, 'f', 'C', n);
    // very different receipts: one runs to the floor and piles up, one is a stub
    if (t >= T.very - 0.05) {
      const g = (t - (T.very - 0.05)) * 380, xf = MARK.f + 24, yf = 207;
      const pts = [[xf, yf]]; const segs = [[xf + 4, 200], [xf + 8, 120], [xf + 10, 40], [xf + 12, 4], [xf + 30, 2.2], [xf + 48, 3], [xf + 34, 5], [xf + 50, 6.5]];
      let acc = 0; for (const s of segs) { const pr = pts[pts.length - 1], d = Math.hypot(s[0] - pr[0], s[1] - pr[1]); if (acc + d >= g) { const u = (g - acc) / d; pts.push([lerp(pr[0], s[0], u), lerp(pr[1], s[1], u)]); break; } acc += d; pts.push(s); }
      strip(ctx, V, pts, 14, 13);
      if (g > 120) { const q = PT(V, xf + 6, 140); txt(ctx, '$26', q[0], q[1], {size: 14 * V.s, color: C.red, rot: -Math.PI / 2 + 0.05, stroke: false}); }
      const ga = Math.min(22, g * 0.4), xa = MARK.a - 24; strip(ctx, V, [[xa, 207], [xa - 1, 207 - ga]], 14, 17);
      if (ga > 16) { const q = PT(V, xa - 0.5, 190); txt(ctx, '$4', q[0], q[1], {size: 10 * V.s, color: '#1E8F68', stroke: false}); }
    }
  }
  function trophy(ctx, V, x, y, t, t0, col, k = 1) {
    if (t < t0) return; const q = PT(V, x, y), s = popScale(t, t0) * V.s * k; reg(q[0] - 17 * V.s * k, q[1] - 19 * V.s * k, q[0] + 17 * V.s * k, q[1] + 12 * V.s * k, 'trophy', 'prop');
    ctx.save(); ctx.translate(q[0], q[1]); ctx.scale(s, s); ctx.lineJoin = 'round'; ctx.lineWidth = 1.8;
    ctx.fillStyle = C.yellow; ctx.strokeStyle = C.bg;
    const cup = () => { ctx.beginPath(); ctx.moveTo(-11, -18); ctx.lineTo(11, -18); ctx.quadraticCurveTo(11, 0, 0, 2); ctx.quadraticCurveTo(-11, 0, -11, -18); ctx.closePath(); };
    ctx.lineWidth = 4; cup(); ctx.stroke(); ctx.lineWidth = 1.6; ctx.strokeStyle = '#7A5A10'; cup(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(-12, -11, 5, Math.PI * 0.5, Math.PI * 1.5); ctx.moveTo(12, -16); ctx.arc(12, -11, 5, -Math.PI * 0.5, Math.PI * 0.5); ctx.stroke();
    ctx.fillRect(-2.5, 2, 5, 6); ctx.fillRect(-8, 8, 16, 4); ctx.strokeRect(-8, 8, 16, 4);
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(0, -10, 3, 0, 7); ctx.fill();
    ctx.restore();
    sparkles(ctx, V, [x, y], t, t0, C.yellow, 14);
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
        if (on) { // the marker sweeps on; inside it the word turns dark
          const u = eo(P(t, w.start, w.start + 0.12)); ctx.save(); ctx.translate(x + w.ww / 2, y - size * 0.32); ctx.rotate(-0.025);
          rr(ctx, -(w.ww / 2 + 12), -size * 0.52, (w.ww + 24) * u, size * 1.0, 10); ctx.fillStyle = C.accent; ctx.fill(); ctx.clip();
          ctx.rotate(0.025); ctx.translate(-(x + w.ww / 2), -(y - size * 0.32)); ctx.fillStyle = '#16181D'; ctx.fillText(w.text, x, y); ctx.restore(); }
        x += w.ww + sp; k++; } });
    ctx.restore();
  }

  // ------------------------------------------------------------------ sound cues
  function buildEvents() {
    events.length = 0; const ev = (t, type, p = 1) => { if (t >= 0 && t < DUR) events.push({t, type, p}); };
    for (let t = 0.05; t < T.drawEnd; t += 0.16) ev(t, 'scribble', 0.95 + rnd(t * 10 | 0, 1) * 0.2);
    ev(T.drawEnd, 'whoosh', 1.2); ev(T.drawEnd + 0.06, 'whoosh', 0.9); ev(T.alive, 'boing', 1.1);
    ev(T.same - 0.1, 'pop', 1.2); ev(T.same, 'pop', 1.35); ev(T.price + 0.1, 'tick', 1.1); ev(T.yet, 'scribble', 1.3); ev(T.one - 0.1, 'swish', 1.2);
    ev(T.six, 'hit', 1.0); ev(T.six + 0.02, 'pop', 0.8); ev(T.finish, 'whoosh', 1.4); ev(T.same1b, 'thud', 1.1); ev(T.job - 0.05, 'pop', 1.2);
    ev(T.astra - 0.32, 'pop', 0.8); ev(T.astra - 0.3, 'whoosh', 0.9); ev(T.astra + 0.05, 'scribble', 1.2); ev(T.first, 'ding', 1.25);
    ev(T.hundred - 0.02, 'pop', 1.3); ev(T.hundred, 'rise', 1.1); ev(T.arc, 'scribble', 1.1);
    ev(T.so, 'whip', 1.0); ev(T.claude + 0.25, 'scribble', 1.0); ev(T.ranked - 0.05, 'card', 1.0); ev(T.above + 0.5, 'swish', 0.8);
    ev(T.custom, 'stamp', 1.0); ev(T.custom + 0.2, 'scribble', 1.3); ev(T.custom + 0.5, 'tick', 1.5); ev(T.custom + 0.7, 'tick', 1.2);
    ev(T.standard - 0.62, 'erase', 1.0); ev(T.standard - 0.1, 'scribble', 1.0); ev(T.n81, 'rise', 1.2); ev(T.n81 + 0.05, 'pop', 1.1); ev(T.n70, 'pop', 0.9);
    ev(T.overall, 'scribble', 0.95); ev(T.n65, 'rise', 1.25); ev(T.n65 + 0.05, 'pop', 1.15); ev(T.n62, 'pop', 0.95);
    ev(T.agentic - 0.4, 'erase', 1.05); ev(T.agentic - 0.05, 'scribble', 1.05); ev(T.n49, 'pop', 1.2); ev(T.n49 + 0.03, 'pop', 1.0); ev(T.n49 + 0.25, 'tick', 1.2);
    ev(T.each - 0.05, 'scribble', 1.2); ev(T.terminal - 0.05, 'scribble', 1.0); ev(T.terminal + 0.05, 'card', 1.2); ev(T.aTakes, 'whoosh', 1.1); ev(T.aTakes + 0.42, 'ding', 1.3);
    ev(TR.ab0, 'whip', 1.1); ev(T.weird, 'boing', 0.8);
    for (let t = T.fTypes - 0.1; t < T.explodes - 0.05; t += 0.09) ev(t, 'type', 1.25 + rnd(t * 100 | 0, 3) * 0.3);
    for (let t = T.weird + 0.4; t < T.astraUp - 0.3; t += 0.31) ev(t, 'type', 0.85);
    ev(T.fTypes + 0.1, 'scribble', 1.0); ev(T.astraUp, 'swish', 0.9); ev(T.first2 - 0.1, 'pop', 1.1); ev(T.first2 + 0.1, 'ding', 1.2);
    ev(T.because2, 'pop', 1.0); for (let i = 0; i < 4; i++) ev(T.because2 + 0.2 + i * 0.38, 'pop', 1.3 + i * 0.12); ev(T.overthink, 'pop', 1.4);
    ev(T.explodes - 0.04, 'hit', 1.0); ev(T.explodes, 'rise', 0.8); ev(T.explodes + 0.05, 'whoosh', 1.3); for (let t = T.explodes; t < T.explodes + 0.8; t += 0.1) ev(t, 'slot', 1.4);
    ev(T.max - 0.05, 'scribble', 1.1); ev(T.heavy, 'scribble', 1.0); ev(T.d26 - 0.03, 'stamp', 1.0); ev(T.aQ - 0.15, 'swish', 0.9); ev(T.d4 - 0.03, 'pop', 1.3); ev(T.d4, 'ding', 1.4);
    ev(TR.bc0, 'erase', 1.0); ev(TR.bc0 + 0.25, 'erase', 1.1);
    ev(T.hardest - 0.05, 'scribble', 1.1); ev(T.vF - 0.04, 'ding', 1.15); ev(T.vF, 'pop', 1.2); ev(T.agents - 0.05, 'scribble', 1.15); ev(T.vA - 0.04, 'ding', 1.3); ev(T.vA, 'pop', 1.3);
    ev(T.same2 - 0.05, 'pop', 1.2); ev(T.same2 + 0.05, 'pop', 1.35); ev(T.very - 0.05, 'slot', 1.2); ev(T.very + 0.25, 'slot', 1.3); ev(T.very + 0.55, 'thud', 1.0);
    events.sort((a, b) => a.t - b.t);
  }

  // ------------------------------------------------------------------ the frame
  let scratch = null;
  function frame(ctx, t) {
    t = clamp(t, 0, DUR - 1e-3);
    const n = Math.floor(t * 12), cam = camera(t);
    ctx.save();
    if (t < TR.ab0) sceneA(ctx, view(cam), t, n);
    else if (t < TR.ab1) { // whip: the stage slides out to the left, the desks come in from the right
      const u = eo(P(t, TR.ab0, TR.ab1)), dx = -u * W * 1.05;
      const camA = camera(TR.ab0 - 0.001, 'A'), camB = camera(t, 'B');
      ctx.save(); sceneA(ctx, view(camA, dx), TR.ab0 - 0.001, n); ctx.restore();
      ctx.save(); ctx.beginPath(); ctx.rect(W + dx + W * 0.05, 0, W, H); ctx.clip(); sceneB(ctx, view(camB, W * 1.05 + dx), t, n); ctx.restore();
      ctx.save(); ctx.globalAlpha = 0.5 * Math.sin(u * Math.PI); ctx.strokeStyle = C.ink; ctx.lineCap = 'round';
      for (let i = 0; i < 14; i++) { const y = 120 + rnd(i, 41) * (H - 400), L = 120 + rnd(i, 43) * 260, x = W * (rnd(i, 47) * 1.2 - 0.1); ctx.lineWidth = 2 + rnd(i, 49) * 3; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + L, y); ctx.stroke(); }
      ctx.restore();
    } else if (t < TR.bc0) sceneB(ctx, view(cam), t, n);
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

  G.FableVsAstra = {init, frame, get duration() { return DUR; }, events, W, H,
    debug: {get T() { return T; }, get TR() { return TR; }, pose, camera, view, MARK, DESK, REG, headCircle, sheets: () => sheets, caps: () => CAPS,
      footState(who, sc, t, sd) { if (sc === 'B') return null; const pl = footPlan(who, sc), i = Math.max(0, Math.min(pl.n - 1, Math.round((t - pl.t0) / pl.dt))), e = pl[sd][i]; return e ? {pinned: e.w > 0.999 && !e.step, lift: e.lift, w: e.w} : {pinned: false, free: true}; }}};
})(typeof window !== 'undefined' ? window : globalThis);
