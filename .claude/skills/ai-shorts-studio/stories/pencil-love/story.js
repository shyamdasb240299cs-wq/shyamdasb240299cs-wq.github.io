/* Pencil Love: a wordless stickman story, about 68 s, 1080×1920 (YouTube Short).
   A pencil draws Kai, shrinks and drops; Kai finds it and draws a cake (eats it), a bird (it
   flies off), a wheelchair for a tired old man; he falls for a girl in a garden, draws her a
   rose, and they glide away on a line he draws, to a hilltop sunset. The pencil ends as a stub;
   she draws a heart with the last of it. The End is wiped away to the empty page, so it loops.

   Uses stickman.js. Everything lives in one world in cm (+x right, +y up, +z towards the
   camera). window.PencilLove = {init(lib, penFont), frame(ctx, t), duration, events, W, H}. */
(function (G) {
  'use strict';
  const K = G.Stickman;
  const W = 1080, H = 1920, GY = 1590, S0 = 3.0;
  const C = {bg: '#17191E', ink: '#F3EFE6', line: '#9095A0', dim: '#4B505B', fill: '#1C1F26', fill2: '#23272F', accent: '#FF7847',
    pink: '#FF7EB9', rose: '#FF4F6D', red: '#FF5A5F', leaf: '#3FB56E', leaf2: '#2E8F57', sky: '#6EC1FF', yellow: '#FFD84D',
    cream: '#FFF4E0', sponge: '#E8B26A', brown: '#B4693E', metal: '#A4A7AF', lilac: '#B49CFF', white: '#F7F7F2', graphite: '#CFCBC2'};
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const sm = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
  const lerp = (a, b, u) => a + (b - a) * u;
  const L3 = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];
  const eo = u => 1 - Math.pow(1 - clamp(u, 0, 1), 3), ei = u => Math.pow(clamp(u, 0, 1), 3);
  const win = (t, a, b, f = 0.25) => sm((t - a) / f) * (1 - sm((t - b) / f)); // 0 → 1 → 0 window
  const rnd = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; h ^= h >>> 16; return ((h >>> 0) % 100000) / 100000; };
  const jit = (seed, k, amp) => (rnd(seed, k) - 0.5) * 2 * amp;
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const len = a => Math.hypot(a[0], a[1], a[2]), norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  let pen = null;
  const events = [];

  // ------------------------------------------------------------------ timeline (seconds)
  const T = {
    pencilIn: 0, drawEnd: 2.45, shrink: 2.45, land: 3.05, alive: 3.3,
    lookL: 3.65, lookR: 4.35, seePencil: 4.95, pick: 5.5,
    admire: 8.15, cakeDraw: 8.95, cakeReal: 10.35, cakeLand: 10.85, pick2: 11.05,
    bite: [13.65, 14.45, 15.25], eatEnd: 15.95, birdDraw: 16.05, birdReal: 17.25, birdFly: 17.55, wave: 17.8,
    walk1: 20.2, walk1Dur: 3.6, wcDraw: 24.55, wcReal: 26.15, wcArrive: 27.35, sit: 27.9, oldWave: 29.8, wave2: 29.9,
    walk2: 31.3, walk2Dur: 3.0, stunned: 34.3, heart: 34.75, rub: 35.75, rubEnd: 36.95, roseDraw: 37.3, roseReal: 38.5, roseTake: 38.85,
    walk3: 39.5, walk3Dur: 3.0, offer: 42.75, take: 43.7, herHeart: 44.05, smell: 44.4, run: 46.0, runDur: 3.2,
    lineDraw: 48.4, hop: 49.2, glideEnd: 55.9, release: 56.5, stubLook: 56.7, give: 57.5, heartDraw: 58.15, heartReal: 59.4,
    stubGone: 59.6, sunset: 59.9, pull: 62.4, theEnd: 64.0, wipe: 66.3, end: 67.9,
  };
  const DUR = T.end;

  // ------------------------------------------------------------------ cast
  const KAI = {hair: 'sprout', face: 'neutral'};
  const GIRL = {hair: 'pony', hairColor: C.brown, bow: '#FF5A8A', lashes: true, accent: C.pink, dress: {color: C.pink}};
  const OLD = {hair: 'none', beard: true, glasses: true};

  let kai, kai2, girl, old, X = {};            // tracks and solved positions
  const handPt = (p, s) => L3(K.get(p, K.I[s + 'Wrist']), K.get(p, K.I[s + 'Finger']), 0.42);
  const headC = p => L3(K.get(p, K.I.head), K.get(p, K.I.headTop), 0.52);
  const root = p => K.get(p, 0);

  function build() {
    kai = K.track([
      {move: 'idle', from: 0.25, rate: 0, dur: T.alive, fade: 0, turn: 22},
      {move: 'idle', from: 0.25, dur: T.pick - T.alive, fade: 0, turn: 22},
      {move: 'pick_floor', rate: 1.35, fade: 0.3, turn: 32},
      {move: 'idle', from: 1.2, dur: T.pick2 - (T.pick + 3.5 / 1.35), fade: 0.35, turn: 32},
      {move: 'pick_floor', mirror: true, rate: 1.5, fade: 0.3, turn: 32},
      {move: 'idle', from: 2.0, dur: T.wave - (T.pick2 + 3.5 / 1.5), fade: 0.35, turn: 32},
      {move: 'wave', from: 0.2, dur: T.walk1 - T.wave, fade: 0.35, turn: 32},
      {move: 'walk', dur: T.walk1Dur, fade: 0.45, turn: 88},
      {move: 'idle', from: 0.5, dur: T.wave2 - (T.walk1 + T.walk1Dur), fade: 0.45, turn: 62},
      {move: 'wave', from: 0.2, dur: T.walk2 - T.wave2, fade: 0.35, turn: 62},
      {move: 'walk', dur: T.walk2Dur, fade: 0.45, turn: 88},
      {move: 'idle', from: 2.5, dur: T.walk3 - (T.walk2 + T.walk2Dur), fade: 0.45, turn: 70},
      {move: 'walk', dur: T.walk3Dur, fade: 0.45, turn: 88},
      {move: 'idle', from: 3.0, dur: T.run - (T.walk3 + T.walk3Dur), fade: 0.45, turn: 72},
      {move: 'run', rate: 0.65, dur: T.runDur + 0.6, fade: 0.35, turn: 88},
    ], {x: 0, z: 10, turn: 22});
    const kx = t => root(kai(t))[0];
    X.grab1 = T.pick + 1.87 / 1.35; X.grab2 = T.pick2 + 1.87 / 1.5;
    X.pencilSpot = (() => { const h = handPt(kai(X.grab1), 'r'); return [h[0], 1.6, h[2]]; })();
    X.cakeSpot = (() => { const h = handPt(kai(X.grab2), 'l'); return [h[0] + 6, 10.5, h[2] + 4]; })();
    // the old man comes the other way; the wheelchair goes where his hips end up
    X.walk1End = kx(T.walk1 + T.walk1Dur);
    X.oldX = X.walk1End + 255;
    old = K.track([
      {move: 'old_walk', dur: T.sit - 17.6 - 3.9, fade: 0, turn: -86},
      {move: 'old_walk', from: 0.55, rate: 0, dur: 3.9, fade: 0.5, turn: -86},
      {move: 'sit_chair', fade: 0.45, turn: -86},
      {move: 'sit_chair', from: 1.8, rate: 0, dur: 40, fade: 0, turn: -86},
    ], {x: X.oldX + 160, z: -15, turn: -86});
    X.oldT0 = 17.6;
    const oT = t => t - X.oldT0;
    X.oldStand = root(old(oT(T.sit)));
    const sitEnd = old(oT(T.sit + 1.8)), pel = L3(K.get(sitEnd, K.I.lHip), K.get(sitEnd, K.I.rHip), 0.5);
    X.wcPos = [pel[0] + 4.5, 0, pel[2]];
    // the girl stands a step past where Kai stops in the garden
    X.walk3End = kx(T.walk3 + T.walk3Dur);
    X.girlX = X.walk3End + 78;
    girl = K.track([
      {move: 'bow', from: 1.25, rate: 0, dur: 41.6, fade: 0, turn: 84},
      {move: 'bow', from: 1.6, dur: 1.0, fade: 0.25, turn: 84},
      {move: 'idle', from: 1.0, dur: 43.0 - 42.6, fade: 0.35, turn: 84},
      {move: 'idle', from: 1.4, dur: T.run + 0.15 - 43.0, fade: 0.6, turn: -70},
      {move: 'run', from: 0.36, rate: 0.65, dur: T.runDur + 0.9, fade: 0.45, turn: 88},
    ], {x: X.girlX, z: -28, turn: 84});
    X.garden = X.girlX;
    // the line they glide on: shoots out ahead of the run and ends on a hilltop at sunset
    X.lineStart = kx(T.hop) - 12; X.girlLag = clamp(root(girl(T.hop))[0] - kx(T.hop), 52, 70);
    const x0 = X.lineStart;
    X.linePts = [[x0, 0], [x0 + 230, 55], [x0 + 520, 165], [x0 + 860, 235], [x0 + 1180, 225], [x0 + 1480, 150], [x0 + 1700, 62], [x0 + 1830, 46]];
    X.hill = x0 + 1880; X.hillH = 46;
    buildLine();
    X.landX = X.linePts[X.linePts.length - 1][0] + 35;
    kai2 = K.track([
      {move: 'idle', from: 0.6, dur: 30, fade: 0, turn: 70},
    ], {x: X.landX, z: 10, turn: 70});
    buildWorld();
    buildEvents();
  }

  // ------------------------------------------------------------------ the glide line (arc-length table)
  function buildLine() {
    const P = X.linePts, out = [];
    for (let i = 0; i < P.length - 1; i++) {
      const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
      for (let k = 0; k < 24; k++) {
        const u = k / 24, u2 = u * u, u3 = u2 * u;
        const f = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u2 + (-a + 3 * b - 3 * c + d) * u3);
        out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
      }
    }
    out.push(P[P.length - 1]);
    const acc = [0]; for (let i = 1; i < out.length; i++) acc.push(acc[i - 1] + Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]));
    X.line = out; X.lineAcc = acc; X.lineLen = acc[acc.length - 1];
  }
  function lineAt(d) { // point and slope at arc length d
    const A = X.lineAcc, P = X.line; d = clamp(d, 0, X.lineLen);
    let i = 1; while (i < A.length - 1 && A[i] < d) i++;
    const u = (d - A[i - 1]) / ((A[i] - A[i - 1]) || 1), p = [lerp(P[i - 1][0], P[i][0], u), lerp(P[i - 1][1], P[i][1], u)];
    return {x: p[0], y: p[1], ang: Math.atan2(P[i][1] - P[i - 1][1], P[i][0] - P[i - 1][0])};
  }
  function lineYAt(x) { const P = X.line; if (x <= P[0][0]) return P[0][1]; for (let i = 1; i < P.length; i++) if (P[i][0] >= x) { const u = (x - P[i - 1][0]) / ((P[i][0] - P[i - 1][0]) || 1); return lerp(P[i - 1][1], P[i][1], u); } return P[P.length - 1][1]; }
  // glide progress: they hop on at T.hop, accelerate, cruise, slow onto the hill
  const glideD = t => { const u = clamp((t - T.hop) / (T.glideEnd - T.hop), 0, 1), a = 0.14, k = 1 / (1 - a); const e = u < a ? u * u / (2 * a) * k : u > 1 - a ? 1 - (1 - u) * (1 - u) / (2 * a) * k : (u - a / 2) * k; return clamp(e, 0, 1) * (X.lineLen - 40) + 18; };

  // ------------------------------------------------------------------ poses with their overlays
  const tmpA = K.newPose(), tmpB = K.newPose(), kA = K.newPose(), kB = K.newPose(), gA = K.newPose(), gB = K.newPose(), oB = K.newPose();
  function pencilLen(t) { let L = 19; for (const [tt, d] of [[T.cakeReal, 2.5], [T.birdReal, 2.5], [T.wcReal, 3], [T.roseReal, 2.5], [T.hop, 4]]) if (t >= tt) L -= d; return L; }

  function kaiPose(t, out = K.newPose()) {
    let p;
    if (t < T.hop) p = kai(t, out);
    else if (t < T.glideEnd + 0.25) p = glidePose(t, 'kai', out);
    else { p = kai2(t - T.glideEnd, out); for (let j = 0; j < K.J; j++) p.p[j * 3 + 1] += X.hillH; }
    if (t >= T.hop - 0.3 && t < T.hop) { const g = glidePose(T.hop, 'kai', kA); const w = sm((t - (T.hop - 0.3)) / 0.3); K.mix(p, g, w, kB); K.copyPose(kB, p); }
    if (t >= T.glideEnd && t < T.glideEnd + 0.35) { const g = glidePose(t, 'kai', kA); const w = 1 - sm((t - T.glideEnd) / 0.35); K.mix(p, g, w, kB); K.copyPose(kB, p); }
    const H = headC(p);
    // raises the pencil and shoots the line out ahead of them
    if (t > T.lineDraw - 0.35 && t < T.hop + 0.15) K.reach(p, 'r', add(K.get(p, K.I.rShoulder), [46, -12, 10]), {weight: win(t, T.lineDraw - 0.1, T.hop - 0.05, 0.25)});
    // look around, find the pencil
    if (t > T.alive && t < T.pick + 0.6) {
      const lw = win(t, T.lookL, T.seePencil + 0.2, 0.3);
      const side = t < T.lookR ? 1 : -1;
      if (t < T.seePencil) K.lookAt(p, add(H, [side * 120, 10, 60]), 0.8 * lw);
      else K.lookAt(p, X.pencilSpot, 0.9 * win(t, T.seePencil, T.pick + 0.5, 0.25));
    }
    // admires the pencil: brings it up in front of his face
    if (t > T.admire - 0.3 && t < T.cakeDraw + 0.2) { const w = win(t, T.admire, T.cakeDraw - 0.15, 0.3); const tgt = add(H, [32, -14, 38]); K.reach(p, 'r', tgt, {weight: w}); K.lookAt(p, tgt, 0.8 * w); }
    // drawing with the pencil in his right hand
    for (const sk of SK) if (sk.by === 'kai') penIK(p, sk, t);
    // eats the cake: left hand to the mouth on each bite
    if (t > T.bite[0] - 0.6 && t < T.eatEnd + 0.3) {
      let w = 0; for (const b of T.bite) w = Math.max(w, win(t, b - 0.28, b + 0.18, 0.22));
      const mouth = mouthPt(p); K.reach(p, 'l', add(mouth, [5, -7, 6]), {weight: w * 0.95, pole: [0.5, -1, -0.2]});
    }
    // follows the bird
    if (t > T.birdFly - 0.2 && t < T.walk1) K.lookAt(p, birdPos(t), 0.85 * win(t, T.birdFly, T.walk1 - 0.3, 0.3));
    // looks at the old man, then the wheelchair
    if (t > T.walk1 + T.walk1Dur - 0.4 && t < T.walk2) K.lookAt(p, add(headC(old(Math.max(0, t - X.oldT0))), [0, -20, 0]), 0.7 * win(t, T.walk1 + T.walk1Dur, T.walk2 - 0.2, 0.4));
    // stunned by the girl; looks up at the heart; rubs it away with the left hand
    if (t > T.stunned - 0.2 && t < T.rub) K.lookAt(p, add(H, [300, -10, -20]), 0.8 * win(t, T.stunned, T.heart + 0.5, 0.3));
    if (t > T.heart + 0.3 && t < T.rubEnd + 0.4) K.lookAt(p, heartC(t, p), 0.8 * win(t, T.heart + 0.55, T.rubEnd, 0.3));
    if (t > T.rub - 0.35 && t < T.rubEnd + 0.4) { const w = win(t, T.rub, T.rubEnd, 0.3); K.reach(p, 'l', rubPt(t, p), {weight: w, pole: [0.6, -0.6, 0.3]}); }
    // takes the rose; offers it to her
    if (t > T.roseTake - 0.3 && t < T.roseTake + 0.4) { const w = sm((t - (T.roseTake - 0.3)) / 0.3) * (1 - sm((t - (T.roseTake + 0.1)) / 0.3)); K.reach(p, 'l', roseGrip(), {weight: w}); }
    if (t > T.offer - 0.2 && t < T.take + 0.5) { const w = win(t, T.offer, T.take + 0.15, 0.35); K.reach(p, 'l', offerPt(), {weight: w}); K.lookAt(p, headC(girl(t)), 0.6 * w); }
    if (t > T.take - 0.2 && t < T.run) K.lookAt(p, headC(girl(t)), 0.6 * win(t, T.take, T.run - 0.2, 0.3));
    // holds her hand from the run onwards
    const hw = holdW(t); if (hw > 0) K.reach(p, 'l', clasp(t), {weight: hw, pole: [0.5, -0.8, -0.2]});
    // hilltop: looks at the stub, gives it to her
    if (t > T.stubLook - 0.3 && t < T.give + 0.6) { const w = win(t, T.stubLook, T.give - 0.1, 0.3); const tgt = add(headC(p), [30, -16, 34]); K.reach(p, 'r', tgt, {weight: w}); K.lookAt(p, tgt, 0.7 * w); }
    if (t > T.give - 0.3 && t < T.heartDraw + 0.3) { const w = win(t, T.give, T.heartDraw - 0.1, 0.3); K.reach(p, 'r', handoff(), {weight: w}); }
    if (t > T.heartDraw && t < T.sunset + 0.5) K.lookAt(p, add(skyHeartC(), [0, -10, 0]), 0.75 * win(t, T.heartDraw, T.sunset, 0.4));
    return p;
  }
  function girlPose(t, out = K.newPose()) {
    let p;
    if (t < T.hop) p = girl(t, out);
    else if (t < T.glideEnd + 0.25) p = glidePose(t, 'girl', out);
    else p = girlHill(t, out);
    if (t >= T.hop - 0.3 && t < T.hop) { const g = glidePose(T.hop, 'girl', gA); const w = sm((t - (T.hop - 0.3)) / 0.3); K.mix(p, g, w, gB); K.copyPose(gB, p); }
    if (t >= T.glideEnd && t < T.glideEnd + 0.35) { const g = glidePose(t, 'girl', gA); const w = 1 - sm((t - T.glideEnd) / 0.35); K.mix(p, g, w, gB); K.copyPose(gB, p); }
    // bending over the flowers, then watching a butterfly
    if (t < 43.2) K.lookAt(p, t < 41.6 ? [X.girlX + 55, 20, -10] : butterfly(t, 0), t < 41.6 ? 0.8 : 0.7);
    // takes the rose with her left hand, smells it
    if (t > T.take - 0.4 && t < T.take + 0.3) K.reach(p, 'l', offerPt(), {weight: win(t, T.take - 0.25, T.take + 0.05, 0.2)});
    if (t > T.smell - 0.3 && t < T.run - 0.2) { const w = win(t, T.smell, T.run - 0.6, 0.3); K.reach(p, 'l', add(mouthPt(p), [-4, -2, 4]), {weight: w, pole: [0.6, -1, 0]}); }
    if (t > 43.0 && t < T.run) K.lookAt(p, headC(kai(t)), 0.55 * win(t, 43.1, T.smell - 0.1, 0.3));
    const hw = holdW(t); if (hw > 0) K.reach(p, 'r', clasp(t), {weight: hw, pole: [-0.5, -0.8, -0.2]});
    // hilltop: takes the stub, draws the heart
    if (t > T.give - 0.3 && t < T.heartDraw + 0.2) { const w = win(t, T.give + 0.1, T.heartDraw, 0.3); K.reach(p, 'r', handoff(), {weight: w}); }
    for (const sk of SK) if (sk.by === 'girl') penIK(p, sk, t);
    if (t > T.heartDraw && t < T.sunset + 0.6) K.lookAt(p, skyHeartC(), 0.75 * win(t, T.heartDraw, T.sunset + 0.2, 0.3));
    return p;
  }
  function girlHill(t, out = K.newPose()) { const p = K.xform(K.sample('idle', 1.4 + (t - T.glideEnd), {}, out), {turn: 70, x: X.landX + 48, z: -26}); for (let j = 0; j < K.J; j++) p.p[j * 3 + 1] += X.hillH; return p; }
  function kaiHill(t, out = K.newPose()) { const p = kai2(t - T.glideEnd, out); for (let j = 0; j < K.J; j++) p.p[j * 3 + 1] += X.hillH; return p; }
  function oldPose(t, out = K.newPose()) {
    const u = t - X.oldT0; const p = old(Math.max(0, u), out);
    // tired: hand on the small of his back, then looks round at the chair
    if (t > T.wcDraw - 1 && t < T.sit + 0.2) {
      const w = win(t, T.wcDraw - 0.6, T.sit - 0.1, 0.4), pel = L3(K.get(p, K.I.lHip), K.get(p, K.I.rHip), 0.5);
      K.reach(p, 'l', add(pel, [16, 12, -6]), {weight: w, pole: [0.4, 0.2, -1]});
      if (t > T.wcArrive - 0.6) K.lookAt(p, add(X.wcPos, [0, 60, 0]), 0.8 * win(t, T.wcArrive - 0.4, T.sit + 0.2, 0.3));
    }
    // waves thanks from the chair: upper body from the wave, hips stay seated
    if (t > T.oldWave - 0.2 && t < T.oldWave + 1.6) {
      const wv = K.xform(K.sample('wave', 0.6 + (t - T.oldWave)), {turn: -50}); const w = win(t, T.oldWave, T.oldWave + 1.3, 0.3);
      K.mix(p, wv, w, oB, K.MASK.upper); K.copyPose(oB, p);
    }
    if (t > T.walk1 + 2 && t < T.oldWave + 2) K.lookAt(p, headC(kai(t)), 0.5 * win(t, T.wcReal, T.oldWave + 1.6, 0.4));
    // a little tremble while he struggles
    if (t < T.sit) { const tr = Math.sin(t * 47) * 0.45 + Math.sin(t * 31) * 0.3; for (let j = 0; j < K.J; j++) p.p[j * 3] += tr * (K.get(p, j)[1] / 170); }
    return p;
  }
  // the gliding stance: knees bent, the free arm out for balance, the line under the feet
  function glidePose(t, who, out) {
    const d = glideD(t), lp = lineAt(d + (who === 'girl' ? X.girlLag : 0));
    const p = K.sample('idle', 0.8 + (t - T.hop) * 0.6 + (who === 'girl' ? 1.3 : 0), {ground: false}, out);
    K.xform(p, {turn: who === 'girl' ? 78 : 84});
    const r0 = K.get(p, 0); K.place(p, 0, 0);
    for (let j = 0; j < K.J; j++) p.p[j * 3 + 1] -= 13; // crouch
    K.groundFeet(p);
    const sway = Math.sin(t * 2.2 + (who === 'girl' ? 1 : 0)) * 2;
    K.xform(p, {x: lp.x, z: who === 'girl' ? -26 : 10});
    for (let j = 0; j < K.J; j++) p.p[j * 3 + 1] += lp.y + sway * 0.3;
    const sh = s => K.get(p, K.I[s + 'Shoulder']);
    if (who === 'kai') { K.reach(p, 'r', add(sh('r'), [40, 18, 12]), {weight: 1}); }
    else { K.reach(p, 'l', add(sh('l'), [-34, 22, -16]), {weight: 1}); }
    return p;
  }
  function mouthPt(p) {
    const hd = K.get(p, K.I.head), ht = K.get(p, K.I.headTop), up = norm(sub(ht, hd));
    let hf = [p.hf[0], p.hf[1], p.hf[2]]; const d = hf[0] * up[0] + hf[1] * up[1] + hf[2] * up[2]; hf = norm(sub(hf, mul(up, d)));
    const c3 = add(add(L3(hd, ht, 0.52), mul(hf, 1.6)), mul(up, 0.5));
    return add(c3, mul(norm(add(mul(hf, 0.82), mul(up, -0.42))), 16 + 2));
  }

  // ------------------------------------------------------------------ hands that meet
  function holdW(t) {
    if (t >= T.run - 0.1 && t < T.release) return sm((t - (T.run - 0.1)) / 0.25) * (1 - sm((t - (T.release - 0.2)) / 0.25));
    if (t >= T.sunset - 0.1) return sm((t - (T.sunset - 0.1)) / 0.4);
    return 0;
  }
  function clasp(t) { // between his left shoulder and her right shoulder, at hip height
    const kp = t < T.hop ? kai(t) : t < T.glideEnd + 0.25 ? glidePose(t, 'kai', K.newPose()) : kaiHill(t);
    const gp = t < T.hop ? girl(t) : t < T.glideEnd + 0.25 ? glidePose(t, 'girl', K.newPose()) : girlHill(t);
    const a = K.get(kp, K.I.lShoulder), b = K.get(gp, K.I.rShoulder), m = L3(a, b, 0.5);
    return [m[0] + 6, Math.min(a[1], b[1]) - 52, m[2]];
  }
  function offerPt() { const k = root(kai(T.offer + 0.4)), g = root(girl(T.offer + 0.4)); return [lerp(k[0], g[0], 0.47), 112, lerp(k[2], g[2], 0.5) + 6]; }
  function handoff() { const k = kaiHill(T.give), g = girlHill(T.give);
    const a = K.get(k, K.I.rShoulder), b = K.get(g, K.I.rShoulder), m = L3(a, b, 0.5); return [m[0] + 14, Math.min(a[1], b[1]) - 26, m[2] + 10]; }

  // ------------------------------------------------------------------ sketches the pencil draws
  // strokes in local cm (y up), drawn on the plane in front of the drawer at depth c[2]
  const SK = [];
  function sketch(name, by, t0, centre, scale, strokes, speed = 60) {
    let t = t0, last = null; const st = [];
    for (const s of strokes) {
      let L = 0; for (let i = 1; i < s.length; i++) L += Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]);
      L *= scale; if (last) t += Math.max(0.06, Math.hypot(s[0][0] - last[0], s[0][1] - last[1]) * scale / (speed * 2.4));
      st.push({pts: s, len: L, t0: t, t1: t + Math.max(0.05, L / speed)}); t = st[st.length - 1].t1; last = s[s.length - 1];
    }
    const sk = {name, by, t0, t1: t, c: centre, k: scale, st}; SK.push(sk); return sk;
  }
  function sketchTip(sk, t) { // the pen point (world) at time t, and whether it is on the paper
    const S = sk.st; if (t <= S[0].t0) return {p: sk2w(sk, S[0].pts[0]), down: false};
    for (let i = 0; i < S.length; i++) {
      const s = S[i];
      if (t < s.t0) { const a = S[i - 1].pts[S[i - 1].pts.length - 1], b = s.pts[0], u = sm((t - S[i - 1].t1) / (s.t0 - S[i - 1].t1)); return {p: sk2w(sk, [lerp(a[0], b[0], u), lerp(a[1], b[1], u)]), down: false}; }
      if (t <= s.t1) return {p: sk2w(sk, along(s.pts, (t - s.t0) / (s.t1 - s.t0))), down: true};
    }
    const e = S[S.length - 1].pts; return {p: sk2w(sk, e[e.length - 1]), down: false};
  }
  const sk2w = (sk, q) => [sk.c[0] + q[0] * sk.k, sk.c[1] + q[1] * sk.k, sk.c[2]];
  function along(pts, u) { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    let need = clamp(u, 0, 1) * L; for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (need <= d) return [lerp(pts[i - 1][0], pts[i][0], d ? need / d : 0), lerp(pts[i - 1][1], pts[i][1], d ? need / d : 0)]; need -= d; } return pts[pts.length - 1]; }
  function penIK(p, sk, t) {
    if (t < sk.t0 - 0.35 || t > sk.t1 + 0.35) return;
    const w = sm((t - (sk.t0 - 0.35)) / 0.3) * (1 - sm((t - sk.t1) / 0.3)), tip = sketchTip(sk, t);
    const target = tip.down ? tip.p : add(tip.p, [0, 0, 3]);
    const side = sk.by === 'girl' ? 'r' : 'r';
    K.writeAt(p, side, target, w, sk.by === 'girl' ? 4.5 : pencilLen(t), [-0.3, -1, -0.2]);
    K.lookAt(p, tip.p, 0.55 * w);
  }
  function drawSketch(ctx, V, sk, t, o = {}) { // the graphite lines laid down so far
    ctx.save(); ctx.strokeStyle = o.color || '#ECE7DC'; ctx.lineWidth = Math.max(2, V.s * (o.w || 1.25)); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.globalAlpha = o.alpha == null ? 1 : o.alpha;
    for (const s of sk.st) {
      if (t <= s.t0) break; const u = clamp((t - s.t0) / (s.t1 - s.t0), 0, 1), pts = cutPts(s.pts, u);
      ctx.beginPath(); pts.forEach((q, i) => { const P = K.P3(V, sk2w(sk, q)); i ? ctx.lineTo(P[0], P[1]) : ctx.moveTo(P[0], P[1]); }); ctx.stroke();
    }
    ctx.restore();
  }
  function cutPts(pts, u) {
    if (u >= 1) return pts; let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    let need = u * L; const out = [pts[0]];
    for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      if (need <= d) { out.push([lerp(pts[i - 1][0], pts[i][0], d ? need / d : 0), lerp(pts[i - 1][1], pts[i][1], d ? need / d : 0)]); return out; } need -= d; out.push(pts[i]); }
    return out;
  }

  // shapes (local cm, y up)
  const circle = (cx, cy, r, n = 20, a0 = -1.7, turns = 1.06) => Array.from({length: n + 1}, (_, i) => { const a = a0 + i / n * Math.PI * 2 * turns; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
  const CAKE = [[[-12, -7], [12, -7], [12, 0], [-12, 7], [-12, -7]], [[-12, 0.5], [12, -3]], circle(-6.5, 10, 2.6, 14), [[-6.5, 12.6], [-5, 15.5]]];
  const BIRD = [circle(0, 0, 7.5, 18, 2.5, 1.02).map(q => [q[0] * 1.25, q[1] * 0.85]), circle(9, 4.5, 4.3, 14), [[13, 5.5], [17.5, 4.2], [13, 3]], [[-9, 1], [-16, 5], [-15, -1.5], [-9, -1.5]], [[-2, 2.5], [1, 10], [5.5, 2.5]]];
  const WHEEL = [circle(10, 30, 30, 26), [[10, 0], [10, 60]], [[-20, 30], [40, 30]], circle(-38, 7, 7, 12), [[-27, 46], [18, 46]], [[18, 46], [22, 88], [33, 90]], [[-20, 46], [-20, 64], [16, 64]], [[-25, 46], [-38, 14], [-49, 12]]];
  const ROSE = [[[0, -22], [1.5, -8], [0, 4], [0.5, 14]], [[0.6, -8], [-6, -4], [-8, 0], [-2, -3], [0.6, -8]], [[0.6, -1], [6.5, 3], [8, 7], [2, 4], [0.6, -1]],
    [[-5.5, 14], [-6.5, 20], [-3, 25], [3, 25], [6.5, 20], [5.5, 14], [0, 12], [-5.5, 14]], [[0, 22], [-2.2, 19.5], [0.5, 17], [2.6, 19.5], [0.4, 22.5]]];
  const HEART = Array.from({length: 33}, (_, i) => { const a = i / 32 * Math.PI * 2; return [16 * Math.sin(a) ** 3 / 16 * 12, (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16 * 12]; });

  let skCake, skBird, skWheel, skRose, skHeart;
  function buildSketches() {
    SK.length = 0;
    const kp = kai(T.cakeDraw), r0 = root(kp);
    skCake = sketch('cake', 'kai', T.cakeDraw + 0.1, [r0[0] + 40, 110, r0[2] + 34], 1.5, CAKE, 70);
    skBird = sketch('bird', 'kai', T.birdDraw + 0.1, [r0[0] + 42, 132, r0[2] + 32], 1.45, BIRD, 80);
    const kw = root(kai(T.wcDraw)); skWheel = sketch('wheel', 'kai', T.wcDraw + 0.1, [kw[0] + 40, 96, kw[2] + 26], 0.5, WHEEL, 75);
    const kr = root(kai(T.roseDraw)); skRose = sketch('rose', 'kai', T.roseDraw + 0.1, [kr[0] + 40, 112, kr[2] + 30], 1.25, ROSE, 62);
    skHeart = sketch('heart', 'girl', T.heartDraw + 0.1, skyHeartC(), 1.15, [HEART], 40);
  }
  function skyHeartC() { const a = X.landX, b = X.landX + 48; return [(a + b) / 2 + 26, X.hillH + 205, -6]; }

  // ------------------------------------------------------------------ props in the world
  const G2 = 980; // gravity, cm/s²
  function cakeState(t) {
    if (t < T.cakeReal) return null;
    const from = add(skCake.c, [0, 0, 0]), to = X.cakeSpot;
    if (t < T.cakeLand) { const u = (t - T.cakeReal) / (T.cakeLand - T.cakeReal), y = lerp(from[1], to[1], ei(u)); return {c: [lerp(from[0], to[0], u), y, lerp(from[2], to[2], u)], sq: 1, ang: 0}; }
    if (t < X.grab2) { const l = t - T.cakeLand; return {c: [to[0], to[1] + Math.max(0, Math.sin(l * 18) * 5 * Math.exp(-l * 9)), to[2]], sq: 1 - 0.2 * Math.exp(-l * 14) * Math.cos(l * 30), ang: 0}; }
    if (t > T.bite[2] + 0.05) return null;
    const p = kaiPose(t, K.newPose()), h = handPt(p, 'l'); let bites = 0; for (const b of T.bite) if (t > b) bites++;
    return {c: add(h, [6, 7, 5]), sq: 1, ang: -0.25, held: true, bites};
  }
  function birdPos(t) {
    const c = skBird.c; if (t < T.birdFly) return c;
    const u = t - T.birdFly, kp = kai(Math.min(t, T.walk1)), hc = add(headC(kp), [0, 25, 0]);
    if (u < 1.2) { const a = u / 1.2 * Math.PI * 2 * 0.85; return [hc[0] + Math.cos(a - 0.2) * 55 * (0.6 + u * 0.4), hc[1] + Math.sin(a) * 22 + u * 12, hc[2] + Math.sin(a - 0.2) * 40]; }
    const v = u - 1.2; return [hc[0] + 55 + v * 260, hc[1] + 20 + v * 190 + Math.sin(v * 6) * 8, hc[2]];
  }
  function birdPos2(t) { // the bird comes back and flies with them on the line
    const d = glideD(t), lp = lineAt(d + 120); return [lp.x + Math.sin(t * 2) * 12, lp.y + 150 + Math.sin(t * 3) * 10, 30];
  }
  function wheelState(t) {
    if (t < T.wcReal) return null;
    const a = skWheel.c, grow = eo((t - T.wcReal) / 0.5), u = eo((t - (T.wcReal + 0.2)) / (T.wcArrive - T.wcReal - 0.2));
    const k = lerp(0.5, 1, grow), x = lerp(a[0], X.wcPos[0], u), y = Math.max(0, lerp(a[1] - 18, 0, eo((t - T.wcReal) / 0.45))), z = lerp(a[2], X.wcPos[2], u);
    return {o: [x, y, z], k, spin: (x - a[0]) / 30};
  }
  function roseState(t) {
    if (t < T.roseReal) return null;
    if (t < T.roseTake) return {base: sk2w(skRose, [0, -22]), k: 1.25, ang: 0, bloom: eo((t - T.roseReal) / 0.4)};
    if (t < T.take) { const p = kaiPose(t, tmpA), h = handPt(p, 'l'); return {base: add(h, [0, -14, 3]), k: 1.25, ang: -0.12, bloom: 1, holder: 'kai'}; }
    if (t < T.hop + 0.2 || t < 1e9) { const p = girlPose(t, tmpA), h = handPt(p, 'l'); return {base: add(h, [0, -14, -3]), k: 1.25, ang: 0.15, bloom: 1, holder: 'girl'}; }
  }
  const roseGrip = () => sk2w(skRose, [0.6, -7]);
  // the heart above Kai's head: stays clear of the head, bobs, gets rubbed away
  function heartC(t, p) { const hc = headC(p || kaiPose(t, tmpA)); return add(hc, [4, 16 + 22 + 4 + Math.sin(t * 4) * 1.5, 6]); }
  function rubPt(t, p) { const c = heartC(t, p); return add(c, [Math.sin((t - T.rub) * 22) * 10, Math.cos((t - T.rub) * 11) * 4 - 2, 9]); }

  // ------------------------------------------------------------------ backgrounds
  let town = [], garden = [], sky = [];
  function buildWorld() {
    town = []; garden = []; sky = [];
    // town: a street of hand-drawn buildings from where Kai starts walking to past the old man
    let x = X.walk1End - 300; const xEnd = X.oldX + 200;
    let i = 0;
    while (x < xEnd) {
      const w = 120 + rnd(i, 1) * 90, h = 240 + rnd(i, 2) * 230, roof = rnd(i, 3) < 0.35 ? 'gable' : 'flat';
      town.push({type: 'building', x, w, h, roof, seed: i, depth: -260}); x += w + 12 + rnd(i, 4) * 30; i++;
    }
    for (let lx = X.walk1End - 200; lx < xEnd; lx += 340) town.push({type: 'lamp', x: lx + 60, seed: lx | 0, depth: -120});
    town.push({type: 'bench', x: X.oldX + 230, seed: 7, depth: -150});
    town.push({type: 'tree', x: X.walk1End + 120, seed: 3, depth: -170, h: 230});
    // far skyline (parallax)
    for (let k = 0; k < 26; k++) sky.push({type: 'sky', x: X.walk1End - 600 + k * 95, w: 70 + rnd(k, 9) * 50, h: 140 + rnd(k, 8) * 160, seed: k});
    // garden round the girl
    const gx = X.girlX;
    for (let fx = gx - 200; fx < gx + 600; fx += 46) garden.push({type: 'fence', x: fx, seed: fx | 0, depth: -200});
    garden.push({type: 'tree', x: gx - 150, seed: 11, depth: -230, h: 280}, {type: 'tree', x: gx + 420, seed: 12, depth: -230, h: 250});
    for (let k = 0; k < 8; k++) garden.push({type: 'bush', x: gx - 180 + k * 105 + rnd(k, 3) * 30, seed: 20 + k, depth: -190});
    const cols = [C.pink, C.yellow, C.rose, C.white, C.lilac, C.accent];
    for (let k = 0; k < 26; k++) garden.push({type: 'flower', x: gx + 24 + k * 13 + rnd(k, 5) * 8, z: -60 + rnd(k, 6) * 60, h: 26 + rnd(k, 7) * 22, col: cols[k % cols.length], kind: rnd(k, 8) < 0.5 ? 'tulip' : 'daisy', seed: 40 + k});
    for (let k = 0; k < 14; k++) garden.push({type: 'flower', x: gx - 170 + k * 17 + rnd(k, 15) * 9, z: -90 + rnd(k, 16) * 30, h: 22 + rnd(k, 17) * 18, col: cols[(k + 2) % cols.length], kind: rnd(k, 18) < 0.5 ? 'tulip' : 'daisy', seed: 80 + k});
  }
  // reveal: the world sketches itself in a little ahead of Kai
  const revealFront = t => t < T.walk1 ? -1e9 : root(kai(Math.min(t, T.hop))) [0] + 520 + Math.max(0, t - T.walk1) * 8;
  function sketchy(ctx, pts, seed, amp = 1.1, close = false) { ctx.beginPath(); pts.forEach((q, i) => { const x = q[0] + jit(seed, i * 2, amp), y = q[1] + jit(seed, i * 2 + 1, amp); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); if (close) ctx.closePath(); }
  function partial(pts, u) { if (u >= 1) return pts; const n = Math.max(2, Math.ceil(pts.length * u)); return pts.slice(0, n); }
  function drawTown(ctx, V, t, drawingNo) {
    const front = revealFront(t);
    const P = (x, y, z = 0) => K.P3(V, [x, y, z]);
    // far skyline first
    for (const b of sky) {
      const u = clamp((front - b.x * 1) / 260, 0, 1); if (u <= 0) continue;
      const par = 0.55;
      const sx = V.x + (b.x * par + (1 - par) * camX) * V.s, sw = b.w * V.s * 0.62, sh = b.h * V.s * 0.62, gy = V.y - 14 * V.s;
      ctx.save(); ctx.globalAlpha = 0.55 * u; ctx.fillStyle = '#1A1D23'; ctx.strokeStyle = '#3A3F49'; ctx.lineWidth = Math.max(1, V.s * 0.5);
      const pts = [[sx, gy], [sx, gy - sh], [sx + sw, gy - sh], [sx + sw, gy]];
      sketchy(ctx, partial(pts, u), b.seed + drawingNo * 3, 0.8); ctx.fill(); ctx.stroke(); ctx.restore();
    }
    for (const e of town.slice().sort((a, b) => a.depth - b.depth)) drawElement(ctx, V, e, clamp((front - e.x) / 220, 0, 1), t, drawingNo);
  }
  function drawGarden(ctx, V, t, drawingNo, layer) {
    const front = revealFront(t);
    for (const e of garden) {
      if (layer === 'back' && e.type === 'flower' && e.z > -40) continue;
      if (layer === 'front' && !(e.type === 'flower' && e.z > -40)) continue;
      drawElement(ctx, V, e, clamp((front - e.x) / 200, 0, 1), t, drawingNo);
    }
  }
  function drawElement(ctx, V, e, u, t, n) {
    if (u <= 0) return;
    const P = (x, y, z) => K.P3(V, [x, y, z == null ? e.depth || 0 : z]), s = V.s, sd = e.seed + n * 7;
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (e.type === 'building') {
      const a = P(e.x, 0), b = P(e.x + e.w, e.h); const x0 = a[0], x1 = b[0], y0 = a[1], y1 = b[1];
      const pts = e.roof === 'gable' ? [[x0, y0], [x0, y1], [(x0 + x1) / 2, y1 - 40 * s * 0.6], [x1, y1], [x1, y0]] : [[x0, y0], [x0, y1], [x1, y1], [x1, y0]];
      ctx.fillStyle = C.fill; ctx.strokeStyle = '#737884'; ctx.lineWidth = Math.max(1.4, s * 0.7); ctx.globalAlpha = 0.25 + 0.75 * u;
      sketchy(ctx, partial(pts, u), sd, 1); if (u >= 1) ctx.fill(); ctx.stroke();
      if (u > 0.7) { // windows, a door
        ctx.globalAlpha = (u - 0.7) / 0.3; const cols = Math.max(2, Math.floor(e.w / 42)), rows = Math.max(2, Math.floor((e.h - 70) / 62));
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
          const wx = e.x + (c + 0.5) * e.w / cols - 9, wy = 90 + r * 62, q = P(wx, wy + 26), q2 = P(wx + 18, wy);
          const lit = rnd(e.seed * 31 + r, c) < 0.42;
          ctx.fillStyle = lit ? 'rgba(255,216,77,.22)' : '#191C22'; ctx.strokeStyle = C.dim; ctx.lineWidth = Math.max(1, s * 0.4);
          sketchy(ctx, [[q[0], q[1]], [q2[0], q[1]], [q2[0], q2[1]], [q[0], q2[1]]], sd + r * 9 + c, 0.6, true); ctx.fill(); ctx.stroke();
        }
        const dx = e.x + e.w * 0.5 - 14, d0 = P(dx, 0), d1 = P(dx + 28, 58);
        ctx.fillStyle = '#20232A'; sketchy(ctx, [[d0[0], d0[1]], [d0[0], d1[1]], [d1[0], d1[1]], [d1[0], d0[1]]], sd + 99, 0.6); ctx.fill(); ctx.stroke();
      }
    } else if (e.type === 'lamp') {
      const a = P(e.x, 0), b = P(e.x, 210); ctx.strokeStyle = C.line; ctx.lineWidth = Math.max(1.4, s * 0.8);
      sketchy(ctx, partial([[a[0], a[1]], [b[0], b[1]], [b[0] + 18 * s, b[1] + 4 * s]], u), sd, 0.8); ctx.stroke();
      if (u > 0.8) { ctx.fillStyle = 'rgba(255,216,77,.55)'; ctx.beginPath(); ctx.arc(b[0] + 18 * s, b[1] + 9 * s, 5 * s, 0, 7); ctx.fill(); ctx.globalAlpha = 0.12; ctx.beginPath(); ctx.arc(b[0] + 18 * s, b[1] + 9 * s, 22 * s, 0, 7); ctx.fill(); }
    } else if (e.type === 'bench') {
      const p = (x, y) => { const q = P(e.x + x, y); return [q[0], q[1]]; }; ctx.strokeStyle = C.line; ctx.lineWidth = Math.max(1.4, s * 0.8);
      sketchy(ctx, partial([p(0, 0), p(0, 42), p(110, 42), p(110, 0)], u), sd, 0.8); ctx.stroke();
      sketchy(ctx, partial([p(0, 42), p(4, 80), p(106, 80), p(110, 42)], u), sd + 3, 0.8); ctx.stroke();
    } else if (e.type === 'tree') {
      const a = P(e.x, 0), b = P(e.x, e.h * 0.55), cr = P(e.x, e.h * 0.72); ctx.strokeStyle = C.line; ctx.lineWidth = Math.max(1.6, s * 1.0);
      sketchy(ctx, partial([[a[0], a[1]], [b[0], b[1]]], u), sd, 0.8); ctx.stroke();
      if (u > 0.5) { ctx.globalAlpha = (u - 0.5) * 2; ctx.fillStyle = '#1F2A24'; ctx.strokeStyle = '#4F7A5E';
        const R = e.h * 0.3 * s, pts = []; for (let k = 0; k <= 18; k++) { const an = k / 18 * Math.PI * 2, rr = R * (0.86 + 0.14 * Math.sin(an * 5 + e.seed)); pts.push([cr[0] + Math.cos(an) * rr, cr[1] + Math.sin(an) * rr * 0.85]); }
        sketchy(ctx, pts, sd, 1.2, true); ctx.fill(); ctx.stroke(); }
    } else if (e.type === 'fence') {
      const a = P(e.x, 0), b = P(e.x, 70); ctx.strokeStyle = '#6E7480'; ctx.lineWidth = Math.max(1.2, s * 0.6);
      sketchy(ctx, partial([[a[0], a[1]], [b[0], b[1]], [b[0] + 4 * s, b[1] - 6 * s]], u), sd, 0.6); ctx.stroke();
      const c = P(e.x + 46, 0); if (u >= 1) { ctx.beginPath(); ctx.moveTo(a[0], a[1] - 24 * s); ctx.lineTo(c[0], c[1] - 24 * s); ctx.moveTo(a[0], a[1] - 52 * s); ctx.lineTo(c[0], c[1] - 52 * s); ctx.stroke(); }
    } else if (e.type === 'bush') {
      const c = P(e.x, 22), R = 40 * s; ctx.globalAlpha = u; ctx.fillStyle = '#1F2B24'; ctx.strokeStyle = '#4F7A5E'; ctx.lineWidth = Math.max(1.2, s * 0.7);
      const pts = []; for (let k = 0; k <= 16; k++) { const an = Math.PI + k / 16 * Math.PI, rr = R * (0.8 + 0.2 * Math.abs(Math.sin(an * 4 + e.seed))); pts.push([c[0] + Math.cos(an) * rr * 1.3, c[1] + Math.sin(an) * rr * 0.7 + 18 * s]); }
      sketchy(ctx, pts, sd, 0.9, true); ctx.fill(); ctx.stroke();
    } else if (e.type === 'flower') {
      const sway = Math.sin(t * 1.8 + e.seed) * 2.2, base = P(e.x, 0, e.z), top = P(e.x + sway, e.h * u, e.z); ctx.strokeStyle = C.leaf; ctx.lineWidth = Math.max(1.4, s * 0.75);
      ctx.beginPath(); ctx.moveTo(base[0], base[1]); ctx.quadraticCurveTo(base[0] + sway * s, (base[1] + top[1]) / 2, top[0], top[1]); ctx.stroke();
      if (u > 0.9) { const k = s * 1.0; ctx.fillStyle = e.col; ctx.strokeStyle = C.ink; ctx.lineWidth = Math.max(1, s * 0.35);
        if (e.kind === 'tulip') { ctx.beginPath(); ctx.moveTo(top[0] - 4 * k, top[1]); ctx.lineTo(top[0] - 4.5 * k, top[1] - 7 * k); ctx.lineTo(top[0] - 1.5 * k, top[1] - 4.5 * k); ctx.lineTo(top[0], top[1] - 8 * k); ctx.lineTo(top[0] + 1.5 * k, top[1] - 4.5 * k); ctx.lineTo(top[0] + 4.5 * k, top[1] - 7 * k); ctx.lineTo(top[0] + 4 * k, top[1]); ctx.quadraticCurveTo(top[0], top[1] + 3 * k, top[0] - 4 * k, top[1]); ctx.fill(); ctx.stroke(); }
        else { for (let q = 0; q < 7; q++) { const an = q / 7 * Math.PI * 2 + e.seed; ctx.beginPath(); ctx.ellipse(top[0] + Math.cos(an) * 3.6 * k, top[1] - 3 * k + Math.sin(an) * 3.6 * k, 2.4 * k, 1.5 * k, an, 0, 7); ctx.fill(); }
          ctx.fillStyle = C.yellow; ctx.beginPath(); ctx.arc(top[0], top[1] - 3 * k, 1.8 * k, 0, 7); ctx.fill(); } }
    }
    ctx.restore();
  }
  let camX = 0;
  function butterfly(t, i) { const gx = X.girlX + 40, a = t * (0.9 + i * 0.2) + i * 2.1; return [gx + Math.sin(a) * (55 + i * 18) + i * 30, 60 + Math.sin(a * 1.7 + i) * 26 + i * 10, -30 + Math.cos(a) * 30]; }
  function drawButterfly(ctx, V, p, t, col, i) {
    const q = K.P3(V, p), k = V.s * 1.0, flap = Math.abs(Math.sin(t * 16 + i * 2)) * 0.8 + 0.2;
    ctx.save(); ctx.translate(q[0], q[1]); ctx.fillStyle = col; ctx.strokeStyle = C.ink; ctx.lineWidth = Math.max(1, V.s * 0.3);
    for (const sg of [-1, 1]) { ctx.save(); ctx.scale(sg * flap, 1); ctx.beginPath(); ctx.ellipse(4 * k, -3 * k, 4.2 * k, 3.2 * k, -0.5, 0, 7); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.ellipse(3 * k, 2.4 * k, 2.8 * k, 2.2 * k, 0.5, 0, 7); ctx.fill(); ctx.stroke(); ctx.restore(); }
    ctx.strokeStyle = C.ink; ctx.lineWidth = Math.max(1, V.s * 0.5); ctx.beginPath(); ctx.moveTo(0, -4 * k); ctx.lineTo(0, 4 * k); ctx.stroke(); ctx.restore();
  }
  function groundY(x) { const h0 = X.hill - 520, h1 = X.hill - 140; if (x < h0) return 0; if (x > h1) return X.hillH; return X.hillH * sm((x - h0) / (h1 - h0)); }
  function drawGround(ctx, V, t, n) {
    const x0 = camX - W / 2 / V.s - 50, x1 = camX + W / 2 / V.s + 50, pts = [];
    for (let x = x0; x <= x1; x += 25) { const q = K.P3(V, [x, groundY(x), 0]); pts.push([q[0], q[1]]); }
    ctx.save(); ctx.strokeStyle = '#3A3F4A'; ctx.lineWidth = Math.max(2, V.s * 0.8); ctx.lineCap = 'round';
    if (t > T.glideEnd - 3) { // the hill: filled
      ctx.fillStyle = '#1B221E'; ctx.beginPath(); pts.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.lineTo(pts[pts.length - 1][0], H + 10); ctx.lineTo(pts[0][0], H + 10); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#5E8B6B';
    }
    sketchy(ctx, pts, n * 5, 0.6); ctx.stroke();
    ctx.globalAlpha = 0.35; ctx.lineWidth = Math.max(1, V.s * 0.45);
    for (let x = Math.floor(x0 / 60) * 60; x < x1; x += 60) { const q = K.P3(V, [x, groundY(x), 0]); ctx.beginPath(); ctx.moveTo(q[0] + 6, q[1] + 14 * V.s * 0.3); ctx.lineTo(q[0] - 10, q[1] + 30 * V.s * 0.3); ctx.stroke(); }
    ctx.restore();
  }
  function drawSunset(ctx, V, t) {
    const k = sm((camX - (X.hill - 1500)) / 900); if (k <= 0) return;
    ctx.save(); ctx.globalAlpha = k;
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#17191E'); g.addColorStop(0.42, '#2B2540'); g.addColorStop(0.68, '#6B3A4C'); g.addColorStop(0.84, '#C8644A'); g.addColorStop(1, '#E58A4E');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const sun = K.P3(V, [X.hill + 120 + (camX - X.hill) * 0.6, X.hillH + 110 - Math.max(0, t - T.glideEnd) * 5, -400]);
    const rg = ctx.createRadialGradient(sun[0], sun[1], 10, sun[0], sun[1], 420); rg.addColorStop(0, 'rgba(255,216,140,.55)'); rg.addColorStop(1, 'rgba(255,120,71,0)');
    ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#FFC46B'; ctx.beginPath(); ctx.arc(sun[0], sun[1], 70 * V.s / 3, 0, 7); ctx.fill();
    ctx.restore();
  }
  function drawClouds(ctx, V, t) {
    const k = clamp((t - T.hop + 1) / 1.5, 0, 1) * (1 - clamp((t - T.wipe) / 0.5, 0, 1)); if (k <= 0) return;
    ctx.save(); ctx.globalAlpha = 0.7 * k; ctx.strokeStyle = '#5A5F6B'; ctx.fillStyle = '#1C1F26'; ctx.lineWidth = Math.max(1.4, V.s * 0.6);
    for (let i = 0; i < 9; i++) {
      const cx = X.lineStart - 200 + i * 330 + (camX - X.lineStart) * 0.35, cy = 300 + rnd(i, 3) * 220; const q = K.P3(V, [cx, cy, -500]);
      const pts = []; for (let a = 0; a <= 20; a++) { const an = Math.PI + a / 20 * Math.PI, r = (40 + rnd(i, 4) * 25) * V.s * (0.85 + 0.15 * Math.abs(Math.sin(an * 3 + i))); pts.push([q[0] + Math.cos(an) * r * 1.6, q[1] + Math.sin(an) * r * 0.7]); }
      sketchy(ctx, pts, i * 7, 1, true); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  // ------------------------------------------------------------------ props: real drawings
  function drawCake(ctx, V, st, n, alpha = 1) {
    const q = K.P3(V, st.c), k = V.s * 1.5; ctx.save(); ctx.translate(q[0], q[1]); ctx.rotate(st.ang || 0); ctx.scale(1, st.sq || 1); ctx.globalAlpha = alpha;
    const L = (x, y) => [x * k, -y * k];
    // bites come out of the front (the side towards his mouth)
    const cnv = document.createElement('canvas'); // small layer so bites cut the cake only
    const sz = Math.ceil(40 * k); cnv.width = sz * 2; cnv.height = sz * 2; const c = cnv.getContext('2d'); c.translate(sz, sz);
    c.lineJoin = 'round'; c.strokeStyle = C.ink; c.lineWidth = Math.max(1.2, k * 0.5);
    c.fillStyle = C.sponge; c.beginPath(); [[-12, -7], [12, -7], [12, 0], [-12, 7]].forEach((p, i) => { const r = L(...p); i ? c.lineTo(...r) : c.moveTo(...r); }); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = C.cream; c.beginPath(); [[-12, 1.6], [12, -2], [12, -4.2], [-12, -0.6]].forEach((p, i) => { const r = L(...p); i ? c.lineTo(...r) : c.moveTo(...r); }); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(...L(-12, 7)); for (let x = -12; x <= 12; x += 3) c.lineTo(...L(x, 7 - (x + 12) / 24 * 7 + 1.3 * Math.sin(x))); c.lineTo(...L(12, 0)); c.lineTo(...L(12, 1.6)); c.lineTo(...L(-12, 8.6)); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = C.red; c.beginPath(); c.arc(...L(-6.5, 10), 2.6 * k, 0, 7); c.fill(); c.stroke(); c.beginPath(); c.moveTo(...L(-6.5, 12.6)); c.lineTo(...L(-5, 15.5)); c.stroke();
    if (st.bites) { c.globalCompositeOperation = 'destination-out'; for (let b = 0; b < st.bites; b++) { c.beginPath(); c.arc(...L(12 - b * 8.5, 1), (7 + b * 1.5) * k, 0, 7); c.fill(); } }
    ctx.drawImage(cnv, -sz, -sz); ctx.restore();
  }
  function drawBird(ctx, V, p, t, k = 1, flying = true) {
    const q = K.P3(V, p), s = V.s * k, flap = flying ? Math.sin(t * 22) : 0.3; ctx.save(); ctx.translate(q[0], q[1]); ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(1.2, s * 0.45); ctx.strokeStyle = C.ink;
    ctx.fillStyle = C.sky; ctx.beginPath(); ctx.ellipse(0, 0, 9.4 * s, 6.4 * s, 0, 0, 7); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-9 * s, -1 * s); ctx.lineTo(-16 * s, -5 * s); ctx.lineTo(-15 * s, 1.5 * s); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(9 * s, -4.5 * s, 4.3 * s, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = C.yellow; ctx.beginPath(); ctx.moveTo(13 * s, -5.5 * s); ctx.lineTo(17.5 * s, -4.2 * s); ctx.lineTo(13 * s, -3 * s); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = C.bg; ctx.beginPath(); ctx.arc(10.2 * s, -5.4 * s, 1 * s, 0, 7); ctx.fill();
    ctx.save(); ctx.translate(-1 * s, -2.5 * s); ctx.rotate(-0.6 * flap); ctx.fillStyle = '#4FA3E0'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-3 * s, -11 * s, 6 * s, -9 * s); ctx.quadraticCurveTo(5 * s, -2 * s, 0, 0); ctx.fill(); ctx.stroke(); ctx.restore();
    ctx.restore();
  }
  function drawWheel(ctx, V, st, part, n) { // part: 'far' (far wheel + frame) or 'near' (near wheel, armrest)
    const k = st.k, o = st.o, zf = part === 'far' ? -24 : 24, Pw = (x, y) => { const q = K.P3(V, [o[0] + x * k, o[1] + y * k, o[2] + zf * k]); return [q[0], q[1]]; };
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = C.ink; ctx.lineWidth = Math.max(1.4, V.s * 0.8 * Math.max(0.6, k));
    const wheel = (cx, cy, r, spokes) => { const c = Pw(cx, cy); const R = r * k * V.s; ctx.fillStyle = 'rgba(23,25,30,.35)'; ctx.beginPath(); ctx.arc(c[0], c[1], R, 0, 7); ctx.fill(); ctx.stroke();
      if (spokes) { ctx.beginPath(); ctx.arc(c[0], c[1], R * 0.82, 0, 7); ctx.globalAlpha = 0.6; ctx.stroke(); ctx.globalAlpha = 1; for (let a = 0; a < 3; a++) { const an = st.spin + a * Math.PI / 3; ctx.beginPath(); ctx.moveTo(c[0] + Math.cos(an) * R, c[1] + Math.sin(an) * R); ctx.lineTo(c[0] - Math.cos(an) * R, c[1] - Math.sin(an) * R); ctx.stroke(); } ctx.fillStyle = C.metal; ctx.beginPath(); ctx.arc(c[0], c[1], 3 * V.s * k, 0, 7); ctx.fill(); ctx.stroke(); } };
    const line = pts => { ctx.beginPath(); pts.forEach((q, i) => i ? ctx.lineTo(...Pw(...q)) : ctx.moveTo(...Pw(...q))); ctx.stroke(); };
    if (part === 'far') {
      wheel(10, 30, 30, true); wheel(-38, 7, 7, false);
      ctx.strokeStyle = C.metal; line([[-25, 46], [-38, 14], [-49, 12]]); line([[18, 46], [22, 88], [33, 90]]);
      ctx.fillStyle = '#3E5C8A'; ctx.strokeStyle = C.ink; const a = Pw(-27, 50), b = Pw(18, 44); ctx.beginPath(); ctx.rect(a[0], a[1], b[0] - a[0], b[1] - a[1]); ctx.fill(); ctx.stroke();
      const c1 = Pw(17, 46), c2 = Pw(23, 86); ctx.beginPath(); ctx.moveTo(c1[0], c1[1]); ctx.lineTo(c2[0] - 6 * V.s * k, c2[1]); ctx.lineTo(c2[0], c2[1]); ctx.lineTo(c1[0] + 6 * V.s * k, c1[1]); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else {
      ctx.strokeStyle = C.metal; line([[-20, 46], [-20, 64], [16, 64]]); line([[-25, 46], [-38, 14], [-49, 12]]);
      ctx.strokeStyle = C.ink; wheel(10, 30, 30, true); wheel(-38, 7, 7, false);
    }
    ctx.restore();
  }
  function drawRose(ctx, V, st, n) {
    const P = (x, y) => { const c = Math.cos(st.ang), s = Math.sin(st.ang), xx = (x * c - (y + 22) * s) * st.k, yy = (x * s + (y + 22) * c) * st.k; const q = K.P3(V, [st.base[0] + xx, st.base[1] + yy, st.base[2]]); return [q[0], q[1]]; };
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.lineWidth = Math.max(1.4, V.s * 0.65);
    ctx.strokeStyle = C.leaf; ctx.beginPath(); [[0, -22], [1.5, -8], [0, 4], [0.5, 14]].forEach((q, i) => i ? ctx.lineTo(...P(...q)) : ctx.moveTo(...P(...q))); ctx.stroke();
    ctx.fillStyle = C.leaf; for (const lf of [[[0.6, -8], [-6, -4], [-8, 0], [-2, -3]], [[0.6, -1], [6.5, 3], [8, 7], [2, 4]]]) { ctx.beginPath(); lf.forEach((q, i) => i ? ctx.lineTo(...P(...q)) : ctx.moveTo(...P(...q))); ctx.closePath(); ctx.fill(); }
    const b = st.bloom, c = P(0, 19), R = 6.5 * st.k * V.s * (0.5 + 0.5 * b);
    ctx.fillStyle = C.rose; ctx.strokeStyle = C.ink; ctx.lineWidth = Math.max(1, V.s * 0.4);
    ctx.beginPath(); ctx.moveTo(c[0] - R, c[1] - R * 0.2); ctx.quadraticCurveTo(c[0] - R * 1.05, c[1] + R * 0.9, c[0], c[1] + R * 0.95); ctx.quadraticCurveTo(c[0] + R * 1.05, c[1] + R * 0.9, c[0] + R, c[1] - R * 0.2);
    ctx.quadraticCurveTo(c[0] + R * 0.5, c[1] - R * 1.0, c[0] + R * 0.15, c[1] - R * 0.55); ctx.quadraticCurveTo(c[0], c[1] - R * 1.1, c[0] - R * 0.15, c[1] - R * 0.55); ctx.quadraticCurveTo(c[0] - R * 0.5, c[1] - R * 1.0, c[0] - R, c[1] - R * 0.2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#B8243F'; ctx.beginPath(); ctx.arc(c[0], c[1] - R * 0.1, R * 0.42, 0.4, 4.6); ctx.stroke(); ctx.beginPath(); ctx.arc(c[0] + R * 0.05, c[1] - R * 0.2, R * 0.2, 3.5, 7.5); ctx.stroke();
    ctx.restore();
  }
  function drawHeart(ctx, V, c, size, t, o = {}) {
    const q = K.P3(V, c), k = V.s * size / 24; ctx.save(); ctx.translate(q[0], q[1]); const sc = o.scale == null ? 1 : o.scale; ctx.scale(sc, sc);
    ctx.fillStyle = o.color || C.rose; ctx.strokeStyle = C.ink; ctx.lineWidth = Math.max(1.4, V.s * 0.55); ctx.lineJoin = 'round';
    ctx.beginPath(); HEART.forEach((p, i) => { const x = p[0] * k, y = -p[1] * k; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.ellipse(-5 * k, -4 * k, 2.4 * k, 1.5 * k, -0.6, 0, 7); ctx.fill();
    ctx.restore();
  }
  function popScale(t, t0) { const u = t - t0; if (u < 0) return 0; return 1 + 0.35 * Math.exp(-u * 7) * Math.sin(u * 18) * (u > 0.02 ? 1 : 0) - (u < 0.12 ? (1 - u / 0.12) : 0); }
  function sparkles(ctx, V, c, t, t0, col = C.yellow) {
    const u = t - t0; if (u < 0 || u > 0.6) return; const q = K.P3(V, c), a = 1 - u / 0.6, r0 = (10 + u * 60) * V.s;
    ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.5, V.s * 0.7) * a; ctx.lineCap = 'round'; ctx.globalAlpha = a;
    for (let i = 0; i < 8; i++) { const an = i / 8 * Math.PI * 2 + 0.3; ctx.beginPath(); ctx.moveTo(q[0] + Math.cos(an) * r0, q[1] + Math.sin(an) * r0); ctx.lineTo(q[0] + Math.cos(an) * (r0 + 7 * V.s * a), q[1] + Math.sin(an) * (r0 + 7 * V.s * a)); ctx.stroke(); }
    ctx.restore();
  }
  function crumbs(ctx, V, c, t, t0, col = C.sponge, n = 6) {
    const u = t - t0; if (u < 0 || u > 0.9) return;
    ctx.save(); ctx.fillStyle = col; ctx.globalAlpha = 1 - u / 0.9;
    for (let i = 0; i < n; i++) { const vx = (rnd(i, t0 * 10 | 0) - 0.5) * 60, vy = 20 + rnd(i + 9, t0 * 10 | 0) * 40; const p = [c[0] + vx * u, Math.max(1, c[1] + vy * u - 490 * u * u), c[2] + 4]; const q = K.P3(V, p); ctx.beginPath(); ctx.arc(q[0], q[1], (1 + rnd(i, 3) * 1.4) * V.s, 0, 7); ctx.fill(); }
    ctx.restore();
  }
  function dust(ctx, V, c, t, t0) { const u = t - t0; if (u < 0 || u > 0.5) return; const q = K.P3(V, c); ctx.save(); ctx.strokeStyle = C.line; ctx.globalAlpha = 1 - u / 0.5; ctx.lineWidth = Math.max(1, V.s * 0.5);
    for (const sg of [-1, 1]) { ctx.beginPath(); ctx.arc(q[0] + sg * (10 + u * 40) * V.s, q[1] - 3 * V.s, (4 + u * 10) * V.s, Math.PI, Math.PI * 2); ctx.stroke(); } ctx.restore(); }

  // ------------------------------------------------------------------ camera
  function kaiX(t) { if (t < T.hop) return root(kai(t))[0]; if (t < T.glideEnd) return lineAt(glideD(t)).x; return X.landX; }
  function kaiXs(t) { let s = 0; for (let k = -3; k <= 3; k++) s += kaiX(t + k * 0.1); return s / 7; }
  function camera(t) {
    const keys = [
      [0, X0(0) + 18, 0, 1.5], [8.5, X0(8.5) + 26, 0, 1.45], [19.6, X0(19.6) + 34, 0, 1.4], [20.6, null, 0, 1.15], [23.4, null, 0, 1.12],
      [24.4, 'mid-old', 0, 1.12], [31.0, 'mid-old', 0, 1.12], [31.8, null, 0, 1.12], [34.1, null, 0, 1.12], [34.8, 'far-girl', 0, 0.78], [35.5, 'far-girl', 0, 0.78],
      [36.0, X0(36) + 22, 0, 1.45], [38.9, X0(38.9) + 26, 0, 1.38], [39.7, null, 0, 1.12], [42.2, null, 0, 1.12], [42.9, 'meet', 0, 1.22], [45.8, 'meet', 0, 1.22],
      [46.4, null, 0, 1.05], [49.0, null, 0, 1.0], [49.8, 'glide', 0, 0.88], [55.4, 'glide', 0, 0.88], [56.3, 'hill', X.hillH, 1.2], [62.4, 'hill', X.hillH, 1.2],
      [64.2, 'hillwide', X.hillH + 60, 0.65], [DUR, 'hillwide', X.hillH + 60, 0.65]];
    function resolve(k, tt) {
      const v = k[1];
      if (v === null) return {x: kaiXs(tt) + 120, y: k[2]};
      if (v === 'mid-old') return {x: (X.walk1End + X.wcPos[0]) / 2 + 8, y: 0};
      if (v === 'far-girl') return {x: (kaiX(T.stunned) + X.girlX) / 2, y: 0};
      if (v === 'meet') return {x: (X.walk3End + X.girlX) / 2 + 10, y: 0};
      if (v === 'glide') { const lp = lineAt(glideD(tt)); return {x: lp.x + 90, y: Math.max(0, lp.y - 40)}; }
      if (v === 'hill') return {x: X.landX + 60, y: k[2]};
      if (v === 'hillwide') return {x: X.landX + 140, y: k[2]};
      return {x: v, y: k[2]};
    }
    let i = 0; while (i < keys.length - 1 && keys[i + 1][0] <= t) i++;
    const a = keys[i], b = keys[Math.min(keys.length - 1, i + 1)], u = b[0] > a[0] ? sm((t - a[0]) / (b[0] - a[0])) : 0;
    const A = resolve(a, t), B = resolve(b, t);
    return {x: lerp(A.x, B.x, u), y: lerp(A.y, B.y, u), zoom: lerp(a[3], b[3], u)};
  }
  const X0 = t => root(kai(t))[0];

  // ------------------------------------------------------------------ sound
  function buildEvents() {
    events.length = 0; const ev = (t, type, p = 1) => events.push({t, type, p});
    ev(0.05, 'whoosh', 1.1); for (let t = 0.5; t < T.drawEnd; t += 0.22) ev(t, 'scribble', 0.9 + rnd(t * 10 | 0, 1) * 0.2);
    ev(T.shrink, 'rise', 1.3); ev(T.land, 'tick', 1.2); ev(T.land + 0.12, 'tick', 1.4); ev(T.alive, 'boing', 1.2); ev(X.grab1, 'pop', 1.3);
    for (const sk of SK) { for (let t = sk.t0; t < sk.t1; t += 0.2) ev(t, 'scribble', 0.95 + rnd(t * 10 | 0, 2) * 0.15); }
    ev(T.cakeReal, 'ding', 1); ev(T.cakeLand, 'thud', 1.2); ev(X.grab2, 'pop', 1.1); for (const b of T.bite) ev(b, 'slap', 1.6);
    ev(T.birdReal, 'ding', 1.15); ev(T.birdFly, 'whoosh', 1.3); ev(T.birdFly + 0.5, 'swish', 1.4);
    ev(T.wcReal, 'ding', 0.9); ev(T.wcReal + 0.3, 'whoosh', 0.8); ev(T.wcArrive, 'thump', 0.9); ev(T.sit + 1.0, 'thud', 0.8);
    ev(T.heart, 'boing', 1); ev(T.rub, 'erase', 1); ev(T.rub + 0.5, 'erase', 1.1); ev(T.roseReal, 'ding', 1.2); ev(T.herHeart, 'boing', 1.15); ev(T.herHeart + 0.15, 'boing', 0.95);
    ev(T.lineDraw, 'rise', 1); ev(T.hop, 'whoosh', 1); ev(T.glideEnd, 'thump', 1); ev(T.heartReal, 'ding', 1.3); ev(T.stubGone, 'pop', 1.4);
    for (let t = T.theEnd; t < T.theEnd + 1.6; t += 0.2) ev(t, 'scribble', 1); ev(T.wipe, 'erase', 0.9); ev(T.wipe + 0.6, 'erase', 1);
    // footsteps
    for (const [a, d] of [[T.walk1, T.walk1Dur], [T.walk2, T.walk2Dur], [T.walk3, T.walk3Dur]]) for (let t = a + 0.25; t < a + d; t += 0.685) ev(t, 'step', 0.9 + rnd(t * 10 | 0, 5) * 0.2);
    for (let t = T.run + 0.1; t < T.hop; t += 0.28) ev(t, 'step', 1.2);
    events.sort((a, b) => a.t - b.t);
  }

  // ------------------------------------------------------------------ the frame
  function frame(ctx, t) {
    t = clamp(t, 0, DUR - 1e-3);
    const n = Math.floor(t * 12), cam = camera(t), S = S0 * cam.zoom; camX = cam.x;
    const V = {x: W / 2 - cam.x * S, y: GY + cam.y * S, s: S, yaw: 0};
    ctx.save(); ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
    drawSunset(ctx, V, t); drawClouds(ctx, V, t);
    if (t >= T.walk1) { drawTown(ctx, V, t, n); drawGarden(ctx, V, t, n, 'back'); }
    drawGround(ctx, V, t, n);
    // butterflies behind the girl
    if (t > T.walk2 + 1 && t < T.hop + 2) [C.yellow, C.pink, C.lilac].forEach((c, i) => drawButterfly(ctx, V, butterfly(t, i), t, c, i));
    // the glide line
    if (t >= T.lineDraw) drawLine(ctx, V, t, n);
    // actors, back to front
    const actors = [];
    if (t > X.oldT0) actors.push({z: -15, draw: () => drawOld(ctx, V, t, n)});
    if (t > 30) actors.push({z: -28, draw: () => drawGirl(ctx, V, t, n)});
    actors.push({z: 10, draw: () => drawKai(ctx, V, t, n)});
    actors.sort((a, b) => a.z - b.z).forEach(a => a.draw());
    if (t >= T.walk1) drawGarden(ctx, V, t, n, 'front');
    // the bird
    if (t >= T.birdFly && t < T.walk1 + 0.5) drawBird(ctx, V, birdPos(t), t, 1.45, true);
    if (t > 51.2 && t < 55.4) { const k = win(t, 51.4, 55.0, 0.4); ctx.save(); ctx.globalAlpha = k; drawBird(ctx, V, birdPos2(t), t, 1.3, true); ctx.restore(); }
    // the heart in the sky she draws
    if (t >= skHeart.t0 && t < T.heartReal) drawSketch(ctx, V, skHeart, t, {color: '#FFB3C8', w: 1.1});
    if (t >= T.heartReal) { const up = (t - T.heartReal) * 6, g = 0.5 + 0.5 * Math.sin(t * 3); drawHeart(ctx, V, add(skHeart.c, [0, up, 0]), 30, t, {scale: Math.min(1.15, popScale(t, T.heartReal)), color: '#FF5C8A'});
      sparkles(ctx, V, skHeart.c, t, T.heartReal, C.pink); ctx.save(); ctx.globalAlpha = 0.18 * g; const q = K.P3(V, add(skHeart.c, [0, up, 0])); const rg = ctx.createRadialGradient(q[0], q[1], 5, q[0], q[1], 140); rg.addColorStop(0, '#FF7EB9'); rg.addColorStop(1, 'rgba(255,126,185,0)'); ctx.fillStyle = rg; ctx.fillRect(q[0] - 150, q[1] - 150, 300, 300); ctx.restore(); }
    // the big pencil: draws Kai, shrinks, drops
    bigPencil(ctx, V, t);
    // The End, the eraser wipe back to the empty page
    if (t >= T.theEnd) theEnd(ctx, V, t);
    if (t >= T.wipe) wipe(ctx, t);
    ctx.restore();
  }

  function drawKai(ctx, V, t, n) {
    const f = (tt, out) => kaiPose(tt, out);
    const I0 = K.intro(t, {tIn: 0.45, tDraw: 2.0, tOut: 0.45});
    const drawing = t < T.drawEnd;
    const pose = f(t);
    const dyn = drawing ? null : K.dynamics(f, t);
    const al = t - T.alive; if (dyn && al > 0 && al < 0.8) dyn.squash *= 1 - 0.16 * Math.exp(-al * 5.5) * Math.cos(al * 24);
    const extras = [], props = [];
    if (t >= X.grab1 && t < T.give + 0.25) props.push({type: 'pencil', hand: 'r', len: pencilLen(t), tip: penTipNow(t, V)});
    // the cake in his hand, the rose in his hand: depth-sorted with his limbs
    const cs = cakeState(t); if (cs && cs.held) extras.push({z: K.P3(V, cs.c)[2] + 1, draw: c => drawCake(c, V, cs, n)});
    const rs = roseState(t); if (rs && rs.holder === 'kai') extras.push({z: K.P3(V, rs.base)[2] + 1, draw: c => drawRose(c, V, rs, n)});
    // sketches he is drawing
    for (const sk of SK) if (sk.by === 'kai' && t >= sk.t0 && t < realAt(sk) + 0.3) { const a = t < realAt(sk) ? 1 : 1 - (t - realAt(sk)) / 0.3; drawSketch(ctx, V, sk, t, {alpha: a}); }
    // world props in front of / behind him
    if (cs && !cs.held) { if (t < X.grab2 + 0.05) { drawCake(ctx, V, cs, n); if (t < T.cakeReal + 0.6) sparkles(ctx, V, skCake.c, t, T.cakeReal); dust(ctx, V, X.cakeSpot, t, T.cakeLand); } }
    if (t >= T.birdReal && t < T.birdFly) { drawBird(ctx, V, skBird.c, t, 1.45 * popScale(t, T.birdReal), false); sparkles(ctx, V, skBird.c, t, T.birdReal); }
    if (rs && !rs.holder) { drawRose(ctx, V, rs, n); sparkles(ctx, V, add(rs.base, [0, 40, 0]), t, T.roseReal, C.pink); }
    // the pencil lying on the floor
    if (t >= T.land && t < X.grab1) { const q = K.P3(V, X.pencilSpot), L = 19 * V.s; K.pencil(ctx, q[0] - L * 0.5, q[1], 0, L, {s: V.s / 3.3, ink: C.ink, bg: C.bg}); }
    // the heart above his head (behind his rubbing hand)
    if (t >= T.heart && t < T.rubEnd + 0.4) heartAbove(ctx, V, t, pose);
    if (t >= T.herHeart + 0.1 && t < T.run + 0.5) { const hc = add(headC(pose), [3, 40 + Math.sin(t * 4) * 1.5, 6]); drawHeart(ctx, V, hc, 15, t, {scale: popScale(t, T.herHeart + 0.12) * (1 - sm((t - T.run) / 0.4))}); }
    const face = K.faceAt(KAI_FACE, t, {blink: t > T.alive + 0.2});
    const st = Object.assign({}, KAI, {face, props, extras, time: t, talk: chew(t)});
    if (drawing) st.reveal = I0.reveal;
    const o = K.draw(ctx, pose, V, st, n, dyn);
    if (drawing) X.revealPen = o.pen;
    if (rs && rs.holder === 'kai' && false) drawRose(ctx, V, rs, n);
  }
  const realAt = sk => sk === skCake ? T.cakeReal : sk === skBird ? T.birdReal : sk === skWheel ? T.wcReal : sk === skRose ? T.roseReal : T.heartReal;
  function penTipNow(t, V) { for (const sk of SK) if (sk.by === 'kai' && t > sk.t0 - 0.02 && t < sk.t1 + 0.02) { const tp = sketchTip(sk, t); if (tp.down) { const q = K.P3(V, tp.p); return [q[0], q[1]]; } } return null; }
  function chew(t) { for (const b of T.bite) if (t > b && t < b + 0.7) return Math.max(0, Math.sin((t - b) * 22)) * 0.6; return 0; }
  function heartAbove(ctx, V, t, pose) {
    const c = heartC(t, pose), sc = popScale(t, T.heart);
    if (t < T.rub) { drawHeart(ctx, V, c, 22, t, {scale: sc}); return; }
    // rubbed away where his palm has been
    const q = K.P3(V, c), R = 22 * V.s * 0.9, cnv = document.createElement('canvas'); cnv.width = cnv.height = Math.ceil(R * 3);
    const cx = cnv.getContext('2d'), off = [cnv.width / 2 - q[0], cnv.height / 2 - q[1]];
    cx.translate(off[0], off[1]); drawHeart(cx, V, c, 22, t, {scale: 1});
    cx.globalCompositeOperation = 'destination-out';
    for (let tt = T.rub; tt <= t; tt += 1 / 60) { const pp = kaiPose(tt, tmpA), h = handPt(pp, 'l'), hq = K.P3(V, h); cx.beginPath(); cx.arc(hq[0], hq[1], 7.5 * V.s, 0, 7); cx.fill(); }
    ctx.drawImage(cnv, -off[0], -off[1]);
    crumbs(ctx, V, add(c, [0, -10, 0]), t, T.rub + 0.3, C.rose, 5); crumbs(ctx, V, add(c, [6, -10, 0]), t, T.rub + 0.8, C.rose, 4);
  }
  function drawGirl(ctx, V, t, n) {
    const f = (tt, out) => girlPose(tt, out), pose = f(t), dyn = K.dynamics(f, t), props = [], extras = [];
    const rs = roseState(t); if (rs && rs.holder === 'girl') extras.push({z: K.P3(V, rs.base)[2] + 1, draw: c => drawRose(c, V, rs, n)});
    if (t >= T.give + 0.25 && t < T.stubGone) props.push({type: 'pencil', hand: 'r', len: 4.5, tip: girlTip(t, V)});
    if (t >= T.herHeart && t < T.run + 0.5) { const hc = add(headC(pose), [-3, 40 + Math.sin(t * 4 + 1) * 1.5, 0]); drawHeart(ctx, V, hc, 20, t, {scale: popScale(t, T.herHeart) * (1 - sm((t - T.run) / 0.4))}); }
    const face = K.faceAt(GIRL_FACE, t, {seed: 3});
    K.draw(ctx, pose, V, Object.assign({}, GIRL, {face, props, extras, time: t}), n + 5, dyn);
    if (t >= T.stubGone && t < T.stubGone + 0.6) sparkles(ctx, V, handPt(pose, 'r'), t, T.stubGone, C.yellow);
  }
  function girlTip(t, V) { if (t > skHeart.t0 - 0.02 && t < skHeart.t1 + 0.02) { const tp = sketchTip(skHeart, t); if (tp.down) { const q = K.P3(V, tp.p); return [q[0], q[1]]; } } return null; }
  function drawOld(ctx, V, t, n) {
    const f = (tt, out) => oldPose(tt, out), pose = f(t), dyn = K.dynamics(f, t), extras = [];
    const ws = wheelState(t);
    if (ws) {
      const zf = K.P3(V, [ws.o[0], 40, ws.o[2] - 24 * ws.k])[2], zn = K.P3(V, [ws.o[0], 40, ws.o[2] + 24 * ws.k])[2];
      extras.push({z: zf, draw: c => drawWheel(c, V, ws, 'far', n)}, {z: zn, draw: c => drawWheel(c, V, ws, 'near', n)});
      if (t < T.wcReal + 0.6) sparkles(ctx, V, skWheel.c, t, T.wcReal);
    }
    // the cane in his right hand until he sits
    if (t < T.sit + 0.6) {
      const h = handPt(pose, 'r'), Lc = 88, fw = 0.45, tip = [h[0] - fw * 30, 0, h[2]], d = sub(tip, h), dl = len(d), tipP = dl > Lc ? add(h, mul(norm(d), Lc)) : tip;
      const cane = c => { const a = K.P3(V, h), b = K.P3(V, tipP); c.save(); c.strokeStyle = '#D49A5E'; c.lineCap = 'round'; c.lineWidth = Math.max(3, V.s * 2.0); c.beginPath(); c.moveTo(b[0], b[1]); c.lineTo(a[0], a[1]); c.arc(a[0] + 5 * V.s, a[1], 5 * V.s, Math.PI, Math.PI * 1.9); c.stroke(); c.restore(); };
      const fade = 1 - sm((t - (T.sit + 0.2)) / 0.4);
      if (fade > 0) extras.push({z: K.P3(V, h)[2] + 2, draw: c => { c.save(); c.globalAlpha = fade; cane(c); c.restore(); }});
    }
    const face = K.faceAt(OLD_FACE, t, {seed: 5});
    K.draw(ctx, pose, V, Object.assign({}, OLD, {face, extras, time: t, talk: t < T.sit ? Math.max(0, Math.sin(t * 6)) * 0.35 : 0}), n + 9, dyn);
  }
  function drawLine(ctx, V, t, n) {
    const grow = clamp((t - T.lineDraw) * 900, 0, X.lineLen), pts = [];
    const A = X.lineAcc; for (let i = 0; i < X.line.length; i++) { if (A[i] > grow) { const lp = lineAt(grow); pts.push(K.P3(V, [lp.x, lp.y, 0])); break; } pts.push(K.P3(V, [X.line[i][0], X.line[i][1], 0])); }
    ctx.save(); ctx.strokeStyle = C.accent; ctx.lineWidth = Math.max(2, V.s * 1.6); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const fade = 1 - sm((t - (T.glideEnd + 1.2)) / 1.5); ctx.globalAlpha = fade;
    sketchy(ctx, pts.map(q => [q[0], q[1]]), n * 3, 0.7); ctx.stroke();
    // the spark at the growing end while it is being drawn
    if (grow < X.lineLen && pts.length) { const e = pts[pts.length - 1]; ctx.fillStyle = C.yellow; ctx.beginPath(); ctx.arc(e[0], e[1], 4 * V.s * 0.6, 0, 7); ctx.fill(); }
    // a quick stroke from his pencil to the start of the line
    if (t < T.hop + 0.1) { const kp = kaiPose(t, K.newPose()), tip = K.marker(kp, 'r', pencilLen(t)).tip, a = K.P3(V, tip), b = K.P3(V, [X.line[0][0], X.line[0][1], 0]); ctx.globalAlpha = 0.85 * (1 - sm((t - T.hop) / 0.1)); ctx.lineWidth = Math.max(1.5, V.s * 0.9); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo((a[0] + b[0]) / 2, b[1] - 20, b[0], b[1]); ctx.stroke(); }
    ctx.restore();
  }
  function bigPencil(ctx, V, t) {
    if (t > T.land + 0.05) return;
    const I0 = K.intro(t, {tIn: 0.45, tDraw: 2.0, tOut: 0.45});
    const pen = t < T.shrink ? (X.revealPen || K.P3(V, [0, 170, 0])) : penEndAt(V);
    if (t < T.shrink) { K.introPencil(ctx, I0.phase === 'out' ? Object.assign({}, I0, {phase: 'draw'}) : I0, pen, {s: V.s * 0.9, penUp: 0, time: t, offscreen: [W + 60, -80]}); return; }
    // shrinks to pocket size and drops to the floor where Kai will find it
    const u = clamp((t - T.shrink) / (T.land - T.shrink), 0, 1), spot = K.P3(V, X.pencilSpot);
    const x = lerp(pen[0], spot[0] - 19 * V.s * 0.5, u), y = lerp(pen[1], spot[1], ei(u)), Lb = 120 * V.s * 0.9, Ls = 19 * V.s;
    const L = lerp(Lb, Ls, eo(Math.min(1, u * 1.6))), ang = lerp(-1.08, 0, eo(u)) + Math.sin(u * 12) * 0.3 * (1 - u);
    K.pencil(ctx, x, y, ang, L, {s: lerp(V.s * 0.9 * 1.9, V.s / 3.3, eo(Math.min(1, u * 1.6))), ink: C.ink, bg: C.bg});
  }
  function penEndAt(V) { // where the pencil finished drawing Kai (screen), computed once per camera
    const key = V.x.toFixed(1) + ':' + V.s.toFixed(3);
    if (X.penEndKey !== key) { const c = document.createElement('canvas'); c.width = W; c.height = H; const o = K.draw(c.getContext('2d'), kaiPose(T.drawEnd - 0.02, K.newPose()), V, Object.assign({}, KAI, {reveal: 0.995, face: 'neutral'}), 0, null); X.penEnd = o.pen || K.P3(V, [0, 120, 0]); X.penEndKey = key; }
    return X.penEnd;
  }
  function theEnd(ctx, V, t) {
    const lay = K.penText(pen, 'The End', {x: 0, y: 0, size: 90}), w = lay.box.x1 - lay.box.x0;
    const L2 = K.penText(pen, 'The End', {x: W / 2 - w / 2, y: 520, size: 90, speed: 1500, t0: T.theEnd + 0.35, lift: 0.05});
    K.penInk(ctx, L2, t, {color: C.cream, width: 9, seed: 4});
    const pt = K.penAt(L2, t), inK = clamp((t - T.theEnd) / 0.35, 0, 1);
    if (t < T.wipe) { const px = lerp(W + 80, pt.x, eo(inK)), py = lerp(-60, pt.y, eo(inK)); K.pencil(ctx, px, py - (pt.down ? 0 : 10), -1.08, 300, {s: 4.2, ink: C.ink, bg: C.bg}); }
  }
  function wipe(ctx, t) {
    // the eraser sweeps back and forth and leaves the empty page (the first frame), so the Short loops
    const u = clamp((t - T.wipe) / (T.end - T.wipe - 0.15), 0, 1), front = lerp(-120, W + 160, eo(u));
    ctx.save(); ctx.beginPath(); ctx.moveTo(0, 0); for (let y = 0; y <= H; y += 60) ctx.lineTo(front + Math.sin(y * 0.02 + t * 8) * 40, y); ctx.lineTo(0, H); ctx.closePath(); ctx.clip();
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
    const c0 = camera(0), V0 = {x: W / 2 - c0.x * S0 * c0.zoom, y: GY, s: S0 * c0.zoom, yaw: 0}; const saveX = camX; camX = c0.x; drawGround(ctx, V0, 0, 0); camX = saveX;
    ctx.restore();
    if (u < 1) { const ey = H * 0.42 + Math.sin(t * 14) * 260; K.pencil(ctx, front + 30, ey - 150, 1.08 + Math.PI, 300, {s: 4.2, ink: C.ink, bg: C.bg});
      crumbs(ctx, {x: 0, y: 0, s: 1, yaw: 0}, [front - 10, -ey, 0], t, Math.floor(t * 4) / 4, '#E8E4DA', 7); }
  }

  // ------------------------------------------------------------------ faces on cue
  const KAI_FACE = [[0, 'neutral'], [T.alive + 0.15, 'surprised', 0.1], [T.lookL, 'thinking', 0.25], [T.seePencil, 'surprised', 0.15], [T.pick + 0.6, 'focused', 0.25],
    [T.admire + 0.2, 'excited', 0.2], [T.cakeDraw, 'focused', 0.2], [T.cakeReal, 'joy', 0.15], [T.cakeLand, 'surprised', 0.1], [T.pick2 + 0.3, 'happy', 0.2],
    [T.bite[0] - 0.1, 'joy', 0.15], [T.eatEnd, 'proud', 0.3], [T.birdDraw, 'focused', 0.2], [T.birdReal, 'excited', 0.15], [T.birdFly + 0.6, 'joy', 0.2],
    [T.walk1, 'happy', 0.3], [T.walk1 + T.walk1Dur, 'sad', 0.35], [T.wcDraw, 'focused', 0.2], [T.wcReal, 'happy', 0.2], [T.sit + 1.2, 'joy', 0.25],
    [T.walk2, 'happy', 0.3], [T.stunned, 'shocked', 0.12], [T.heart - 0.15, 'joy', 0.2], [T.heart + 0.6, 'nervous', 0.2], [T.rubEnd, 'smug', 0.25],
    [T.roseDraw, 'focused', 0.2], [T.roseReal, 'happy', 0.2], [T.walk3, 'happy', 0.3], [T.offer, 'nervous', 0.25], [T.take, 'joy', 0.2],
    [T.run, 'excited', 0.25], [T.hop, 'joy', 0.25], [T.glideEnd + 0.2, 'happy', 0.3], [T.stubLook, 'sad', 0.3], [T.give + 0.3, 'happy', 0.3], [T.heartReal, 'joy', 0.3], [T.sunset, 'proud', 0.5]];
  const GIRL_FACE = [[0, 'joy'], [42.6, 'happy', 0.3], [43.0, 'surprised', 0.15], [T.take, 'happy', 0.2], [T.herHeart - 0.1, 'joy', 0.15], [T.smell + 0.1, 'proud', 0.3],
    [T.run, 'joy', 0.25], [T.hop, 'excited', 0.25], [T.glideEnd + 0.2, 'happy', 0.3], [T.give + 0.4, 'surprised', 0.2], [T.heartDraw, 'focused', 0.25], [T.heartReal, 'joy', 0.25], [T.sunset, 'happy', 0.5]];
  const OLD_FACE = [[0, 'nervous'], [T.wcDraw - 0.5, 'sad', 0.4], [T.wcArrive - 0.2, 'surprised', 0.15], [T.sit + 0.6, 'joy', 0.3], [T.oldWave + 1.4, 'proud', 0.4]];

  function init(lib, penFont) {
    K.load(lib); pen = penFont; SK.length = 0;
    build(); buildSketches(); buildEvents();
    return {duration: DUR, events, W, H};
  }
  G.PencilLove = {init, frame: (ctx, t) => frame(ctx, t), get duration() { return DUR; }, events, W, H, T, X};
})(typeof window !== 'undefined' ? window : globalThis);
