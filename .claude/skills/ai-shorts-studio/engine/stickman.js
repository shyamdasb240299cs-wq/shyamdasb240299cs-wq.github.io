/* Stickman: a hand-drawn stick figure driven by recorded human motion (mocap = the modern
   rotoscope). Shared by engine.js (the Shorts) and the motion preview page.

   Figure space: centimetres, +Y up, the figure faces +Z, its left is +X, feet on y = 0.
   A pose is {p: Float32Array(J*3), hf: Float32Array(3)} (joint positions + head forward).
   view = {x, y, s, yaw}: screen position of the figure origin, pixels per cm, and yaw in
   degrees (0 = faces the camera, 90 = faces screen-right, -90 = screen-left, 180 = back).   */
(function (G) {
  'use strict';
  const NAMES = ['root', 'lHip', 'lKnee', 'lAnkle', 'lToe', 'lToeTip', 'rHip', 'rKnee', 'rAnkle', 'rToe', 'rToeTip',
    'spine', 'chest', 'neck', 'head', 'headTop', 'lShoulder', 'lElbow', 'lWrist', 'lFinger', 'lThumb',
    'rShoulder', 'rElbow', 'rWrist', 'rFinger', 'rThumb'];
  const J = NAMES.length, I = {};
  NAMES.forEach((n, i) => { I[n] = i; });
  let FPS = 30, PARENT = [], BONE = new Float32Array(J), LIB = null;
  const MOVES = {};

  // ------------------------------------------------------------------ data
  function i16(s) {
    const bin = atob(s), n = bin.length >> 1, out = new Int16Array(n);
    for (let i = 0; i < n; i++) out[i] = ((bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8)) << 16) >> 16;
    return out;
  }
  function load(lib) {
    LIB = lib; FPS = lib.fps; PARENT = lib.parent;
    NAMES.forEach((n, j) => { BONE[j] = j ? lib.bone[n] : 0; });
    for (const [k, m] of Object.entries(lib.moves)) {
      const q = i16(m.P), h = i16(m.hf), P = new Float32Array(q.length), H = new Float32Array(h.length);
      for (let i = 0; i < q.length; i++) P[i] = q[i] / 10;
      for (let i = 0; i < h.length; i++) H[i] = h[i] / 1000;
      MOVES[k] = Object.assign({}, m, {P, H, name: k, dur: (m.loop ? m.n : m.n - 1) / FPS});
      delete MOVES[k].hf;
    }
    return MOVES;
  }
  const newPose = () => ({p: new Float32Array(J * 3), hf: new Float32Array(3)});
  const copyPose = (a, o = newPose()) => { o.p.set(a.p); o.hf.set(a.hf); return o; };
  const get = (pose, j) => [pose.p[j * 3], pose.p[j * 3 + 1], pose.p[j * 3 + 2]];
  const set = (pose, j, v) => { pose.p[j * 3] = v[0]; pose.p[j * 3 + 1] = v[1]; pose.p[j * 3 + 2] = v[2]; };

  /* Pose of a move at time t (seconds). Loops repeat and keep travelling; one-shots hold their
     last frame. o.rate scales playback speed. */
  function sample(name, t, o = {}, out = newPose()) {
    const m = MOVES[name]; if (!m) throw new Error('stickman: unknown move ' + name);
    const n = m.n, P = m.P, H = m.H; let f = Math.max(0, t) * FPS * (o.rate || 1);
    let k = 0, i0, i1, w;
    if (m.loop) {
      k = Math.floor(f / n); const u = f - k * n; i0 = Math.floor(u); w = u - i0; i1 = i0 + 1;
    } else {
      f = Math.min(f, n - 1); i0 = Math.min(Math.floor(f), n - 1); w = f - i0; i1 = Math.min(i0 + 1, n - 1);
    }
    const tx = m.travel[0], tz = m.travel[1];
    for (let j = 0; j < J; j++) {
      for (let c = 0; c < 3; c++) {
        const a = P[(i0 * J + j) * 3 + c];
        const b = i1 < n ? P[(i1 * J + j) * 3 + c] : P[j * 3 + c] + (c === 0 ? tx : c === 2 ? tz : 0);
        out.p[j * 3 + c] = a + (b - a) * w + (m.loop ? (c === 0 ? k * tx : c === 2 ? k * tz : 0) : 0);
      }
    }
    for (let c = 0; c < 3; c++) {
      const a = H[i0 * 3 + c], b = i1 < n ? H[i1 * 3 + c] : H[c];
      out.hf[c] = a + (b - a) * w;
    }
    if (o.ground !== false) groundFeet(out);
    return out;
  }
  /* Shift a pose so its root sits at (x, z) on the floor plane (keeps the height). */
  function place(pose, x, z) {
    const dx = x - pose.p[0], dz = z - pose.p[2];
    for (let j = 0; j < J; j++) { pose.p[j * 3] += dx; pose.p[j * 3 + 2] += dz; }
    return pose;
  }
  const MIR = NAMES.map(n => /^[lr][A-Z]/.test(n) ? I[(n[0] === 'l' ? 'r' : 'l') + n.slice(1)] : I[n]);
  /* Mirror (left <-> right), then turn by deg about the vertical axis through the origin. */
  function xform(pose, o = {}) {
    if (o.mirror) {
      const q = pose.p.slice();
      for (let j = 0; j < J; j++) { const m = MIR[j]; pose.p[j * 3] = -q[m * 3]; pose.p[j * 3 + 1] = q[m * 3 + 1]; pose.p[j * 3 + 2] = q[m * 3 + 2]; }
      pose.hf[0] = -pose.hf[0];
    }
    if (o.turn) {
      const a = o.turn * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
      const rot = (arr, i) => { const x = arr[i], z = arr[i + 2]; arr[i] = x * c + z * s; arr[i + 2] = -x * s + z * c; };
      for (let j = 0; j < J; j++) rot(pose.p, j * 3);
      rot(pose.hf, 0);
    }
    if (o.x || o.z) for (let j = 0; j < J; j++) { pose.p[j * 3] += o.x || 0; pose.p[j * 3 + 2] += o.z || 0; }
    return pose;
  }
  /* Turn the head towards a figure-space point (w = 0..1). */
  function lookAt(pose, T, w = 1) {
    const c = lerp3(get(pose, I.head), get(pose, I.headTop), 0.5), d = norm(sub(T, c));
    const h = [pose.hf[0] + (d[0] - pose.hf[0]) * w, pose.hf[1] + (d[1] - pose.hf[1]) * w, pose.hf[2] + (d[2] - pose.hf[2]) * w];
    const n = norm(h); pose.hf[0] = n[0]; pose.hf[1] = n[1]; pose.hf[2] = n[2];
    return pose;
  }
  /* Root position (x, z) of a pose. */
  const rootOf = pose => [pose.p[0], pose.p[2]];

  /* A track strings moves together with cross-fades. Each segment carries on from where the
     last one ended, so the figure never pops. seg: {move, dur, rate, from (s into the move),
     fade (s), turn (deg), mirror, at: [x, z] (pins the root)}. Returns t -> pose. */
  function track(segs, start = {x: 0, z: 0, turn: 0}) {
    let t = 0, prev = null;
    const S = segs.map(sg => {
      const s = Object.assign({rate: 1, from: 0, fade: 0.3, turn: start.turn || 0}, sg);
      if (s.dur == null) s.dur = (MOVES[s.move].dur - s.from) / (s.rate || 1);
      s.t0 = t; s.t1 = t + s.dur; t = s.t1;
      const p0 = xform(sample(s.move, clipT(s, 0)), {mirror: s.mirror, turn: s.turn});
      let anchor;
      if (s.at) anchor = s.at;
      else if (prev) { const e = poseIn(prev, prev.dur); anchor = rootOf(e); }
      else anchor = [start.x || 0, start.z || 0];
      s.dx = anchor[0] - p0.p[0]; s.dz = anchor[1] - p0.p[2];
      prev = s; return s;
    });
    function clipT(s, u) { const tt = s.from + u * s.rate; return s.reverse ? MOVES[s.move].dur - tt : tt; }
    function poseIn(s, u, out) {
      const p = sample(s.move, clipT(s, u), {}, out);
      return xform(p, {mirror: s.mirror, turn: s.turn, x: s.dx, z: s.dz});
    }
    const A = newPose(), B = newPose();
    const fn = (tt, out = newPose()) => {
      tt = Math.max(0, Math.min(tt, t - 1e-6));
      let i = S.findIndex(s => tt < s.t1); if (i < 0) i = S.length - 1;
      const s = S[i], u = tt - s.t0;
      if (i > 0 && u < s.fade) {
        const pv = S[i - 1];
        poseIn(pv, pv.dur + u, A); poseIn(s, u, B);
        const w = u / s.fade, e = w * w * (3 - 2 * w);
        return mix(A, B, e, out);
      }
      return copyPose(poseIn(s, u, B), out);
    };
    fn.duration = t; fn.segments = S;
    return fn;
  }
  /* Blend two poses: root position lerp, every bone direction nlerp, canonical bone lengths. */
  function mix(a, b, w, out = newPose(), mask) {
    const pa = a.p, pb = b.p, po = out.p;
    const wr = mask ? w * mask[0] : w;
    for (let c = 0; c < 3; c++) po[c] = pa[c] + (pb[c] - pa[c]) * wr;
    for (let j = 1; j < J; j++) {
      const p = PARENT[j], ww = mask ? w * mask[j] : w; let d = [0, 0, 0], L = 0;
      for (let c = 0; c < 3; c++) {
        const da = pa[j * 3 + c] - pa[p * 3 + c], db = pb[j * 3 + c] - pb[p * 3 + c];
        d[c] = da + (db - da) * ww; L += d[c] * d[c];
      }
      L = Math.sqrt(L) || 1;
      for (let c = 0; c < 3; c++) po[j * 3 + c] = po[p * 3 + c] + d[c] / L * BONE[j];
    }
    const wh = mask ? w * mask[I.head] : w;
    let h = 0; for (let c = 0; c < 3; c++) { out.hf[c] = a.hf[c] + (b.hf[c] - a.hf[c]) * wh; h += out.hf[c] ** 2; }
    h = Math.sqrt(h) || 1; for (let c = 0; c < 3; c++) out.hf[c] /= h;
    return out;
  }
  // body-part masks for layered blends (1 = take from b)
  const MASK = {};
  MASK.upper = Float32Array.from(NAMES, n => /^(chest|neck|head|headTop|[lr](Shoulder|Elbow|Wrist|Finger|Thumb))$/.test(n) ? 1 : 0);
  MASK.lArm = Float32Array.from(NAMES, n => /^l(Shoulder|Elbow|Wrist|Finger|Thumb)$/.test(n) ? 1 : 0);
  MASK.rArm = Float32Array.from(NAMES, n => /^r(Shoulder|Elbow|Wrist|Finger|Thumb)$/.test(n) ? 1 : 0);
  MASK.arms = Float32Array.from(NAMES, (n, j) => MASK.lArm[j] || MASK.rArm[j]);
  MASK.head = Float32Array.from(NAMES, n => /^(head|headTop)$/.test(n) ? 1 : 0);
  MASK.legs = Float32Array.from(NAMES, n => /^[lr](Hip|Knee|Ankle|Toe|ToeTip)$/.test(n) ? 1 : 0);

  // ------------------------------------------------------------------ small vector helpers
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = a => Math.hypot(a[0], a[1], a[2]);
  const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

  /* Two-bone arm IK: put the wrist (or, with o.tip, a held prop's tip) on target T (figure
     space). The elbow keeps the side the recording put it on, so the arm still moves like the
     performer's. o.weight blends between the recorded arm (0) and the solved arm (1). */
  function reach(pose, side, T, o = {}) {
    const s = side[0], jS = I[s + 'Shoulder'], jE = I[s + 'Elbow'], jW = I[s + 'Wrist'], jF = I[s + 'Finger'], jT = I[s + 'Thumb'];
    const S = get(pose, jS), E0 = get(pose, jE), W0 = get(pose, jW), F0 = get(pose, jF), Th0 = get(pose, jT);
    const L1 = BONE[jE], L2 = BONE[jW];
    let target = T;
    if (o.tip) target = sub(T, o.tip); // o.tip = wrist -> tip offset to keep (figure space)
    const wgt = o.weight == null ? 1 : o.weight;
    target = lerp3(W0, target, wgt);
    let d = sub(target, S), D = len(d);
    const maxD = (L1 + L2) * 0.995, minD = Math.abs(L1 - L2) + 1;
    if (D > maxD) { target = add(S, mul(d, maxD / D)); D = maxD; d = sub(target, S); }
    if (D < minD) { target = add(S, mul(norm(d), minD)); D = minD; d = sub(target, S); }
    const u = mul(d, 1 / D);
    let pv = o.pole ? o.pole.slice() : sub(E0, S); pv = sub(pv, mul(u, dot(pv, u)));
    if (len(pv) < 1e-3) pv = [s === 'l' ? 0.4 : -0.4, -0.8, -0.3];
    pv = norm(pv);
    const a = (L1 * L1 - L2 * L2 + D * D) / (2 * D), h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
    const E = add(add(S, mul(u, a)), mul(pv, h));
    // carry the hand bones round with the forearm
    const x0 = norm(sub(W0, E0)), y0 = norm(sub(sub(E0, S), mul(x0, dot(sub(E0, S), x0)))), z0 = cross(x0, y0);
    const x1 = norm(sub(target, E)), y1r = sub(sub(E, S), mul(x1, dot(sub(E, S), x1)));
    const y1 = len(y1r) > 1e-4 ? norm(y1r) : y0, z1 = cross(x1, y1);
    const rotv = v => { const a0 = dot(v, x0), a1 = dot(v, y0), a2 = dot(v, z0); return add(add(mul(x1, a0), mul(y1, a1)), mul(z1, a2)); };
    set(pose, jE, E); set(pose, jW, target);
    set(pose, jF, add(target, rotv(sub(F0, W0)))); set(pose, jT, add(target, rotv(sub(Th0, W0))));
    return pose;
  }
  /* Where a held marker's tip is (figure space) and its axis, from the hand bones. */
  function marker(pose, side, L = 16) {
    const s = side[0], W = get(pose, I[s + 'Wrist']), F = get(pose, I[s + 'Finger']), T = get(pose, I[s + 'Thumb']);
    const fwd = norm(sub(F, W)), th = norm(sub(T, W));
    const grip = add(W, mul(fwd, 6.5));
    const axis = norm(add(mul(fwd, 0.55), mul(th, 0.85)));
    return {grip, axis, tip: add(grip, mul(axis, L * 0.62)), tail: add(grip, mul(axis, -L * 0.38))};
  }

  // ------------------------------------------------------------------ projection
  function project(pose, v) {
    const yaw = (v.yaw || 0) * Math.PI / 180, c = Math.cos(yaw), sn = Math.sin(yaw), s = v.s;
    const pr = new Float32Array(J * 3);
    for (let j = 0; j < J; j++) {
      const x = pose.p[j * 3], y = pose.p[j * 3 + 1], z = pose.p[j * 3 + 2];
      pr[j * 3] = v.x + (x * c + z * sn) * s;
      pr[j * 3 + 1] = v.y - y * s;
      pr[j * 3 + 2] = (-x * sn + z * c) * s; // depth: + is towards the camera
    }
    return pr;
  }
  const P3 = (v, q) => { const yaw = (v.yaw || 0) * Math.PI / 180, c = Math.cos(yaw), sn = Math.sin(yaw);
    return [v.x + (q[0] * c + q[2] * sn) * v.s, v.y - q[1] * v.s, (-q[0] * sn + q[2] * c) * v.s]; };
  /* Screen point -> figure space, on the plane at camera depth d (cm, + towards the camera).
     The board the figure writes on is such a plane. */
  function unproject(v, sx, sy, d = 0) {
    const yaw = (v.yaw || 0) * Math.PI / 180, c = Math.cos(yaw), sn = Math.sin(yaw);
    const X = (sx - v.x) / v.s, y = (v.y - sy) / v.s;
    return [X * c - d * sn, y, X * sn + d * c];
  }

  // ------------------------------------------------------------------ hand-drawn strokes
  function hash(a, b) { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; h ^= h >>> 16; return ((h >>> 0) % 100000) / 100000; }
  const jit = (seed, k, amp) => (hash(seed, k) - 0.5) * 2 * amp;

  /* Smooth curve through points (Catmull-Rom, tension tau), returned as a dense polyline. */
  function spline(pts, tau = 0.5, per = 10) {
    const n = pts.length; if (n < 2) return pts.slice();
    const out = [], D = pts[0].length > 2 && pts.every(p => p.length > 2) ? 3 : 2;
    const tan = i => {
      const a = i === 0 ? pts[0] : pts[i - 1], b = i === n - 1 ? pts[n - 1] : pts[i + 1], k = i === 0 || i === n - 1 ? 1 : tau;
      const r = []; for (let c = 0; c < D; c++) r.push((b[c] - a[c]) * k); return r;
    };
    for (let i = 0; i < n - 1; i++) {
      const a = pts[i], b = pts[i + 1], ta = tan(i), tb = tan(i + 1);
      const segL = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const ka = i === 0 ? 1 : Math.min(1, segL / (Math.hypot(ta[0], ta[1]) || 1)), kb = i + 1 === n - 1 ? 1 : Math.min(1, segL / (Math.hypot(tb[0], tb[1]) || 1));
      const c1 = [], c2 = [];
      for (let c = 0; c < D; c++) { c1.push(a[c] + ta[c] * ka / 3); c2.push(b[c] - tb[c] * kb / 3); }
      const steps = Math.max(2, Math.ceil(per * Math.min(3, segL / 30 + 0.6)));
      for (let k = (i ? 1 : 0); k <= steps; k++) {
        const t = k / steps, u = 1 - t, q = [];
        for (let c = 0; c < D; c++) q.push(u * u * u * a[c] + 3 * u * u * t * c1[c] + 3 * u * t * t * c2[c] + t * t * t * b[c]);
        out.push(q);
      }
    }
    return out;
  }
  /* A brush-pen ribbon along a polyline: slight swell in the middle, round ends, a little wobble. */
  function ribbon(ctx, pts, w, seed, o = {}) {
    const n = pts.length; if (n < 2) return;
    const L = [], R = []; let tot = 0; const acc = [0];
    for (let i = 1; i < n; i++) { tot += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); acc.push(tot); }
    const sw = o.swell == null ? 0.16 : o.swell, wob = o.wobble == null ? 1 : o.wobble;
    const half = [];
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      let nx = -(b[1] - a[1]), ny = b[0] - a[0]; const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
      const u = tot ? acc[i] / tot : 0;
      const ww = w * (1 - sw + sw * Math.sin(Math.PI * u)) * (1 + 0.07 * Math.sin(u * 9 + seed)) / 2;
      const off = wob * w * 0.09 * Math.sin(u * 5.3 + seed * 1.7);
      const cx = pts[i][0] + nx * off, cy = pts[i][1] + ny * off;
      L.push([cx + nx * ww, cy + ny * ww]); R.push([cx - nx * ww, cy - ny * ww]); half.push(ww);
    }
    ctx.beginPath(); ctx.moveTo(L[0][0], L[0][1]);
    for (let i = 1; i < n; i++) ctx.lineTo(L[i][0], L[i][1]);
    const e = pts[n - 1], a1 = Math.atan2(L[n - 1][1] - e[1], L[n - 1][0] - e[0]);
    ctx.arc(e[0], e[1], half[n - 1], a1, a1 + Math.PI, false);
    for (let i = n - 1; i >= 0; i--) ctx.lineTo(R[i][0], R[i][1]);
    const s0 = pts[0], a0 = Math.atan2(R[0][1] - s0[1], R[0][0] - s0[0]);
    ctx.arc(s0[0], s0[1], half[0], a0, a0 + Math.PI, false);
    ctx.closePath(); ctx.fill();
  }
  function dashedRibbon(ctx, pts, w, seed, dash) {
    let acc = 0, on = true, seg = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(pts[i]);
      if (acc >= (on ? dash[0] : dash[1])) { if (on && seg.length > 1) ribbon(ctx, seg, w, seed + i, {swell: 0.05}); on = !on; acc = 0; seg = [pts[i]]; }
    }
    if (on && seg.length > 1) ribbon(ctx, seg, w, seed, {swell: 0.05});
  }

  // ------------------------------------------------------------------ faces
  /* An expression is a set of numbers, so faces blend smoothly from one to the next.
     open: eye height (1 = normal) · happy: 0..1 eyes become smiling arcs, -1 closed crying arcs
     size, pupil (<1 = outlined eyes with small pupils) · gaze [x, y] (-1..1)
     browY (raise), browTilt (deg, + worried, - angry), browAsym (one brow up)
     curve (-1 frown .. 1 smile), mouthOpen (0..1), wide, skew (smirk), shape: arc | o | wave | tongue
     blush, sweat, tear, sparkle, wink (0..1) */
  const FACE0 = {open: 1, happy: 0, size: 1, pupil: 1, gaze: [0, 0], browY: 0, browTilt: 0, browAsym: 0, curve: 0.25,
    mouthOpen: 0, wide: 1, skew: 0, shape: 'arc', blush: 0, sweat: 0, tear: 0, sparkle: 0, wink: 0};
  const EXPR = {
    neutral: {},
    happy: {open: 0.92, happy: 0.3, browY: 0.25, curve: 0.9, wide: 1.05},
    joy: {happy: 1, browY: 0.7, curve: 1, mouthOpen: 0.8, wide: 1.15, blush: 0.9},
    excited: {open: 1.25, browY: 0.9, curve: 1, mouthOpen: 1, wide: 1.2, blush: 0.5, sparkle: 1},
    surprised: {open: 1.35, browY: 1.1, curve: 0, mouthOpen: 0.55, shape: 'o'},
    shocked: {open: 1.5, pupil: 0.5, size: 1.15, browY: 1.5, curve: 0, mouthOpen: 1, shape: 'o', sweat: 0.9},
    sad: {open: 0.85, browTilt: 26, browY: 0.2, curve: -0.8, wide: 0.85, gaze: [0, -0.5]},
    cry: {happy: -1, browTilt: 32, browY: 0.2, curve: -1, mouthOpen: 0.5, shape: 'wave', wide: 1.1, tear: 1},
    angry: {open: 0.85, browTilt: -32, browY: -0.4, curve: -0.65, wide: 0.9},
    thinking: {open: 0.92, browAsym: 0.9, curve: 0, wide: 0.6, skew: 0.7, gaze: [0.55, 0.65]},
    skeptical: {open: 0.75, browAsym: 1, curve: -0.2, skew: -0.6, wide: 0.75},
    smug: {open: 0.6, browY: 0.1, curve: 0.65, skew: 0.75, wide: 0.9, gaze: [0.4, 0]},
    wink: {wink: 1, curve: 0.85, browY: 0.3, blush: 0.4, wide: 1.05},
    nervous: {open: 1.1, browTilt: 20, browY: 0.55, curve: -0.1, shape: 'wave', wide: 0.95, sweat: 1},
    focused: {open: 0.78, browTilt: -12, browY: -0.15, curve: 0.05, wide: 0.55, shape: 'tongue', gaze: [0.6, -0.35]},
    sleepy: {open: 0.3, browY: -0.1, curve: 0, mouthOpen: 0.25, shape: 'o', wide: 0.5},
    proud: {open: 0.7, happy: 0.55, browY: 0.35, curve: 1, wide: 1.1, blush: 0.3},
  };
  function face(name) { return Object.assign({}, FACE0, EXPR[name] || (typeof name === 'object' ? name : {})); }
  /* Blend two faces (names or objects), w = 0..1. */
  function faceMix(a, b, w) {
    const A = typeof a === 'string' ? face(a) : a, B = typeof b === 'string' ? face(b) : b, o = {};
    for (const k in FACE0) {
      if (k === 'shape') o.shape = w < 0.5 ? A.shape : B.shape;
      else if (k === 'gaze') o.gaze = [A.gaze[0] + (B.gaze[0] - A.gaze[0]) * w, A.gaze[1] + (B.gaze[1] - A.gaze[1]) * w];
      else o[k] = A[k] + (B[k] - A[k]) * w;
    }
    // a mouth changing shape closes a little on the way through
    if (A.shape !== B.shape) o.mouthOpen *= Math.abs(w - 0.5) * 2;
    return o;
  }
  /* Face at time t from keys [[t, name], ...] with soft 0.18 s changes; blinks every few seconds. */
  function faceAt(keys, t, o = {}) {
    let f = face(keys && keys.length ? keys[0][1] : 'neutral');
    if (keys) for (let i = 1; i < keys.length; i++) {
      const [tk, nm] = keys[i], d = keys[i][2] || 0.18;
      if (t >= tk) f = faceMix(f, nm, Math.min(1, (t - tk) / d));
    }
    if (o.blink !== false) f.blink = blinkAt(t + (o.seed || 0) * 1.37);
    return f;
  }
  function blinkAt(t) {
    // irregular blinks (about every 2.5-4.5 s), 0.14 s long, sometimes a double blink
    const period = 3.4, k = Math.floor(t / period), ph = t - k * period;
    const at = 0.6 + hash(k, 7) * 1.9, dbl = hash(k, 11) > 0.72;
    const one = x => (x > 0 && x < 0.14) ? Math.sin(Math.PI * x / 0.14) : 0;
    return Math.max(one(ph - at), dbl ? one(ph - at - 0.24) : 0);
  }

  // ------------------------------------------------------------------ hair (tiny, springy)
  /* Strands are lists of [az, el, r]: degrees round the head (az + towards the figure's left,
     el up from the eye line) and radius in head radii. Tips swing with the head (springs). */
  const HAIR = {
    sprout: [[[4, 82, 0.98], [6, 98, 1.25], [22, 104, 1.55], [44, 98, 1.6], [48, 88, 1.45], [36, 88, 1.38]]],
    spikes: [[[-34, 62, 0.98], [-48, 74, 1.3]], [[-8, 70, 0.98], [-14, 88, 1.38]], [[18, 70, 0.98], [22, 88, 1.36]], [[42, 60, 0.98], [56, 70, 1.28]]],
    swoop: [[[-30, 80, 0.98], [8, 70, 1.12], [42, 50, 1.12], [58, 30, 1.04]], [[-14, 84, 0.98], [18, 74, 1.13], [46, 58, 1.12]]],
    cowlick: [[[160, 66, 0.98], [165, 84, 1.3], [140, 96, 1.46]], [[130, 62, 0.98], [118, 80, 1.3], [96, 88, 1.4]]],
    curl: [[[8, 62, 0.99], [16, 58, 1.1], [24, 50, 1.12], [20, 43, 1.07], [12, 46, 1.06], [13, 53, 1.08]]],
    pony: [[[165, 56, 0.98], [155, 46, 1.38], [146, 30, 1.74], [140, 8, 1.9], [142, -18, 1.84], [150, -38, 1.66]], [[-24, 80, 0.98], [6, 74, 1.1], [36, 58, 1.08]], [[-8, 84, 0.98], [-34, 72, 1.08], [-56, 52, 1.05]]],
    none: [],
    // natural hair caps (see drawCap): short spiky hair, and a neat side part with a front quiff
    spiky: {cap: {front: 50, side: 26, back: -4, thick: 0.13, style: 'spiky'}},
    sidepart: {cap: {front: 47, side: 24, back: -8, thick: 0.15, style: 'quiff'}},
    sweep: {cap: {front: 50, side: 25, back: -8, thick: 0.12, style: 'fringe', fringe: {part: -48, end: 80, drop: 21, teeth: 3, depth: 7}}},
    crop: {cap: {front: 52, side: 28, back: -2, thick: 0.08}},
    // solid locks (see drawLock): a bold flame crest, and a sleek side-swept quiff
    flame: {locks: [
      ...[-66, -44, -22, 0, 22, 44, 66].map((az, i) => ({shape: 'spike', w: 0.5, lag: 0.8 + (i % 3) * 0.18, side: i % 2 ? 0.45 : -0.45,
        p: [[az, [44, 56, 64, 68, 64, 56, 44][i], 0.86], [az * 1.15, [56, 68, 76, 80, 76, 68, 56][i], 1.28], [az * 1.32, [62, 76, 86, 92, 86, 76, 62][i], [1.62, 1.74, 1.84, 1.92, 1.84, 1.74, 1.62][i]]]})),
      ...[104, 140, 180, -140, -104].map((az, i) => ({shape: 'spike', w: 0.52, lag: 1.1, side: 0.45, p: [[az, 46, 0.86], [az, 58, 1.24], [az * 1.05, 66, 1.52]]})),
    ]},
    quiff: {locks: [
      {w: 0.62, lag: 0.9, side: 0.5, p: [[-150, 44, 0.86], [-140, 66, 1.16], [-100, 84, 1.28], [-40, 88, 1.3]]},
      {w: 0.66, lag: 1.0, side: 0.5, p: [[-112, 52, 0.86], [-84, 76, 1.22], [-30, 90, 1.34], [30, 84, 1.38], [64, 66, 1.3]]},
      {w: 0.7, lag: 1.05, side: 0.5, p: [[-72, 56, 0.86], [-44, 80, 1.28], [6, 92, 1.42], [52, 78, 1.44], [82, 54, 1.28], [92, 34, 1.08]]},
      {w: 0.68, lag: 1.15, side: 0.5, p: [[-36, 56, 0.86], [-14, 78, 1.32], [28, 82, 1.46], [64, 64, 1.42], [84, 40, 1.22]]},
      {w: 0.5, lag: 1.25, side: 0.5, p: [[-8, 50, 0.86], [12, 70, 1.3], [44, 70, 1.4], [70, 50, 1.3]]},
      {w: 0.6, lag: 0.95, side: -0.5, p: [[170, 46, 0.86], [150, 62, 1.18], [120, 66, 1.22]]},
    ]},
  };

  // ------------------------------------------------------------------ secondary motion
  /* Springs and squash from the recent past of a pose function f(t, out) -> pose.
     {hair: cm offset for hair tips, squash: height scale, trails: past hand points} */
  function dynamics(f, t, o = {}) {
    const N = o.n || 22, dt = o.dt || 1 / 45, om = 2 * Math.PI * (o.freq || 3), ze = o.damp || 0.2;
    const tmp = newPose(), H = [], Rt = [], hands = {l: [], r: []};
    for (let k = 0; k <= N + 1; k++) {
      const p = f(t - k * dt, tmp);
      H.push(lerp3(get(p, I.head), get(p, I.headTop), 0.5)); Rt.push(get(p, 0));
      if (k < 7) for (const sd of 'lr') hands[sd].push(lerp3(get(p, I[sd + 'Wrist']), get(p, I[sd + 'Finger']), 0.42));
    }
    const wd = om * Math.sqrt(1 - ze * ze); const r = [0, 0, 0];
    for (let k = 1; k <= N; k++) {
      const tau = k * dt, h = Math.exp(-ze * om * tau) * Math.sin(wd * tau) / wd;
      for (let c = 0; c < 3; c++) r[c] -= (H[k - 1][c] - 2 * H[k][c] + H[k + 1][c]) / (dt * dt) * h * dt;
    }
    const m = len(r), cap = o.cap || 5; if (m > cap) for (let c = 0; c < 3; c++) r[c] *= cap / m;
    // squash & stretch from the hips' vertical motion (stretch when fast, squash on landing)
    const vy = (Rt[0][1] - Rt[2][1]) / (2 * dt);
    let ay = 0; for (let k = 1; k <= 3; k++) ay += (Rt[k - 1][1] - 2 * Rt[k][1] + Rt[k + 1][1]) / (dt * dt) / 3;
    const squash = 1 + Math.min(0.08, Math.abs(vy) * 2.2e-4) - Math.min(0.11, Math.max(0, ay) * 3.2e-5);
    const speed = sd => len(sub(hands[sd][0], hands[sd][2])) / (2 * dt);
    return {hair: r, squash, trails: hands, handSpeed: {l: speed('l'), r: speed('r')}};
  }

  // ------------------------------------------------------------------ the figure
  const DEFAULT_STYLE = {
    ink: '#F3EFE6', bg: '#17191E', width: 3.3, head: 16, gap: 0.55, far: 0.78, shoulder: 0, hip: 0.2,
    tau: 0.5, face: 'neutral', hands: true, feet: true, dashed: false, accent: '#FF7847', hair: 'sprout',
    hairColor: null, blushColor: '#FF7847', waterColor: '#6EC1FF', shadow: true, boil: 1, swell: 0.16, props: null,
    talk: 0, ref: false, smear: true, reveal: null,
  };
  const L2 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, (a[2] || 0) + ((b[2] || 0) - (a[2] || 0)) * t];
  function polyLen(pts) { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return L; }
  function cut(pts, u) {
    if (u >= 1) return pts; if (u <= 0) return [pts[0]];
    const need = polyLen(pts) * u, out = [pts[0]]; let acc = 0;
    for (let i = 1; i < pts.length; i++) {
      const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      if (acc + d >= need) { const w = d ? (need - acc) / d : 0; out.push(L2(pts[i - 1], pts[i], w)); return out; }
      acc += d; out.push(pts[i]);
    }
    return out;
  }

  /* Draw a pose. drawing = index of the drawing (changes the boil). dyn = dynamics(...) result.
     style.face: a name, an expression object, or faceAt(...) output. style.reveal (0..1) draws the
     figure on stroke by stroke (for the pencil intro); out.pen is where the drawing line is. */
  function draw(ctx, pose, view, style = {}, drawing = 0, dyn = null) {
    const st = Object.assign({}, DEFAULT_STYLE, style), s = view.s, W = st.width * s;
    const pr = project(pose, view), seed = (drawing * 7919 + (st.seed || 0)) | 0;
    const amp = st.boil * Math.max(0.6, W * 0.13);
    // squash & stretch about the feet
    const sq = dyn && dyn.squash ? dyn.squash : 1;
    const fx0 = (pr[I.lAnkle * 3] + pr[I.rAnkle * 3]) / 2, gy0 = view.y;
    const SQ = (x, y) => [fx0 + (x - fx0) / Math.sqrt(sq), gy0 + (y - gy0) * sq];
    const pt = j => { const q = SQ(pr[j * 3], pr[j * 3 + 1]); return [q[0] + jit(seed, j * 2, amp), q[1] + jit(seed, j * 2 + 1, amp), pr[j * 3 + 2]]; };
    const P = {}; NAMES.forEach((n, j) => { P[n] = pt(j); });
    const pelvis = L2(P.lHip, P.rHip, 0.5);
    const out = {screen: P};
    const proj = q => { const a = P3(view, q), b = SQ(a[0], a[1]); return [b[0], b[1], a[2]]; };

    // head frame
    const hd = get(pose, I.head), ht = get(pose, I.headTop), up = norm(sub(ht, hd));
    let hf = [pose.hf[0], pose.hf[1], pose.hf[2]]; hf = norm(sub(hf, mul(up, dot(hf, up))));
    const lf = norm(cross(up, hf)); // the figure's left
    const R3 = st.head, c3 = add(add(lerp3(hd, ht, 0.52), mul(hf, 1.6)), mul(up, 0.5));
    const hc = proj(c3); hc[0] += jit(seed, 91, amp); hc[1] += jit(seed, 92, amp);
    const HR = R3 * s;
    out.head = {x: hc[0], y: hc[1], r: HR};
    const yawR = (view.yaw || 0) * Math.PI / 180, camDir = [-Math.sin(yawR), 0, Math.cos(yawR)];

    // ---- items: every stroke of the drawing, in reveal order (ord) and depth (z)
    const items = [];
    const torsoPts = spline([pelvis, P.spine, P.chest, P.neck, [(P.neck[0] + hc[0]) / 2, Math.max(hc[1] + HR * 0.9, (P.neck[1] + hc[1]) / 2), P.neck[2]]], 0.5);
    items.push({id: 'torso', ord: 3, z: (pelvis[2] + P.chest[2]) / 2, pts: torsoPts.slice().reverse(), w: W, line: true});
    for (const sd of ['l', 'r']) {
      const shRoot = L2(L2(P.neck, P.chest, 0.16), P[sd + 'Shoulder'], st.shoulder);
      const hand = L2(P[sd + 'Wrist'], P[sd + 'Finger'], 0.42);
      const za = (P[sd + 'Elbow'][2] + P[sd + 'Wrist'][2]) / 2;
      items.push({id: sd + 'Arm', ord: sd === 'l' ? 4 : 5, z: za, pts: spline([shRoot, P[sd + 'Elbow'], L2(P[sd + 'Wrist'], hand, 0.5)], st.tau), w: W, line: true, limb: true, haloSkip: 0.22});
      items.push({id: sd + 'Hand', ord: sd === 'l' ? 10 : 11, z: za + 0.01, dot: hand, r: W * 0.86, limb: true, side: sd});
      const zl = (P[sd + 'Knee'][2] + P[sd + 'Ankle'][2]) / 2;
      // the sole: below the ankle along the shin, so a planted foot's line sits on the floor
      const sole = soleOf(pose, sd, st.width);
      const heel2 = proj(sole.heel), ball2 = proj(sole.ball), tip2 = proj(sole.tip);
      const jt = (q, k) => [q[0] + jit(seed, 500 + k, amp), q[1] + jit(seed, 600 + k, amp), q[2]];
      items.push({id: sd + 'Leg', ord: sd === 'l' ? 6 : 7, z: zl, pts: spline([L2(pelvis, P[sd + 'Hip'], st.hip), P[sd + 'Knee'], P[sd + 'Ankle'], jt(heel2, sd === 'l' ? 1 : 2)], st.tau), w: W * 1.04, line: true, limb: true});
      if (st.feet) items.push({id: sd + 'Foot', ord: sd === 'l' ? 8 : 9, z: zl + 0.01, pts: spline([jt(heel2, sd === 'l' ? 1 : 2), jt(ball2, sd === 'l' ? 3 : 4), jt(tip2, sd === 'l' ? 5 : 6)], 0.5, 6), w: W * 1.02, line: true, limb: true, haloSkip: 0.35});
      (out.soles || (out.soles = {}))[sd] = sole;
    }
    // the head: circle, then face, then hair (one depth slot so the face stays on the head)
    const a0 = jit(seed, 31, 0.6) - 1.9, circ = [];
    for (let i = 0; i <= 43; i++) {
      const a = a0 + i / 40 * Math.PI * 2, rr = HR * (1 + 0.018 * Math.sin(a * 3 + seed) + (i > 40 ? 0.035 * (i - 40) / 3 : 0));
      circ.push([hc[0] + Math.cos(a) * rr, hc[1] + Math.sin(a) * rr]);
    }
    // hair strands in figure space (+ spring offset), projected
    const hairDef = HAIR[st.hair] || HAIR.none, hairCol = st.hairColor || st.accent;
    const sph = (az, el, r) => { const A = az * Math.PI / 180, E = el * Math.PI / 180;
      return add(c3, mul(add(add(mul(hf, Math.cos(E) * Math.cos(A)), mul(lf, Math.cos(E) * Math.sin(A))), mul(up, Math.sin(E))), r * R3)); };
    const hsq = Math.max(0, st.hairSquash || 0), hflick = st.hairFlick || 0, isLocks = !!hairDef.locks;
    const hair = (hairDef.cap ? [] : isLocks ? hairDef.locks : hairDef).map((lk, li) => {
      const strand = isLocks ? lk.p : lk, n = strand.length, lag = isLocks ? (lk.lag || 1) : 1;
      const pts3 = strand.map((q, i) => {
        const u = n > 1 ? i / (n - 1) : 1, w = Math.pow(u, 1.4);
        // squash flattens the hair onto the head (a bonk); flick swings it round the head
        const r = 1 + (q[2] - 1) * (1 - 0.68 * hsq * u), el = q[1] - 24 * hsq * u, az = q[0] + hflick * Math.pow(u, 1.2);
        const p = sph(az, el, r); return dyn ? add(p, mul(dyn.hair, w * lag)) : p;
      });
      const p2 = pts3.map(proj); const zAvg = p2.reduce((a, q) => a + q[2], 0) / n;
      return {pts: spline(p2.map(q => [q[0] + jit(seed, 200 + q[0] | 0, amp * (isLocks ? 0.25 : 0.5)), q[1]]), 0.5, isLocks ? 7 : 5), behind: zAvg < hc[2] - HR * 0.15, lock: isLocks ? lk : null, z: zAvg, i: li};
    });
    if (isLocks) hair.sort((a, b) => a.z - b.z);
    items.push({id: 'head', ord: 0, z: hc[2] + 0.001, head: true});
    if (st.dress) {
      const g = n => get(pose, I[n]), pel = lerp3(g('lHip'), g('rHip'), 0.5);
      const upB = norm(sub(g('chest'), pel)); let lat = sub(g('lHip'), g('rHip')); lat = norm(sub(lat, mul(upB, dot(lat, upB))));
      const fwd = norm(cross(lat, upB)), kneeMid = lerp3(g('lKnee'), g('rKnee'), 0.5), kneeGap = len(sub(g('lKnee'), g('rKnee'))) / 2;
      const flare = st.dress.flare || 1;
      const rings = [
        {c: lerp3(g('chest'), g('neck'), 0.72), a: 8.5, b: 6},
        {c: add(lerp3(g('spine'), g('chest'), 0.85), mul(fwd, 2.2)), a: 11.5, b: 10.5},
        {c: lerp3(pel, g('spine'), 0.8), a: 8.2, b: 7.6},
        {c: add(pel, mul(upB, -3)), a: 13.5, b: 11.5},
        {c: add(kneeMid, [0, 7, 0]), a: Math.max(22, kneeGap + 9) * flare, b: 20 * flare, hem: true},
      ];
      const P2 = rings.map(r => { const pts = []; for (let k = 0; k < 28; k++) { const th = k / 28 * Math.PI * 2; pts.push(proj(add(add(r.c, mul(lat, r.a * Math.cos(th))), mul(fwd, r.b * Math.sin(th))))); } return pts; });
      const top = proj(rings[0].c), bot = proj(rings[3].c); let ax = [top[0] - bot[0], top[1] - bot[1]]; const al = Math.hypot(ax[0], ax[1]) || 1; ax = [ax[0] / al, ax[1] / al];
      const perp = [-ax[1], ax[0]], dp = q => q[0] * perp[0] + q[1] * perp[1];
      const ext = pts => { let lo = 0, hi = 0; pts.forEach((q, i) => { if (dp(q) < dp(pts[lo])) lo = i; if (dp(q) > dp(pts[hi])) hi = i; }); return [lo, hi]; };
      const left = [], right = [];
      P2.forEach(pts => { const [lo, hi] = ext(pts); left.push(pts[lo]); right.push(pts[hi]); });
      // the hem: the half of the hem ring that faces down/towards the camera
      const H = P2[4], [hl, hh] = ext(H), arcA = [], arcB = [];
      for (let i = hl; ; i = (i + 1) % 28) { arcA.push(H[i]); if (i === hh) break; }
      for (let i = hl; ; i = (i + 27) % 28) { arcB.push(H[i]); if (i === hh) break; }
      const avg = a => a.reduce((m, q) => m + q[1] * ax[1] * -1 + q[0] * ax[0] * -1, 0) / a.length;
      const hem = avg(arcA) > avg(arcB) ? arcA : arcB;
      const outline = spline(left.map(q => [q[0], q[1]]), 0.5, 6).concat(hem.map(q => [q[0], q[1]]), spline(right.slice().reverse().map(q => [q[0], q[1]]), 0.5, 6));
      const zD = Math.max(...items.filter(it => it.id === 'torso' || /Leg|Foot/.test(it.id)).map(it => it.z)) + 0.001;
      items.push({id: 'dress', ord: 3.5, z: zD, dress: outline, waist: P2[2]});
      // the near arm stays in front of the dress
      items.forEach(it => { if (/Arm|Hand/.test(it.id) && it.z >= items[0].z - 1e-6) it.z = Math.max(it.z, zD + 0.002); });
    }


    if (st.extras) for (const ex of st.extras) items.push({id: 'extra', ord: 99, z: ex.z, extra: ex});
    const zt = items[0].z;
    items.forEach(it => { it.far = it.limb && it.z < zt - 2 * s; });

    // ---- reveal (pencil draws the figure): 0..1 spread over the strokes by length, with pen-up
    //      travel between strokes so the pencil moves from line to line instead of jumping
    let rev = null;
    if (st.reveal != null) {
      const order = items.filter(it => !it.extra).sort((a, b) => a.ord - b.ord);
      const ends = it => it.head ? [circ[0], hair.length ? hair[hair.length - 1].pts[hair[hair.length - 1].pts.length - 1] : circ[circ.length - 1]]
        : it.dot ? [it.dot, it.dot] : [it.pts[0], it.pts[it.pts.length - 1]];
      const lenOf = it => it.head ? polyLen(circ) + HR * 2.2 + hair.reduce((a, h) => a + polyLen(h.pts), 0) : it.dot ? W * 4 : polyLen(it.pts);
      const segs = []; let acc = 0, prevEnd = null;
      for (const it of order) {
        const [st0, en] = ends(it);
        if (prevEnd) { const d = Math.hypot(st0[0] - prevEnd[0], st0[1] - prevEnd[1]) * 0.45 + W * 3; segs.push({travel: true, from: prevEnd, to: st0, a: acc, b: acc + d}); acc += d; }
        const L = lenOf(it); segs.push({it, a: acc, b: acc + L}); acc += L; prevEnd = en;
      }
      const u = Math.max(0, Math.min(1, st.reveal)) * acc; rev = {segs, total: acc};
      for (const sg of segs) {
        if (sg.travel) { if (u >= sg.a && u < sg.b) { const w = (u - sg.a) / (sg.b - sg.a), e = w * w * (3 - 2 * w); out.pen = L2(sg.from, sg.to, e); out.penUp = Math.sin(Math.PI * w); } continue; }
        sg.it.portion = Math.max(0, Math.min(1, (u - sg.a) / (sg.b - sg.a)));
      }
      if (u <= 0) out.pen = segs[0] && segs[0].it ? ends(segs[0].it)[0] : null;
      out.revealDone = st.reveal >= 1;
    }
    // ---- ground shadow
    if (st.shadow && (!rev || st.reveal > 0.6)) {
      const lift = Math.min(pose.p[I.lToe * 3 + 1], pose.p[I.rToe * 3 + 1]);
      const k = Math.max(0.35, Math.min(1, 1 - lift / 70)) * (rev ? Math.min(1, (st.reveal - 0.6) / 0.4) : 1);
      ctx.save(); ctx.globalAlpha = 0.3 * k; ctx.fillStyle = st.shadowColor || '#000';
      ctx.beginPath(); ctx.ellipse(fx0, gy0 + W * 0.4, 28 * s * k, 4.5 * s * k, 0, 0, 7); ctx.fill(); ctx.restore();
      // a small contact shadow under each foot, darker the closer the sole is to the floor
      const fl = st.floor || 0;
      for (const sd of 'lr') { const so = soleOf(pose, sd, st.width), h = Math.min(so.heel[1], so.ball[1]) - fl, a = 0.42 * Math.max(0, 1 - h / 14) * (rev ? Math.min(1, (st.reveal - 0.6) / 0.4) : 1);
        if (a <= 0.01) continue; const c = proj([(so.heel[0] + so.tip[0]) / 2, fl, (so.heel[2] + so.tip[2]) / 2]);
        ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = st.shadowColor || '#000'; ctx.beginPath(); ctx.ellipse(c[0], c[1] + W * 0.25, 11 * s, 2.2 * s, 0, 0, 7); ctx.fill(); ctx.restore(); }
    }
    if (st.ref) drawRef(ctx, pr, s);
    // ---- motion smears behind fast hands (old-cartoon speed lines)
    if (dyn && st.smear && !rev) for (const sd of 'lr') {
      const v = dyn.handSpeed[sd]; if (v < 300) continue;
      const tr = dyn.trails[sd].slice(0, 4).map(proj); const a = Math.min(0.34, (v - 300) / 700);
      ctx.save(); ctx.strokeStyle = st.ink; ctx.lineCap = 'round'; ctx.lineWidth = W * 0.28;
      for (const off of [-0.9, 0, 0.9]) {
        ctx.globalAlpha = a * (off ? 0.6 : 1); ctx.beginPath();
        tr.forEach((q, i) => { const nx = i ? -(q[1] - tr[i - 1][1]) : 0, ny = i ? q[0] - tr[i - 1][0] : 0, nl = Math.hypot(nx, ny) || 1;
          const x = q[0] + nx / nl * off * W, y = q[1] + ny / nl * off * W; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
        ctx.stroke();
      }
      ctx.restore();
    }

    // ---- render, far to near
    let ink = st.ink;
    const halo = (pts, w) => { if (st.gap > 0) { ctx.fillStyle = st.bg; ribbon(ctx, pts, w + st.gap * 2 * W, seed + pts.length, {swell: 0, wobble: 0}); } };
    const stroke = (pts, w) => { ctx.fillStyle = ink; if (st.dashed) dashedRibbon(ctx, pts, w, seed, [W * 2.2, W * 1.4]); else ribbon(ctx, pts, w, seed + pts.length * 3, {swell: st.swell}); };
    // solids (boxes) occlude by real depth: where a stroke overlaps a solid on screen, its depth
    // there decides whether it is drawn in front of the solid or behind it
    for (const ex of (st.extras || [])) {
      if (!ex.solid) continue;
      const hull = solidHull(ex.solid, proj); ex.hull = hull;
      for (const it of items) {
        if (it.extra) continue;
        const pts = it.line ? it.pts : it.dot ? [it.dot] : it.head ? circ.map(q => [q[0], q[1], hc[2]]).concat([[hc[0], hc[1], hc[2]]]) : [];
        let n = 0, zsum = 0;
        for (const q of pts) if (inHull(hull, q[0], q[1])) { n++; zsum += q.length > 2 ? q[2] : it.z; }
        if (!n) continue;
        const zo = zsum / n;
        it.z = zo > ex.z ? Math.max(it.z, ex.z + 1e-3) : Math.min(it.z, ex.z - 1e-3);
      }
    }
    items.sort((a, b) => a.z - b.z);
    for (const it of items) {
      if (it.extra) { it.extra.draw(ctx); continue; }
      const por = it.portion == null ? 1 : it.portion; if (por <= 0) continue;
      ink = it.far ? (st.farInk || mixHex(st.ink, st.bg, 1 - st.far)) : st.ink;
      ctx.save();
      // style.clipLegs (screen y): legs and feet end there (erased below), the rest of the figure is untouched
      // (a number for both legs, or {l, r} per leg)
      if (st.clipLegs != null && /Leg|Foot/.test(it.id || '')) { const cy = typeof st.clipLegs === 'object' ? st.clipLegs[it.id[0]] : st.clipLegs; if (cy != null) { ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, 1e5 + cy); ctx.clip(); } }
      if (it.line) {
        const pts = cut(it.pts, por);
        if (pts.length > 1) {
          // a foot's halo starts past the heel, so it never notches the end of its own leg
          const hp = it.haloSkip ? cut(pts.slice().reverse(), 1 - it.haloSkip).reverse() : pts;
          if (hp.length > 1) halo(hp, it.w * (it.far ? 0.92 : 1)); stroke(pts, it.w * (it.far ? 0.92 : 1));
        }
        if (por < 1 && rev) out.pen = pts[pts.length - 1];
      } else if (it.dot) {
        const h = it.dot, r = it.r * (por < 1 ? por : 1);
        if (st.gap > 0) { ctx.fillStyle = st.bg; ctx.beginPath(); ctx.arc(h[0], h[1], r + st.gap * W, 0, 7); ctx.fill(); }
        ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(h[0], h[1], Math.max(0.1, r), 0, 7); ctx.fill();
        const shape = st.handShape && st.handShape[it.side];
        if (shape === 'point' && por >= 1) {
          const F = P[it.side + 'Finger'], Wr = P[it.side + 'Wrist'], dx = F[0] - Wr[0], dy = F[1] - Wr[1], dl = Math.hypot(dx, dy) || 1;
          const tip = [h[0] + dx / dl * W * 2.7, h[1] + dy / dl * W * 2.7]; halo([h, tip], W * 0.55); stroke([h, tip], W * 0.55); out[it.side + 'Finger'] = {x: tip[0], y: tip[1]};
        }
        out[it.side + 'Hand'] = {x: h[0], y: h[1]};
        if (por < 1 && rev) out.pen = h;
      } else if (it.head) {
        drawHead(por);
      } else if (it.dress) {
        const o = it.dress, d = st.dress;
        ctx.fillStyle = d.color || '#FF7EB9'; ctx.strokeStyle = st.ink; ctx.lineWidth = Math.max(1.2, W * 0.32); ctx.lineJoin = 'round';
        ctx.globalAlpha = por < 1 ? por : 1;
        ctx.beginPath(); o.forEach((q, i) => { const x = q[0] + jit(seed, 300 + i, amp * 0.4), y = q[1] + jit(seed, 400 + i, amp * 0.4); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.closePath(); ctx.fill(); ctx.stroke();
        if (d.belt !== false) { const wz = it.waist, [a, b] = [0, 14]; ctx.strokeStyle = d.belt || st.ink; ctx.globalAlpha = 0.7; ctx.lineWidth = Math.max(1, W * 0.25);
          ctx.beginPath(); for (let k = 0; k <= 14; k++) { const q = wz[k]; k ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); } ctx.stroke(); }
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    }

    function drawHead(por) {
      // portions inside the head slot: circle, face, hair
      const cL = polyLen(circ), fL = HR * 2.2, hL = hairDef.cap ? HR * 2 : hair.reduce((a, h) => a + polyLen(h.pts), 0), T = cL + fL + hL;
      const done = por >= 1 - 1e-9;
      const pc = done ? 1 : Math.min(1, por * T / cL), pf = done ? 1 : Math.max(0, Math.min(1, (por * T - cL) / fL)), ph = done || !hL ? 1 : Math.max(0, Math.min(1, (por * T - cL - fL) / hL));
      // hair behind the head first
      drawHair(true, ph);
      ctx.fillStyle = st.bg; ctx.beginPath(); ctx.arc(hc[0], hc[1], (HR + (st.gap > 0 ? st.gap * W : 0)) * (pc >= 1 ? 1 : 0.0), 0, 7); if (pc >= 1) ctx.fill();
      const cp = cut(circ, pc);
      if (cp.length > 1) { ctx.fillStyle = ink; if (st.dashed) dashedRibbon(ctx, cp, W * 0.95, seed, [W * 2.2, W * 1.4]); else ribbon(ctx, cp, W * 0.95, seed + 5, {swell: 0.05, wobble: 0.4}); }
      if (pc < 1 && rev) out.pen = cp[cp.length - 1];
      if (st.face && pf > 0) drawFace(pf);
      if (hairDef.cap) drawCap(ph); else drawHair(false, ph);
      if (st.bow && ph > 0.5) drawBow();
    }
    function drawBow() {
      const A = 150 * Math.PI / 180, E = 58 * Math.PI / 180;
      const n = add(add(mul(hf, Math.cos(E) * Math.cos(A)), mul(lf, Math.cos(E) * Math.sin(A))), mul(up, Math.sin(E)));
      const p = proj(add(c3, mul(n, R3 * 1.02))), k = R3 * s / 14.5;
      ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(-0.35 + jit(seed, 77, 0.05));
      ctx.fillStyle = typeof st.bow === 'string' ? st.bow : '#FF7EB9'; ctx.strokeStyle = st.ink; ctx.lineWidth = Math.max(1, W * 0.22); ctx.lineJoin = 'round';
      for (const sg of [-1, 1]) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(sg * 5 * k, -5.5 * k, sg * 7.5 * k, -1 * k); ctx.quadraticCurveTo(sg * 6 * k, 3.5 * k, 0, 0); ctx.fill(); ctx.stroke(); }
      ctx.beginPath(); ctx.arc(0, 0, 1.7 * k, 0, 7); ctx.fill(); ctx.stroke(); ctx.restore();
    }
    function drawHair(behind, ph) {
      if (ph <= 0) return;
      ctx.save(); ctx.fillStyle = hairCol;
      const tot = hair.reduce((a, h) => a + polyLen(h.pts), 0); let acc = 0;
      for (const h of hair) {
        const L = polyLen(h.pts), u = tot ? Math.max(0, Math.min(1, (ph * tot - acc) / L)) : 1; acc += L;
        if (h.behind !== behind || u <= 0) continue;
        const pts = cut(h.pts, u); if (pts.length < 2) continue;
        if (st.hair === 'pony' && h === hair[0]) { ponytail(pts); continue; }
        if (h.lock) { drawLock(pts, h.lock, u); if (u < 1 - 1e-6 && rev) out.pen = pts[pts.length - 1]; continue; }
        taper(pts, W * 0.95);
        if (u < 1 - 1e-6 && rev) out.pen = pts[pts.length - 1];
      }
      ctx.restore();
    }
    /* A hair cap (the natural cartoon kind): a solid shape over the top of the head, cut off along a
       hairline that wraps round the skull (above the brows at the front, over the ears, down to the
       nape). The hairline is sampled on the 3D head and projected, so the cap is right from the front,
       side and back; the outside follows the silhouette a little beyond the head, for volume. Style
       details (short spikes, a front quiff) sit on that outside and lean with the head. */
    function capEl(cap, az) { const c = Math.cos(az * Math.PI / 180); let el = cap.side + (cap.front - cap.side) * Math.pow(Math.max(0, c), 0.9) - (cap.side - cap.back) * Math.pow(Math.max(0, -c), 0.9);
      // side-swept bangs: from the parting the hairline sweeps down across the forehead in a few pointed locks
      const fr = cap.fringe; if (fr) { const a = az > 180 ? az - 360 : az, u = (a - fr.part) / (fr.end - fr.part);
        if (u > 0 && u < 1) { const k = u * fr.teeth, f = k - Math.floor(k); el -= fr.drop * Math.pow(u, 1.2) * Math.sqrt(1 - u) / 0.357 + fr.depth * (1 - Math.abs(2 * f - 1)) * Math.sin(Math.PI * u); } }
      return el; }
    function drawCap(ph) {
      const cap = hairDef.cap; if (ph <= 0) return;
      const N = 144, dirOf = (az, el) => { const A = az * Math.PI / 180, E = el * Math.PI / 180; return add(add(mul(hf, Math.cos(E) * Math.cos(A)), mul(lf, Math.cos(E) * Math.sin(A))), mul(up, Math.sin(E))); };
      const thick = (cap.thick || 0.12) * (1 - 0.3 * hsq), Ro = HR * (1 + thick), S = [], Vis = [];
      for (let k = 0; k < N; k++) { const az = k / N * 360, d = dirOf(az, capEl(cap, az)); Vis.push(dot(d, camDir) > 0); const q = proj(add(c3, mul(d, R3))); S.push([q[0], q[1]]); }
      const crown = proj(add(c3, mul(up, R3))), th = Math.atan2(crown[1] - hc[1], crown[0] - hc[0]);
      const faceS = proj(add(c3, mul(hf, R3))), fx = (faceS[0] - hc[0]) / HR; // -1..1: where the face points across the screen
      let poly, edge, a0, span;
      if (Vis.every(Boolean)) { poly = S.slice(); edge = S.concat([S[0]]); }
      else if (Vis.some(Boolean)) {
        let best = null; // the longest run of visible hairline
        for (let k = 0; k < N; k++) { if (!Vis[k] || Vis[(k - 1 + N) % N]) continue; const run = []; for (let j = 0; j < N && Vis[(k + j) % N]; j++) run.push(S[(k + j) % N]); if (!best || run.length > best.length) best = run; }
        edge = best; const e0 = best[best.length - 1], e1 = best[0];
        a0 = Math.atan2(e0[1] - hc[1], e0[0] - hc[0]); const a1 = Math.atan2(e1[1] - hc[1], e1[0] - hc[0]), TAU = Math.PI * 2, m = a => ((a % TAU) + TAU) % TAU;
        span = m(th - a0) < m(a1 - a0) ? m(a1 - a0) : -m(a0 - a1);
        poly = best.slice(); for (let k = 0; k <= 48; k++) { const a = a0 + span * k / 48; poly.push([hc[0] + Math.cos(a) * Ro, hc[1] + Math.sin(a) * Ro]); }
      } else return;
      // style details on the outside of the hair
      const extra = [], dx = dyn ? proj(add(c3, dyn.hair))[0] - proj(c3)[0] : 0, dy = dyn ? proj(add(c3, dyn.hair))[1] - proj(c3)[1] : 0;
      const lean = -Math.sign(fx || 0.0001) * Math.min(1, Math.abs(fx) * 1.6) * 0.42 + (st.hairFlick || 0) * 0.012;
      const flat = 1 - 0.75 * hsq;
      if (cap.style === 'spiky') {
        const offs = [-0.95, -0.5, -0.05, 0.42, 0.86], lens = [0.2, 0.3, 0.36, 0.3, 0.22];
        offs.forEach((o, i) => { const a = th + o - lean * 0.35, w = 0.2, L = Ro * (1 + lens[i] * flat), k = 0.5 + 0.5 * (i % 2);
          const b0 = [hc[0] + Math.cos(a - w) * Ro * 0.9, hc[1] + Math.sin(a - w) * Ro * 0.9], b1 = [hc[0] + Math.cos(a + w) * Ro * 0.9, hc[1] + Math.sin(a + w) * Ro * 0.9];
          const ta = a + lean * 0.9; extra.push([b0, [hc[0] + Math.cos(ta) * L + dx * k, hc[1] + Math.sin(ta) * L + dy * k], b1]); });
      } else if (cap.style === 'quiff') {
        // a soft quiff rising off the top, swept back from the face (never a brim)
        const a = th + (fx >= 0 ? 1 : -1) * Math.min(0.42, 0.12 + Math.abs(fx) * 0.3) + (st.hairFlick || 0) * 0.01, r = Ro * 0.27 * (1 - 0.45 * hsq);
        const c = [hc[0] + Math.cos(a) * Ro * 0.98 + dx * 0.8, hc[1] + Math.sin(a) * Ro * 0.98 + dy * 0.8], rot = a + Math.PI / 2;
        const blob = []; for (let k = 0; k <= 24; k++) { const b = k / 24 * Math.PI * 2, ex = Math.cos(b) * r * 1.25, ey = Math.sin(b) * r * 0.7; blob.push([c[0] + ex * Math.cos(rot) - ey * Math.sin(rot), c[1] + ex * Math.sin(rot) + ey * Math.cos(rot)]); } extra.push(blob);
      } else if (cap.style === 'fringe') {
        const back = fx >= 0 ? -1 : 1; // the side of the crown away from the face
        [[0.62, 0.12], [0.98, 0.16]].forEach(([o, Lk], i) => { const a = th + back * o + (st.hairFlick || 0) * 0.008, w = 0.17, L = Ro * (1 + Lk * flat), k = 0.6 + 0.4 * i;
          const b0 = [hc[0] + Math.cos(a - w) * Ro * 0.92, hc[1] + Math.sin(a - w) * Ro * 0.92], b1 = [hc[0] + Math.cos(a + w) * Ro * 0.92, hc[1] + Math.sin(a + w) * Ro * 0.92], ta = a + back * 0.32;
          extra.push([b0, [hc[0] + Math.cos(ta) * L + dx * k, hc[1] + Math.sin(ta) * L + dy * k], b1]); });
      }
      const path = pts => { ctx.beginPath(); pts.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.closePath(); };
      const back3 = () => (fx >= 0 ? 1 : -1);
      ctx.save(); ctx.globalAlpha *= Math.min(1, ph * 1.5); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      const shapes = [poly].concat(extra), shade = st.hairShade || mixHex(hairCol, '#000000', 0.32), shine = st.hairShine || mixHex(hairCol, '#FFFFFF', 0.6);
      ctx.strokeStyle = '#0B0C0F'; ctx.lineWidth = Math.max(2.4, W * 0.7); for (const sh of shapes) { path(sh); ctx.stroke(); }
      ctx.fillStyle = hairCol; for (const sh of shapes) { path(sh); ctx.fill(); }
      // shade inside the hair along the hairline, and a soft shine near the crown
      ctx.save(); path(poly); ctx.clip();
      ctx.strokeStyle = shade; ctx.lineWidth = Math.max(2, HR * 0.2); ctx.beginPath(); edge.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.stroke();
      // strand lines that follow the flow of the hair, so it reads as hair and not a cap
      ctx.globalAlpha *= 0.55; ctx.lineWidth = Math.max(1.2, HR * 0.055); const sw = (fx >= 0 ? -1 : 1) * 0.25;
      if (cap.fringe) { const fr = cap.fringe, root = proj(add(c3, mul(dirOf(fr.part - 8, 80), R3 * 1.02)));
        for (let k = 0; k < 5; k++) { const az = fr.part + (fr.end - fr.part) * (0.12 + 0.19 * k), d = dirOf(az, capEl(cap, az) + 4); if (dot(d, camDir) < 0.05) continue;
          const q = proj(add(c3, mul(d, R3))), mx = (root[0] + q[0]) / 2, my = (root[1] + q[1]) / 2, bend = 0.22 * (back3());
          ctx.beginPath(); ctx.moveTo(root[0], root[1]); ctx.quadraticCurveTo(mx - (q[1] - root[1]) * bend, my + (q[0] - root[0]) * bend, q[0], q[1]); ctx.stroke(); }
      } else if (cap.style === 'quiff') for (const [rr, a0_, a1_] of [[0.52, -1.1, 0.15], [0.68, -0.95, 0.35], [0.84, -0.7, 0.45]]) { ctx.beginPath(); ctx.arc(hc[0], hc[1], Ro * rr, th + a0_ + sw, th + a1_ + sw); ctx.stroke(); }
      else for (const [rr, a0_, a1_] of [[0.6, -0.75, -0.35], [0.66, 0.1, 0.5], [0.78, -0.25, 0.1]]) { ctx.beginPath(); ctx.arc(hc[0], hc[1], Ro * rr, th + a0_ - lean * 0.2, th + a1_ - lean * 0.2); ctx.stroke(); }
      ctx.globalAlpha /= 0.55;
      ctx.strokeStyle = shine; ctx.lineWidth = Math.max(1.5, HR * 0.09); ctx.beginPath(); ctx.arc(hc[0], hc[1], Ro * 0.8, th - 0.5 - lean * 0.3, th - 0.05 - lean * 0.3); ctx.stroke();
      ctx.restore();
      ctx.restore();
      if (ph < 1 && rev && edge.length) out.pen = edge[Math.floor((edge.length - 1) * ph)];
    }
    /* A solid lock of hair: a filled blade along the strand, wide at the root, with a dark edge that
       separates it from what is behind, a shade line along one side and a highlight along the other. */
    function drawLock(pts, lk, uEnd) {
      const n = pts.length; if (n < 2) return;
      const wRoot = (lk.w || 0.5) * R3 * s * (1 + 0.2 * hsq), spike = lk.shape === 'spike';
      const prof = u => spike ? Math.pow(1 - u, 1.05) * (1 + 0.12 * Math.sin(Math.PI * u)) : Math.pow(1 - u, 0.8) * (1 + 0.4 * Math.sin(Math.PI * u));
      const Lp = [], Rp = [], C = [];
      for (let i = 0; i < n; i++) {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]; let nx = -(b[1] - a[1]), ny = b[0] - a[0]; const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
        const u = (i / (n - 1)) * uEnd, hw = wRoot / 2 * Math.max(0.03, prof(u));
        Lp.push([pts[i][0] + nx * hw, pts[i][1] + ny * hw]); Rp.push([pts[i][0] - nx * hw, pts[i][1] - ny * hw]); C.push([pts[i][0], pts[i][1], nx, ny, hw, u]);
      }
      const path = () => { ctx.beginPath(); ctx.moveTo(Lp[0][0], Lp[0][1]); for (let i = 1; i < n; i++) ctx.lineTo(Lp[i][0], Lp[i][1]); for (let i = n - 1; i >= 0; i--) ctx.lineTo(Rp[i][0], Rp[i][1]); ctx.closePath(); };
      ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      path(); ctx.strokeStyle = st.bg; ctx.lineWidth = Math.max(1.6, (st.gap || 0.5) * W * 1.5); ctx.stroke();
      ctx.fillStyle = hairCol; ctx.fill();
      const side = lk.side || 0.45, line = (u0, u1, off, col, lw) => { ctx.beginPath(); let on = false;
        for (const c of C) { if (c[5] < u0 || c[5] > u1) continue; const x = c[0] + c[2] * c[4] * off, y = c[1] + c[3] * c[4] * off; on ? ctx.lineTo(x, y) : (ctx.moveTo(x, y), on = true); }
        ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.stroke(); };
      line(0.06, 0.82, side, st.hairShade || mixHex(hairCol, '#000000', 0.3), Math.max(1, wRoot * 0.12));
      line(0.14, 0.52, -side * 0.7, st.hairShine || mixHex(hairCol, '#FFFFFF', 0.6), Math.max(1, wRoot * 0.075));
      ctx.restore();
    }
    function ponytail(pts) { // a full tail: tied at the root, thick in the middle, fine at the tip
      const n = pts.length, Lp = [], Rp = [], w = W * 2.6;
      for (let i = 0; i < n; i++) {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]; let nx = -(b[1] - a[1]), ny = b[0] - a[0]; const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
        const u = i / (n - 1), hw = w / 2 * (0.32 + 0.9 * Math.sin(Math.PI * Math.min(1, u * 1.15)) * (1 - 0.55 * u));
        Lp.push([pts[i][0] + nx * hw, pts[i][1] + ny * hw]); Rp.push([pts[i][0] - nx * hw, pts[i][1] - ny * hw]);
      }
      ctx.beginPath(); ctx.moveTo(Lp[0][0], Lp[0][1]); for (const q of Lp) ctx.lineTo(q[0], q[1]);
      for (let i = n - 1; i >= 0; i--) ctx.lineTo(Rp[i][0], Rp[i][1]); ctx.closePath();
      ctx.fill(); ctx.strokeStyle = st.ink; ctx.lineWidth = Math.max(1, W * 0.22); ctx.lineJoin = 'round'; ctx.stroke();
      // a few strands inside the tail
      ctx.globalAlpha = 0.45; ctx.lineWidth = Math.max(1, W * 0.14); ctx.beginPath();
      for (let i = 1; i < n - 1; i++) { ctx.moveTo(pts[i][0], pts[i][1]); ctx.lineTo((pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2); }
      ctx.stroke(); ctx.globalAlpha = 1;
      // hair tie at the root
      ctx.fillStyle = typeof st.bow === 'string' ? st.bow : st.accent; ctx.beginPath(); ctx.arc(pts[0][0], pts[0][1], W * 0.55, 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = hairCol;
    }
    function taper(pts, w) { // thick at the root, fine at the tip
      const n = pts.length, Lp = [], Rp = [];
      for (let i = 0; i < n; i++) {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]; let nx = -(b[1] - a[1]), ny = b[0] - a[0]; const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
        const hw = w / 2 * (1 - 0.72 * i / (n - 1));
        Lp.push([pts[i][0] + nx * hw, pts[i][1] + ny * hw]); Rp.push([pts[i][0] - nx * hw, pts[i][1] - ny * hw]);
      }
      ctx.beginPath(); ctx.moveTo(Lp[0][0], Lp[0][1]); for (const q of Lp) ctx.lineTo(q[0], q[1]);
      for (let i = n - 1; i >= 0; i--) ctx.lineTo(Rp[i][0], Rp[i][1]); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(pts[0][0], pts[0][1], w / 2, 0, 7); ctx.fill();
    }
    function drawFace(pf) {
      const F = typeof st.face === 'string' ? face(st.face) : Object.assign({}, FACE0, st.face);
      const blink = F.blink || 0, talk = st.talk || 0;
      // a feature at (az, el) on the head: centre + local frame (px per cm along the surface)
      const at = (az, el) => {
        const A = az * Math.PI / 180, E = el * Math.PI / 180;
        const n = add(add(mul(hf, Math.cos(E) * Math.cos(A)), mul(lf, Math.cos(E) * Math.sin(A))), mul(up, Math.sin(E)));
        const vis = dot(n, camDir);
        const th = norm(sub(lf, mul(n, dot(lf, n)))), tv = norm(sub(up, mul(n, dot(up, n))));
        const p = add(c3, mul(n, R3)), c = proj(p), a = proj(add(p, th)), b = proj(add(p, tv));
        return {vis, c, ex: [a[0] - c[0], a[1] - c[1]], ey: [b[0] - c[0], b[1] - c[1]]};
      };
      const K = R3 / 14.5; // feature sizes are designed for a 14.5 cm head and scale with it
      const local = (fr, fn) => { ctx.save(); ctx.transform(fr.ex[0] * K, fr.ex[1] * K, fr.ey[0] * K, fr.ey[1] * K, fr.c[0], fr.c[1]); fn(); ctx.restore(); };
      const fade = v => Math.max(0, Math.min(1, (v + 0.05) / 0.25));
      ctx.save(); ctx.fillStyle = ink; ctx.strokeStyle = ink; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const gx = F.gaze[0] * 0.45, gy = F.gaze[1] * 0.4, sz = F.size;
      // reveal: eyes first, then brows and mouth (the pencil sits on the feature being drawn)
      const pe = Math.min(1, pf / 0.45), pm = Math.max(0, Math.min(1, (pf - 0.45) / 0.55));
      if (rev && pf < 1) out.pen = (pe < 1 ? at(22 * (pe < 0.5 ? 1 : -1), 13) : at(F.skew * 9, -15)).c;
      for (const side of [1, -1]) { // 1 = the figure's left eye
        const fr = at(22 * side, 13); if (fr.vis < -0.05 || pe <= 0) continue;
        ctx.globalAlpha = fade(fr.vis);
        const wink = side === 1 ? F.wink : 0, closed = Math.max(blink, wink);
        local(fr, () => {
          ctx.lineWidth = 1.05;
          if (F.happy > 0.5 || closed > 0.6 || F.happy < -0.5) {
            // arcs: ^ smiling, v crying, - blinking
            const hgt = F.happy < -0.5 ? -1.2 : closed > 0.6 && F.happy <= 0.5 ? 0.15 : 1.4 * Math.min(1, F.happy);
            ctx.beginPath(); ctx.moveTo(-1.9 * sz, -0.4); ctx.quadraticCurveTo(0, -0.4 + hgt * 2.6 * Math.min(1, pe * 2), 1.9 * sz, -0.4); ctx.stroke();
          } else if (F.pupil < 0.9) {
            ctx.lineWidth = 0.8; ctx.beginPath(); ctx.ellipse(0, 0, 2.0 * sz, 2.7 * sz * F.open / 1.5 * pe, 0, 0, 7); ctx.stroke();
            ctx.beginPath(); ctx.arc(gx * 1.8, gy * 1.8, 0.85 * F.pupil * 1.6, 0, 7); ctx.fill();
          } else {
            const ry = 2.35 * sz * Math.max(0.09, F.open * (1 - closed) * (1 - 0.45 * Math.max(0, F.happy))) * pe;
            ctx.beginPath(); ctx.ellipse(gx * 1.6, gy * 1.6, 1.55 * sz * pe, ry, 0, 0, 7); ctx.fill();
            if (F.sparkle > 0.3) { ctx.fillStyle = st.bg; ctx.beginPath(); ctx.arc(gx * 1.6 + 0.5, gy * 1.6 + 0.8, 0.55, 0, 7); ctx.fill(); ctx.fillStyle = ink; }
            if (st.lashes && ry > 0.8) { ctx.lineWidth = 0.6; for (const k of [0, 1]) { ctx.beginPath(); ctx.moveTo(side * (0.9 + k * 0.5), ry * 0.75 - k * 0.5); ctx.lineTo(side * (2.1 + k * 0.5), ry * 0.75 + 0.9 - k * 0.2); ctx.stroke(); } }
          }
        });
        // brows only when the expression uses them
        const by = F.browY + (side === 1 ? F.browAsym * 0.9 : -F.browAsym * 0.25);
        const strong = Math.min(1, Math.max(Math.abs(by) / 0.3, Math.abs(F.browTilt) / 12, F.browAsym / 0.3));
        if (strong > 0.05 && pm > 0) {
          const bf = at(23 * side, 30 + by * 6.5); if (bf.vis > -0.05) {
            ctx.globalAlpha = fade(bf.vis) * strong;
            local(bf, () => {
              const tilt = F.browTilt * Math.PI / 180 * side; // inner end is towards the centre (-u on the left eye)
              const L = 2.1 * Math.min(1, pm * 2); ctx.lineWidth = 1.05;
              ctx.beginPath(); ctx.moveTo(-L * Math.cos(tilt), L * Math.sin(tilt)); ctx.lineTo(L * Math.cos(tilt), -L * Math.sin(tilt)); ctx.stroke();
            });
          }
        }
        if (F.blush > 0.05 && pm > 0) {
          const bl = at(43 * side, -6); if (bl.vis > 0) {
            ctx.globalAlpha = fade(bl.vis) * F.blush * 0.85;
            local(bl, () => { ctx.strokeStyle = st.blushColor; ctx.lineWidth = 0.6; for (const k of [-1.2, 0, 1.2]) { ctx.beginPath(); ctx.moveTo(k - 0.55, -0.7); ctx.lineTo(k + 0.55, 0.7); ctx.stroke(); } });
            ctx.strokeStyle = ink;
          }
        }
      }
      if (st.glasses) for (const side of [1, -1]) {
        const g = at(22 * side, 13); if (g.vis < -0.05) continue; ctx.globalAlpha = fade(g.vis);
        local(g, () => { ctx.lineWidth = 0.55; ctx.beginPath(); ctx.ellipse(0, 0, 2.9, 2.7, 0, 0, 7); ctx.stroke(); });
      }
      if (st.glasses) { const a = at(9, 14), b = at(-9, 14); if (a.vis > 0 && b.vis > 0) { ctx.globalAlpha = 1; ctx.lineWidth = Math.max(1, W * 0.18); ctx.beginPath(); ctx.moveTo(a.c[0], a.c[1]); ctx.lineTo(b.c[0], b.c[1]); ctx.stroke(); } }
      if (st.beard) {
        // a fluffy white beard hanging from the jaw, and a moustache over the mouth
        const pts = []; const col = typeof st.beard === 'string' ? st.beard : '#D9DCE1';
        for (let az = -62; az <= 62; az += 8) { const q = at(az, -6 - 34 * Math.cos(az * Math.PI / 180) ** 0.6); if (q.vis > -0.2) pts.push(q.c); }
        if (pts.length > 2) {
          const ch = at(0, -62), tipX = ch.c[0], tipY = ch.c[1] + HR * 0.78;
          ctx.globalAlpha = 1; ctx.fillStyle = col; ctx.strokeStyle = st.ink; ctx.lineWidth = Math.max(1, W * 0.28);
          ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
          for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
          const L = pts[pts.length - 1], F0 = pts[0];
          ctx.quadraticCurveTo(L[0] + (tipX - L[0]) * 0.2, tipY - HR * 0.2, tipX + HR * 0.08, tipY);
          ctx.quadraticCurveTo(F0[0] + (tipX - F0[0]) * 0.2, tipY - HR * 0.25, F0[0], F0[1]);
          ctx.closePath(); ctx.fill(); ctx.stroke();
          // a few hair strokes in the beard
          ctx.lineWidth = Math.max(1, W * 0.16); ctx.globalAlpha = 0.5;
          for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(tipX + k * HR * 0.14, ch.c[1] + HR * 0.05); ctx.lineTo(tipX + k * HR * 0.1, ch.c[1] + HR * 0.45); ctx.stroke(); }
          ctx.globalAlpha = 1;
        }
        const mu = at(F.skew * 9, -12); if (mu.vis > -0.05) { ctx.globalAlpha = fade(mu.vis);
          local(mu, () => { ctx.fillStyle = col; ctx.strokeStyle = st.ink; ctx.lineWidth = 0.5;
            for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(0, 0.6); ctx.quadraticCurveTo(sd * 2.4, 1.6, sd * 4.2, -0.8); ctx.quadraticCurveTo(sd * 2.2, -0.2, 0, -0.4); ctx.closePath(); ctx.fill(); ctx.stroke(); } }); }
      }
      // mouth
      const mf = at(F.skew * 9, -15);
      if (mf.vis > -0.05 && pm > 0 && (!st.beard || Math.max(F.mouthOpen, st.talk || 0) > 0.15)) {
        ctx.globalAlpha = fade(mf.vis);
        local(mf, () => {
          const w = 3.1 * F.wide * Math.min(1, pm * 1.5), open = Math.max(F.mouthOpen, talk), c = F.curve;
          const ly = 0.8 * c + F.skew * 0.7, ry = 0.8 * c - F.skew * 0.35, mid = -1.35 * c;
          ctx.lineWidth = 1.05;
          if (F.shape === 'o' || (open > 0.15 && F.shape !== 'arc' && F.shape !== 'wave' && F.shape !== 'tongue')) {
            ctx.beginPath(); ctx.ellipse(0, -0.3, 1.1 + open * 0.7, 1.2 + open * 1.9, 0, 0, 7); ctx.fillStyle = st.bg; ctx.fill(); ctx.stroke(); ctx.fillStyle = ink;
          } else if (F.shape === 'wave') {
            ctx.beginPath(); for (let i = 0; i <= 18; i++) { const u = i / 18, x = -w + 2 * w * u, y = (ly + (ry - ly) * u) + Math.sin(u * Math.PI * 3) * 0.5 + mid * Math.sin(u * Math.PI) * 0.4; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
            if (open > 0.2) { ctx.fillStyle = st.bg; ctx.fill(); } ctx.stroke();
          } else if (open > 0.12) {
            // open smile: a D shape, dark inside, with a little tongue
            const d = 0.9 + open * 3.3;
            ctx.beginPath(); ctx.moveTo(-w, ly); ctx.quadraticCurveTo(0, Math.min(ly, ry) + (mid - Math.min(ly, ry)) * 0.25, w, ry);
            ctx.quadraticCurveTo(w * 0.55, -d * 0.9 + mid * 0.6, 0, -d + mid * 0.5); ctx.quadraticCurveTo(-w * 0.55, -d * 0.9 + mid * 0.6, -w, ly); ctx.closePath();
            ctx.fillStyle = st.bg; ctx.fill(); ctx.stroke();
            if (open > 0.45) { ctx.save(); ctx.clip(); ctx.fillStyle = st.accent; ctx.beginPath(); ctx.ellipse(0, -d + mid * 0.5 + 0.3, w * 0.45, 1.35, 0, 0, 7); ctx.fill(); ctx.restore(); }
          } else {
            ctx.beginPath(); ctx.moveTo(-w, ly); ctx.quadraticCurveTo(F.skew * w * 0.4, 2 * mid - (ly + ry) / 2, w, ry); ctx.stroke();
            if (F.shape === 'tongue') { ctx.fillStyle = st.accent; ctx.beginPath(); ctx.ellipse(w * 0.55, ry - 0.8, 0.8, 1.1, -0.3, 0, 7); ctx.fill(); ctx.fillStyle = ink; }
          }
        });
      }
      // sweat drop and tear
      if (F.sweat > 0.05 && pm > 0) {
        const sw = at(-58, 26); if (sw.vis > -0.2) { ctx.globalAlpha = F.sweat;
          local(sw, () => { ctx.fillStyle = st.waterColor; ctx.beginPath(); ctx.moveTo(0, 2); ctx.quadraticCurveTo(1.4, -0.3, 0, -1.4); ctx.quadraticCurveTo(-1.4, -0.3, 0, 2); ctx.fill(); }); }
      }
      if (F.tear > 0.05 && pm > 0) {
        const tr = at(-22, 6); if (tr.vis > 0) { ctx.globalAlpha = F.tear;
          const fall = ((st.time || 0) * 0.9) % 1;
          local(tr, () => { ctx.fillStyle = st.waterColor; const y = -2 - fall * 6; ctx.beginPath(); ctx.moveTo(0, y + 1.6); ctx.quadraticCurveTo(1.1, y - 0.2, 0, y - 1.1); ctx.quadraticCurveTo(-1.1, y - 0.2, 0, y + 1.6); ctx.fill(); }); }
      }
      ctx.restore();
      out.facing = dot(hf, camDir);
    }

    // ---- props held in the hands
    if (st.props && !rev) for (const pp of st.props) {
      const h0 = out[pp.hand[0] + 'Hand']; if (!h0) continue;
      if (pp.type === 'marker' || pp.type === 'pencil') {
        const mk = marker(pose, pp.hand, pp.len || (pp.type === 'pencil' ? 19 : 16));
        let a = proj(mk.tail), b = proj(mk.tip);
        if (pp.tip) {
          // pin the drawn tip to the ink: grip stays in the hand, the barrel aims at the tip
          const g = [h0.x, h0.y], L0 = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
          const dx = pp.tip[0] - g[0], dy = pp.tip[1] - g[1], d = Math.hypot(dx, dy) || 1;
          b = [pp.tip[0], pp.tip[1], b[2]]; const back = Math.max(L0 * 0.32, L0 - d);
          a = [g[0] - dx / d * back, g[1] - dy / d * back, a[2]];
        }
        if (pp.type === 'pencil') {
          const ang = Math.atan2(a[1] - b[1], a[0] - b[0]), L = Math.hypot(a[0] - b[0], a[1] - b[1]);
          pencil(ctx, b[0], b[1], ang, L, {s: W / 3.3, ink: st.ink, bg: st.bg, gap: st.gap > 0});
        } else {
          ctx.save(); ctx.lineCap = 'round';
          ctx.strokeStyle = st.bg; ctx.lineWidth = W * 1.5 + st.gap * 2 * W; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
          ctx.strokeStyle = st.ink; ctx.lineWidth = W * 1.5; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
          const c = [b[0] + (a[0] - b[0]) * 0.22, b[1] + (a[1] - b[1]) * 0.22];
          ctx.strokeStyle = pp.color || st.accent; ctx.lineWidth = W * 1.1; ctx.beginPath(); ctx.moveTo(c[0], c[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
          ctx.restore();
        }
        // the hand closes over the barrel
        ctx.save(); ctx.fillStyle = st.ink; ctx.beginPath(); ctx.arc(h0.x, h0.y, W * 0.86, 0, 7); ctx.fill(); ctx.restore();
        out.markerTip = {x: b[0], y: b[1], z: b[2]};
      }
    }
    return out;
  }

  /* A hand-drawn pencil: tip at (x, y), body pointing along ang (radians), length L px.
     o.s = line scale, o.lift = how far the tip is raised (shadow only). */
  function pencil(ctx, x, y, ang, L, o = {}) {
    const s = o.s || 1, w = 5.2 * s * (o.thick || 1), ink = o.ink || '#F3EFE6', bg = o.bg || '#17191E';
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    const cone = w * 2.1, ferr = w * 1.3, eras = w * 1.2, body = Math.max(w * 3, L - cone - ferr - eras);
    const lw = Math.max(1, 1.15 * s);
    if (o.gap !== false) { ctx.fillStyle = bg; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-lw * 2, -w / 2 - lw * 2, L + lw * 4, w + lw * 4, w * 0.4) : ctx.rect(-lw * 2, -w / 2 - lw * 2, L + lw * 4, w + lw * 4); ctx.fill(); }
    ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.lineWidth = lw; ctx.strokeStyle = ink;
    // wood cone + graphite tip
    ctx.fillStyle = '#E8C9A0'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(cone, -w / 2); ctx.lineTo(cone, w / 2); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#4A4D55'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(cone * 0.34, -w * 0.17); ctx.lineTo(cone * 0.34, w * 0.17); ctx.closePath(); ctx.fill();
    // painted body with two facet lines
    ctx.fillStyle = o.color || '#FFD84D'; ctx.beginPath(); ctx.rect(cone, -w / 2, body, w); ctx.fill(); ctx.stroke();
    ctx.globalAlpha = 0.55; ctx.beginPath(); ctx.moveTo(cone, -w / 6); ctx.lineTo(cone + body, -w / 6); ctx.moveTo(cone, w / 6); ctx.lineTo(cone + body, w / 6); ctx.strokeStyle = '#B8902A'; ctx.stroke(); ctx.globalAlpha = 1; ctx.strokeStyle = ink;
    // ferrule + eraser
    const f0 = cone + body; ctx.fillStyle = '#A4A7AF'; ctx.beginPath(); ctx.rect(f0, -w / 2, ferr, w); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(f0 + ferr * 0.35, -w / 2); ctx.lineTo(f0 + ferr * 0.35, w / 2); ctx.moveTo(f0 + ferr * 0.7, -w / 2); ctx.lineTo(f0 + ferr * 0.7, w / 2); ctx.stroke();
    ctx.fillStyle = '#FF7EB9'; ctx.beginPath(); ctx.moveTo(f0 + ferr, -w / 2); ctx.lineTo(f0 + ferr + eras - w * 0.3, -w / 2); ctx.quadraticCurveTo(f0 + ferr + eras, -w / 2, f0 + ferr + eras, 0);
    ctx.quadraticCurveTo(f0 + ferr + eras, w / 2, f0 + ferr + eras - w * 0.3, w / 2); ctx.lineTo(f0 + ferr, w / 2); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  function drawRef(ctx, pr, s) {
    ctx.save(); ctx.strokeStyle = 'rgba(110,193,255,.55)'; ctx.fillStyle = 'rgba(110,193,255,.75)'; ctx.lineWidth = Math.max(1, s * 0.35);
    for (let j = 1; j < J; j++) { const p = PARENT[j]; ctx.beginPath(); ctx.moveTo(pr[p * 3], pr[p * 3 + 1]); ctx.lineTo(pr[j * 3], pr[j * 3 + 1]); ctx.stroke(); }
    for (let j = 0; j < J; j++) { ctx.beginPath(); ctx.arc(pr[j * 3], pr[j * 3 + 1], Math.max(1.5, s * 0.6), 0, 7); ctx.fill(); }
    ctx.restore();
  }
  function mixHex(a, b, t) {
    const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
    const ch = k => Math.round(((pa >> k) & 255) * (1 - t) + ((pb >> k) & 255) * t);
    return '#' + ((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1);
  }

  /* Put a held marker's tip on T (figure space): IK on the wrist, refined so the tip lands. */
  function writeAt(pose, side, T, w = 1, L = 16, pole) {
    if (w <= 0) return pose;
    const base = copyPose(pose); let goal = T;
    for (let k = 0; k < 3; k++) {
      copyPose(base, pose);
      const mk = marker(pose, side, L), wr = get(pose, I[side[0] + 'Wrist']);
      reach(pose, side, sub(goal, sub(mk.tip, wr)), {weight: w, pole});
      const err = sub(T, marker(pose, side, L).tip);
      if (len(err) < 0.3) break;
      goal = add(goal, mul(err, w));
    }
    return pose;
  }
  /* Bring a hand to the chin (the "thinking" pose) on top of any move. */
  function chin(pose, side, w = 1, R = DEFAULT_STYLE.head) {
    if (w <= 0) return pose;
    const hd = get(pose, I.head), ht = get(pose, I.headTop), up = norm(sub(ht, hd));
    let hf = [pose.hf[0], pose.hf[1], pose.hf[2]]; hf = norm(sub(hf, mul(up, dot(hf, up))));
    const c3 = add(add(lerp3(hd, ht, 0.52), mul(hf, 1.6)), mul(up, 0.5)), sgn = side[0] === 'l' ? 1 : -1, lf = norm(cross(up, hf));
    // the chin: on the head's outline, low and forward; the hand rests just outside it
    const dir = norm(add(add(mul(hf, 0.5), mul(up, -0.86)), mul(lf, sgn * 0.12)));
    const goal = add(c3, mul(dir, R + 3.2)), base = copyPose(pose); let tgt = goal;
    for (let k = 0; k < 3; k++) {
      copyPose(base, pose); reach(pose, side, tgt, {weight: w, pole: [sgn * 0.3, -1, 0.2]});
      const hc = lerp3(get(pose, I[side[0] + 'Wrist']), get(pose, I[side[0] + 'Finger']), 0.42), err = sub(goal, hc);
      if (len(err) < 0.4) break; tgt = add(tgt, mul(err, 0.9 * w));
    }
    return pose;
  }

  // ------------------------------------------------------------------ pen writing (single-line fonts)
  /* Lay out text in a single-line pen font. o: {x, y (left of the baseline, px), size (cap height,
     px), track (extra spacing, x cap height), speed (px/s), lift (min s between strokes), t0 (s)}.
     Returns {strokes: [{pts, len, t0, t1}], dur, box}: the exact paths a marker tip follows. */
  function penText(font, text, o = {}) {
    if (!font.capH) {
      const H = font.glyphs.H || font.glyphs.E; let lo = 0;
      if (H) for (const st of H[1]) for (let k = 1; k < st.length; k += 2) lo = Math.min(lo, st[k]);
      font.capH = -lo || font.em * 0.7;
    }
    const k = (o.size || 60) / font.capH, speed = o.speed || 520, out = [];
    let cx = o.x || 0; const by = o.y || 0; let t = o.t0 || 0, last = null;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const ch of text) {
      const g = font.glyphs[ch] || font.glyphs['?'];
      if (ch === ' ' || !g) { cx += (o.size || 60) * 0.45; continue; }
      for (const st of g[1]) {
        const pts = [];
        for (let i = 0; i < st.length; i += 2) {
          const px = cx + st[i] * k, py = by + st[i + 1] * k; pts.push([px, py]);
          x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
        }
        let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        if (last) { const gap = Math.hypot(pts[0][0] - last[0], pts[0][1] - last[1]); t += Math.max(o.lift || 0.07, gap / (speed * 1.8)); }
        out.push({pts, len: L, t0: t, t1: t + Math.max(0.05, L / speed)});
        t = out[out.length - 1].t1; last = pts[pts.length - 1];
      }
      cx += g[0] * k + (o.track || 0) * (o.size || 60);
    }
    return {strokes: out, t0: o.t0 || 0, dur: t - (o.t0 || 0), end: t, box: {x0, y0, x1, y1}};
  }
  const easeIO = u => u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2;
  /* Where the pen is at time t: {x, y, down}. Between strokes it travels lifted. */
  function penAt(lay, t) {
    const S = lay.strokes; if (!S.length) return {x: 0, y: 0, down: false};
    if (t <= S[0].t0) return {x: S[0].pts[0][0], y: S[0].pts[0][1], down: false, before: true};
    for (let i = 0; i < S.length; i++) {
      const s = S[i];
      if (t < s.t0) { // lifted, travelling from the previous stroke to this one
        const a = S[i - 1].pts[S[i - 1].pts.length - 1], b = s.pts[0], u = easeIO((t - S[i - 1].t1) / (s.t0 - S[i - 1].t1));
        return {x: a[0] + (b[0] - a[0]) * u, y: a[1] + (b[1] - a[1]) * u, down: false};
      }
      if (t <= s.t1) { const q = along(s, (t - s.t0) / (s.t1 - s.t0)); return {x: q[0], y: q[1], down: true}; }
    }
    const e = S[S.length - 1].pts[S[S.length - 1].pts.length - 1];
    return {x: e[0], y: e[1], down: false, after: true};
  }
  function along(s, u) {
    let need = Math.max(0, Math.min(1, u)) * s.len;
    for (let i = 1; i < s.pts.length; i++) {
      const a = s.pts[i - 1], b = s.pts[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (need <= d) { const w = d ? need / d : 0; return [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w]; }
      need -= d;
    }
    return s.pts[s.pts.length - 1];
  }
  /* Draw the ink laid down by time t, as a marker line with a little wobble. */
  function penInk(ctx, lay, t, o = {}) {
    ctx.save(); ctx.fillStyle = o.color || '#FF7847';
    const w = o.width || 7, seed = o.seed || 3;
    lay.strokes.forEach((s, i) => {
      if (t <= s.t0) return;
      const u = Math.min(1, (t - s.t0) / (s.t1 - s.t0)); let pts = s.pts;
      if (u < 1) { const cut = [], need = u * s.len; let acc = 0; cut.push(pts[0]);
        for (let k = 1; k < pts.length; k++) { const d = Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
          if (acc + d >= need) { const ww = d ? (need - acc) / d : 0; cut.push([pts[k - 1][0] + (pts[k][0] - pts[k - 1][0]) * ww, pts[k - 1][1] + (pts[k][1] - pts[k - 1][1]) * ww]); break; }
          acc += d; cut.push(pts[k]); }
        pts = cut; }
      if (pts.length < 2) return;
      ribbon(ctx, densify(pts, w * 0.8), w, seed + i, {swell: 0.12, wobble: 0.5});
    });
    ctx.restore();
  }
  function densify(pts, step) {
    const out = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(d / step));
      for (let k = 1; k <= n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
    }
    return out;
  }

  // ------------------------------------------------------------------ solids and contact
  /* solid = {C: [x, y, z], h: [hx, hy, hz]} an axis-aligned box in figure space (cm). */
  function solidCorners(sd) {
    const out = [];
    for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) out.push([sd.C[0] + i * sd.h[0], sd.C[1] + j * sd.h[1], sd.C[2] + k * sd.h[2]]);
    return out;
  }
  function solidHull(sd, proj) {
    const pts = solidCorners(sd).map(proj).map(q => [q[0], q[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], hi = [];
    for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (hi.length >= 2 && cr(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop(); hi.push(p); }
    return lo.slice(0, -1).concat(hi.slice(0, -1));
  }
  function inHull(h, x, y) {
    if (!h || h.length < 3) return false;
    for (let i = 0; i < h.length; i++) { const a = h[i], b = h[(i + 1) % h.length]; if ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]) < 0) return false; }
    return true;
  }
  /* Body volumes as capsules {a, b, r, part} (cm). The head is the drawn head (radius R). */
  function capsules(pose, o = {}) {
    const g = n => get(pose, I[n]), R = o.head || DEFAULT_STYLE.head;
    const hd = g('head'), ht = g('headTop'), up = norm(sub(ht, hd));
    let hf = [pose.hf[0], pose.hf[1], pose.hf[2]]; hf = norm(sub(hf, mul(up, dot(hf, up))));
    const c3 = add(add(lerp3(hd, ht, 0.52), mul(hf, 1.6)), mul(up, 0.5));
    const pel = lerp3(g('lHip'), g('rHip'), 0.5), C = [];
    C.push({a: pel, b: g('chest'), r: 4.5, part: 'torso'}, {a: g('chest'), b: g('neck'), r: 4.5, part: 'torso'}, {a: c3, b: c3, r: R, part: 'head'});
    for (const sd of 'lr') {
      const hand = lerp3(g(sd + 'Wrist'), g(sd + 'Finger'), 0.42);
      C.push({a: g(sd + 'Hip'), b: g(sd + 'Knee'), r: 3.2, part: 'leg'}, {a: g(sd + 'Knee'), b: g(sd + 'Ankle'), r: 3.2, part: 'leg'},
        {a: g(sd + 'Ankle'), b: g(sd + 'ToeTip'), r: 3.2, part: 'foot'},
        {a: g(sd + 'Shoulder'), b: g(sd + 'Elbow'), r: 2.6, part: 'arm', side: sd}, {a: g(sd + 'Elbow'), b: g(sd + 'Wrist'), r: 2.6, part: 'forearm', side: sd},
        {a: hand, b: hand, r: 3, part: 'hand', side: sd});
    }
    return C;
  }
  function capPoints(c, step = 3) {
    const L = len(sub(c.b, c.a)), n = Math.max(1, Math.ceil(L / step)), out = [];
    for (let i = 0; i <= n; i++) out.push(lerp3(c.a, c.b, i / n));
    return out;
  }
  /* Push a box forward (+z, the way the figure faces) until no body part (except the parts
     named in o.contact) is inside it, and, when o.view is given, until the legs, torso and head
     no longer overlap it on screen either. Returns the new centre. */
  function clearBox(pose, box, o = {}) {
    const contact = o.contact || ['hand', 'forearm'], margin = o.margin == null ? 1.5 : o.margin;
    const C = box.C.slice(), h = box.h, caps = capsules(pose, o).filter(c => !contact.includes(c.part));
    let need = 0;
    for (const c of caps) for (const p of capPoints(c)) {
      const r = c.r + margin;
      if (Math.abs(p[0] - C[0]) < h[0] + r && Math.abs(p[1] - C[1]) < h[1] + r) need = Math.max(need, p[2] + r - (C[2] - h[2]));
    }
    C[2] += Math.max(0, need);
    if (o.view) {
      const screenParts = o.screenParts || ['leg', 'foot', 'torso', 'head'];
      const sc = caps.filter(c => screenParts.includes(c.part)), P = q => P3(o.view, q);
      const overlaps = Cz => { const hull = solidHull({C: [C[0], C[1], Cz], h}, P);
        for (const c of sc) for (const p of capPoints(c, 4)) { const q = P(p), pad = (c.r + margin) * o.view.s;
          for (const [dx, dy] of [[0, 0], [pad, 0], [-pad, 0], [0, pad], [0, -pad]]) if (inHull(hull, q[0] + dx, q[1] + dy)) return true; }
        return false; };
      let extra = 0; const maxExtra = o.maxPush == null ? 30 : o.maxPush;
      while (extra < maxExtra && overlaps(C[2] + extra)) extra += 1;
      C[2] += extra;
    }
    return C;
  }
  /* Put a hand flat on a side face of a box (the face at x = C.x +- hx for the figure's left /
     right hand), at the point nearest where the recording had it. */
  function grip(pose, side, box, w = 1, o = {}) {
    if (w <= 0) return pose;
    const sgn = side[0] === 'l' ? 1 : -1, C = box.C, h = box.h, inset = o.inset == null ? 3.5 : o.inset;
    const wr = get(pose, I[side[0] + 'Wrist']);
    const palm = o.palm == null ? 2.8 : o.palm, cl = (v, c, e) => Math.max(c - e + inset, Math.min(c + e - inset, v));
    const goal = o.face === 'back'
      ? [cl(wr[0], C[0], h[0]), cl(wr[1], C[1], h[1]), C[2] - h[2] - palm]   // palms flat on the face towards the body
      : [C[0] + sgn * (h[0] + palm), cl(wr[1], C[1], h[1]), cl(wr[2], C[2], h[2])];
    const pole = o.pole || (o.face === 'back' ? [sgn * 0.6, -0.8, -0.1] : [sgn * 0.85, -0.5, -0.25]), base = copyPose(pose);
    let tgt = goal;
    for (let k = 0; k < 3; k++) { // the drawn hand sits a little past the wrist: correct for it
      copyPose(base, pose); reach(pose, side, tgt, {weight: w, pole});
      const hc = lerp3(get(pose, I[side[0] + 'Wrist']), get(pose, I[side[0] + 'Finger']), 0.42), err = sub(goal, hc);
      if (len(err) < 0.4) break; tgt = add(tgt, mul(err, 0.9));
    }
    return pose;
  }
  /* The sole of a foot (figure space): heel under the ankle along the shin, the ball and the tip
     just under the toe joints, so a planted foot's drawn line rests on the floor. */
  function soleOf(pose, sd, width = 3.3) {
    const A = get(pose, I[sd + 'Ankle']), T = get(pose, I[sd + 'Toe']), E = get(pose, I[sd + 'ToeTip']);
    const fd = norm(sub(E, A)); let n = sub([0, -1, 0], mul(fd, -fd[1])); n = len(n) > 1e-3 ? norm(n) : norm(mul(fd, -1));
    const hw = width / 2, CP = 0.9773, SP = 0.2120;
    return {heel: add(add(A, mul(n, (7.2 + 3 * SP - hw) / CP)), mul(fd, -3)), ball: add(T, mul(n, (3.0 - hw) / CP)),
      tip: add(add(E, mul(n, (3.0 - hw - 0.5 * SP) / CP)), mul(fd, 0.5))};
  }
  /* Bend a leg so its ankle lands on target A (hip fixed, knee keeps its side). */
  function legTo(pose, sd, A) {
    const jH = I[sd + 'Hip'], jK = I[sd + 'Knee'], jA = I[sd + 'Ankle'], Hp = get(pose, jH), K0 = get(pose, jK), L1 = BONE[jK], L2 = BONE[jA];
    let d = sub(A, Hp), D = len(d); const u = norm(d); D = Math.min(D, (L1 + L2) * 0.999);
    let pv = sub(K0, Hp); pv = sub(pv, mul(u, dot(pv, u))); pv = len(pv) > 1e-3 ? norm(pv) : [0, 0, 1];
    const a = (L1 * L1 - L2 * L2 + D * D) / (2 * D), hh = Math.sqrt(Math.max(0, L1 * L1 - a * a));
    set(pose, jK, add(add(Hp, mul(u, a)), mul(pv, hh)));
    const A2 = add(Hp, mul(u, D)), dA = sub(A2, get(pose, jA));
    for (const j of [jA, I[sd + 'Toe'], I[sd + 'ToeTip']]) set(pose, j, add(get(pose, j), dA));
    return pose;
  }
  /* Planted feet stay put. f(t, out) is the pose function the pose came from. A foot whose sole
     is on the floor and barely moving is pinned where it landed (looking back in time), and the
     leg bends to reach it, so blends, turns and speed changes never make feet skate. */
  const _fl = [newPose(), newPose()];
  function footLock(f, t, pose, o = {}) {
    const dt = o.dt || 1 / 24, steps = o.back || 30, tol = o.tol == null ? 2.5 : o.tol, vmax = o.vmax || 24, floor = o.floor || 0;
    const sole = (p, sd) => { const so = soleOf(p, sd); return [(so.heel[0] + so.ball[0]) / 2, Math.min(so.heel[1], so.ball[1]), (so.heel[2] + so.ball[2]) / 2]; };
    const planted = (a, b) => a[1] - floor < tol && Math.hypot(a[0] - b[0], a[2] - b[2]) / dt < vmax;
    for (const sd of 'lr') {
      let cur = sole(pose, sd), prev = sole(f(t - dt, _fl[0]), sd);
      if (!planted(cur, prev)) continue;
      let ref = prev;
      for (let k = 1; k < steps; k++) {
        const a = sole(f(t - k * dt, _fl[0]), sd), b = sole(f(t - (k + 1) * dt, _fl[1]), sd);
        if (!planted(a, b)) break; ref = a;
      }
      const dx = ref[0] - cur[0], dz = ref[2] - cur[2], m = Math.hypot(dx, dz);
      if (m < 0.15 || m > (o.max || 30)) continue;
      legTo(pose, sd, add(get(pose, I[sd + 'Ankle']), [dx, 0, dz]));
    }
    return pose;
  }
  /* Keep the feet on the floor: lift any foot that dips below it and bend the knee to suit. */
  function groundFeet(pose, floor = 0) {
    for (const sd of 'lr') {
      const so = soleOf(pose, sd), lift = floor + 1.65 - Math.min(so.heel[1], so.ball[1], so.tip[1]);
      if (lift > 0.05) legTo(pose, sd, add(get(pose, I[sd + 'Ankle']), [0, lift, 0]));
    }
    return pose;
  }

  // ------------------------------------------------------------------ pencil intro
  /* Timing of the intro: a pencil flies in, draws the figure, flies off, the figure comes alive.
     Returns what to draw at time t: {reveal, alive (s since it came alive), pencil: phase}. */
  function intro(t, o = {}) {
    const tIn = o.tIn || 0.45, tDraw = o.tDraw || 2.0, tOut = o.tOut || 0.45;
    const reveal = Math.max(0, Math.min(1, (t - tIn) / tDraw));
    const phase = t < tIn ? 'in' : t < tIn + tDraw ? 'draw' : t < tIn + tDraw + tOut ? 'out' : 'gone';
    return {reveal, phase, k: phase === 'in' ? t / tIn : phase === 'out' ? (t - tIn - tDraw) / tOut : 0,
      alive: t - (tIn + tDraw + tOut * 0.5), end: tIn + tDraw + tOut};
  }
  /* Draw the intro pencil for this frame. pen = draw(...).pen; from/to = off-screen points. */
  function introPencil(ctx, I0, pen, o = {}) {
    if (I0.phase === 'gone' || !pen) return;
    const off = o.offscreen || [pen[0] + 600, pen[1] - 700], ease = u => 1 - Math.pow(1 - u, 3), easeIn = u => u * u * u;
    let x = pen[0], y = pen[1];
    if (I0.phase === 'in') { const e = ease(I0.k); x = off[0] + (pen[0] - off[0]) * e; y = off[1] + (pen[1] - off[1]) * e; }
    if (I0.phase === 'out') { const e = easeIn(I0.k); x = pen[0] + (off[0] - pen[0]) * e; y = pen[1] + (off[1] - pen[1]) * e; }
    const lift = (o.penUp || 0) * 12 * (o.s || 1);
    const wob = Math.sin((o.time || 0) * 11) * 0.05 + (I0.phase === 'in' ? -0.25 * (1 - I0.k) : I0.phase === 'out' ? 0.35 * I0.k : 0);
    pencil(ctx, x + lift * 0.3, y - lift, -1.08 + wob, (o.len || 120) * (o.s || 1), {s: (o.s || 1) * 1.9, ink: o.ink, bg: o.bg});
  }

  G.Stickman = {NAMES, I, J, MASK, load, sample, place, xform, mix, track, reach, writeAt, chin, lookAt, marker, project,
    unproject, P3, draw, newPose, copyPose, get, set, rootOf, spline, ribbon, penText, penAt, penInk,
    face, faceMix, faceAt, blinkAt, dynamics, pencil, intro, introPencil, cut, polyLen, EXPR, HAIR,
    capsules, clearBox, grip, groundFeet, solidHull, inHull, soleOf, legTo, footLock, moves: () => MOVES, info: n => MOVES[n],
    get fps() { return FPS; }, get bone() { return BONE; }};
})(typeof window !== 'undefined' ? window : globalThis);
