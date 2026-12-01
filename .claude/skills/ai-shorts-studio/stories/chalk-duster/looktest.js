/* Look test (looktest.js) for the set at the story's locked camera: t picks a set-up (0 = the opening frame; 1 = the duster up on
   the line with a face and limbs next to the stickman, the chalk drawing; 2 = close crop material check). */
(function (G) {
  'use strict';
  const CD = G.CD, K = G.Stickman; let W3 = null, DK = null;
  const SHOT = {x: -6, y: 23.5, h: 92, tilt: 2.5}, D = CD.DUSTER, TRAY = CD.TRAY.floor, GY = 4.5, TOP = GY + 0.39, ANK = TOP + 0.31;
  function ensure(ctx) { const SC = Math.abs(ctx.getTransform().a) || 1, RW = Math.round(1080 * SC), RH = Math.round(1920 * SC); if (W3 && W3.RW === RW) return;
    W3 = CD.makeWorld(RW, RH); DK = CD.buildDuster(W3.S, W3.M); CD.P2.init(W3); CD.setShot(W3.cam, SHOT); }
  G.ChalkLookTest = {duration: 3, events: [],
    init(lib) { K.load(lib); return {duration: 3, events: []}; },
    frame(ctx, t) {
      ensure(ctx); const P2 = CD.P2; P2.begin();
      const s = Math.floor(t);
      if (s >= 1) { P2.drawing(P2.ground(-21, 18.5, GY), {x: 0, y: 0}, 1, {key: 'line'});
        const pose = K.place(K.sample('idle', 0.5), 0, 0); P2.stickman(pose, {x: 5, floor: TOP, k: 0.26}, {face: 'happy'});
        P2.drawing(P2.bulb(1), {x: 9.5, y: 56, sx: 0.85, sy: 0.85}, 0.999, {key: 'bulb'}); }
      P2.end(W3.boardCanvas.getContext('2d')); W3.boardTex.needsUpdate = true;
      W3.lights.bulb.intensity = 0;
      if (s >= 1) { const x = -11, cy = ANK + 13.75;
        CD.poseDuster(DK, {x, y: cy, z: 3.2, face: {gaze: [0.8, 0.2], mouth: {shape: 'arc', curve: 0.5}}, grow: 1, armL: {hand: [4.9, -4.8, 1.6]}, armR: {hand: [-4.9, -4.8, 1.6]}, legL: {foot: [x + 1.8, ANK, 4.4]}, legR: {foot: [x - 1.8, ANK, 4.4]}});
        CD.placeChalk(W3.chalk, [-14, 30, 0.03], [0.42, 0.6, 0.68]); }
      else { CD.poseDuster(DK, {x: -6, y: TRAY - D.zTip, z: 5.3, q: [CD.DQ.lying.x, CD.DQ.lying.y, CD.DQ.lying.z, CD.DQ.lying.w], face: {reveal: 0}, grow: 0});
        CD.placeChalk(W3.chalk, [3, TRAY + 0.72, 5.0], [1, 0, 0]); }
      W3.R.render(W3.S, W3.cam); CD.composite(ctx, W3);
    },
  };
})(window);
