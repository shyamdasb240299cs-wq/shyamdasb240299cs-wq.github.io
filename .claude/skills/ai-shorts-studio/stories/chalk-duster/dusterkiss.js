/* Kiss test (~10 s): the lady duster (a chalk drawing) comes alive; the real duster falls for her, shuffles over,
   they lean in and kiss; it hugs and nuzzles her, and its brush - pressed to the board - rubs her away where it
   passes; it keeps kissing the air, opens its eyes, finds her gone, realises, and turns angry. */
(function (G) {
  'use strict';
  const CD = G.CD, K = G.Stickman, A = CD.A, {lerp, ease, easeOut, seg, mixA, keys, blink} = A;
  let W3 = null, DK = null;
  const D = CD.DUSTER, GY = 12, TOP = GY + 0.39, ANK = TOP + 0.31, LINE_CY = ANK + 13.75, LX = -7;
  const deg = Math.PI / 180;

  function ladyAt(t) { // her pose: transform (lean/squash) + face/limb parameters
    const q = {gaze: [0.7, 0.05], smile: 0.35, blink: 0, lash: 0, pucker: 0, cheek: 0, hug: 0, kick: 0, surprise: 0};
    let lean = 0, squash = 0;
    if (t >= 1.0) { // alive: a blink, fluttering lashes, a shy sway, a hand to her cheek, a heel pop
      q.blink = Math.max(blink(t, 1.1, 0.16), blink(t, 2.6, 0.14)); q.lash = seg(t, 1.3, 1.95); q.smile = 0.8;
      lean = 4 * Math.sin((t - 1.0) * 3.2) * (1 - seg(t, 2.9, 3.2)); squash = 0.025 * Math.sin((t - 1.0) * 6.4);
      q.cheek = ease(seg(t, 1.35, 1.75)) * (1 - ease(seg(t, 2.6, 2.95))); q.kick = Math.sin(Math.PI * seg(t, 2.0, 2.45));
      q.gaze = keys(t, [[1.0, [0.7, 0.05]], [1.6, [0.4, -0.4]], [2.1, [0.8, 0.1]]]);
    }
    if (t >= 3.1) { // she leans in and puckers, eyes closed
      const u = ease(seg(t, 3.1, 3.75)); lean = -9 * u; q.blink = Math.min(1, u * 1.2); q.pucker = u; q.hug = ease(seg(t, 3.9, 4.3));
      q.kick = Math.sin(Math.PI * seg(t, 3.95, 4.35)) * 0.8;
    }
    if (t >= 4.45) { q.blink = 0; q.surprise = ease(seg(t, 4.45, 4.6)); q.pucker = 1 - q.surprise * 0.7; q.gaze = [0.3, -0.5]; lean = -9 + 3 * q.surprise; }
    return {q, lean, squash};
  }
  function dusterAt(t) {
    const p = {x: 10, y: LINE_CY, z: 3.2, face: {gaze: [0, 0], mouth: {shape: 'arc', curve: 0.5}}};
    let hl = [4.9, -5.1, 1.6], hr = [-4.9, -5.1, 1.6], fl = [11.8, ANK, 4.4], fr = [8.2, ANK, 4.4];
    // sees her: double take, heart eyes
    if (t >= 0.25) p.face = {gaze: [-0.8, 0], mouth: {shape: 'arc', curve: 0.4}, blink: blink(t, 0.45)};
    if (t >= 0.6) { const pop = easeOut(seg(t, 0.6, 0.8)); p.face = {heart: 1, beat: 0.5 + 0.5 * Math.sin(t * 16), blush: pop, mouth: {shape: 'open', open: 0.6, curve: 0.9}}; p.sy = 1 + 0.06 * Math.sin(Math.PI * seg(t, 0.6, 0.85)); p.y += 0.8 * Math.sin(Math.PI * seg(t, 0.6, 0.85));
      hl = keys(t, [[0.6, [4.9, -5.1, 1.6]], [0.85, [2.4, 1.0, 4.4]]]); hr = keys(t, [[0.6, [-4.9, -5.1, 1.6]], [0.85, [-2.4, 1.2, 4.4]]]); }
    // shuffles over, floaty
    if (t >= 1.6) {
      const w = A.shuffle(t, 1.6, 3.1, 10, -1.2, 6, 1.8); p.x = w.cx; p.y = LINE_CY - 0.3 + 0.6 * w.bob; p.roll = (w.k % 2 ? 1 : -1) * 3 * w.bob; p.yaw = -10;
      fl = [w.fL, ANK + 1.2 * w.liftL, 4.4]; fr = [w.fR, ANK + 1.2 * w.liftR, 4.4];
      p.face = {heart: 1, beat: 0.5 + 0.5 * Math.sin(t * 14), blush: 1, mouth: {shape: 'arc', curve: 0.9}}; hl = [2.4, 1.0, 4.4]; hr = [-2.4, 1.2, 4.4];
    }
    // leans in, puckers, eyes closed; SMOOCH at 3.9
    if (t >= 3.1) {
      const u = ease(seg(t, 3.1, 3.85)); p.x = lerp(-1.2, -3.0, u); p.roll = 9 * u; p.yaw = -10 - 6 * u; p.y = LINE_CY - 0.3 - 0.6 * u; p.z = 3.2;
      fl = [-1.2 + 1.8, ANK, 4.4]; fr = [-1.2 - 1.8, ANK, 4.4];
      p.face = {closed: 1, blush: 1, mouth: {shape: 'pucker'}}; hl = mixA([2.4, 1.0, 4.4], [4.6, -2.5, 2.6], u); hr = mixA([-2.4, 1.2, 4.4], [-6.6, 2.0, 2.6], u);
    }
    // hug and nuzzle: brush pressed to the board, wiggling, sliding across her
    if (t >= 3.9) {
      const press = ease(seg(t, 3.9, 4.1)) * (1 - ease(seg(t, 6.2, 6.6))), ph = (t - 3.9) * 2.6 * 2 * Math.PI, amp = Math.min(1, (t - 3.9) / 0.3) * (1 - seg(t, 5.9, 6.2));
      const slide = ease(seg(t, 4.35, 5.2)), dip = Math.sin(Math.PI * seg(t, 5.15, 6.0)), X1 = -8.8;
      p.x = lerp(-3.0, X1, slide) + 0.9 * Math.sin(ph) * amp + ease(seg(t, 6.2, 6.9)) * (-1.2 - X1);
      p.y = LINE_CY - 0.9 - 5.8 * dip; p.z = lerp(3.2, 2.78, press); p.roll = lerp(9, 1, slide) + 4 * Math.sin(ph) * amp; p.yaw = lerp(-16, 0, ease(seg(t, 4.35, 5.0)));
      const fx = lerp(-3.0, X1, slide); fl = [fx + 2.0 + 1.8 * dip, ANK, 4.3]; fr = [fx - 2.0 - 1.8 * dip, ANK, 4.3];
      if (t >= 6.2) { const s = ease(seg(t, 6.2, 6.9)); fl = [lerp(fx + 2.0, -1.2 + 1.8, s), ANK + 1.0 * Math.sin(Math.PI * seg(t, 6.2, 6.55)), 4.4]; fr = [lerp(fx - 2.0, -1.2 - 1.8, s), ANK + 1.0 * Math.sin(Math.PI * seg(t, 6.5, 6.9)), 4.4]; p.y = LINE_CY - 0.3 - 0.6 * (1 - s); }
      p.face = {closed: 1, blush: 1, mouth: {shape: 'pucker'}};
      hl = [4.0, -1.6 + 0.8 * Math.sin(ph) * amp, 3.4]; hr = [-7.4, 1.4 - 0.8 * Math.sin(ph) * amp, 3.0];
    }
    // kissing the air
    if (t >= 6.6) { const k = 0.5 + 0.5 * Math.sin((t - 6.6) * 18); p.face = {closed: 1, blush: 1, mouth: {shape: 'pucker'}}; p.roll = 4 * k; p.yaw = -6; p.z = 3.2; hl = [2.2, 0.2 + 0.4 * k, 4.6]; hr = [-2.6, 0.4 + 0.4 * k, 4.6]; }
    // opens its eyes: she is gone; looks around, then down at its own brush; realises; angry
    if (t >= 7.3) {
      p.face = {open: 1, gaze: keys(t, [[7.3, [-0.6, 0]], [7.6, [0.7, 0]], [7.9, [-0.8, 0.1]], [8.2, [-0.3, -0.8]]]), mouth: {shape: 'o', open: 0.25}, blink: blink(t, 7.42)};
      p.roll = 0; p.yaw = keys(t, [[7.3, -6], [8.1, -6], [8.45, -34], [8.85, -6]]); p.z = lerp(3.2, 5.2, Math.sin(Math.PI * seg(t, 8.1, 8.85)));
      hl = keys(t, [[7.3, [2.2, 0.2, 4.6]], [7.6, [4.9, -5.1, 1.6]]]); hr = keys(t, [[7.3, [-2.6, 0.4, 4.6]], [7.6, [-4.9, -5.1, 1.6]]]);
    }
    if (t >= 8.85) { p.face = {pupil: 0.8, browY: [1, 1], brows: true, mouth: {shape: 'wave'}}; p.y = LINE_CY - 0.3 - 0.4 * Math.sin(Math.PI * seg(t, 8.85, 9.1)); }
    if (t >= 9.25) { const sh = Math.sin((t - 9.25) * 50) * 0.35; p.x += sh; p.face = {browY: [-0.5, -0.5], browTilt: [-28, -28], brows: true, mouth: {shape: 'grin', open: 0.5, curve: 0.1}};
      hl = [5.4, -3.4, 2.2]; hr = [-5.4, -3.4, 2.2]; }
    p.armL = {hand: hl, pole: [0.6, -1, -0.25]}; p.armR = {hand: hr, pole: [-0.6, -1, -0.25]}; p.legL = {foot: fl}; p.legR = {foot: fr};
    return p;
  }
  function shotAt(t) {
    return {x: keys(t, [[0, 1.5], [1.4, 1.5], [3.1, -2.5], [4.2, -4.5], [5.2, -6.2], [6.4, -5.2], [7.3, -2.5], [9.2, -2], [10, -1.8]]),
      y: keys(t, [[0, 22], [3.1, 22], [4.2, 22.5], [7.3, 23], [9.2, 24], [10, 25]]),
      h: keys(t, [[0, 44], [1.4, 42], [3.1, 34], [4.2, 30], [6.4, 32], [7.3, 34], [9.2, 28], [10, 24]])};
  }
  const EV = []; const cue = (t, type, p) => EV.push({t, type, p});
  cue(0.45, 'tick', 1.3); cue(0.62, 'boing', 1.4); cue(0.75, 'rise'); cue(1.12, 'tick', 2.0); cue(1.35, 'jingle'); cue(2.05, 'boing', 1.6); for (let i = 0; i < 6; i++) cue(1.6 + i * 0.25 + 0.22, 'step', 0.7);
  cue(3.88, 'pop', 1.4); cue(4.0, 'erase', 2.2); cue(4.5, 'whistle'); cue(6.7, 'pop', 1.8); cue(6.95, 'pop', 1.8); cue(7.2, 'pop', 1.8); cue(8.85, 'whistle'); cue(9.25, 'thump');
  function ensure(ctx) {
    const SC = Math.abs(ctx.getTransform().a) || 1, RW = Math.round(1080 * SC), RH = Math.round(1920 * SC);
    if (W3 && W3.RW === RW) return;
    W3 = CD.makeWorld(RW, RH); DK = CD.buildDuster(W3.S); CD.P2.init(W3);
  }
  G.DusterKiss = {
    duration: 10, events: EV,
    init(lib) { K.load(lib); return {duration: 10, events: EV}; },
    frame(ctx, t) {
      ensure(ctx); const P2 = CD.P2; P2.begin();
      P2.drawing(P2.ground(-40, 40, GY), {x: 0, y: 0}, 1, {key: 'ground'});
      // the lady, then wiped where the pressed brush has passed
      const L = ladyAt(t); P2.drawing(P2.lady(L.q), {x: LX, y: TOP, rot: -L.lean * deg, sy: 1 - L.squash}, 1, {key: 'ladyA'});
      if (t > 3.9) { const quads = []; for (let s = 3.9; s <= Math.min(t, 6.4); s += 1 / 60) { const q = dusterAt(s); CD.resolveDuster(q); const c = CD.brushContact(q); if (c) quads.push(c.map(v => [v[0], Math.max(TOP + 0.3, v[1])])); } if (quads.length) { P2.erase(quads); P2.smudge(quads, 0.35); } }
      // chalk hearts rising from the duster while it is smitten
      if (t > 0.65 && t < 3.3) for (let i = 0; i < 4; i++) { const u = ((t - 0.65) * 0.55 + i * 0.25) % 1, a = Math.sin(Math.PI * u) * (1 - A.seg(t, 2.9, 3.3)); const d0 = dusterAt(t);
        if (a > 0.05) P2.drawing(P2.heart(0.7 + 0.5 * u), {x: d0.x + (i % 2 ? 4.6 : -4.4) + Math.sin(u * 7 + i) * 0.8, y: d0.y + 8.5 + u * 9}, 1, {alpha: a}); }
      P2.end(W3.boardCanvas.getContext('2d')); W3.boardTex.needsUpdate = true; W3.lights.bulb.intensity = 0;
      CD.poseDuster(DK, dusterAt(t));
      CD.placeChalk(W3.chalk, [14, CD.TRAY.floor + 0.72, 5.0], [1, 0, 0]);
      W3.box.position.set(-28, -2.0, 4.8);
      W3.boxChalks.forEach((c2, k) => { c2.position.set(-3.2 + k * 1.28, 4.5 + (k % 3) * 0.5, -1.2 + (k % 2) * 1.8); c2.rotation.set(0.05 * (k % 2 ? 1 : -1), 0, (k - 2.5) * 0.04); });
      CD.setShot(W3.cam, shotAt(t)); W3.R.render(W3.S, W3.cam);
      ctx.drawImage(W3.R.domElement, 0, 0, 1080, 1920);
    },
  };
})(window);
