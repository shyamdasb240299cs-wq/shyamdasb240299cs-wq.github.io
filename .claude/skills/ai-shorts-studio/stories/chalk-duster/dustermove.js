/* Duster movement test (~11 s): it lies brush-down in the tray, the chalk flies back from the board and knocks
   it, it tips up onto its end, turns to camera, its chalk limbs draw themselves on, it stands up, hops onto the
   chalk ground line, shuffles along it, presses its brush to the board and wipes a scribble away, then turns
   to camera, smug. Shows the 3D <-> board interactions before the full story is animated. */
(function (G) {
  'use strict';
  const CD = G.CD, K = G.Stickman, T = G.THREE;
  let W3 = null, DK = null;
  const clamp01 = v => Math.max(0, Math.min(1, v)), lerp = (a, b, u) => a + (b - a) * u, ease = u => u * u * (3 - 2 * u);
  const easeOut = u => 1 - Math.pow(1 - u, 3), easeIn = u => u * u * u, seg = (t, a, b) => clamp01((t - a) / (b - a));
  const mixA = (a, b, u) => a.map((v, i) => lerp(v, b[i], u));
  /* piecewise keys [[t, value, easeFn?], ...]: numbers or arrays */
  function keys(t, ks) {
    if (t <= ks[0][0]) return ks[0][1];
    for (let i = 1; i < ks.length; i++) if (t <= ks[i][0]) { const [t0, a] = ks[i - 1], [t1, b, e] = ks[i]; const u = (e || ease)((t - t0) / (t1 - t0)); return Array.isArray(a) ? mixA(a, b, u) : lerp(a, b, u); }
    return ks[ks.length - 1][1];
  }
  const GY = 12, TOP = GY + 0.39, ANK = TOP + 0.31, TRAY_ANK = CD.TRAY.floor + 0.31, LINE_CY = ANK + 13.85;
  const LIE = {x: 1, y: 0.86, z: 5.3};
  const DQ = CD.DQ, Rz = a => new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), a * Math.PI / 180), Ry = a => new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), a * Math.PI / 180);
  const D = CD.DUSTER;
  // the pivot for tipping up: the end of the bristles at the duster's -y end (it stays on the tray floor)
  const PIV = [LIE.x - D.H / 2, LIE.y + D.zTip, LIE.z];
  const UP_X = PIV[0] + (-(LIE.y - PIV[1])), UP_Y = PIV[1] + (LIE.x - PIV[0]); // centre after a +90 deg turn about the pivot
  const X0 = UP_X, WALK = [-6, 3.6], SCRUB = [7.4, 9.0];
  // the scribble the duster wipes
  const SCRIB = (() => { const pts = []; for (let i = 0; i <= 36; i++) pts.push([1.4 + i * 0.19, 17.2 + 4.6 + Math.sin(i * 1.15) * 4.4 + Math.sin(i * 2.9) * 0.6]); return [{pts, w: 0.62, raw: true}]; })();

  /* crab-walk: nHalf half-steps from x0 to x1 over [t0, t1]; feet start at x +-w; returns {cx, bob, fL, fR, liftL, liftR} */
  function shuffle(t, t0, t1, x0, x1, nHalf, w = 1.9) {
    const L = (x1 - x0) / (nHalf / 2), dir = Math.sign(x1 - x0) || 1, sd = (t1 - t0) / nHalf, u = clamp01((t - t0) / (t1 - t0)) * nHalf;
    const k = Math.min(nHalf, Math.floor(u)), f = u - k, lead = dir > 0 ? 'L' : 'R'; // the duster's left foot is at +x when facing camera
    const leadAt = n => x0 + dir * w + L * Math.ceil(n / 2), trailAt = n => x0 - dir * w + L * Math.floor(n / 2);
    let fl = leadAt(k), ft = trailAt(k), liftLead = 0, liftTrail = 0;
    if (k < nHalf) { const e = ease(f); if (k % 2 === 0) { fl = lerp(leadAt(k), leadAt(k + 1), e); liftLead = Math.sin(Math.PI * f); } else { ft = lerp(trailAt(k), trailAt(k + 1), e); liftTrail = Math.sin(Math.PI * f); } }
    const cx = (fl + ft) / 2, bob = k < nHalf ? Math.sin(Math.PI * f) : 0;
    const fL = lead === 'L' ? fl : ft, fR = lead === 'L' ? ft : fl, liftL = lead === 'L' ? liftLead : liftTrail, liftR = lead === 'L' ? liftTrail : liftLead;
    return {cx, bob, fL, fR, liftL, liftR, stepIdx: k};
  }

  function dusterAt(t) {
    const p = {x: LIE.x, y: LIE.y, z: LIE.z, q: null, grow: 0, face: {lid: [1, 1], mouth: {shape: 'o', open: 0.1}}};
    let q = DQ.lying.clone();
    // impact jolt
    const jolt = Math.exp(-Math.max(0, t - 1.3) * 9) * (t >= 1.3 ? 1 : 0);
    p.x -= 0.7 * seg(t, 1.3, 1.42) - 0.2 * seg(t, 1.42, 1.6);
    if (t < 1.6) { p.sx = 1 + 0.05 * jolt; p.sy = 1 - 0.06 * jolt; }
    // stage 1: tip up onto its end about the pivot
    const a1 = 90 * easeOut(seg(t, 1.6, 2.25)) - 6 * Math.sin(Math.PI * seg(t, 2.25, 2.45)) * (t < 2.45 ? 1 : 0);
    if (t >= 1.6) {
      const r = Rz(a1), off = new T.Vector3(LIE.x - 0.5 - PIV[0], LIE.y - PIV[1], 0).applyQuaternion(r);
      p.x = PIV[0] + off.x; p.y = PIV[1] + off.y; q = r.multiply(DQ.lying.clone());
    }
    // stage 2: turn to camera
    const yaw = 90 * ease(seg(t, 2.3, 2.85));
    if (t >= 2.3) q = Ry(yaw).multiply(Rz(90)).multiply(DQ.lying.clone());
    const XS = PIV[0] + (-(LIE.y - PIV[1])), YS = PIV[1] + (LIE.x - 0.5 - PIV[0]); // upright centre (sitting on its end)
    if (t >= 2.25) { p.x = XS; p.y = YS; }
    p.q = [q.x, q.y, q.z, q.w];
    // limbs draw on, then it stands
    p.grow = ease(seg(t, 2.6, 3.3));
    const rise = ease(seg(t, 3.35, 3.85)), crouch = Math.sin(Math.PI * seg(t, 4.15, 4.5)) * (t < 4.5 ? 1 : 0);
    const standY = YS + 6.1;
    if (t >= 2.25 && t < 4.45) { p.y = lerp(YS, standY, rise) - 1.8 * crouch; p.sy = 1 - 0.07 * crouch + 0.03 * Math.sin(Math.PI * seg(t, 3.6, 3.9)); }
    // arms and legs (body space hands, world feet)
    const sitFeet = [[XS + 3.4, TRAY_ANK, 8.9], [XS - 3.4, TRAY_ANK, 8.9]], standFeet = [[XS + 1.9, TRAY_ANK, 6.6], [XS - 1.9, TRAY_ANK, 6.6]];
    let fl = mixA(sitFeet[0], standFeet[0], rise), fr = mixA(sitFeet[1], standFeet[1], rise);
    let hl = keys(t, [[2.6, [4.6, -2.5, 3.2]], [3.3, [6.0, -1.5, 2.6]], [3.6, [5.2, -5.6, 1.6]], [4.15, [5.3, -5.6, 1.5]], [4.4, [4.6, -6.6, 0.8]], [4.6, [5.0, 6.8, 1.0]]]);
    let hr = [-hl[0], hl[1], hl[2]];
    // face while upright
    if (t >= 2.4) p.face = {lid: [0, 0], pupil: 0.82, brow: [1, 1], gaze: [0, 0], mouth: {shape: 'o', open: 0.6}};
    if (t >= 2.95) p.face = {lid: [0.05, 0.05], gaze: [0.3, -0.8], brow: [0.6, 0.6], mouth: {shape: 'o', open: 0.25}};
    if (t >= 3.45) p.face = {lid: [0.1, 0.1], gaze: keys(t, [[3.45, [-0.6, 0.1]], [3.8, [0.7, 0.2]], [4.05, [0.2, 0.9]]]), brow: [0.4, 0.4], mouth: {shape: 'open', open: 0.5, smile: 0.8}};
    if (t >= 3.72 && t < 3.86) p.face.lid = [1, 1];
    // hop onto the line
    if (t >= 4.45) {
      const u = seg(t, 4.45, 5.0), x = lerp(XS, WALK[0], ease(u)), y0 = standY - 1.0, y1 = LINE_CY;
      p.x = x; p.y = lerp(y0, y1, u) + 6.5 * Math.sin(Math.PI * u); p.z = lerp(LIE.z, 3.6, ease(u));
      p.sy = 1 + 0.08 * Math.sin(Math.PI * seg(t, 4.45, 4.7)) - 0.1 * Math.sin(Math.PI * seg(t, 5.0, 5.25)); p.sx = 2 - p.sy;
      if (t > 5.0) p.y = LINE_CY - 1.4 * Math.sin(Math.PI * seg(t, 5.0, 5.25));
      const tuck = Math.sin(Math.PI * u);
      fl = [p.x + 1.8, p.y - 13.6 + 3.2 * tuck, p.z + 1.6]; fr = [p.x - 1.8, p.y - 13.6 + 3.2 * tuck, p.z + 1.6];
      if (t >= 5.0) { fl = [WALK[0] + 1.9, ANK, 4.8]; fr = [WALK[0] - 1.9, ANK, 4.8]; }
      hl = keys(t, [[4.45, [5.0, 6.8, 1.0]], [4.8, [6.0, 3.0, 1.4]], [5.05, [5.6, -3.5, 2.4]], [5.3, [5.3, -5.6, 1.5]]]); hr = [-hl[0], hl[1], hl[2]];
      p.face = {lid: [0, 0], brow: [0.8, 0.8], mouth: {shape: 'open', open: 0.9, smile: 0.9}};
      if (t > 5.05) p.face = {lid: [0.12, 0.12], brow: [0.3, 0.3], gaze: [0.6, 0], mouth: {shape: 'smile', smile: 0.7}};
    }
    // shuffle along the line
    if (t >= 5.3) {
      const w = shuffle(t, 5.3, 7.1, WALK[0], WALK[1], 6);
      p.x = w.cx; p.y = LINE_CY - 0.35 + 0.55 * w.bob; p.z = 3.6; p.yaw = t < 7.1 ? 8 : lerp(8, 0, seg(t, 7.1, 7.3)); p.roll = (w.stepIdx % 2 ? 1 : -1) * 2.5 * w.bob * (t < 7.1 ? 1 : 0);
      fl = [w.fL, ANK + 1.1 * w.liftL, 4.8]; fr = [w.fR, ANK + 1.1 * w.liftR, 4.8];
      const sw = Math.sin(Math.PI * clamp01((t - 5.3) / 0.3)) * (t < 7.1 ? 1 : 0); hl = [5.3, -5.4 + 0.6 * sw, 1.5 + 1.2 * sw]; hr = [-5.3, -5.4 + 0.6 * sw, 1.5 - 1.2 * sw];
      p.face = {lid: [0.12, 0.12], brow: [0.3, 0.3], gaze: [0.8, -0.2], mouth: {shape: 'smile', smile: 0.6}};
    }
    // press the brush to the board and scrub
    if (t >= 7.1) {
      const press = ease(seg(t, 7.1, 7.4)) * (1 - ease(seg(t, 9.0, 9.4))), sc = t >= SCRUB[0] && t < SCRUB[1] ? 1 : 0, ph = (t - SCRUB[0]) * 4.2 * 2 * Math.PI;
      const amp = sc * Math.min(1, (t - SCRUB[0]) / 0.15) * Math.min(1, (SCRUB[1] - t) / 0.15);
      p.x = WALK[1] + 1.8 * Math.sin(ph) * amp; p.y = LINE_CY - 0.35 - 2.2 * press + 0.4 * Math.abs(Math.cos(ph)) * amp; p.z = lerp(3.6, 2.92, press); p.roll = 5 * Math.sin(ph) * amp;
      fl = [WALK[1] + 3.0, ANK, 4.8]; fr = [WALK[1] - 3.0, ANK, 4.8];
      hl = mixA([5.3, -5.4, 1.5], [6.0, 4.8 + 0.8 * Math.sin(ph * 2) * amp, 2.0], press); hr = mixA([-5.3, -5.4, 1.5], [-6.0, 4.8 - 0.8 * Math.sin(ph * 2) * amp, 2.0], press);
      p.face = press > 0.3 ? {lid: [0.4, 0.4], tilt: [-14, -14], brow: [-0.4, -0.4], gaze: [-0.3, -0.5], mouth: {shape: 'grin', open: 0.3}} : p.face;
    }
    // smug turn to camera
    if (t >= 9.3) {
      const u = ease(seg(t, 9.3, 9.8)); p.yaw = 14 * u; p.z = lerp(3.6, 4.3, u); p.x = WALK[1]; p.roll = 0;
      const clap = t > 9.8 && t < 10.5 ? Math.abs(Math.sin((t - 9.8) * Math.PI * 4)) : 0;
      hl = keys(t, [[9.3, [5.3, -5.4, 1.5]], [9.8, [1.6, -3.2, 4.6]]]); hr = keys(t, [[9.3, [-5.3, -5.4, 1.5]], [9.8, [-1.6, -3.2, 4.6]]]);
      if (t > 9.8) { hl = [0.35 + 1.4 * clap, -3.2, 4.6]; hr = [-0.35 - 1.4 * clap, -3.2, 4.6]; }
      p.face = {lid: [0.34, 0.52], brow: [0.7, -0.2], tilt: [4, -10], gaze: [-0.2, 0.05], mouth: {shape: 'smirk', smile: 0.6}};
    }
    if (p.grow > 0) { p.armL = {hand: hl, pole: [0.6, -1, -0.25]}; p.armR = {hand: hr, pole: [-0.6, -1, -0.25]}; p.legL = {foot: fl}; p.legR = {foot: fr}; }
    return p;
  }
  function chalkAt(t) { // tip and direction (tip -> tail): it lifts off the board, tumbles across the frame and knocks the duster's end
    const start = [8.5, 27, 0.05], hit = [LIE.x + D.H / 2 + 0.5, 1.3, LIE.z], rest = [LIE.x + D.H / 2 + 6.8, -1.3, 4.7];
    const rot = a => [Math.cos(a), Math.sin(a), 0.18];
    if (t < 0.35) { const u = seg(t, 0, 0.35); return {tip: [start[0], start[1] + 0.8 * u, start[2] + 2 * u], dir: [0.5, 0.62, 0.6], spin: 0}; }
    if (t < 1.3) { const u = seg(t, 0.35, 1.3), e = easeIn(u); return {tip: [lerp(start[0] - 1, hit[0], e), lerp(start[1] + 0.8, hit[1], e) + 6 * Math.sin(Math.PI * u), lerp(2, hit[2], u)], dir: rot(0.9 * (1 - u) + u * Math.PI * 4), spin: u * 4}; }
    const u = seg(t, 1.3, 1.95), b = 2.2 * Math.sin(Math.PI * Math.min(1, u * 1.6)) + 0.6 * Math.sin(Math.PI * clamp01((u - 0.62) / 0.38));
    const a = u * 2.2 * (1 - u);
    return {tip: [lerp(hit[0], rest[0] - 4.5, easeOut(u)), lerp(hit[1], rest[1], easeOut(u)) + b, lerp(hit[2], rest[2], u)], dir: u < 1 ? [Math.cos(a) * (1 - u) + u, Math.sin(a) * (1 - u) + 0.02 * u, 0.18 * (1 - u)] : [1, 0.02, 0], spin: 4 + u * 3};
  }
  function shotAt(t) {
    return {x: keys(t, [[0, 3], [1.4, 3], [2.3, -5], [3.0, -8.5], [4.3, -8.5], [5.1, -6], [7.2, 2.2], [9.2, 3.2], [10, 3.6]]), y: keys(t, [[0, 9], [1.4, 6], [2.6, 7], [4.3, 10], [5.1, 18], [9.2, 19], [10, 24]]), h: keys(t, [[0, 42], [1.4, 38], [2.6, 36], [4.3, 40], [5.1, 44], [9.2, 40], [10, 28]])};
  }
  const EV = [];
  const cue = (t, type, p) => EV.push({t, type, p});
  cue(0.32, 'whoosh'); cue(1.3, 'clink'); cue(1.32, 'bonk', 1.1); cue(1.62, 'tick', 1.2); cue(1.78, 'tick', 1.4); cue(1.62, 'rise'); cue(2.24, 'thump');
  cue(2.4, 'boing', 1.3); cue(2.62, 'scribble', 0.35); cue(2.85, 'scribble', 0.3); cue(3.05, 'scribble', 0.3); cue(3.3, 'pop', 1.2); cue(3.4, 'whoosh');
  cue(4.45, 'boing', 0.9); cue(5.0, 'thump'); for (let i = 0; i < 6; i++) cue(5.3 + i * 0.3 + 0.27, 'step', 0.9); cue(7.38, 'erase', 1.65); cue(9.86, 'slap'); cue(10.11, 'slap'); cue(10.36, 'slap'); cue(9.5, 'ding');

  function ensure(ctx) {
    const SC = Math.abs(ctx.getTransform().a) || 1, RW = Math.round(1080 * SC), RH = Math.round(1920 * SC);
    if (W3 && W3.RW === RW) return;
    W3 = CD.makeWorld(RW, RH); DK = CD.buildDuster(W3.S); CD.P2.init(W3);
  }
  G.DusterMove = {
    duration: 11, events: EV,
    init(lib) { K.load(lib); return {duration: 11, events: EV}; },
    frame(ctx, t) {
      ensure(ctx); const P2 = CD.P2; P2.begin();
      P2.drawing(P2.ground(-40, 40, GY), {x: 0, y: 0}, 1, {key: 'ground'});
      P2.drawing(SCRIB, {x: 0, y: 0}, 1, {key: 'scrib'});
      if (t > 7.1) { const quads = []; for (let s = 7.1; s <= Math.min(t, 9.4); s += 1 / 60) { const q = dusterAt(s); if (q.z <= 3.05) quads.push(CD.brushQuad(q).map(v => [v[0], v[1]])); } if (quads.length) { P2.erase(quads, 0.95, 0.3); P2.smudge(quads, 0.6); } }
      P2.end(W3.boardCanvas.getContext('2d')); W3.boardTex.needsUpdate = true; W3.lights.bulb.intensity = 0;
      const p = dusterAt(t); CD.poseDuster(DK, p);
      const c = chalkAt(t); CD.placeChalk(W3.chalk, c.tip, c.dir, c.spin);
      W3.box.position.set(-28, -2.0, 4.8);
      W3.boxChalks.forEach((c2, k) => { c2.position.set(-3.2 + k * 1.28, 4.5 + (k % 3) * 0.5, -1.2 + (k % 2) * 1.8); c2.rotation.set(0.05 * (k % 2 ? 1 : -1), 0, (k - 2.5) * 0.04); });
      // sparkles while the limbs draw on
      const sp = W3.pool.puff; sp.forEach(s => { s.visible = false; });
      if (t > 2.55 && t < 3.6) for (let i = 0; i < 14; i++) { const s = sp[i], u = ((t - 2.55) * 1.4 + CD.hash(i, 5)) % 1, a = Math.sin(Math.PI * u) * (1 - seg(t, 3.3, 3.6));
        s.visible = a > 0.02; s.material.opacity = a * 0.8; s.scale.setScalar(0.5 + u * 0.9); s.position.set(p.x + (CD.hash(i, 6) - 0.5) * 12, p.y - 4 + CD.hash(i, 7) * 10 + u * 3, p.z + 2 + CD.hash(i, 8) * 2); }
      CD.setShot(W3.cam, shotAt(t)); W3.R.render(W3.S, W3.cam);
      ctx.drawImage(W3.R.domElement, 0, 0, 1080, 1920);
    },
  };
})(window);
