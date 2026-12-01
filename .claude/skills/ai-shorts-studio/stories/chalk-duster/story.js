/* Chalk vs Duster: the full story (~50 s), one locked-off camera, looping (the last frame is the first).
   The chalk draws a ground line and a stickman. Flying home, it knocks the duster awake. The duster grows chalk legs,
   a face and arms, hops onto the line, lies on its side and scrubs the stickman's feet off. He shoves it away, reaches
   out of the board into the tray for the chalk, and redraws his legs in mid-air. As the duster comes back he draws a
   lady duster; it falls for her, leans in for a kiss, slips and wipes her off. Fooled, it backs up like a bulldozer.
   He draws a bulb (it lights), an oil can, tosses the chalk home and pours oil on the line. The charging duster slips,
   flips into the air and lands back in the tray. The proud stickman slips on his own oil, peels off the board as 3D
   chalk and falls out of frame; the drawings fade, the duster's chalk limbs fade - the opening frame again.
   window.ChalkDuster = {init, frame(ctx, t), duration, events}. Everything is a pure function of t. */
(function (G) {
  'use strict';
  const CD = G.CD, K = G.Stickman, T3 = G.THREE, A = CD.A, I = K.I;
  const {clamp01, lerp, ease, easeOut, easeIn, seg, mixA, keys, blink} = A;
  const D = CD.DUSTER, deg = Math.PI / 180;
  let W3 = null, DK = null, X3 = null;

  // ------------------------------------------------------------------ layout (board cm)
  const SHOT = {x: -6, y: 23.5, h: 92, tilt: 2.5};                                    // the one camera, all video long
  const GY = 4.5, TOP = GY + 0.39, ANK = TOP + 0.31, LINE_CY = ANK + 13.75, SK = 0.26, CUT = 6.2;
  const LINE_X0 = -21, LINE_X1 = 18.5;
  const TRAY = CD.TRAY.floor, LIE = {x: -6, y: TRAY - D.zTip, z: 5.3};
  const PIV = [LIE.x - D.H / 2, TRAY], UPC = [PIV[0] - (LIE.y - PIV[1]), PIV[1] + (LIE.x - PIV[0])], STAND_Y = UPC[1] + 6.3;
  const CHALK0 = {tip: [3, TRAY + 0.72, 5.0], dir: [1, 0, 0]}, GRIP = [7.5, TRAY + 0.72 + 0.62, 5.0];  // the stick's middle, on top
  const S0 = 5, S2 = 9.6;                                                             // the stickman's two spots
  const X1 = -11, SCRUB_X = 4, BACK_X = -4.2, X2 = -18.3, RUSH_X = -12.5, LADY_X = -3.5, APP_X = -9.5, BULL_X = -15;
  const PUD_X = 0, PUD_W = 8;
  const CAN = {x: 4.4, y: TOP + 15.5, s: 0.72}, BULB = {x: S2 + 1.2, y: 56, s: 0.82};
  const LIE_SIDE = {y: TOP + 0.36 + D.W / 2, z: 2.85};                               // on its side on the line, brush to the board
  const WIPE_LINE = TOP + 0.3;                                                         // brushes spare the ground line
  const FLAT_Y = TOP - 0.35 + D.W / 2;                                                // fallen flat on its side on the line

  // ------------------------------------------------------------------ timing (s)
  const T = {
    lift: 0.6, lineA: 1.3, lineB: 3.0, manA: 3.3, manB: 6.6,
    alive: 6.75, hit: 8.0, look: 7.6, joy: 8.6,
    tipA: 8.5, tipB: 9.2, legsA: 9.35, legsB: 9.85, turnA: 10.0, turnB: 10.45, faceA: 10.5, faceB: 11.2, yawnA: 11.35, yawnB: 12.45,
    notice: 12.6, waveA: 12.7, waveB: 13.6, annoyed: 13.2, hopA: 14.0, hopB: 14.6, marchA: 14.8, marchB: 16.4,
    lieA: 16.5, scrubA: 16.85, scrubB: 18.35, upA: 18.5, upB: 19.0, backB: 19.5,
    lookDown: 19.6, drop: 20.1, angry: 20.4, pushA: 20.85, shove: 21.15, pushB: 21.5, skidB: 22.1, dizzyA: 22.1, dizzyB: 24.4,
    reachA: 21.9, grab: 22.85, liftB: 23.4,
    jumpA: 23.5, takeoff: 23.72, drawLA: 23.84, drawLB: 24.08, drawRA: 24.12, drawRB: 24.36, land: 24.56,
    glare: 24.4, rushA: 24.9, ladyA: 25.0, seeLady: 25.55, rushB: 25.95, ladyB: 27.2, love: 27.35,
    hopRA: 26.95, hopRB: 27.75, ladyLive: 27.9, approachA: 29.0, approachB: 29.8, leanB: 30.4,
    slip: 30.55, landSlip: 31.1, slideB: 31.35, laughA: 31.4,
    getUpA: 32.0, getUpB: 32.7, realize: 33.35, angry2: 33.85, bullA: 34.3, bullB: 35.3, scrapeA: 35.4, scrapeB: 38.9,
    fearA: 33.9, bulbA: 34.9, bulbB: 35.8, glow: 35.9, canA: 36.7, canB: 37.85, toss: 38.0, tossLand: 38.6,
    pickA: 38.35, pickB: 38.65, pourA: 38.8, pourB: 39.85, chargeA: 39.9, slipD: 40.7, landD: 42.1,
    reliefA: 42.45, putA: 43.0, putB: 43.45, stepA: 43.55, slipM: 44.0, peel: 44.28, gone: 44.9,
    reachOut: 22.25, reachBack: 23.3,
    clearA: 45.7, clearB: 48.1, fadeA: 48.1, fadeB: 49.3, end: 50.1,
  };
  const DUR = T.end;

  // ------------------------------------------------------------------ world
  function ensure(ctx) {
    const SC = Math.abs(ctx.getTransform().a) || 1, RW = Math.round(1080 * SC), RH = Math.round(1920 * SC);
    if (W3 && W3.RW === RW) return;
    W3 = CD.makeWorld(RW, RH); DK = CD.buildDuster(W3.S, W3.M); CD.P2.init(W3); X3 = buildExtras(W3.S, W3.M);
    CD.setShot(W3.cam, SHOT);
  }
  /* 3D chalk the stickman becomes: his arm reaching out of the board into the tray, and his whole figure when he falls. */
  function buildExtras(S, M) {
    const mat = M.chalk;
    const arm = CD.mesh(new T3.BufferGeometry(), mat), hand = CD.mesh(new T3.SphereGeometry(0.5, 18, 12), mat); arm.visible = hand.visible = false; S.add(arm, hand);
    const man = new T3.Group(); man.visible = false; S.add(man);
    const tubes = []; for (let i = 0; i < 7; i++) { const m = CD.mesh(new T3.BufferGeometry(), mat); tubes.push(m); man.add(m); }
    const head = CD.mesh(new T3.TorusGeometry(1, 0.105, 10, 40), mat); man.add(head);
    const eyes = [0, 1].map(() => { const e = CD.mesh(new T3.SphereGeometry(0.2, 10, 8), mat); e.scale.set(0.75, 1.5, 0.45); man.add(e); return e; });
    const hands = [0, 1].map(() => { const h = CD.mesh(new T3.SphereGeometry(0.44, 12, 10), mat); man.add(h); return h; });
    return {arm, hand, man, tubes, head, eyes, hands};
  }

  // ------------------------------------------------------------------ drawings (specs, time windows, pens)
  const P2 = () => CD.P2;
  const LINE = () => P2().ground(LINE_X0, LINE_X1, GY);
  const DRAW = { // each: strokes(t), xf(t), [t0, t1], key
    line: {s: () => LINE(), xf: () => ({x: 0, y: 0}), t: [T.lineA, T.lineB], key: 'line'},
    lady: {s: t => P2().lady(ladyQ(t)), xf: t => ladyXf(t), t: [T.ladyA, T.ladyB], key: 'lady'},
    bulb: {s: t => P2().bulb(t >= T.glow ? ease(seg(t, T.glow, T.glow + 0.25)) : 0), xf: () => ({x: BULB.x, y: BULB.y, sx: BULB.s, sy: BULB.s}), t: [T.bulbA, T.bulbB], key: 'bulb'},
    can: {s: () => P2().oilcan(), xf: t => canXf(t), t: [T.canA, T.canB], key: 'can'},
  };
  const uOf = (d, t) => seg(t, d.t[0], d.t[1]);
  /* the pen of a drawing at t (board cm), while it is being drawn */
  function penOf(name, t) { const d = DRAW[name]; if (t < d.t[0] || t > d.t[1]) return null; return P2().penAt(d.s(t), d.xf(t), uOf(d, t), {key: d.key}); }
  /* where the stickman's chalk is drawing (for his posture), smoothed over +-0.3 s so his body moves calmly */
  function drawFocus(name, t) {
    let n = 0, x = 0, y = 0;
    for (let k = -3; k <= 3; k++) { const q = penOf(name, Math.max(DRAW[name].t[0], Math.min(DRAW[name].t[1] - 1e-4, t + k * 0.1))); if (q && q.pen) { x += q.pen[0]; y += q.pen[1]; n++; } }
    return n ? [x / n, y / n] : null;
  }
  function ladyQ(t) {
    const q = {gaze: [-0.7, 0.05], smile: 0.4};
    if (t >= T.ladyLive) {
      q.blink = Math.max(blink(t, T.ladyLive + 0.1, 0.16), blink(t, T.ladyLive + 1.4, 0.14)); q.lash = seg(t, T.ladyLive + 0.25, T.ladyLive + 0.9); q.smile = 0.85;
      q.cheek = ease(seg(t, T.ladyLive + 0.35, T.ladyLive + 0.75)) * (1 - ease(seg(t, T.approachA - 0.3, T.approachA)));
      q.kick = Math.sin(Math.PI * seg(t, T.ladyLive + 0.95, T.ladyLive + 1.35));
    }
    if (t >= T.approachB) { const u = ease(seg(t, T.approachB, T.leanB)); q.blink = Math.min(1, u * 1.2); q.pucker = u; }
    if (t >= T.slip + 0.08) { q.blink = 0; q.surprise = 1; q.pucker = 0.2; q.gaze = [-0.6, 0.2]; }
    return q;
  }
  function ladyXf(t) {
    let lean = 0, sq = 0;
    if (t >= T.ladyLive) { lean = 3.5 * Math.sin((t - T.ladyLive) * 3.0) * (1 - seg(t, T.approachA, T.approachB)); sq = 0.02 * Math.sin((t - T.ladyLive) * 6); }
    if (t >= T.approachB) lean = 14 * ease(seg(t, T.approachB, T.leanB));
    return {x: LADY_X, y: TOP, rot: lean * deg, sy: 1 - sq};
  }
  /* the oil can drawing: on the board, then in his left hand (pour tilt) */
  function canXf(t, hand) {
    const base = {x: CAN.x, y: CAN.y, rot: 0, sx: CAN.s, sy: CAN.s};
    if (t < T.pickA || !hand) return base;
    const pick = ease(seg(t, T.pickA, T.pickB)), pour = ease(seg(t, T.pourA, T.pourA + 0.35)) * (1 - ease(seg(t, T.pourB, T.pourB + 0.3))), rot = 98 * pour * deg;
    const g = CD.P2.OIL.grip, c = Math.cos(rot), s = Math.sin(rot), gx = g[0] * CAN.s, gy = g[1] * CAN.s;
    let x = hand[0] - (gx * c - gy * s), y = hand[1] - (gx * s + gy * c);
    x = lerp(base.x, x, pick); y = lerp(base.y, y, pick);
    return {x, y, rot, sx: CAN.s, sy: CAN.s};
  }
  const CAN_DOWN = {x: 14.4, y: TOP + 0.2};
  function pourState(t, xf) { // oil drops leaving the spout, and the puddle on the line
    const out = {drops: [], w: 0}; if (!xf || t < T.pourA + 0.25) return out;
    const tip = CD.P2.xfPt(xf, CD.P2.OIL.tip);
    for (let i = 0; i < 9; i++) { const t0 = T.pourA + 0.3 + i * 0.11, f = t - t0; if (f < 0 || t0 > T.pourB) continue; const y = tip[1] - 0.5 * 980 * 0.3 * f * f; if (y > TOP + 0.6) out.drops.push([tip[0] + 0.12 * Math.sin(i * 2.3), y]); }
    out.w = PUD_W * ease(seg(t, T.pourA + 0.45, T.pourB + 0.1)); return out;
  }

  // ------------------------------------------------------------------ the stickman (2D chalk, motion capture, world figure space)
  /* Figure space here is the board's frame scaled by 1/SK: x = (board x)/SK, so planted feet stay put on screen and
     K.footLock can keep them planted through blends and turns. He only changes place in the air (hops). */
  const FX = bx => bx / SK;
  const clipPose = (name, ct, mirror) => { const p = K.sample(name, ct); K.place(p, 0, 0); if (mirror) K.xform(p, {mirror: true}); return p; };
  const SEGS = [ // [t0, clip, from, rate, {mirror, arms: [clip, from, rate]}]
    [0, 'idle', 0.5, 0], [T.alive, 'surprised', 0.15, 1.15], [T.alive + 0.8, 'idle', 0.3, 1],
    [T.joy, 'hop', 0.32, 1.1, {arms: ['cheer', 0.3, 1]}], [T.joy + 1.0, 'idle', 0.8, 1],
    [T.waveA, 'wave', 0.2, 1.2], [T.waveB, 'idle', 1.2, 1],
    [T.lieA + 0.15, 'surprised', 0.1, 1.2], [T.lieA + 0.9, 'surprised', 0.85, 0],
    [T.upB, 'idle', 0.4, 0.8], [T.angry, 'idle', 1.0, 0.7],
    [T.pushA, 'idle', 1.3, 0.6], [T.pushB, 'idle', 1.3, 0.8],
    [T.reachA, 'pick_floor', 0.5, 1.2, {mirror: true}], [T.liftB, 'idle', 0.5, 1],
    [T.jumpA, 'hop', 0.36, 1.0], [T.land + 0.05, 'idle', 0.3, 1],
    [T.ladyA - 0.2, 'write', 1.9, 0.5, {mirror: true}], [T.ladyB + 0.05, 'idle', 0.6, 1],
    [T.laughA, 'clap', 0.3, 0.9], [T.realize - 0.3, 'idle', 0.2, 1], [T.fearA, 'sad', 0.4, 0.8],
    [T.bulbA - 0.15, 'point_up', 0.95, 0, {mirror: true}], [T.glow, 'hop', 0.3, 1.6, {arms: ['point_up', 0.75, 0.6], mirror: true}], [T.glow + 0.64, 'idle', 0.6, 1],
    [T.canA - 0.2, 'write', 3.0, 0.5, {mirror: true}], [T.canB + 0.05, 'idle', 0.6, 1],
    [T.reliefA, 'cheer', 0.3, 0.9], [T.putA, 'idle', 0.9, 0.8], [T.stepA, 'idle', 0.9, 0.4],
  ];
  function segPose(i, t) {
    const s = SEGS[i], o = s[4] || {}, ct = s[2] + Math.max(0, t - s[0]) * s[3];
    let p = clipPose(s[1], ct, o.mirror);
    if (o.arms) p = K.mix(p, clipPose(o.arms[0], o.arms[1] + Math.max(0, t - s[0]) * o.arms[2], o.mirror), 1, undefined, K.MASK.arms);
    return p;
  }
  function acting(t) {
    let i = 0; while (i + 1 < SEGS.length && SEGS[i + 1][0] <= t) i++;
    const p = segPose(i, t), f = t - SEGS[i][0];
    if (i > 0 && f < 0.22) { const w = f / 0.22; return K.mix(segPose(i - 1, t), p, w * w * (3 - 2 * w)); }
    return p;
  }
  let CROUCH = null; // a deep reaching crouch (mirrored: the left hand forward), for low strokes
  const crouchPose = () => CROUCH || (CROUCH = clipPose('pick_floor', 1.55, true));
  /* which drawing he is busy with, and the smoothed point he is drawing at */
  function drawingAt(t) {
    for (const n of ['lady', 'bulb', 'can']) { const d = DRAW[n]; if (t >= d.t[0] - 0.25 && t <= d.t[1] + 0.2) return {name: n, focus: drawFocus(n, t)}; }
    return null;
  }
  /* his place on the board: x (moves only while airborne) and the height of his figure's floor */
  function manX(t) {
    if (t < T.takeoff) return S0;
    if (t < T.stepA) return lerp(S0, S2, ease(seg(t, T.takeoff + 0.04, T.land - 0.04)));
    return S2 - 2.3 * ease(seg(t, T.stepA, T.slipM)) - 2.6 * easeOut(seg(t, T.slipM, T.peel));
  }
  function manFloor(t) {
    if (t < T.drop) return TOP;
    if (t < T.jumpA) { const d = easeIn(seg(t, T.drop, T.drop + 0.16)), b = 0.5 * Math.sin(Math.PI * seg(t, T.drop + 0.16, T.drop + 0.34)); return TOP - CUT * d + b; }
    if (t < T.takeoff) return TOP - CUT - 0.8 * Math.sin(Math.PI * seg(t, T.jumpA, T.takeoff)); // gathering
    if (t < T.land) { const u = seg(t, T.takeoff, T.land); return lerp(TOP - CUT, TOP, u) + 10 * 4 * u * (1 - u); } // the leap: rises, draws, lands on new feet
    if (t < T.land + 0.25) return TOP - 0.9 * Math.sin(Math.PI * seg(t, T.land, T.land + 0.25)); // landing squash
    if (t >= T.slipM) { const u = seg(t, T.slipM, T.peel); return TOP + 7 * Math.sin(Math.PI * Math.min(1, u * 0.9)); }
    return TOP;
  }
  /* yaw (deg): - faces screen-left, + screen-right */
  const YAW = [[0, 0], [T.waveA, 0], [T.waveA + 0.25, -20], [T.waveB, -20], [T.waveB + 0.3, 0], [T.pushA - 0.25, 0], [T.pushA, -70], [T.pushB, -70], [T.pushB + 0.3, 0],
    [T.reachA, 0], [T.reachA + 0.35, 6], [T.liftB, 6], [T.liftB + 0.25, 0],
    [T.takeoff + 0.15, 0], [T.land - 0.05, -50],                                                 // turns in the air, towards where he will draw her
    [T.glow + 0.2, -50], [T.glow + 0.47, -40],                                                    // the 'idea!' hop turns him to the can
    [T.stepA, -40], [T.slipM, -75]];
  function yawAt(t) { return keys(t, YAW); }
  function crouchAt(t) {
    let c = 0;
    const dw = drawingAt(t);
    if (dw && dw.focus) { const h = dw.focus[1] - manFloor(t), w = clamp01(Math.min(t - (DRAW[dw.name].t[0] - 0.25), DRAW[dw.name].t[1] + 0.2 - t) / 0.25); c = Math.max(c, clamp01((23 - h) / 15) * w); }
    if (t >= T.drawLA - 0.1 && t < T.land) c = Math.max(c, 0.75 * Math.sin(Math.PI * seg(t, T.takeoff, T.land))); // folds up to reach his shins
    return ease(c);
  }
  /* a forward lean of the upper body (deg), about the hips, before the figure is turned */
  const LEAN = [[0, 0], [T.pushA, 0], [T.shove - 0.16, -7], [T.shove + 0.02, 16], [T.shove + 0.2, 11], [T.pushB, 0]];
  function lean(p, a) {
    if (Math.abs(a) < 0.01) return p; const r = a * deg, c = Math.cos(r), s = Math.sin(r), cy = p.p[1], cz = p.p[2];
    for (let j = 0; j < K.J; j++) { if (/Hip|Knee|Ankle|Toe/.test(K.NAMES[j]) || j === 0) continue; const y = p.p[j * 3 + 1] - cy, z = p.p[j * 3 + 2] - cz; p.p[j * 3 + 1] = cy + y * c - z * s; p.p[j * 3 + 2] = cz + y * s + z * c; }
    const hy = p.hf[1], hz = p.hf[2]; p.hf[1] = hy * c - hz * s; p.hf[2] = hy * s + hz * c; return p;
  }
  /* the body before contacts: acting + crouch + lean + facing + place (world figure space) */
  function bodyPose(t) {
    let p = acting(t);
    if (t >= T.pushA && t < T.pushB) lean(p, keys(t, LEAN));
    const c = crouchAt(t); if (c > 0.002) p = K.mix(p, crouchPose(), c);
    K.xform(p, {turn: yawAt(t), x: FX(manX(t))});
    return p;
  }
  const memo = fn => { const m = new Map(); return t => { const k = Math.round(t * 1e4); let v = m.get(k); if (v === undefined) { if (m.size > 6000) m.clear(); v = fn(t); m.set(k, v); } return v; }; };
  const bodyPoseM = memo(bodyPose);
  const fig = (bx, by, fl) => [FX(bx), (by - fl) / SK];
  /* The stickman at t: {pose, at, st, legPen} */
  function manAt(t) {
    if (t < T.manA || t >= T.peel) return null;
    const fl = manFloor(t), at = {x: 0, floor: fl, k: SK, yaw: 0};
    const pose = K.copyPose(bodyPoseM(t));
    if (t > T.alive + 0.3) K.footLock(bodyPoseM, t, pose, {floor: 0, dt: 1 / 30, back: 18, max: 26});
    const st = {face: 'neutral', drawing: 3};
    if (t < T.manB) { st.reveal = seg(t, T.manA, T.manB); return {pose, at, st}; }
    // face
    const F = [[T.manB, 'neutral'], [T.alive, 'surprised', 0.12], [T.alive + 0.8, 'joy'], [T.alive + 3.2, 'happy'], [T.lieA + 0.15, 'shocked', 0.1], [T.upB, 'nervous'], [T.lookDown + 0.25, 'shocked', 0.1],
      [T.drop + 0.3, 'angry'], [T.reachA, 'focused'], [T.land, 'proud'], [T.glare, 'nervous'], [T.ladyA, 'focused'], [T.ladyB, 'smug'], [T.laughA, 'joy'], [T.realize, 'skeptical'], [T.fearA, 'nervous'],
      [T.glow, 'excited'], [T.canA, 'focused'], [T.pourA, 'smug'], [T.chargeA, 'nervous'], [T.landD, 'surprised'], [T.reliefA, 'joy'], [T.putB, 'proud'], [T.slipM, 'shocked', 0.08]];
    st.face = K.faceAt(F, t);
    // a look at his new hands
    if (t >= T.look && t < T.joy) { const u = Math.sin(Math.PI * seg(t, T.look, T.joy)); K.reach(pose, 'r', [FX(manX(t) - 2.4), 30 / SK, 18], {weight: u}); K.reach(pose, 'l', [FX(manX(t) + 2.4), 29 / SK, 18], {weight: u}); K.lookAt(pose, [FX(manX(t)), 105, 45], u); }
    // the hang (no feet, not falling yet), the look down; the legs end at the wipe
    if (t >= T.scrubB && t < T.takeoff) st.clipLegs = CD.cv(0, t < T.drop ? TOP + CUT : TOP)[1];
    if (t >= T.lookDown && t < T.drop + 0.4) K.lookAt(pose, [FX(manX(t)), 10, 20], Math.sin(Math.PI * seg(t, T.lookDown, T.drop + 0.4)));
    // the leap: legs drawn back from the stumps down, left then right
    let legPen = null;
    if (t >= T.takeoff && t < T.land + 0.05) {
      const ul = seg(t, T.drawLA, T.drawLB), ur = seg(t, T.drawRA, T.drawRB), cy = u => CD.cv(0, fl + CUT - (CUT + 1.6) * u)[1];
      st.clipLegs = {l: ul >= 1 ? null : cy(ul), r: ur >= 1 ? null : cy(ur)};
      if (ul > 0 && ul < 1) legPen = {side: 'l', y: fl + CUT - (CUT + 0.3) * ul}; else if (ur > 0 && ur < 1) legPen = {side: 'r', y: fl + CUT - (CUT + 0.3) * ur};
    }
    // the shove: both palms on the duster's side
    if (t >= T.pushA && t < T.pushB) { const w = Math.sin(Math.PI * seg(t, T.pushA, T.pushB)), d0 = dusterAt(Math.min(t, T.shove)), ex = d0.x + D.W / 2 + 0.35;
      K.reach(pose, 'r', [FX(ex), (LINE_CY + 3.0 - fl) / SK, pose.p[I.rShoulder * 3 + 2]], {weight: w}); K.reach(pose, 'l', [FX(ex + 0.25), (LINE_CY + 5.8 - fl) / SK, pose.p[I.lShoulder * 3 + 2]], {weight: w}); }
    // trembling with fear, the slip (feet fly out, he tips back)
    if (t >= T.fearA && t < T.bulbA) for (let j = 0; j < K.J; j++) pose.p[j * 3] += 0.35 * Math.sin(t * 57 + j * 0.3) * (pose.p[j * 3 + 1] / 170);
    if (t >= T.stepA) stepAndSlip(pose, t);
    return {pose, at, st, legPen};
  }
  /* The proud step onto the oil, then the slip: the front foot shoots forward and up, the body pitches back. */
  function stepAndSlip(pose, t) {
    const u = ease(seg(t, T.stepA, T.slipM)), sl = seg(t, T.slipM, T.peel), yw = yawAt(t) * deg, fwd = [Math.sin(yw), 0, Math.cos(yw)];
    if (sl <= 0) { const A0 = K.get(pose, I.lAnkle), d = 17 * u; K.legTo(pose, 'l', [A0[0] + fwd[0] * d, A0[1] + 13 * Math.sin(Math.PI * u), A0[2] + fwd[2] * d]); return; }
    const ang = 84 * easeOut(sl) * deg, piv = K.get(pose, I.root);
    for (let j = 0; j < K.J; j++) { const x = pose.p[j * 3] - piv[0], y = pose.p[j * 3 + 1] - piv[1]; pose.p[j * 3] = piv[0] + x * Math.cos(ang) - y * Math.sin(ang); pose.p[j * 3 + 1] = piv[1] + x * Math.sin(ang) + y * Math.cos(ang); }
    const L = K.get(pose, I.lAnkle); K.legTo(pose, 'l', [L[0] - 30 * sl, L[1] + 20 * sl, L[2]]);
  }

  // ------------------------------------------------------------------ the duster
  const V3 = (x, y, z) => new T3.Vector3(x, y, z);
  const Rz = a => new T3.Quaternion().setFromAxisAngle(V3(0, 0, 1), a * deg), Ry = a => new T3.Quaternion().setFromAxisAngle(V3(0, 1, 0), a * deg);
  const qArr = q => [q.x, q.y, q.z, q.w], LYQ = CD.DQ.lying;
  const ARM_DOWN = [[4.9, -5.1, 1.6], [-4.9, -5.1, 1.6]];
  const SLIP_X0 = APP_X - 3.0 + 7.6 + 0.5;                                            // where it lies after toppling
  function dusterAt(t) {
    const p = {x: LIE.x, y: LIE.y, z: LIE.z, q: qArr(LYQ), grow: 0, face: {reveal: 0}};
    let [hl, hr] = ARM_DOWN, fl = null, fr = null;
    if (t < T.hit) return p;
    // knocked by the chalk: shoved along the tray, a shiver
    const sh = -0.5 * easeOut(seg(t, T.hit, T.hit + 0.15));
    p.x += sh;
    if (t < T.tipA) { p.q = qArr(Rz(1.3 * Math.sin((t - T.hit) * 38) * Math.exp(-(t - T.hit) * 5)).multiply(LYQ.clone())); p.y += 0.12; return p; }
    // tips up onto its end, pivoting on the bottom bristle edge
    const a = 90 * ease(seg(t, T.tipA, T.tipB)) + 3 * Math.sin(Math.PI * seg(t, T.tipB, T.tipB + 0.22)), r = Rz(a), off = V3(LIE.x - PIV[0], LIE.y - PIV[1], 0).applyQuaternion(r);
    p.x = PIV[0] + sh + off.x; p.y = PIV[1] + off.y; p.q = qArr(r.clone().multiply(LYQ));
    if (t < T.legsA) return p;
    // chalk legs grow and lift it, it turns to face out, its face and arms draw on
    const UX = UPC[0] + sh, turn = ease(seg(t, T.turnA, T.turnB));
    p.growLegs = ease(seg(t, T.legsA, T.legsB)); p.growArms = ease(seg(t, T.faceA, T.faceB));
    p.x = UX; p.y = lerp(UPC[1], STAND_Y, ease(seg(t, T.legsA + 0.1, T.legsB + 0.1))) + 0.5 * Math.sin(Math.PI * seg(t, T.turnA, T.turnB));
    p.q = qArr(Ry(90 * turn).multiply(Rz(90)).multiply(LYQ.clone()));
    fl = mixA([UX + 1.2, TRAY + 0.31, LIE.z + 1.5], [UX + 1.8, TRAY + 0.31, 6.5], turn); fr = mixA([UX + 1.2, TRAY + 0.31, LIE.z - 1.5], [UX - 1.8, TRAY + 0.31, 6.5], turn);
    if (t >= T.faceA) p.face = {reveal: seg(t, T.faceA, T.faceB), mouth: {shape: 'arc', curve: 0.2}};
    // a big yawn and stretch, a look round, it sees the stickman waving: annoyed
    if (t >= T.faceB) {
      const y = Math.sin(Math.PI * seg(t, T.yawnA, T.yawnB));
      p.sy = 1 + 0.06 * y; p.sx = 1 - 0.03 * y; p.y = STAND_Y + 0.5 * y;
      p.face = {closed: t > T.yawnA && t < T.yawnB ? 1 : 0, mouth: y > 0.05 ? {shape: 'yawn', open: y} : {shape: 'arc', curve: 0.25}, blink: blink(t, T.yawnB + 0.12)};
      hl = mixA(ARM_DOWN[0], [6.2, 8.5, 1.2], y); hr = mixA(ARM_DOWN[1], [-6.2, 8.5, 1.2], y);
      if (t >= T.notice) p.face = {gaze: keys(t, [[T.notice, [-0.6, 0.2]], [T.notice + 0.3, [0.9, 0.5]]]), mouth: {shape: 'arc', curve: 0}, blink: blink(t, T.notice + 0.4)};
      if (t >= T.annoyed) p.face = {gaze: [0.9, 0.45], browY: [-0.4, -0.4], browTilt: [-20, -20], brows: true, mouth: {shape: 'arc', curve: -0.5}};
      if (t >= T.annoyed + 0.3 && t < T.hopA) { const u = ease(seg(t, T.annoyed + 0.3, T.annoyed + 0.6)); hl = mixA(ARM_DOWN[0], [-1.0, -0.6, 4.2], u); hr = mixA(ARM_DOWN[1], [1.0, -1.0, 4.0], u); } // arms folded
    }
    // hops up out of the tray onto the line
    if (t >= T.hopA) {
      const c = Math.sin(Math.PI * seg(t, T.hopA, T.hopA + 0.25)) * (t < T.hopA + 0.25 ? 1 : 0), u = seg(t, T.hopA + 0.2, T.hopB);
      p.y = STAND_Y - 1.6 * c;
      if (t >= T.hopA + 0.2) { p.x = lerp(UX, X1, ease(u)); p.y = lerp(STAND_Y - 0.5, LINE_CY, u) + 6 * Math.sin(Math.PI * u); p.z = lerp(LIE.z, 3.2, ease(u)); }
      p.sy = 1 - 0.07 * c + 0.06 * Math.sin(Math.PI * seg(t, T.hopA + 0.2, T.hopA + 0.4)) - 0.08 * Math.sin(Math.PI * seg(t, T.hopB, T.hopB + 0.2)); p.sx = 2 - p.sy;
      if (t >= T.hopB) p.y = LINE_CY - 1.0 * Math.sin(Math.PI * seg(t, T.hopB, T.hopB + 0.2));
      const tuck = Math.sin(Math.PI * u); fl = [p.x + 1.7, p.y - 13.4 + 3.2 * tuck, p.z + 1.2]; fr = [p.x - 1.7, p.y - 13.4 + 3.2 * tuck, p.z + 1.2];
      if (t < T.hopA + 0.2) { fl = [UX + 1.8, TRAY + 0.31, 6.5]; fr = [UX - 1.8, TRAY + 0.31, 6.5]; }
      if (t >= T.hopB) { fl = [X1 + 1.8, ANK, 4.4]; fr = [X1 - 1.8, ANK, 4.4]; }
      [hl, hr] = [[5.2, -3 + 3 * tuck, 1.6], [-5.2, -3 + 3 * tuck, 1.6]];
    }
    // marches to the stickman, stiff and cross
    if (t >= T.marchA) {
      const w = A.shuffle(t, T.marchA, T.marchB, X1, SCRUB_X, 10, 1.8); p.x = w.cx; p.y = LINE_CY - 0.2 + 0.5 * w.bob; p.z = 3.2; p.yaw = 6; p.roll = (w.k % 2 ? 1 : -1) * 2 * w.bob;
      fl = [w.fL, ANK + 1.0 * w.liftL, 4.4]; fr = [w.fR, ANK + 1.0 * w.liftR, 4.4];
      const s2 = Math.sin((t - T.marchA) / 0.16 * Math.PI) * (t < T.marchB ? 1 : 0); hl = [4.9, -4.8, 1.6 + 1.6 * s2]; hr = [-4.9, -4.8, 1.6 - 1.6 * s2];
      p.face = {gaze: [0.6, -0.3], browY: [-0.4, -0.4], browTilt: [-24, -24], brows: true, mouth: {shape: 'arc', curve: -0.6}};
    }
    // down on its side, brush to the board, scrubbing his feet off; up again and a smug step back
    if (t >= T.lieA) {
      const dn = ease(seg(t, T.lieA, T.scrubA)), up = ease(seg(t, T.upA, T.upB)), amt = dn * (1 - up), ph = (t - T.scrubA) * 4.6 * 2 * Math.PI;
      const amp = t >= T.scrubA && t < T.scrubB ? Math.min(1, (t - T.scrubA) / 0.15) * Math.min(1, (T.scrubB - t) / 0.15) : 0;
      p.x = SCRUB_X + 1.9 * Math.sin(ph) * amp; p.y = lerp(LINE_CY - 0.2, LIE_SIDE.y, amt) + 0.25 * Math.abs(Math.cos(ph)) * amp; p.z = lerp(3.2, LIE_SIDE.z, amt); p.roll = -90 * amt - 2 * Math.sin(ph) * amp; p.yaw = 0;
      fl = [SCRUB_X + 1.8 - 9.2 * amt, ANK + 1.0 * amt, 4.6]; fr = [SCRUB_X - 1.8 - 7.8 * amt, ANK + 4.2 * amt, 4.6];
      hl = mixA(ARM_DOWN[0], [3.2, 9.4 + 1.2 * Math.sin(ph * 2) * amp, 2.6], amt); hr = mixA(ARM_DOWN[1], [-3.2, 9.6, 2.6], amt);
      if (amt > 0.4) p.face = {browY: [-0.3, -0.3], browTilt: [-16, -16], brows: true, gaze: [0, -0.6], mouth: {shape: 'grin', open: 0.3, curve: 0.3}};
      if (t >= T.upB) { const u = ease(seg(t, T.upB, T.backB)); p.x = lerp(SCRUB_X, BACK_X, u); p.roll = 0; p.y = LINE_CY - 0.2 + 0.6 * Math.sin(Math.PI * u); p.z = 3.2;
        fl = [p.x + 1.8, ANK + 0.8 * Math.sin(Math.PI * seg(t, T.upB, T.upB + 0.25)), 4.4]; fr = [p.x - 1.8, ANK + 0.8 * Math.sin(Math.PI * seg(t, T.upB + 0.2, T.backB)), 4.4];
        hl = [1.0, -0.6, 4.2]; hr = [-1.0, -1.0, 4.0]; p.face = {gaze: [0.7, 0.1], browY: [0.6, -0.2], browTilt: [6, -10], brows: true, mouth: {shape: 'smirk', curve: 0.6}}; }
    }
    // shoved: it skids away along the line, wobbling, then stands there dizzy (spiral eyes)
    if (t >= T.shove) {
      const u = easeOut(seg(t, T.shove, T.skidB)); p.x = lerp(BACK_X, X2, u); p.y = LINE_CY - 0.2; p.z = 3.2;
      p.roll = 14 * Math.sin(Math.PI * seg(t, T.shove, T.skidB)) * (1 - u * 0.5) + 6 * Math.sin((t - T.shove) * 14) * Math.exp(-(t - T.shove) * 2.5);
      fl = [p.x + 2.2, ANK, 4.4]; fr = [p.x - 1.4, ANK + 1.2 * Math.sin(Math.PI * seg(t, T.shove, T.shove + 0.4)), 4.4];
      hl = [5.8, 2.0, 2.0]; hr = [-5.8, 3.0, 2.0]; p.face = {pupil: 0.8, browY: [0.8, 0.8], brows: true, mouth: {shape: 'o', open: 0.6}};
      if (t >= T.dizzyA) { const sw = Math.sin((t - T.dizzyA) * 4.2) * (1 - seg(t, T.dizzyB - 0.3, T.dizzyB));
        p.roll = 7 * sw; p.y = LINE_CY - 0.2 - 0.5 * Math.abs(sw); fl = [X2 + 2.0, ANK, 4.4]; fr = [X2 - 2.0, ANK, 4.4]; hl = [5.2, -2.2 + 1.5 * sw, 1.8]; hr = [-5.2, -2.2 - 1.5 * sw, 1.8];
        p.face = {dizzy: 1, spin: (t - T.dizzyA) * 9, mouth: {shape: 'wave'}}; }
    }
    // shakes it off, glares, and comes for him again - until it sees what he is drawing
    if (t >= T.glare) {
      const sk = Math.sin((t - T.glare) * 30) * (1 - seg(t, T.glare, T.glare + 0.35)); p.yaw = 10 * sk; p.roll = 0;
      p.face = {gaze: [0.9, 0.1], browY: [-0.5, -0.5], browTilt: [-26, -26], brows: true, mouth: {shape: 'arc', curve: -0.6}};
      fl = [X2 + 2.0, ANK, 4.4]; fr = [X2 - 2.0, ANK, 4.4]; hl = [5.6, -2.6, 2.2]; hr = [-5.6, -2.6, 2.2];
    }
    if (t >= T.rushA) {
      const w = A.shuffle(t, T.rushA, T.rushB, X2, RUSH_X, 5, 1.8); p.x = w.cx; p.y = LINE_CY - 0.2 + 0.6 * w.bob; p.yaw = 6;
      p.roll = (w.k % 2 ? 1 : -1) * 2.5 * w.bob - 7 * Math.sin(Math.PI * seg(t, T.rushB - 0.2, T.rushB + 0.25));
      fl = [w.fL, ANK + 1.1 * w.liftL, 4.4]; fr = [w.fR, ANK + 1.1 * w.liftR, 4.4];
      if (t >= T.seeLady) { p.face = {pupil: 0.85, gaze: [0.8, -0.1], browY: [0.7, 0.7], brows: true, mouth: {shape: 'o', open: 0.3}}; hl = [5.2, -3.6, 1.8]; hr = [-5.2, -3.6, 1.8]; }
      if (t >= T.rushB) p.face = {gaze: [0.85, -0.15], blink: blink(t, T.rushB + 0.35), mouth: {shape: 'o', open: 0.15}, browY: [0.5, 0.2], brows: true};
    }
    // love at first sight; it creeps closer, puckers, leans in - and slips, toppling right through her
    if (t >= T.love) {
      const pop = easeOut(seg(t, T.love, T.love + 0.2)); p.face = {heart: 1, beat: 0.5 + 0.5 * Math.sin(t * 15), blush: pop, mouth: {shape: 'open', open: 0.5, curve: 0.9}};
      p.yaw = 0; p.roll = 0; p.y = LINE_CY - 0.2 + 0.7 * Math.sin(Math.PI * seg(t, T.love, T.love + 0.25)); hl = [2.4, 1.0, 4.4]; hr = [-2.4, 1.2, 4.4];
      fl = [RUSH_X + 1.8, ANK, 4.4]; fr = [RUSH_X - 1.8, ANK, 4.4];
      if (t >= T.approachA) { const w = A.shuffle(t, T.approachA, T.approachB, RUSH_X, APP_X, 4, 1.8); p.x = w.cx; p.y = LINE_CY - 0.2 + 0.5 * w.bob; fl = [w.fL, ANK + 0.9 * w.liftL, 4.4]; fr = [w.fR, ANK + 0.9 * w.liftR, 4.4]; p.face.mouth = {shape: 'arc', curve: 0.9}; }
      if (t >= T.approachB) { const u = ease(seg(t, T.approachB, T.leanB)); p.x = APP_X; p.roll = -9 * u; p.face = {closed: 1, blush: 1, mouth: {shape: 'pucker'}};
        hl = mixA([2.4, 1.0, 4.4], [4.6, -1.5, 2.8], u); hr = mixA([-2.4, 1.2, 4.4], [-5.6, -2.0, 2.4], u); fl = [APP_X + 1.8, ANK, 4.4]; fr = [APP_X - 1.8, ANK, 4.4]; }
      if (t >= T.slip) { // its feet shoot out to the left; it topples right, the brush sweeping over her, and slides a little
        const u = seg(t, T.slip, T.landSlip), fall = ease(Math.min(1, u * 1.1)), slide = easeOut(seg(t, T.landSlip, T.slideB));
        const footX = APP_X - 3.0 * easeOut(Math.min(1, u * 1.6)), cx = footX + 7.6 * Math.sin(fall * Math.PI / 2) + 0.5 * slide;
        p.x = cx; p.roll = -9 - 81 * fall; p.y = lerp(LINE_CY - 0.2, FLAT_Y, Math.pow(fall, 1.6)) + 1.6 * Math.sin(Math.PI * Math.min(1, u * 1.3)); p.z = lerp(3.2, LIE_SIDE.z, fall);
        fl = [footX - 1.2 * fall, ANK + 3.5 * Math.sin(Math.PI * Math.min(1, u * 1.2)), 5.0]; fr = [footX - 2.4 * fall, ANK + 1.8 * Math.sin(Math.PI * Math.min(1, u * 1.2)), 5.0];
        hl = [6, 5.5, 2.2]; hr = [-6, 6.5, 2.2]; p.face = {pupil: 0.75, browY: [1, 1], brows: true, mouth: {shape: 'o', open: 0.8}};
        if (t >= T.landSlip) { p.face = {closed: 1, mouth: {shape: 'wave'}}; hl = [5.6, 3.0, 2.4]; hr = [-5.6, 2.6, 2.4]; }
      }
    }
    // gets up, looks for her, realises it was fooled; backs up like a bulldozer, scrapes a foot, charges
    if (t >= T.getUpA) {
      const u = ease(seg(t, T.getUpA, T.getUpB)); p.x = SLIP_X0 - 0.8 * u; p.roll = -90 * (1 - u); p.y = lerp(FLAT_Y, LINE_CY - 0.2, u); p.z = lerp(LIE_SIDE.z, 3.2, u);
      fl = mixA([APP_X - 4.2, ANK + 0.6, 5.0], [p.x + 1.8, ANK, 4.4], u); fr = mixA([APP_X - 5.4, ANK, 5.0], [p.x - 1.8, ANK, 4.4], u); [hl, hr] = ARM_DOWN;
      p.face = {gaze: keys(t, [[T.getUpB, [-0.9, 0]], [T.getUpB + 0.3, [0.5, 0]], [T.getUpB + 0.6, [-0.6, -0.4]]]), mouth: {shape: 'o', open: 0.2}, blink: blink(t, T.getUpB + 0.1)};
      if (t >= T.realize) p.face = {pupil: 0.8, gaze: [0.8, 0.1], mouth: {shape: 'wave'}};
      if (t >= T.angry2) { p.face = {gaze: [0.8, 0.1], browY: [-0.6, -0.6], browTilt: [-30, -30], brows: true, mouth: {shape: 'grin', open: 0.5, curve: 0}}; p.x += 0.15 * Math.sin(t * 55) * (t < T.bullA ? 1 : 0); hl = [5.6, -2.6, 2.2]; hr = [-5.6, -2.6, 2.2]; }
    }
    if (t >= T.bullA) {
      const w = A.shuffle(t, T.bullA, T.bullB, SLIP_X0 - 0.8, BULL_X, 8, 1.8); p.x = w.cx; p.y = LINE_CY - 0.2 + 0.5 * w.bob; p.yaw = 0; p.roll = 0;
      fl = [w.fL, ANK + 0.9 * w.liftL, 4.4]; fr = [w.fR, ANK + 0.9 * w.liftR, 4.4]; hl = [5.4, -3.2, 2.0]; hr = [-5.4, -3.2, 2.0];
    }
    if (t >= T.scrapeA) { // low and leaning in, the back foot scraping like a bull's
      const lean = ease(seg(t, T.scrapeA, T.scrapeA + 0.4)), sc = Math.sin((t - T.scrapeA) * 2 * Math.PI * 1.05) * (t < T.chargeA ? 1 : 0);
      p.x = BULL_X; p.y = LINE_CY - 0.2 - 2.2 * lean; p.roll = -12 * lean; fl = [BULL_X + 2.0, ANK, 4.4]; fr = [BULL_X - 2.4 - 1.8 * Math.max(0, sc), ANK + 0.9 * Math.max(0, sc), 4.4];
      hl = [5.6, -1.0, 3.0]; hr = [-5.6, -1.0, 3.0]; p.face = {gaze: [0.9, 0], browY: [-0.7, -0.7], browTilt: [-32, -32], brows: true, mouth: {shape: 'grin', open: 0.55, curve: 0}};
    }
    if (t >= T.chargeA) {
      const w = A.shuffle(t, T.chargeA, T.slipD, BULL_X, PUD_X - PUD_W / 2 - 1.8, 8, 2.0); p.x = w.cx; p.y = LINE_CY - 2.4 + 0.6 * w.bob; p.roll = -14;
      fl = [w.fL, ANK + 1.4 * w.liftL, 4.4]; fr = [w.fR, ANK + 1.4 * w.liftR, 4.4];
    }
    // the oil: feet fly forward, it flips backwards into the air, spins and drops back into the tray as it began
    if (t >= T.slipD) {
      const u = seg(t, T.slipD, T.landD), e = ease(u), x0 = PUD_X - PUD_W / 2 - 1.8;
      const roll = lerp(-14, 270, ease(Math.min(1, u * 1.05))), yaw = -90 * ease(seg(u, 0.35, 0.95));
      p.q = qArr(Rz(roll).multiply(Ry(yaw))); p.roll = 0; p.yaw = 0;
      p.x = lerp(x0, LIE.x, e); p.y = lerp(LINE_CY - 2.4, LIE.y, e) + 24 * Math.sin(Math.PI * u) * (1 - e * 0.15); p.z = lerp(3.2, LIE.z, e);
      const k2 = Math.max(0, 1 - u * 1.6); fl = [p.x + 6, p.y + 2 + 8 * (1 - k2), 6]; fr = [p.x + 4, p.y + 5 + 8 * (1 - k2), 6];
      hl = [6, 4, 2]; hr = [-6, 6, 2]; p.face = {pupil: 0.7, browY: [1, 1], brows: true, mouth: {shape: 'o', open: 0.9}};
      if (t >= T.landD) { p.q = qArr(LYQ); p.x = LIE.x; p.y = LIE.y + 0.5 * Math.sin(Math.PI * seg(t, T.landD, T.landD + 0.18)) * Math.exp(-(t - T.landD) * 3); p.z = LIE.z;
        p.face = {closed: 1, mouth: {shape: 'wave'}}; fl = [LIE.x + 7.6 + 2.2, TRAY + 3.2, 6.2]; fr = [LIE.x + 7.6 + 2.6, TRAY + 0.9, 3.8]; hl = [4.0, 3.0, 3.0]; hr = [-4.2, 3.0, 3.0]; }
    }
    // the end: the chalk magic goes - its limbs and face fade, an ordinary duster again
    if (t >= T.fadeA) { const f = 1 - ease(seg(t, T.fadeA, T.fadeB)); p.growArms = Math.min(p.growArms == null ? 1 : p.growArms, f); p.growLegs = Math.min(p.growLegs == null ? 1 : p.growLegs, f); p.face = Object.assign({}, p.face, {reveal: f}); }
    const gArm = p.growArms == null ? (p.grow || 0) : p.growArms, gLeg = p.growLegs == null ? (p.grow || 0) : p.growLegs;
    if (gArm > 0 || gLeg > 0) { p.armL = {hand: hl, pole: [0.6, -1, -0.25]}; p.armR = {hand: hr, pole: [-0.6, -1, -0.25]}; if (fl) { p.legL = {foot: fl}; p.legR = {foot: fr}; } }
    return p;
  }

  // ------------------------------------------------------------------ erasing (cached per worker)
  const wipeCache = new Map();
  function wipes(t0, t1, upTo, floorY = WIPE_LINE) {
    const out = [];
    for (let s = t0; s <= Math.min(upTo, t1) + 1e-6; s += 1 / 60) {
      const k = s.toFixed(4) + '|' + floorY; let c = wipeCache.get(k);
      if (c === undefined) { const q = dusterAt(s); CD.resolveDuster(q); c = CD.brushContact(q); c = c ? c.map(v => [v[0], Math.max(floorY, v[1])]) : null; wipeCache.set(k, c); }
      if (c) out.push(c);
    }
    return out;
  }

  // ------------------------------------------------------------------ the chalk stick (tip + direction to the tail)
  const HOLD = [0.38, 0.62, 0.69], norm3 = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  /* the chalk drawing on its own: tip on the pen, leaning with its motion (pulled along), lifted between strokes */
  function freeChalk(pen, penUp, prev) {
    const v = prev ? [pen[0] - prev[0], pen[1] - prev[1]] : [0, 0], vl = Math.hypot(v[0], v[1]), k = vl > 1e-3 ? Math.min(0.45, vl * 0.6) / vl : 0;
    return {tip: [pen[0], pen[1], 0.03 + 1.3 * (penUp || 0)], dir: norm3([HOLD[0] + v[0] * k, HOLD[1] + v[1] * k, HOLD[2]])};
  }
  const lineFrom = (a, b, u, arc) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u) + arc * Math.sin(Math.PI * u), lerp(a[2], b[2], u) + arc * 0.35 * Math.sin(Math.PI * u)];
  function chalkBack(t, from) { // after drawing him it flies home, knocks the duster's end, and rattles to rest
    const hit = [LIE.x + D.H / 2 + 0.75, 0.9, LIE.z], rest = CHALK0.tip;
    if (t < T.hit) { const u = seg(t, T.manB + 0.05, T.hit), e = easeIn(u); return {tip: lineFrom(from, hit, e, 8 * (1 - e * 0.2)), dir: norm3([Math.cos(u * 7), 0.5 + 0.4 * Math.sin(u * 7), 0.5])}; }
    const u = seg(t, T.hit, T.hit + 0.6), b = 1.6 * Math.sin(Math.PI * Math.min(1, u * 1.7)) + 0.4 * Math.sin(Math.PI * clamp01((u - 0.6) / 0.4)), a = 0.6 * Math.sin(Math.PI * u) * (1 - u);
    return {tip: [lerp(hit[0], rest[0], easeOut(u)), lerp(hit[1], rest[1], easeOut(u)) + b, lerp(hit[2], rest[2], u)], dir: [Math.cos(a), Math.sin(a), 0]};
  }
  function chalkToss(t, from) { // tossed back into the tray from his hand: lands exactly where it started
    const u = seg(t, T.toss, T.tossLand), rest = CHALK0.tip, e = easeIn(u);
    const tip = [lerp(from[0], rest[0], u), lerp(from[1], rest[1], e) + 9 * Math.sin(Math.PI * u), lerp(from[2], rest[2], u)];
    if (t > T.tossLand) tip[1] += 0.5 * Math.sin(Math.PI * seg(t, T.tossLand, T.tossLand + 0.2));
    const a = (1 - u) * 6; return {tip, dir: u >= 1 ? CHALK0.dir.slice() : norm3([Math.cos(a), Math.sin(a) * 0.5, 0.2 * (1 - u)])};
  }
  /* held: tip at the pen (or hanging from the hand), the stick running back through his 2D hand and out of the board */
  function heldChalk(hand, pen, penUp) {
    if (pen) { const d = [hand[0] - pen[0], hand[1] - pen[1], 1.9], l = Math.hypot(d[0], d[1], d[2]); return {tip: [pen[0], pen[1], 0.03 + 1.3 * (penUp || 0)], dir: norm3(d), reach: l}; }
    return {tip: [hand[0] - 0.9, hand[1] - 2.2, 1.2], dir: norm3([0.32, 0.8, 0.5])};
  }

  // ------------------------------------------------------------------ the frame
  let lastHand = null;
  function frame(ctx, t) {
    ensure(ctx); const P = CD.P2; P.begin();
    const clear = ease(seg(t, T.clearA, T.clearB)), keep = 1 - clear; // the drawings fade away at the end
    let pen = null, penUp = 0, penOwner = null;
    // ground line, drawn by the chalk on its own
    if (t >= T.lineA) { const r = P.drawing(LINE(), {x: 0, y: 0}, uOf(DRAW.line, t), {key: 'line', alpha: keep}); if (t < T.lineB) { pen = r.pen; penUp = r.penUp; penOwner = 'free'; } }
    // the lady: drawn by him, alive, wiped by the toppling duster
    if (t >= T.ladyA && t < T.slideB + 0.4) {
      const r = P.drawing(DRAW.lady.s(t), DRAW.lady.xf(t), uOf(DRAW.lady, t), {key: 'lady'});
      if (t < T.ladyB) { pen = r.pen; penUp = r.penUp; penOwner = 'man'; }
      if (t > T.slip) { const qd = wipes(T.slip, T.slideB + 0.05, t, TOP + 0.06); if (qd.length) P.erase(qd); }
    }
    // the bulb (draws, lights up)
    if (t >= T.bulbA) { const g = t >= T.glow ? ease(seg(t, T.glow, T.glow + 0.25)) : 0, r = P.drawing(DRAW.bulb.s(t), DRAW.bulb.xf(t), uOf(DRAW.bulb, t), {key: g > 0 ? 'bulbG' : 'bulb', alpha: keep});
      if (t < T.bulbB) { pen = r.pen; penUp = r.penUp; penOwner = 'man'; } if (g > 0) P.glow(BULB.x, BULB.y + 0.4, 20, g * keep * (0.9 + 0.1 * Math.sin(t * 9))); }
    // the stickman: drawn by the chalk, then alive, holding the chalk (and later the can) in his left hand
    const m = manAt(t);
    let out = null, chalk = null, canHand = null;
    if (m) {
      const holding = t >= T.reachBack && t < T.toss;
      let tipB = null, tipUp = 0;
      if (m.legPen) tipB = [legPenX(m, m.legPen), m.legPen.y];
      else if (penOwner === 'man' && pen) { tipB = pen; tipUp = penUp; }
      if (t >= T.canA && t < T.canB) { const q = penOf('can', t); if (q && q.pen) { tipB = q.pen; tipUp = q.penUp; } }
      if (holding && tipB) { const g = gripFor(m, tipB); K.reach(m.pose, 'l', fig(g[0], g[1], m.at.floor).concat([m.pose.p[I.lShoulder * 3 + 2]]), {weight: 1}); }
      if (t >= T.reachA && t < T.liftB + 0.06) reachIK(m, t);
      if (t >= T.pickA - 0.3 && t < T.putB + 0.3) { const g = handTarget(t), w = t < T.pickA ? ease(seg(t, T.pickA - 0.3, T.pickA)) : 1;
        K.reach(m.pose, 'l', fig(g[0], g[1], m.at.floor).concat([m.pose.p[I.lShoulder * 3 + 2]]), {weight: w}); if (t >= T.pickA) canHand = handOf(m, 'l'); }
      out = P.stickman(m.pose, m.at, m.st);
      if (m.st.reveal != null && m.st.reveal < 1 && out.pen) { pen = CD.bd(out.pen[0], out.pen[1]); penUp = out.penUp || 0; penOwner = 'free'; }
      if (t >= T.lieA && t < T.drop) { const qd = wipes(T.scrubA - 0.1, T.scrubB, t); if (qd.length) P.erase(qd); } // the brush wipes his feet off as it scrubs
      const lh = out.lHand ? CD.bd(out.lHand.x, out.lHand.y) : null; if (lh) lastHand = lh;
      if (holding && lh) chalk = heldChalk(lh, tipB, tipUp);
      update3DArm(t, out);
    } else update3DArm(t, null);
    // the oil can (drawn by him; then in his hand, on top of him), the oil
    let canXF = null;
    if (t >= T.canA) {
      canXF = canXf(t, canHand);
      if (t >= T.putA) { const u = ease(seg(t, T.putA, T.putB)); canXF = {x: lerp(canXF.x, CAN_DOWN.x, u), y: lerp(canXF.y, CAN_DOWN.y, u), rot: canXF.rot * (1 - u), sx: CAN.s, sy: CAN.s}; }
      const r = P.drawing(DRAW.can.s(t), canXF, uOf(DRAW.can, t), {key: 'can', alpha: keep}); if (t < T.canB) { pen = r.pen; penUp = r.penUp; penOwner = 'man'; }
    }
    const ps = pourState(t, t < T.putA ? canXF : null);
    for (const d of ps.drops) P.drawing(P.drop(0.42), {x: d[0], y: d[1]}, 1, {alpha: keep, ease: false});
    const pw = t >= T.pourA ? (t < T.pourB + 0.2 ? ps.w : PUD_W) : 0;
    if (pw > 0.4) P.drawing(P.puddle(pw), {x: PUD_X, y: TOP - 0.1}, 1, {alpha: keep, ease: false});
    if (t >= T.peel && t < T.gone + 0.6) fallingMan(t); else X3.man.visible = false;
    // chalk dust drifting down as the drawings fade
    if (clear > 0 && clear < 1) for (let i = 0; i < 90; i++) {
      const src = i < 60 ? [LINE_X0 + CD.hash(i, 3) * (LINE_X1 - LINE_X0), GY] : i < 75 ? [BULB.x + (CD.hash(i, 3) - 0.5) * 6, BULB.y - 3 + CD.hash(i, 4) * 6] : [CAN_DOWN.x + (CD.hash(i, 3) - 0.5) * 8, CAN_DOWN.y + CD.hash(i, 4) * 6];
      const f = clamp01(clear * 1.3 - CD.hash(i, 4) * 0.3), y = src[1] - 30 * f * f; if (f > 0 && y > 0.3) P.dot(src[0], y, 0.09 + CD.hash(i, 5) * 0.08, {alpha: 0.6 * (1 - f)});
    }
    P.end(W3.boardCanvas.getContext('2d')); W3.boardTex.needsUpdate = true;
    // the bulb's light
    W3.lights.bulb.intensity = t >= T.glow ? 1.4 * ease(seg(t, T.glow, T.glow + 0.25)) * keep : 0; W3.lights.bulb.position.set(BULB.x, BULB.y, 8);
    // the duster
    CD.poseDuster(DK, dusterAt(t));
    // the chalk stick
    const c = chalkAt(t, pen, penUp, penOwner, chalk);
    CD.resolveChalk(c.tip, c.dir); CD.placeChalk(W3.chalk, c.tip, c.dir);
    W3.R.render(W3.S, W3.cam);
    CD.composite(ctx, W3);
  }
  /* where the chalk is when it is not in his hand */
  function chalkAt(t, pen, penUp, owner, held) {
    if (held) return held;
    if (t < T.lift) return {tip: CHALK0.tip.slice(), dir: CHALK0.dir.slice()};
    if (t < T.lineA) { const u = seg(t, T.lift, T.lineA), e = ease(u), b = [LINE_X0, GY + 0.1, 0.03];
      return {tip: lineFrom(CHALK0.tip, b, e, 10), dir: norm3(mixA([1, 0.05, 0.1], HOLD, e))}; }
    if (owner === 'free' && pen) return freeChalk(pen, penUp, penBefore(t));
    if (t < T.manA) { const u = seg(t, T.lineB, T.manA), a = [LINE_X1, GY + 0.1, 0.03], b = manStartPen(); return {tip: lineFrom(a, [b[0], b[1], 0.03], ease(u), 3), dir: HOLD}; }
    if (t < T.grab) { const from = manEndPen(); if (t < T.manB + 0.05) return {tip: [from[0], from[1], 0.03], dir: HOLD}; return chalkBack(t, [from[0], from[1], 0.03]); }
    if (t >= T.grab && t < T.reachBack) return reachChalk(t, lastHand);
    if (t >= T.toss) return chalkToss(t, tossFrom());
    return {tip: CHALK0.tip.slice(), dir: CHALK0.dir.slice()};
  }
  // the pen a moment ago (for the free chalk's lean), and where the stickman's drawing starts and ends
  function penBefore(t) {
    const tt = t - 1 / 30;
    if (tt >= T.lineA && tt < T.lineB) { const q = penOf('line', tt); return q && q.pen; }
    if (tt >= T.manA && tt < T.manB) return revealPen(tt);
    return null;
  }
  let SCR = null; const scratch = () => (SCR || (SCR = CD.cvs(CD.B.W, CD.B.H).getContext('2d')));
  const REVEAL_STYLE = {ink: '#fff', bg: '#000', width: 3.3, gap: 0.32, shadow: false, boil: 0, swell: 0.06, hair: 'none', smear: false};
  const revealCache = new Map();
  function revealDraw(t) { // the stickman's own pen during his reveal (from a quiet draw into a scratch canvas)
    const m = manAt(t); if (!m) return null;
    return K.draw(scratch(), m.pose, {x: CD.cv(m.at.x, 0)[0], y: CD.cv(0, m.at.floor)[1], s: m.at.k * CD.B.px, yaw: 0}, Object.assign({}, REVEAL_STYLE, m.st), 3, null);
  }
  function revealPen(t) { const k = t.toFixed(3); if (revealCache.has(k)) return revealCache.get(k); const o = revealDraw(t), r = o && o.pen ? CD.bd(o.pen[0], o.pen[1]) : null; revealCache.set(k, r); return r; }
  const manStartPen = () => revealPen(T.manA + 0.004) || [S0, TOP + 40];
  const manEndPen = () => revealPen(T.manB - 0.004) || [S0, TOP + 2];
  function tossFrom() { const h = handAt(T.toss); return [h[0], h[1], 1.5]; }
  const handCache = new Map();
  function handAt(t) { const k = t.toFixed(3); if (handCache.has(k)) return handCache.get(k); const m = manAt(t); const h = m ? handOf(m, 'l') : [S2, TOP + 20]; handCache.set(k, h); return h; }
  const viewOf = m => ({x: CD.cv(m.at.x, 0)[0], y: CD.cv(0, m.at.floor)[1], s: m.at.k * CD.B.px, yaw: 0});
  /* a hand's board position for a pose (wrist->finger, like the renderer's hand dot) */
  function handOf(m, sd) { const pr = K.project(m.pose, viewOf(m)), w = I[sd + 'Wrist'], f = I[sd + 'Finger'];
    return CD.bd(pr[w * 3] + (pr[f * 3] - pr[w * 3]) * 0.42, pr[w * 3 + 1] + (pr[f * 3 + 1] - pr[w * 3 + 1]) * 0.42); }
  function jointOf(m, name) { const pr = K.project(m.pose, viewOf(m)), j = I[name]; return CD.bd(pr[j * 3], pr[j * 3 + 1]); }
  /* the grip for drawing at tip: a little way from the pen towards his shoulder */
  function gripFor(m, tip) {
    const sh = jointOf(m, 'lShoulder'), d = [sh[0] - tip[0], sh[1] - tip[1]], l = Math.hypot(d[0], d[1]) || 1, g = Math.min(3.0, l * 0.3);
    return [tip[0] + d[0] / l * g, tip[1] + d[1] / l * g];
  }
  /* where his left hand goes while he handles the can: to its handle on the board, then held out to pour, then down at his right */
  function handTarget(t) {
    const grip = CD.P2.xfPt({x: CAN.x, y: CAN.y, sx: CAN.s, sy: CAN.s, rot: 0}, CD.P2.OIL.grip), out = [PUD_X + 4.1, TOP + 26.8], down = CD.P2.xfPt({x: CAN_DOWN.x, y: CAN_DOWN.y, sx: CAN.s, sy: CAN.s, rot: 0}, CD.P2.OIL.grip);
    let h = mixA(grip, out, ease(seg(t, T.pickB, T.pourA + 0.1)));
    if (t >= T.putA) h = mixA(h, down, ease(seg(t, T.putA, T.putB)));
    return h;
  }
  function legPenX(m, lp) {
    const kn = jointOf(m, lp.side + 'Knee'), an = jointOf(m, lp.side + 'Ankle'), to = jointOf(m, lp.side + 'Toe');
    if (lp.y >= an[1]) { const u = clamp01((kn[1] - lp.y) / Math.max(0.1, kn[1] - an[1])); return lerp(kn[0], an[0], u); }
    return lerp(an[0], to[0], clamp01((an[1] - lp.y) / 0.9));
  }
  /* The reach: crouched, his left arm reaches down to the foot of the board; from his hand a 3D chalk arm comes out of
     the board, over the rail and into the tray to the stick, takes it, and draws back into his 2D hand with it. */
  function reachIK(m, t) {
    const w = ease(seg(t, T.reachA + 0.1, T.reachOut)) * (1 - ease(seg(t, T.reachBack, T.liftB + 0.05)));
    K.reach(m.pose, 'l', fig(GRIP[0] - 1.1, TOP + 1.0, m.at.floor).concat([m.pose.p[I.lShoulder * 3 + 2]]), {weight: w});
  }
  const armPath = W => new T3.CatmullRomCurve3([V3(W[0], W[1], 0.05), V3(W[0] + 0.35, W[1] - 1.1, 1.5), V3(lerp(W[0], GRIP[0], 0.6), 0.9, 3.4), V3(GRIP[0], GRIP[1] + 0.1, GRIP[2])], false, 'centripetal');
  const armOut = t => t < T.grab ? ease(seg(t, T.reachOut, T.reachOut + 0.42)) : 1 - ease(seg(t, T.grab + 0.08, T.reachBack));
  function update3DArm(t, out) {
    const show = out && out.lHand && t >= T.reachOut && t < T.reachBack && armOut(t) > 0.02; X3.arm.visible = X3.hand.visible = !!show; if (!show) return;
    const W = CD.bd(out.lHand.x, out.lHand.y), g = armOut(t), pts = armPath(W).getSpacedPoints(40).slice(0, Math.max(2, Math.round(40 * g) + 1));
    if (X3.arm.geometry) X3.arm.geometry.dispose(); X3.arm.geometry = new T3.TubeGeometry(new T3.CatmullRomCurve3(pts, false, 'centripetal'), 24, 0.43, 10, false);
    X3.hand.position.copy(pts[pts.length - 1]);
  }
  /* the stick while he takes it: in the tray, then riding in the 3D hand back up into his 2D hand */
  function reachChalk(t, W) {
    if (t < T.grab || !W) return {tip: CHALK0.tip.slice(), dir: CHALK0.dir.slice()};
    const h = armPath(W).getPointAt(clamp01(armOut(t))), held = heldChalk(W, null), k = ease(seg(t, T.reachBack - 0.25, T.reachBack));
    const dir = norm3(mixA([1, 0, 0], held.dir, ease(seg(t, T.grab + 0.1, T.reachBack)))), mid = [h.x, h.y - 0.72, h.z];
    return {tip: mixA([mid[0] - dir[0] * 4.5, mid[1] - dir[1] * 4.5, mid[2] - dir[2] * 4.5], held.tip, k), dir: norm3(mixA(dir, held.dir, k))};
  }
  /* He peels off the board as 3D chalk (his drawing at the slip, laid on the board), tips out over the tray and drops out of frame. */
  let PEELED = null;
  function fallingMan(t) {
    if (!PEELED) { const m = manAt(T.peel - 1e-3); const J = {}; K.NAMES.forEach(n => { J[n] = jointOf(m, n); }); PEELED = J; }
    const J = PEELED, f = t - T.peel, cx = (J.lHip[0] + J.rHip[0]) / 2, cy = (J.lHip[1] + J.rHip[1]) / 2;
    const z = 0.4 + 46 * f, y = 8 * f - 0.5 * 980 * 0.62 * f * f, tilt = Math.min(1.4, f * 2.8), spin = -f * 2.2;
    const M = new T3.Matrix4().compose(V3(cx - 6 * f, cy + y, z), new T3.Quaternion().setFromEuler(new T3.Euler(-tilt, 0, spin, 'XYZ')), V3(1, 1, 1));
    const P = n => V3(J[n][0] - cx, J[n][1] - cy, 0).applyMatrix4(M);
    const tube = (mesh, pts) => { if (mesh.geometry) mesh.geometry.dispose(); mesh.geometry = new T3.TubeGeometry(new T3.CatmullRomCurve3(pts, false, 'centripetal'), 16, 0.42, 8, false); };
    const pel = V3((J.lHip[0] + J.rHip[0]) / 2 - cx, (J.lHip[1] + J.rHip[1]) / 2 - cy, 0).applyMatrix4(M);
    tube(X3.tubes[0], [pel, P('spine'), P('chest'), P('neck')]);
    tube(X3.tubes[1], [P('chest'), P('lElbow'), P('lWrist')]); tube(X3.tubes[2], [P('chest'), P('rElbow'), P('rWrist')]);
    tube(X3.tubes[3], [pel, P('lKnee'), P('lAnkle')]); tube(X3.tubes[4], [pel, P('rKnee'), P('rAnkle')]);
    tube(X3.tubes[5], [P('lAnkle'), P('lToe')]); tube(X3.tubes[6], [P('rAnkle'), P('rToe')]);
    const hc = V3((J.head[0] + J.headTop[0]) / 2 - cx, (J.head[1] + J.headTop[1]) / 2 - cy, 0).applyMatrix4(M);
    X3.head.position.copy(hc); X3.head.quaternion.setFromRotationMatrix(M); X3.head.scale.setScalar(16 * SK * 0.95);
    X3.eyes.forEach((e, i) => { e.position.copy(V3((J.head[0] + J.headTop[0]) / 2 - cx + (i ? 1.3 : -1.3), (J.head[1] + J.headTop[1]) / 2 - cy + 0.6, 0.3).applyMatrix4(M)); e.quaternion.copy(X3.head.quaternion); });
    X3.hands.forEach((h, i) => h.position.copy(P(i ? 'rWrist' : 'lWrist')));
    X3.man.visible = true;
  }

  // ------------------------------------------------------------------ sound (real recordings, quiet and sparse)
  const EV = [];
  const S = (t, src, o = {}) => EV.push(Object.assign({t, src}, o));
  let chalkVar = 0;
  const stroke = (t, d, g = -2, pan = 0) => { const offs = [4.4, 5.6, 6.9, 8.2, 9.4, 10.6, 11.8, 12.9]; S(t, 'chalk_c', {ss: offs[chalkVar++ % offs.length], d: Math.max(0.07, d), g, fi: 0.015, fo: Math.min(0.06, d * 0.4), pan}); };
  const tap = (t, g = -10, rate = 1, pan = 0) => S(t, 'chalk_tap', {d: 0.35, g, rate, pan});
  const knock = (t, g = -8, rate = 1, pan = 0) => S(t, 'clatter_a', {ss: 0.44, d: 0.22, g, rate, pan});
  const panX = x => Math.max(-0.8, Math.min(0.8, (x - SHOT.x) / 30));
  /* chalk strokes of a drawing: one sound per stroke, as long as the stroke, panned where it is drawn */
  function drawingSound(name, g) { // strokes close together run into one sound (a scribble), tiny flicks and dots are silent
    const d = DRAW[name], tt = d.t, L = tt[1] - tt[0], xf = d.xf(tt[0]), groups = [];
    for (const s of CD.P2.strokeTimes(d.s(tt[0] + 0.01), {key: d.key})) { if (s.dot || s.len < 0.6) continue; const a = tt[0] + s.u0 * L, b = tt[0] + s.u1 * L, last = groups[groups.length - 1];
      if (last && a - last[1] < 0.07) last[1] = b; else groups.push([a, b]); }
    for (const [a, b] of groups) stroke(a, (b - a) * 0.95, g, panX(xf.x)); }
  /* the stickman's reveal: strokes are where the pen is down */
  function revealSound() {
    let on = null; const dt = 1 / 60;
    for (let t = T.manA; t <= T.manB; t += dt) { const o = revealDraw(t), down = o && o.pen && !(o.penUp > 0.05);
      if (down && on == null) on = t; if (!down && on != null) { stroke(on, t - on, -3, panX(S0)); on = null; } }
    if (on != null) stroke(on, T.manB - on, -3, panX(S0));
  }
  function buildSound() {
    tap(T.lift, -14, 1.1, panX(8));
    stroke(T.lineA, T.lineB - T.lineA, -1, 0);
    revealSound();
    knock(T.hit, -6, 1.15, panX(2)); tap(T.hit + 0.22, -14, 1.2, panX(4)); tap(T.hit + 0.48, -18, 1.25, panX(5));
    knock(T.tipB, -12, 0.8, panX(-14)); stroke(T.legsA, 0.25, -10, panX(-16)); stroke(T.legsA + 0.28, 0.22, -10, panX(-16)); stroke(T.faceA, 0.35, -10, panX(-16)); stroke(T.faceA + 0.4, 0.3, -11, panX(-16));
    knock(T.hopA + 0.22, -16, 1.4, panX(-14)); knock(T.hopB, -13, 1.1, panX(X1));
    for (let i = 1; i < 10; i += 2) tap(T.marchA + (i + 0.85) * (T.marchB - T.marchA) / 10, -23, 0.8, panX(lerp(X1, SCRUB_X, i / 9)));
    S(T.scrubA, 'eraser', {ss: 0.5, d: T.scrubB - T.scrubA, g: -2, loop: true, fi: 0.05, fo: 0.15, pan: panX(SCRUB_X)});
    tap(T.backB - 0.25, -22, 0.8, panX(BACK_X)); tap(T.drop + 0.16, -12, 0.75, panX(S0));
    knock(T.shove, -12, 1.25, panX(BACK_X)); S(T.shove + 0.05, 'eraser', {ss: 1.2, d: 0.85, g: -9, fo: 0.3, pan: panX(-10)});
    knock(T.grab, -15, 1.5, panX(GRIP[0])); stroke(T.drawLA, T.drawLB - T.drawLA, -5, panX(S0)); stroke(T.drawRA, T.drawRB - T.drawRA, -5, panX(S2)); tap(T.land, -15, 0.8, panX(S2));
    for (let i = 0; i < 5; i += 2) tap(T.rushA + (i + 0.8) * (T.rushB - T.rushA) / 5, -23, 0.85, panX(lerp(X2, RUSH_X, i / 4)));
    drawingSound('lady', -4);
    for (let i = 1; i < 4; i += 2) tap(T.approachA + (i + 0.8) * (T.approachB - T.approachA) / 4, -25, 0.9, panX(lerp(RUSH_X, APP_X, i / 3)));
    S(T.slip, 'eraser', {ss: 0.55, d: 0.75, g: -3, rate: 1.2, fo: 0.25, pan: panX(LADY_X)}); knock(T.landSlip, -12, 0.9, panX(LADY_X));
    for (let i = 1; i < 8; i += 2) tap(T.bullA + (i + 0.8) * (T.bullB - T.bullA) / 8, -23, 0.8, panX(lerp(-3, BULL_X, i / 7)));
    for (let i = 0; i < 3; i++) S(T.scrapeA + 0.55 + i * 0.95, 'eraser', {ss: 0.6, d: 0.32, g: -12, rate: 0.9, fo: 0.1, pan: panX(BULL_X)});
    drawingSound('bulb', -5); S(T.glow, 'clatter_a', {ss: 0.47, d: 0.12, g: -27, rate: 2.4, pan: panX(BULB.x)});
    drawingSound('can', -5);
    knock(T.tossLand, -10, 1.6, panX(CHALK0.tip[0] + 4)); tap(T.tossLand + 0.2, -16, 1.3, panX(CHALK0.tip[0] + 4));
    S(T.pourA + 0.3, 'pour', {ss: 0.1, d: 1.2, g: -10, rate: 0.75, fi: 0.1, fo: 0.3, pan: panX(PUD_X)});
    for (let i = 1; i < 8; i += 2) tap(T.chargeA + (i + 0.7) * (T.slipD - T.chargeA) / 8, -19, 0.75, panX(lerp(BULL_X, PUD_X - 6, i / 7)));
    S(T.slipD, 'eraser', {ss: 0.58, d: 0.35, g: -6, rate: 1.4, fo: 0.15, pan: panX(PUD_X - 5)}); S(T.landD - 0.02, 'clatter_b', {ss: 0.86, d: 0.75, g: -7, fo: 0.3, pan: panX(LIE.x)});
    tap(T.putB, -19, 0.8, panX(CAN_DOWN.x)); tap(T.stepA + 0.3, -21, 0.85, panX(S2 - 3));
    S(T.slipM, 'eraser', {ss: 0.58, d: 0.25, g: -12, rate: 1.6, fo: 0.1, pan: panX(PUD_X + 3)}); S(T.gone - 0.05, 'clatter_b', {ss: 3.12, d: 0.5, g: -13, rate: 0.85, fo: 0.25, pan: panX(PUD_X + 3)});
    S(T.clearA, 'sand', {ss: 0.3, d: T.clearB - T.clearA, g: -19, fi: 0.4, fo: 0.8});
    EV.sort((a, b) => a.t - b.t);
  }

  G.ChalkDuster = {
    duration: DUR, events: EV,
    init(lib) { K.load(lib); if (!EV.length) buildSound(); return {duration: DUR, events: EV}; },
    frame(ctx, t) { frame(ctx, Math.max(0, Math.min(DUR - 1e-4, t))); },
    T, dusterAt, manAt, _dbg: {wipes, ladyQ, ladyXf, LADY_X, TOP},
  };
})(window);
