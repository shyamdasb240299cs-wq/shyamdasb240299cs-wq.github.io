/* Duster model sheet: still set-ups, one per whole second (frame(ctx, t) shows set-up round(t)).
   Turnaround, the lying start pose, expressions, scale on the board, and a wiping pose. */
(function (G) {
  'use strict';
  const CD = G.CD, K = G.Stickman, T = G.THREE;
  let W3 = null, DK = null, idle = null;
  const GY = 12, TOP = GY + 0.39, ANK = TOP + 0.31;            // ground line, its top, the duster's ankle height
  const STAND = {y: ANK + 13.85, z: 3.2};
  function ensure(ctx) {
    const SC = Math.abs(ctx.getTransform().a) || 1, RW = Math.round(1080 * SC), RH = Math.round(1920 * SC);
    if (W3 && W3.RW === RW) return;
    W3 = CD.makeWorld(RW, RH); DK = CD.buildDuster(W3.S); CD.P2.init(W3);
  }
  const relaxed = () => ({armL: {hand: [5.4, -5.6, 1.4], pole: [0.6, -1, -0.3]}, armR: {hand: [-5.4, -5.6, 1.4], pole: [-0.6, -1, -0.3]}});
  const feet = (x, z = 4.6) => ({legL: {foot: [x + 1.9, ANK, z]}, legR: {foot: [x - 1.9, ANK, z]}});
  const stand = (x, o = {}) => Object.assign({x, y: STAND.y, z: STAND.z, face: {}}, relaxed(), feet(x, o.footZ || 4.6), o);
  const close = (x, extra) => ({shot: {x, y: STAND.y + 2.4, h: 19}, duster: stand(x, extra), line: true});
  const SETUPS = [
    () => ({shot: {x: -2, y: 21, h: 38}, line: true, duster: stand(-2, {face: {mouth: {shape: 'smile', smile: 0.5}}})}),
    () => ({shot: {x: -2, y: 21, h: 38, pan: -24}, line: true, duster: stand(-2, {yaw: 30, z: 4.6, face: {gaze: [0.4, 0], mouth: {shape: 'smile', smile: 0.6}}})}),
    () => ({shot: {x: -2, y: 21, h: 38}, line: true, duster: stand(-2, {yaw: 90, z: 4.0, face: {gaze: [0, 0]}})}),
    () => ({shot: {x: -2, y: 21, h: 38}, line: true, duster: stand(-2, {yaw: 180, z: 4.0, face: {}})}),
    () => ({shot: {x: -12, y: 8, h: 40}, line: true, duster: {x: -14, y: 0.88, z: 5.3, q: [CD.DQ.lying.x, CD.DQ.lying.y, CD.DQ.lying.z, CD.DQ.lying.w], grow: 0, face: {lid: [1, 1], mouth: {shape: 'o', open: 0.1}}}}),
    () => close(-2, {face: {lid: [0.8, 0.8], brow: [-0.2, -0.2], mouth: {shape: 'o', open: 0.12}}}),
    () => close(-2, {face: {lid: [-0.1, -0.1], pupil: 0.78, brow: [1, 1], mouth: {shape: 'o', open: 0.85}}}),
    () => close(-2, {red: 0.55, face: {lid: [0.46, 0.46], tilt: [-22, -22], brow: [-0.7, -0.7], gaze: [0.25, 0], mouth: {shape: 'grin', open: 0.5}}}),
    () => close(-2, {face: {heart: 1, beat: 0.4, brow: [0.8, 0.8], tilt: [10, 10], pucker: 1, mouth: {shape: 'smile', blush: 1}}}),
    () => close(-2, {face: {lid: [0.38, 0.55], brow: [0.7, -0.25], tilt: [4, -12], gaze: [-0.5, 0.1], mouth: {shape: 'smirk', smile: 0.55}}}),
    () => close(-2, {sy: 1.06, face: {lid: [1, 1], brow: [0.6, 0.6], tilt: [12, 12], mouth: {shape: 'yawn', open: 1}}}),
    () => ({shot: {x: -7, y: 25, h: 72}, line: true, stick: true, lady: true, duster: stand(-6, {face: {gaze: [0.5, 0], mouth: {shape: 'smile', smile: 0.4}}})}),
    () => ({shot: {x: 5, y: 17, h: 34}, line: true, wipe: true, duster: Object.assign(stand(4, {y: STAND.y - 5.4, z: 2.9, roll: 6, sx: 1.03, sy: 0.96,
      face: {lid: [0.38, 0.38], tilt: [-16, -16], brow: [-0.4, -0.4], gaze: [-0.3, -0.35], mouth: {shape: 'grin', open: 0.2}}}),
      {armL: {hand: [6.2, 4.2, 1.8], pole: [0.8, -0.6, -0.2]}, armR: {hand: [-6.2, 4.6, 1.8], pole: [-0.8, -0.6, -0.2]}}, {legL: {foot: [4 + 4.2, ANK, 4.4], pole: [1, 0.2, 0.4]}, legR: {foot: [4 - 4.2, ANK, 4.4], pole: [-1, 0.2, 0.4]}})}),
  ];
  G.DusterSheet = {
    init(lib) { K.load(lib); idle = K.sample('idle', 0.5); return {duration: SETUPS.length, events: []}; },
    duration: 13, events: [],
    frame(ctx, t) {
      ensure(ctx); const s = SETUPS[Math.max(0, Math.min(SETUPS.length - 1, Math.round(t)))]();
      const P2 = CD.P2; P2.begin();
      if (s.line) P2.drawing(P2.ground(-40, 40, GY), {x: 0, y: 0}, 1, {key: 'ground'});
      if (s.stick) P2.stickman(idle, {x: 10, floor: TOP, k: 0.26}, {face: 'happy'});
      if (s.lady) P2.drawing(P2.lady({gaze: [0.6, 0]}), {x: -23, y: TOP}, 1, {key: 'lady'});
      if (s.wipe) { // a scribble, wiped where the brush has passed
        const pts = []; for (let i = 0; i <= 40; i++) pts.push([-3 + i * 0.42, TOP + 3 + Math.sin(i * 1.7) * 2.6 + (i % 3) * 0.4]);
        P2.drawing([{pts, w: 0.6, raw: true}], {x: 0, y: 0}, 1);
        const quads = []; for (let k = 0; k <= 10; k++) quads.push(CD.brushQuad({x: 4 + 3 - k * 0.6, y: STAND.y - 5.4, z: 2.9, roll: 6 - k, sx: 1.03, sy: 0.96}).map(p => [p[0], p[1]]));
        P2.erase(quads, 0.93); P2.smudge(quads, 1);
      }
      P2.end(W3.boardCanvas.getContext('2d')); W3.boardTex.needsUpdate = true;
      W3.lights.bulb.intensity = 0;
      CD.poseDuster(DK, s.duster);
      CD.placeChalk(W3.chalk, [2.5, -1.3, 4.6], [1, 0.02, 0]);
      W3.box.position.set(-28, -2.0, 4.8);
      W3.boxChalks.forEach((c, k) => { c.position.set(-3.2 + k * 1.28, 4.5 + (k % 3) * 0.5, -1.2 + (k % 2) * 1.8); c.rotation.set(0.05 * (k % 2 ? 1 : -1), 0, (k - 2.5) * 0.04); });
      CD.setShot(W3.cam, s.shot);
      W3.R.render(W3.S, W3.cam);
      ctx.drawImage(W3.R.domElement, 0, 0, 1080, 1920);
    },
  };
})(window);
