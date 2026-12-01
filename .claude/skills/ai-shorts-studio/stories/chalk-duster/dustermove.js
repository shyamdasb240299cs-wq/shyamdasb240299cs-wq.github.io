/* Duster movement test (~12 s), collision-safe:
   1. it lies brush-down in the tray; the chalk tumbles off the board and knocks its end
   2. it tips up onto its end, rolling on the fibres' bottom edge (never into the tray)
   3. chalk legs draw on and lift it clear of the tray, then it turns to camera
   4. its chalk face and arms draw on
   5. it hops onto the ground line, shuffles along it, presses its brush to the board and wipes a scribble away
   6. it turns to camera, smug. */
(function (G) {
  'use strict';
  const CD = G.CD, K = G.Stickman, T = G.THREE, A = CD.A, {clamp01, lerp, ease, easeOut, easeIn, seg, mixA, keys} = A;
  let W3 = null, DK = null;
  const D = CD.DUSTER, GY = 12, TOP = GY + 0.39, ANK = TOP + 0.31, TRAY_ANK = CD.TRAY.floor + 0.31, LINE_CY = ANK + 13.75;
  const LIE = {x: 6, y: CD.TRAY.floor - D.zTip, z: 5.3};
  const P = [LIE.x - D.H / 2, CD.TRAY.floor];                                 // the bottom edge it tips up on
  const U = [P[0] - (LIE.y - P[1]), P[1] + (LIE.x - P[0])];                  // its centre once upright on its end
  const STAND_Y = U[1] + 6.3, LAND_X = -2, WALK = [-2, 6.5], SCRUB = [8.2, 9.8];
  const Rz = a => new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), a * Math.PI / 180), Ry = a => new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), a * Math.PI / 180);
  const SCRIB = (() => { const pts = []; for (let i = 0; i <= 34; i++) pts.push([4.6 + i * 0.15, 22 + Math.sin(i * 1.15) * 4.3 + Math.sin(i * 2.9) * 0.6]); return [{pts, w: 0.6, raw: true}]; })();

  function dusterAt(t) {
    const p = {x: LIE.x, y: LIE.y, z: LIE.z, grow: 0, face: {reveal: 0}};
    let q = CD.DQ.lying.clone();
    // the knock: a little shove along the tray, then a shiver
    const jolt = t >= 1.3 ? Math.exp(-(t - 1.3) * 10) : 0;
    const shove = -0.6 * easeOut(seg(t, 1.3, 1.45));
    p.x += shove + 0.12 * Math.sin((t - 1.3) * 60) * jolt;
    // tip up about the bottom edge (overshoot a hair, settle)
    const a1 = 90 * ease(seg(t, 1.55, 2.25)) + 4 * Math.sin(Math.PI * seg(t, 2.25, 2.5));
    if (t >= 1.55) { const r = Rz(a1), off = new T.Vector3(LIE.x - P[0], LIE.y - P[1], 0).applyQuaternion(r); p.x = P[0] + shove + off.x; p.y = P[1] + off.y; q = r.multiply(CD.DQ.lying.clone()); }
    const UX = U[0] + shove;
    // legs draw on and lift it clear of the tray; then it turns to camera
    p.growLegs = ease(seg(t, 2.45, 2.95)); p.growArms = 0;
    const rise = ease(seg(t, 2.55, 3.05)), turn = ease(seg(t, 3.05, 3.5));
    if (t >= 2.5) { p.x = UX; p.y = lerp(U[1], STAND_Y, rise) + 0.6 * Math.sin(Math.PI * seg(t, 3.05, 3.5)); q = Ry(90 * turn).multiply(Rz(90)).multiply(CD.DQ.lying.clone()); }
    p.q = [q.x, q.y, q.z, q.w];
    // feet: under the hips in profile, then a stance facing the camera
    const profL = [UX + 1.2, TRAY_ANK, LIE.z + 1.5], profR = [UX + 1.2, TRAY_ANK, LIE.z - 1.5], stL = [UX + 1.8, TRAY_ANK, 6.5], stR = [UX - 1.8, TRAY_ANK, 6.5];
    let fl = mixA(profL, stL, turn), fr = mixA(profR, stR, turn);
    if (t >= 3.05 && t < 3.5) { fl[1] += 0.9 * Math.sin(Math.PI * seg(t, 3.05, 3.3)); fr[1] += 0.9 * Math.sin(Math.PI * seg(t, 3.25, 3.5)); }
    // face and arms draw on
    p.growArms = ease(seg(t, 3.55, 4.15)); const reveal = seg(t, 3.5, 4.2);
    let hl = [4.9, -5.2, 1.6], hr = [-4.9, -5.2, 1.6];
    if (t >= 3.5) p.face = {reveal, open: 1, gaze: [0, 0], mouth: {shape: 'o', open: 0.3}};
    if (t >= 4.2) {
      p.face = {gaze: keys(t, [[4.2, [0, -0.6]], [4.5, [0.5, -0.9]], [4.75, [-0.7, -0.9]], [4.95, [0.1, 0.4]]]), mouth: {shape: 'open', open: 0.45, curve: 0.8}, blink: A.blink(t, 4.32)};
      hl = keys(t, [[4.2, [4.9, -5.2, 1.6]], [4.5, [4.0, -1.5, 4.6]], [4.85, [4.9, -5.2, 1.6]]]); hr = keys(t, [[4.2, [-4.9, -5.2, 1.6]], [4.62, [-4.0, -1.2, 4.6]], [4.95, [-4.9, -5.2, 1.6]]]);
    }
    // crouch, hop onto the line, land
    const crouch = Math.sin(Math.PI * seg(t, 5.0, 5.3)) * (t < 5.3 ? 1 : 0);
    if (t >= 5.0 && t < 5.3) { p.y = STAND_Y - 1.8 * crouch; p.sy = 1 - 0.07 * crouch; p.sx = 1 + 0.04 * crouch; hl = [5.2, -6.4, 0.6]; hr = [-5.2, -6.4, 0.6]; p.face = {mouth: {shape: 'grin', open: 0.2, curve: 0.5}, browY: [-0.2, -0.2], brows: true, gaze: [0.2, 0.8]}; }
    if (t >= 5.3) {
      const u = seg(t, 5.3, 5.85);
      p.x = lerp(UX, LAND_X, ease(u)); p.y = lerp(STAND_Y - 0.6, LINE_CY, u) + 7 * Math.sin(Math.PI * u); p.z = lerp(LIE.z, 3.05, ease(u));
      p.sy = 1 + 0.08 * Math.sin(Math.PI * seg(t, 5.3, 5.55)) - 0.1 * Math.sin(Math.PI * seg(t, 5.85, 6.1)); p.sx = 2 - p.sy;
      if (t >= 5.85) p.y = LINE_CY - 1.3 * Math.sin(Math.PI * seg(t, 5.85, 6.1));
      const tuck = Math.sin(Math.PI * u); fl = [p.x + 1.7, p.y - 13.4 + 3.4 * tuck, p.z + 1.4]; fr = [p.x - 1.7, p.y - 13.4 + 3.4 * tuck, p.z + 1.4];
      if (t >= 5.85) { fl = [LAND_X + 1.8, ANK, 4.4]; fr = [LAND_X - 1.8, ANK, 4.4]; }
      hl = keys(t, [[5.3, [5.0, 6.8, 1.0]], [5.65, [5.6, 2.6, 1.6]], [5.95, [5.4, -3.2, 2.2]], [6.15, [4.9, -5.2, 1.6]]]); hr = [-hl[0], hl[1], hl[2]];
      p.face = {mouth: {shape: 'open', open: 0.9, curve: 0.9}, browY: [0.8, 0.8], brows: true};
      if (t > 5.9) p.face = {gaze: [0.6, 0], mouth: {shape: 'arc', curve: 0.7}};
    }
    // shuffle along the line
    if (t >= 6.1) {
      const w = A.shuffle(t, 6.1, 7.9, WALK[0], WALK[1], 6);
      p.x = w.cx; p.y = LINE_CY - 0.3 + 0.55 * w.bob; p.z = 3.2; p.yaw = 8 * (1 - seg(t, 7.9, 8.1)); p.roll = (w.k % 2 ? 1 : -1) * 2.5 * w.bob;
      fl = [w.fL, ANK + 1.1 * w.liftL, 4.4]; fr = [w.fR, ANK + 1.1 * w.liftR, 4.4];
      const sw = t < 7.9 ? Math.sin((t - 6.1) / 0.3 * Math.PI) : 0; hl = [4.9, -5.0 + 0.5 * Math.abs(sw), 1.6 + 1.2 * sw]; hr = [-4.9, -5.0 + 0.5 * Math.abs(sw), 1.6 - 1.2 * sw];
      p.face = {gaze: [0.8, -0.2], mouth: {shape: 'arc', curve: 0.6}, blink: A.blink(t, 7.0)};
    }
    // press the brush to the board and scrub
    if (t >= 7.9) {
      const press = ease(seg(t, 7.9, 8.2)) * (1 - ease(seg(t, 9.8, 10.2))), sc = t >= SCRUB[0] && t < SCRUB[1] ? 1 : 0, ph = (t - SCRUB[0]) * 4.2 * 2 * Math.PI;
      const amp = sc * Math.min(1, (t - SCRUB[0]) / 0.15) * Math.min(1, (SCRUB[1] - t) / 0.15);
      p.x = WALK[1] + 1.8 * Math.sin(ph) * amp; p.y = LINE_CY - 0.3 - 2.0 * press + 0.35 * Math.abs(Math.cos(ph)) * amp; p.z = lerp(3.2, 2.78, press); p.roll = 5 * Math.sin(ph) * amp; p.yaw = 0;
      fl = [WALK[1] + 3.0, ANK, 4.3]; fr = [WALK[1] - 3.0, ANK, 4.3];
      hl = mixA([4.9, -5.0, 1.6], [5.8, 4.6 + 0.8 * Math.sin(ph * 2) * amp, 2.0], press); hr = mixA([-4.9, -5.0, 1.6], [-5.8, 4.6 - 0.8 * Math.sin(ph * 2) * amp, 2.0], press);
      if (press > 0.3) p.face = {browY: [-0.3, -0.3], browTilt: [-18, -18], brows: true, gaze: [-0.3, -0.5], mouth: {shape: 'grin', open: 0.25, curve: 0.3}};
    }
    // smug, dusting its hands
    if (t >= 10.2) {
      const u = ease(seg(t, 10.2, 10.7)); p.yaw = 14 * u; p.z = lerp(3.2, 4.1, u); p.x = WALK[1]; p.roll = 0;
      const clap = t > 10.7 && t < 11.4 ? Math.abs(Math.sin((t - 10.7) * Math.PI * 4)) : 0;
      hl = keys(t, [[10.2, [4.9, -5.0, 1.6]], [10.7, [1.5, -3.0, 4.2]]]); hr = keys(t, [[10.2, [-4.9, -5.0, 1.6]], [10.7, [-1.5, -3.0, 4.2]]]);
      if (t > 10.7) { hl = [0.35 + 1.4 * clap, -3.0, 4.2]; hr = [-0.35 - 1.4 * clap, -3.0, 4.2]; }
      p.face = {closed: 0, browY: [0.8, -0.2], browTilt: [6, -10], brows: true, gaze: [-0.3, 0], mouth: {shape: 'smirk', curve: 0.6}, blink: A.blink(t, 11.55)};
    }
    p.armL = {hand: hl, pole: [0.6, -1, -0.25]}; p.armR = {hand: hr, pole: [-0.6, -1, -0.25]}; p.legL = {foot: fl}; p.legR = {foot: fr};
    return p;
  }
  function chalkAt(t) { // tip and direction (tip -> tail)
    const start = [12.5, 27, 0.05], hit = [LIE.x + D.H / 2 + 0.75, 0.6, LIE.z], rest = [hit[0] + 3.4, CD.TRAY.floor + 0.72, 5.0];
    const rot = a => [Math.cos(a), Math.sin(a), 0.15];
    let tip, dir;
    if (t < 0.4) { const u = seg(t, 0, 0.4); tip = [start[0], start[1] + 0.8 * u, start[2] + 2 * u]; dir = [0.45, 0.6, 0.66]; }
    else if (t < 1.3) { const u = seg(t, 0.4, 1.3), e = easeIn(u); tip = [lerp(start[0], hit[0], e), lerp(start[1] + 0.8, hit[1], e) + 5 * Math.sin(Math.PI * u), lerp(2, hit[2], u)]; dir = rot(0.95 * (1 - u) + u * Math.PI * 4); }
    else { const u = seg(t, 1.3, 1.95), b = 2.0 * Math.sin(Math.PI * Math.min(1, u * 1.6)) + 0.5 * Math.sin(Math.PI * clamp01((u - 0.62) / 0.38)), a = 0.5 * Math.sin(Math.PI * u) * (1 - u);
      tip = [lerp(hit[0], rest[0], easeOut(u)), lerp(hit[1], rest[1], easeOut(u)) + b, lerp(hit[2], rest[2], u)]; dir = [Math.cos(a), Math.sin(a), 0]; }
    return {tip: CD.resolveChalk(tip, dir), dir};
  }
  function shotAt(t) {
    return {x: keys(t, [[0, 6], [1.4, 6], [2.4, -1], [3.3, -3.5], [4.9, -3.5], [5.7, -2], [7.9, 6.2], [10.2, 6.5], [11, 6.8]]),
      y: keys(t, [[0, 12], [1.4, 8], [2.4, 8], [3.3, 9.5], [4.9, 9.5], [5.7, 17], [10.2, 19], [11, 24]]),
      h: keys(t, [[0, 46], [1.4, 38], [2.4, 36], [3.3, 28], [4.9, 30], [5.7, 44], [10.2, 38], [11, 26]])};
  }
  const EV = []; const cue = (t, type, p) => EV.push({t, type, p});
  cue(0.4, 'whoosh'); cue(1.3, 'clink'); cue(1.31, 'bonk', 1.1); cue(1.6, 'tick', 1.2); cue(1.78, 'tick', 1.4); cue(1.6, 'rise'); cue(2.3, 'thump');
  cue(2.47, 'scribble', 0.3); cue(2.72, 'scribble', 0.25); cue(3.05, 'swish'); cue(3.52, 'scribble', 0.4); cue(3.78, 'scribble', 0.35); cue(4.05, 'scribble', 0.25); cue(4.2, 'pop', 1.2);
  cue(5.3, 'boing', 0.9); cue(5.85, 'thump'); for (let i = 0; i < 6; i++) cue(6.1 + i * 0.3 + 0.27, 'step', 0.9); cue(8.18, 'erase', 1.65); cue(10.9, 'slap'); cue(11.15, 'slap'); cue(11.4, 'slap'); cue(10.45, 'ding');

  function ensure(ctx) {
    const SC = Math.abs(ctx.getTransform().a) || 1, RW = Math.round(1080 * SC), RH = Math.round(1920 * SC);
    if (W3 && W3.RW === RW) return;
    W3 = CD.makeWorld(RW, RH); DK = CD.buildDuster(W3.S); CD.P2.init(W3);
  }
  G.DusterMove = {
    duration: 12, events: EV,
    init(lib) { K.load(lib); return {duration: 12, events: EV}; },
    dusterAt, chalkAt,
    frame(ctx, t) {
      ensure(ctx); const P2 = CD.P2; P2.begin();
      P2.drawing(P2.ground(-40, 40, GY), {x: 0, y: 0}, 1, {key: 'ground'});
      P2.drawing(SCRIB, {x: 0, y: 0}, 1, {key: 'scrib'});
      if (t > 7.9) { const quads = []; for (let s = 7.9; s <= Math.min(t, 10.2); s += 1 / 60) { const q = dusterAt(s); CD.resolveDuster(q); const c = CD.brushContact(q); if (c) quads.push(c); } if (quads.length) { P2.erase(quads); P2.smudge(quads, 0.5); } }
      P2.end(W3.boardCanvas.getContext('2d')); W3.boardTex.needsUpdate = true; W3.lights.bulb.intensity = 0;
      const p = dusterAt(t); CD.poseDuster(DK, p);
      const c = chalkAt(t); CD.placeChalk(W3.chalk, c.tip, c.dir);
      W3.box.position.set(-28, -2.0, 4.8);
      W3.boxChalks.forEach((c2, k) => { c2.position.set(-3.2 + k * 1.28, 4.5 + (k % 3) * 0.5, -1.2 + (k % 2) * 1.8); c2.rotation.set(0.05 * (k % 2 ? 1 : -1), 0, (k - 2.5) * 0.04); });
      // chalk sparkles while its limbs and face draw on
      const sp = W3.pool.puff; sp.forEach(s => { s.visible = false; });
      const spark = (t0, t1, n, cx, cy, cz, sx, sy) => { if (t < t0 || t > t1) return; for (let i = 0; i < n; i++) { const s = sp[i + (t0 > 3 ? 20 : 0)], u = ((t - t0) * 1.5 + CD.hash(i, 5)) % 1, a = Math.sin(Math.PI * u) * Math.min(1, (t1 - t) / 0.3);
        s.visible = a > 0.02; s.material.opacity = a * 0.75; s.scale.setScalar(0.35 + u * 0.7); s.position.set(cx + (CD.hash(i, 6) - 0.5) * sx, cy + (CD.hash(i, 7) - 0.5) * sy + u * 2, cz + 1.5 + CD.hash(i, 8) * 2); } };
      spark(2.45, 3.1, 12, p.x, p.y - 8, 5.3, 6, 5); spark(3.5, 4.4, 16, p.x, p.y + 2, p.z + 2, 9, 12);
      CD.setShot(W3.cam, shotAt(t)); W3.R.render(W3.S, W3.cam);
      ctx.drawImage(W3.R.domElement, 0, 0, 1080, 1920);
    },
  };
})(window);
