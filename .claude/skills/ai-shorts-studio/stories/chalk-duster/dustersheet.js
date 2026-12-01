/* Duster model sheet: still set-ups, one per whole second (frame(ctx, t) shows set-up round(t)).
   Turnaround, the lying start pose, chalk-face expressions, scale on the board, wiping, and a fibre close-up. */
(function (G) {
  'use strict';
  const CD = G.CD, K = G.Stickman;
  let W3 = null, DK = null, idle = null;
  const GY = 12, TOP = GY + 0.39, ANK = TOP + 0.31;            // ground line, its top, the duster's ankle height
  const STAND = {y: ANK + 13.75, z: 3.05};
  function ensure(ctx) {
    const SC = Math.abs(ctx.getTransform().a) || 1, RW = Math.round(1080 * SC), RH = Math.round(1920 * SC);
    if (W3 && W3.RW === RW) return;
    W3 = CD.makeWorld(RW, RH); DK = CD.buildDuster(W3.S); CD.P2.init(W3);
  }
  const relaxed = () => ({armL: {hand: [5.0, -5.4, 1.4], pole: [0.6, -1, -0.3]}, armR: {hand: [-5.0, -5.4, 1.4], pole: [-0.6, -1, -0.3]}});
  const feet = (x, z = 4.4) => ({legL: {foot: [x + 1.8, ANK, z]}, legR: {foot: [x - 1.8, ANK, z]}});
  const FACE = {smile: {mouth: {shape: 'arc', curve: 0.6}}};
  const stand = (x, o = {}) => Object.assign({x, y: STAND.y, z: STAND.z, face: FACE.smile}, relaxed(), feet(x), o);
  const close = (x, face, extra = {}) => ({shot: {x, y: STAND.y + 2.2, h: 19}, duster: stand(x, Object.assign({face}, extra)), line: true});
  const SETUPS = [
    () => ({shot: {x: -2, y: 21, h: 36}, line: true, duster: stand(-2)}),
    () => ({shot: {x: -2, y: 21, h: 36, pan: -24}, line: true, duster: stand(-2, {yaw: 30, z: 4.6, face: {gaze: [0.4, 0], mouth: {shape: 'arc', curve: 0.6}}})}),
    () => ({shot: {x: -2, y: 21, h: 36}, line: true, duster: stand(-2, {yaw: 90, z: 4.2})}),
    () => ({shot: {x: -2, y: 21, h: 36}, line: true, duster: stand(-2, {yaw: 180, z: 3.6})}),
    () => ({shot: {x: -12, y: 6, h: 34}, line: true, duster: {x: -12, y: 0.76, z: 5.3, q: [CD.DQ.lying.x, CD.DQ.lying.y, CD.DQ.lying.z, CD.DQ.lying.w], grow: 0, face: {reveal: 0}}}),
    () => close(-2, {closed: 1, mouth: {shape: 'o', open: 0.05}}),
    () => close(-2, {pupil: 0.8, browY: [1, 1], brows: true, mouth: {shape: 'o', open: 0.8}}),
    () => close(-2, {browY: [-0.4, -0.4], browTilt: [-26, -26], brows: true, mouth: {shape: 'grin', open: 0.4, curve: 0.2}}),
    () => close(-2, {heart: 1, beat: 0.4, blush: 1, mouth: {shape: 'pucker'}}),
    () => close(-2, {closed: 0, open: 1, browY: [0.8, -0.3], browTilt: [6, -10], brows: true, gaze: [-0.6, 0], mouth: {shape: 'smirk', curve: 0.55}}),
    () => close(-2, {closed: 1, browY: [0.6, 0.6], brows: true, mouth: {shape: 'yawn', open: 1}}, {sy: 1.05}),
    () => ({shot: {x: -7, y: 25, h: 70}, line: true, stick: true, lady: true, duster: stand(-6, {face: {gaze: [0.5, 0], mouth: {shape: 'arc', curve: 0.5}}})}),
    () => ({shot: {x: 5, y: 17, h: 34}, line: true, wipe: true, duster: Object.assign(stand(4, {y: STAND.y - 5.0, z: 2.8, roll: 6, sx: 1.02, sy: 0.97,
      face: {browY: [-0.3, -0.3], browTilt: [-18, -18], brows: true, gaze: [-0.3, -0.4], mouth: {shape: 'grin', open: 0.25, curve: 0.3}}}),
      {armL: {hand: [5.9, 4.4, 1.8], pole: [0.8, -0.6, -0.2]}, armR: {hand: [-5.9, 4.8, 1.8], pole: [-0.8, -0.6, -0.2]}}, {legL: {foot: [4 + 4.0, ANK, 4.2], pole: [1, 0.2, 0.4]}, legR: {foot: [4 - 4.0, ANK, 4.2], pole: [-1, 0.2, 0.4]}})}),
    () => ({shot: {x: -3.6, y: STAND.y - 1, h: 10}, line: true, duster: stand(-2, {yaw: 90, z: 4.2})}),
  ];
  G.DusterSheet = {
    init(lib) { K.load(lib); idle = K.sample('idle', 0.5); return {duration: SETUPS.length, events: []}; },
    duration: 14, events: [],
    frame(ctx, t) {
      ensure(ctx); const s = SETUPS[Math.max(0, Math.min(SETUPS.length - 1, Math.round(t)))]();
      const P2 = CD.P2; P2.begin();
      if (s.line) P2.drawing(P2.ground(-40, 40, GY), {x: 0, y: 0}, 1, {key: 'ground'});
      if (s.stick) P2.stickman(idle, {x: 10, floor: TOP, k: 0.26}, {face: 'happy'});
      if (s.lady) P2.drawing(P2.lady({gaze: [0.6, 0], smile: 0.8}), {x: -21, y: TOP}, 1, {key: 'lady'});
      if (s.wipe) {
        const pts = []; for (let i = 0; i <= 40; i++) pts.push([-3 + i * 0.42, TOP + 3 + Math.sin(i * 1.7) * 2.6 + (i % 3) * 0.4]);
        P2.drawing([{pts, w: 0.6, raw: true}], {x: 0, y: 0}, 1);
        const quads = []; for (let k = 0; k <= 10; k++) quads.push(CD.brushQuad({x: 4 + 3 - k * 0.6, y: STAND.y - 5.0, z: 2.8, roll: 6 - k, sx: 1.02, sy: 0.97}).map(p => [p[0], p[1]]));
        P2.erase(quads); P2.smudge(quads, 1);
      }
      P2.end(W3.boardCanvas.getContext('2d')); W3.boardTex.needsUpdate = true;
      W3.lights.bulb.intensity = 0;
      CD.poseDuster(DK, s.duster);
      CD.placeChalk(W3.chalk, [2.5, -1.28, 4.6], [1, 0, 0]);
      W3.box.position.set(-28, -2.0, 4.8);
      W3.boxChalks.forEach((c, k) => { c.position.set(-3.2 + k * 1.28, 4.5 + (k % 3) * 0.5, -1.2 + (k % 2) * 1.8); c.rotation.set(0.05 * (k % 2 ? 1 : -1), 0, (k - 2.5) * 0.04); });
      CD.setShot(W3.cam, s.shot);
      W3.R.render(W3.S, W3.cam);
      ctx.drawImage(W3.R.domElement, 0, 0, 1080, 1920);
    },
  };
})(window);
