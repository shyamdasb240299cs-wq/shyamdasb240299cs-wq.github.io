/* Look development: still set-ups of the set and the duster, one per whole second (frame(ctx, t) shows set-up
   round(t)). Used for the character sheet and for checking materials and lighting. */
(function (G) {
  'use strict';
  const CD = G.CD, K = G.Stickman, T = G.THREE;
  let W3 = null, DK = null, idle = null;
  const STAND = {y: 9.6, z: 4.05};
  function ensure(ctx) {
    const SC = Math.abs(ctx.getTransform().a) || 1, RW = Math.round(1080 * SC), RH = Math.round(1920 * SC);
    if (W3 && W3.RW === RW) return;
    W3 = CD.makeWorld(RW, RH); DK = CD.buildDuster(W3.S); CD.P2.init(W3);
  }
  const arms = (l, r, o = {}) => ({armL: Object.assign({hand: l, pose: o.lp || 'relax'}, o.L || {}), armR: Object.assign({hand: r, pose: o.rp || 'relax'}, o.R || {})});
  const legs = (x, y, z, o = {}) => ({legL: Object.assign({foot: [x + 4.6, y, z]}, o.L || {}), legR: Object.assign({foot: [x - 4.6, y, z]}, o.R || {})});
  function standing(x, extra = {}) { return Object.assign({x, y: STAND.y, z: STAND.z, face: {lid: [0.05, 0.05], gaze: [0, 0], mouth: {shape: 'line', smile: 0.4}}},
    arms([13.6, -3.6, 2.4], [-13.6, -3.6, 2.4]), legs(x, -1.0, 5.4), extra); }
  const SETUPS = [
    // 0: master shot, duster asleep
    () => ({shot: {x: -6, y: 17, h: 78}, stick: true, duster: Object.assign({x: -14, y: 4.6, z: 4.9, pitch: -8,
      face: {lid: [1, 1], mouth: {shape: 'o', open: 0.15}, brow: [-0.1, -0.1]}}, arms([3.2, -3.6, 5.2], [-3.2, -3.4, 5.2], {lp: 'relax', rp: 'relax', L: {pole: [0.3, -1, 0.6]}, R: {pole: [-0.3, -1, 0.6]}}),
      {legL: {foot: [-14 + 4.8, -1.2, 9.0], toe: -55, yaw: 10}, legR: {foot: [-14 - 4.8, -1.2, 9.0], toe: -55, yaw: -10}})}),
    // 1: neutral, front close-up
    () => ({shot: {x: -14, y: 8, h: 56}, duster: standing(-14)}),
    // 2: yawn and stretch
    () => ({shot: {x: -14, y: 10, h: 60}, duster: standing(-14, Object.assign({sy: 1.12, sx: 0.95, y: STAND.y + 0.8, face: {lid: [1, 1], brow: [0.5, 0.5], tilt: [10, 10], mouth: {shape: 'yawn', open: 1}}},
      arms([15.5, 9.5, 2.0], [-15.5, 9.5, 2.0], {lp: 'fist', rp: 'fist', L: {pole: [1, 0.2, 0.2]}, R: {pole: [-1, 0.2, 0.2]}})))}),
    // 3: angry
    () => ({shot: {x: -14, y: 8, h: 56}, duster: standing(-14, Object.assign({red: 0.7, face: {lid: [0.42, 0.42], tilt: [-24, -24], brow: [-0.45, -0.45], gaze: [0.2, 0], mouth: {shape: 'teeth', open: 0.4}}},
      arms([9.5, -1.0, 5.8], [-9.5, -1.0, 5.8], {lp: 'fist', rp: 'fist'})))}),
    // 4: in love
    () => ({shot: {x: -14, y: 8, h: 56}, duster: standing(-14, Object.assign({face: {heart: 1, beat: 0.5, brow: [0.6, 0.6], tilt: [12, 12], pucker: 1, mouth: {shape: 'line', smile: 0.5, blush: 1}}},
      arms([5.5, 2.5, 5.6], [-5.5, 2.5, 5.6], {lp: 'grip', rp: 'grip'})))}),
    // 5: scrubbing crouch, turned a little
    () => ({shot: {x: -14, y: 8, h: 56}, duster: Object.assign({x: -14, y: 6.6, z: 4.0, roll: 6, sx: 1.04, sy: 0.94, face: {lid: [0.35, 0.35], tilt: [-14, -14], gaze: [-0.4, -0.5], mouth: {shape: 'smirk', smile: 0.4}}},
      arms([14.6, 6.5, 3.0], [-14.6, 6.5, 3.0], {lp: 'spread', rp: 'spread', L: {pole: [1, -0.3, 0.3]}, R: {pole: [-1, -0.3, 0.3]}}), legs(-14, -1.0, 5.2, {L: {pole: [1, 0, 0.5]}, R: {pole: [-1, 0, 0.5]}}))}),
    // 6: the 2D drawings on the board
    () => ({shot: {x: -2, y: 24, h: 74}, drawings: true, duster: standing(-26)}),
    // 7: three-quarter view of the duster
    () => ({shot: {x: -14, y: 8, h: 56, pan: 28}, duster: standing(-14, {yaw: 28, z: 9.6, face: {lid: [0.05, 0.05], gaze: [0.6, 0], mouth: {shape: 'open', open: 0.6, smile: 0.7}}})}),
  ];
  G.LookDev = {
    init(lib) { K.load(lib); idle = K.sample('idle', 0.5); return {duration: SETUPS.length, events: []}; },
    duration: 8, events: [],
    frame(ctx, t) {
      ensure(ctx); const i = Math.max(0, Math.min(SETUPS.length - 1, Math.round(t))), s = SETUPS[i]();
      const P2 = CD.P2; P2.begin();
      if (s.stick) P2.stickman(idle, {x: 8, k: 0.25, yaw: 0}, {face: 'happy'});
      if (s.drawings) {
        P2.drawing(P2.lady({gaze: [0.4, 0]}), {x: -8, y: 0}, 1, {key: 'lady'});
        P2.drawing(P2.bulb(1), {x: 14, y: 52}, 1, {key: 'bulb'}); P2.glow(14, 52.5, 26, 1);
        P2.drawing(P2.oilcan(), {x: 28, y: 6}, 1, {key: 'oil'});
        P2.drawing(P2.puddle(14), {x: 0, y: 0}, 1);
        P2.drawing(P2.drop(), {x: 4, y: 12}, 1);
        P2.drawing(P2.heart(1.4), {x: -8, y: 18}, 1);
        P2.stickman(idle, {x: 16, k: 0.25, yaw: -25}, {face: 'thinking'});
      }
      P2.end(W3.boardCanvas.getContext('2d')); W3.boardTex.needsUpdate = true;
      W3.lights.bulb.intensity = s.drawings ? 2.2 : 0; W3.lights.bulb.position.set(14, 52, 10);
      CD.poseDuster(DK, s.duster);
      CD.placeChalk(W3.chalk, [-2.5, -1.3, 4.6], [1, 0.02, 0]);
      W3.box.position.set(-27, -2.0, 4.8);
      W3.boxChalks.forEach((c, k) => { c.position.set(-3.2 + k * 1.28, 4.5 + (k % 3) * 0.5, -1.2 + (k % 2) * 1.8); c.rotation.set(0.05 * (k % 2 ? 1 : -1), 0, (k - 2.5) * 0.04); });
      CD.setShot(W3.cam, s.shot);
      W3.R.render(W3.S, W3.cam);
      ctx.drawImage(W3.R.domElement, 0, 0, 1080, 1920);
    },
  };
})(window);
