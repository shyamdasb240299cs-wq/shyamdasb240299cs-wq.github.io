/* The duster, a 3D cartoon character (three.js): a varnished wooden block on a felt pad, glossy eyes with
   eyelids, carved brows, a painted mouth (a live decal) with pop-out 3D lips for kisses, rubber-hose arms
   with white gloves, stubby legs with red shoes.
   Local frame: origin at the body centre, +z = the face (front), the felt pad on the back (-z), +x = its left
   on screen when facing the camera. Built once, then posed every frame from a plain object (CD.poseDuster). */
(function (G) {
  'use strict';
  const T = G.THREE, CD = G.CD;
  const D = CD.DUSTER = {w: 24, h: 12.6, woodD: 5.4, front: 3.85, back: -3.85, feltZ: -2.6, eyeX: 4.6, eyeY: 2.0, eyeR: 2.45,
    browY: 5.35, mouthY: -3.0, shX: 11.7, shY: 0.6, shZ: 1.6, hipX: 5.2, hipY: -5.4, hipZ: 1.5, arm: 10.5, leg: 5.0};
  const V = (x, y, z) => new T.Vector3(x, y, z);
  const deg = Math.PI / 180;

  function build(S) {
    const root = new T.Group(), body = new T.Group(); root.add(body); S.add(root);
    const woodC = CD.woodCanvas(1024, 512, {base: '#A35F2C', dark: '#5A2C10', light: '#CB8A4F', seed: 3, lines: 170, knot: [0.78, 0.3]});
    const woodTex = CD.tex(woodC); woodTex.anisotropy = 8;
    const wood = new T.MeshPhysicalMaterial({map: woodTex, roughness: 0.38, clearcoat: 0.55, clearcoatRoughness: 0.22, bumpMap: woodTex, bumpScale: 0.025, envMapIntensity: 0.55});
    const feltC = CD.cvs(512, 256); { const x = feltC.getContext('2d'); x.fillStyle = '#3A4150'; x.fillRect(0, 0, 512, 256);
      for (let i = 0; i < 5200; i++) { x.globalAlpha = 0.18 + CD.hash(i, 9) * 0.3; x.fillStyle = CD.hash(i, 10) > 0.5 ? '#525B6E' : '#262B36'; x.fillRect(CD.hash(i, 11) * 512, CD.hash(i, 12) * 256, 1.5, 1.5); }
      for (let i = 0; i < 700; i++) { x.globalAlpha = 0.2 + CD.hash(i, 13) * 0.55; x.fillStyle = '#F2EFE8'; x.beginPath(); x.ellipse(CD.hash(i, 14) * 512, CD.hash(i, 15) * 256, 0.8 + CD.hash(i, 16) * 2.4, 0.6 + CD.hash(i, 17), 0, 0, 7); x.fill(); } x.globalAlpha = 1; }
    const felt = new T.MeshPhysicalMaterial({map: CD.tex(feltC), roughness: 1, sheen: 1, sheenRoughness: 0.7, sheenColor: new T.Color('#9AA3B8'), envMapIntensity: 0.25});
    const white = new T.MeshPhysicalMaterial({color: '#FBFAF6', roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.1});
    const black = new T.MeshPhysicalMaterial({color: '#0C0A0A', roughness: 0.2, clearcoat: 1, envMapIntensity: 1.2});
    const brown = new T.MeshPhysicalMaterial({color: '#24120A', roughness: 0.45, clearcoat: 0.4, envMapIntensity: 0.4});
    const lidM = new T.MeshPhysicalMaterial({color: '#B06A34', roughness: 0.42, clearcoat: 0.45, clearcoatRoughness: 0.25, envMapIntensity: 0.5});
    const limb = new T.MeshPhysicalMaterial({color: '#6A3C1E', roughness: 0.42, clearcoat: 0.35, envMapIntensity: 0.5});
    const glove = new T.MeshPhysicalMaterial({color: '#FBF9F3', roughness: 0.5, clearcoat: 0.25, envMapIntensity: 0.45});
    const shoe = new T.MeshPhysicalMaterial({color: '#A8201A', roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1, envMapIntensity: 0.8});
    const sole = new T.MeshStandardMaterial({color: '#2A1A12', roughness: 0.7});
    const lipsM = new T.MeshPhysicalMaterial({color: '#C21F3A', roughness: 0.25, clearcoat: 1, envMapIntensity: 0.7});
    const heartM = new T.MeshPhysicalMaterial({color: '#FF2E55', roughness: 0.2, clearcoat: 1, emissive: '#400410', envMapIntensity: 1});
    const M = {wood, felt, white, black, brown, limb, glove, shoe, sole, lipsM, heartM, lidM};

    // body: wood block, felt pad behind it
    const woodMesh = CD.mesh(CD.roundedBox(D.w, D.h, D.woodD, 4, 1.6), wood, {pos: [0, 0, D.front - D.woodD / 2]}); body.add(woodMesh);
    const feltMesh = CD.mesh(CD.roundedBox(D.w + 0.5, D.h + 0.4, 2.5, 3, 0.9), felt, {pos: [0, 0, D.feltZ]}); body.add(feltMesh);
    // eyes: an ellipsoid group per eye holding the eyeball, pupil, catch-light and the two lids
    const eyes = [];
    for (const sd of [1, -1]) {
      const g = new T.Group(); g.position.set(sd * D.eyeX, D.eyeY, D.front - 0.55); g.scale.set(1, 1.2, 0.62); body.add(g);
      const ball = CD.mesh(new T.SphereGeometry(D.eyeR, 40, 28), white, {cast: false}); g.add(ball);
      const pupil = CD.mesh(new T.SphereGeometry(1.0, 28, 18), black, {cast: false}); g.add(pupil);
      const glint = new T.Mesh(new T.SphereGeometry(0.26, 12, 8), new T.MeshBasicMaterial({color: '#FFFFFF'})); g.add(glint);
      const heart = CD.mesh(new T.ExtrudeGeometry(CD.heartShape(), {depth: 0.4, bevelEnabled: true, bevelThickness: 0.15, bevelSize: 0.15, bevelSegments: 3, curveSegments: 16}).center(), heartM, {cast: false});
      heart.visible = false; g.add(heart);
      const up = CD.mesh(new T.SphereGeometry(D.eyeR + 0.14, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2), lidM, {cast: false}); g.add(up);
      const lo = CD.mesh(new T.SphereGeometry(D.eyeR + 0.1, 40, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), lidM, {cast: false}); g.add(lo);
      const brow = CD.mesh(CD.roundedBox(5.0, 1.25, 1.1, 2, 0.55), brown, {cast: false}); body.add(brow);
      eyes.push({sd, g, ball, pupil, glint, heart, up, lo, brow});
    }
    // the painted mouth: a decal on the front face, redrawn when the mouth changes
    const mc = CD.cvs(640, 280), mtex = CD.tex(mc); mtex.anisotropy = 4;
    const mouth = new T.Mesh(new T.PlaneGeometry(16, 7), new T.MeshStandardMaterial({map: mtex, transparent: true, roughness: 0.45, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false}));
    mouth.position.set(0, D.mouthY + 0.6, D.front + 0.02); body.add(mouth);
    const lips = new T.Group(); lips.visible = false; body.add(lips);
    const lipRing = CD.mesh(new T.TorusGeometry(0.85, 0.58, 16, 32), lipsM, {cast: false}); lipRing.scale.set(1.2, 0.82, 1); lips.add(lipRing);
    const lipHole = new T.Mesh(new T.CircleGeometry(0.62, 20), new T.MeshBasicMaterial({color: '#1A0606'})); lipHole.scale.set(1.15, 0.78, 1); lipHole.position.z = -0.2; lips.add(lipHole);
    // limbs (tube geometry is rebuilt each frame) and their gloves and shoes
    const arms = [1, -1].map(sd => { const tube = CD.mesh(new T.BufferGeometry(), limb); root.add(tube); const hand = makeGlove(glove); root.add(hand.g); return {sd, tube, hand}; });
    const legs = [1, -1].map(sd => { const tube = CD.mesh(new T.BufferGeometry(), limb); root.add(tube); const foot = makeShoe(shoe, sole); root.add(foot); return {sd, tube, foot}; });
    const dk = {root, body, woodMesh, feltMesh, eyes, mouth, mc, mtex, lips, arms, legs, M, mouthKey: ''};
    return dk;
  }

  /* A cartoon glove: palm, three fingers and a thumb (curl per finger), a rolled cuff. Local: +y = fingers, +z = back of the hand. */
  function makeGlove(m) {
    const g = new T.Group();
    const palm = CD.mesh(new T.SphereGeometry(1.25, 24, 16), m); palm.scale.set(1.12, 1.0, 0.72); palm.position.y = 0.9; g.add(palm);
    const cuff = CD.mesh(new T.TorusGeometry(0.98, 0.4, 12, 24), m); cuff.rotation.x = Math.PI / 2; cuff.position.y = -0.15; g.add(cuff);
    const fingers = [];
    for (let i = 0; i < 4; i++) {
      const pivot = new T.Group(), thumb = i === 3; pivot.position.set(thumb ? -1.05 : (i - 1) * 0.72, thumb ? 0.75 : 1.85, thumb ? 0.15 : 0); g.add(pivot);
      const f = CD.mesh(new T.CapsuleGeometry(thumb ? 0.4 : 0.37, thumb ? 0.75 : 1.05, 4, 10), m); f.position.y = thumb ? 0.5 : 0.62; pivot.add(f);
      if (thumb) pivot.rotation.z = 0.9;
      fingers.push(pivot);
    }
    return {g, fingers};
  }
  const HAND = {open: [0.05, 0.05, 0.05, 0.9, 0.25], spread: [0.05, 0.0, -0.05, 1.1, 0.5], fist: [1.75, 1.8, 1.8, 0.4, 0], grip: [1.2, 1.25, 1.3, 0.55, 0], point: [0.0, 1.8, 1.8, 0.5, 0], relax: [0.45, 0.55, 0.65, 0.75, 0.15]};
  function poseGlove(h, pose, mixTo, w) {
    const a = HAND[pose] || HAND.open, b = mixTo ? HAND[mixTo] || a : a, k = w || 0;
    for (let i = 0; i < 4; i++) {
      const c = a[i] + (b[i] - a[i]) * k, f = h.fingers[i];
      if (i < 3) { f.rotation.set(c, 0, (i - 1) * -((a[4] + (b[4] - a[4]) * k) * 0.35)); } else { f.rotation.set(0.2, 0, c); }
    }
  }
  /* A cartoon shoe: glossy red upper (toe bulb + heel), a dark sole. Local origin at the ankle; the sole is 1 cm below; toe along +z. */
  function makeShoe(m, ms) {
    const g = new T.Group();
    const toe = CD.mesh(new T.SphereGeometry(1, 28, 18), m); toe.scale.set(1.3, 0.85, 1.55); toe.position.set(0, -0.2, 1.3); g.add(toe);
    const heel = CD.mesh(new T.SphereGeometry(1, 24, 16), m); heel.scale.set(1.08, 0.95, 1.0); heel.position.set(0, -0.05, -0.35); g.add(heel);
    const s = CD.mesh(CD.roundedBox(2.5, 0.45, 4.6, 2, 0.2), ms); s.position.set(0, -0.82, 0.55); g.add(s);
    return g;
  }

  // ------------------------------------------------------------------ the mouth decal
  /* m: {shape: 'line'|'open'|'o'|'yawn'|'teeth'|'wave'|'smirk', open 0..1, smile -1..1, wide, tongue, blush, red} */
  function drawMouth(dk, m) {
    const key = JSON.stringify(m); if (key === dk.mouthKey) return; dk.mouthKey = key;
    const c = dk.mc, x = c.getContext('2d'), k = 40; x.clearRect(0, 0, c.width, c.height);
    const cx = 320, cy = 164, wide = m.wide == null ? 1 : m.wide, sm = m.smile || 0, op = m.open || 0, sh = m.shape || 'line';
    if (m.blush > 0.01) for (const sd of [-1, 1]) { const q = x.createRadialGradient(cx + sd * 6.6 * k, cy - 0.6 * k, 0, cx + sd * 6.6 * k, cy - 0.6 * k, 1.5 * k);
      q.addColorStop(0, `rgba(255,96,110,${(0.75 * m.blush).toFixed(3)})`); q.addColorStop(1, 'rgba(255,96,110,0)'); x.fillStyle = q; x.beginPath(); x.ellipse(cx + sd * 6.6 * k, cy - 0.6 * k, 1.6 * k, 1.0 * k, 0, 0, 7); x.fill(); }
    const ink = '#2A120A', inside = '#3E120C', tongue = '#E25A67';
    x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = ink; x.lineWidth = 0.5 * k;
    const W = 2.4 * k * wide;
    if (sh === 'line' || sh === 'smirk') {
      const sk = sh === 'smirk' ? 0.7 : 0; x.beginPath(); x.moveTo(cx - W, cy - sm * 0.5 * k + sk * 0.5 * k); x.quadraticCurveTo(cx + sk * W * 0.3, cy + sm * 1.6 * k, cx + W, cy - sm * 0.5 * k - sk * 0.9 * k); x.stroke();
      if (Math.abs(sm) > 0.4 && sh === 'line') for (const sd of [-1, 1]) { x.lineWidth = 0.35 * k; x.beginPath(); x.arc(cx + sd * (W + 0.15 * k), cy - sm * 0.5 * k, 0.32 * k, sd > 0 ? Math.PI * 0.6 : -Math.PI * 0.4, sd > 0 ? Math.PI * 1.4 : Math.PI * 0.4); x.stroke(); }
    } else if (sh === 'wave') {
      x.beginPath(); for (let i = 0; i <= 24; i++) { const u = i / 24, px = cx - W + 2 * W * u, py = cy + Math.sin(u * Math.PI * 3) * 0.35 * k; i ? x.lineTo(px, py) : x.moveTo(px, py); } x.stroke();
    } else if (sh === 'o') {
      const r = (0.55 + op * 0.9) * k; x.beginPath(); x.ellipse(cx, cy, r * 0.85, r, 0, 0, 7); x.fillStyle = inside; x.fill(); x.stroke();
    } else if (sh === 'teeth') {
      const h = (0.9 + op * 0.8) * k; x.beginPath(); x.roundRect(cx - W, cy - h / 2, 2 * W, h, 0.35 * k); x.fillStyle = '#FFFDF6'; x.fill(); x.stroke();
      x.lineWidth = 0.18 * k; x.beginPath(); x.moveTo(cx - W, cy); x.lineTo(cx + W, cy); for (let i = 1; i < 6; i++) { const px = cx - W + i * 2 * W / 6; x.moveTo(px, cy - h / 2); x.lineTo(px, cy + h / 2); } x.stroke();
    } else { // open / yawn: a dark D (open grin) or a tall oval (yawn), tongue at the bottom
      const yawn = sh === 'yawn', h = yawn ? (1.0 + op * 3.6) * k : (0.5 + op * 1.6) * k, w = yawn ? W * (0.62 + 0.2 * op) : W;
      x.beginPath();
      if (yawn) x.ellipse(cx, cy - 0.6 * k, w, h / 2 + 0.05 * k, 0, 0, 7);
      else { x.moveTo(cx - w, cy - sm * 0.4 * k); x.quadraticCurveTo(cx, cy - sm * 0.15 * k, cx + w, cy - sm * 0.4 * k); x.quadraticCurveTo(cx + w * 0.7, cy + h, cx, cy + h); x.quadraticCurveTo(cx - w * 0.7, cy + h, cx - w, cy - sm * 0.4 * k); x.closePath(); }
      x.fillStyle = inside; x.fill(); x.save(); x.clip();
      x.fillStyle = tongue; x.beginPath(); x.ellipse(cx + (yawn ? 0 : 0.3 * k), yawn ? cy - 0.6 * k + h * 0.38 : cy + h * 0.95, w * 0.55, (yawn ? 0.75 : 0.55) * k, 0, 0, 7); x.fill();
      if (m.teeth) { x.fillStyle = '#FFFDF6'; x.fillRect(cx - w, yawn ? cy - h / 2 : cy - sm * 0.4 * k - 0.4 * k, 2 * w, 0.42 * k); }
      x.restore(); x.stroke();
    }
    dk.mtex.needsUpdate = true;
  }

  // ------------------------------------------------------------------ limbs
  const _tmp = new T.Vector3();
  /* rubber-hose curve from a to b (both in root space) bowing towards pole, length about L */
  function hose(a, b, pole, L) {
    const d = a.distanceTo(b), mid = a.clone().add(b).multiplyScalar(0.5);
    const bow = d < L ? Math.sqrt(L * L - d * d) * 0.5 : 0;
    const p = pole.clone(); const ab = b.clone().sub(a).normalize(); p.sub(ab.multiplyScalar(p.dot(ab))); if (p.lengthSq() < 1e-6) p.set(0, -1, 0); p.normalize();
    const c1 = a.clone().lerp(mid, 0.5).add(p.clone().multiplyScalar(bow * 0.8)), c2 = mid.clone().add(p.clone().multiplyScalar(bow)), c3 = b.clone().lerp(mid, 0.5).add(p.clone().multiplyScalar(bow * 0.8));
    return new T.CatmullRomCurve3([a, c1, c2, c3, b], false, 'centripetal');
  }
  function setTube(mesh, curve, r) { if (mesh.geometry) mesh.geometry.dispose(); mesh.geometry = new T.TubeGeometry(curve, 28, r, 12, false); }
  const basis = new T.Matrix4();
  function orient(obj, fwd, back) { // +y along fwd, +z along back (orthogonalised)
    const y = fwd.clone().normalize(), z = back.clone().sub(y.clone().multiplyScalar(back.dot(y))); if (z.lengthSq() < 1e-6) z.set(0, 0, 1); z.normalize();
    const x = new T.Vector3().crossVectors(y, z); basis.makeBasis(x, y, z); obj.quaternion.setFromRotationMatrix(basis);
  }

  /* Pose the duster. p = {x, y, z, yaw, pitch, roll, sx, sy, sz, red, face: {...}, armL/armR: {hand:[x,y,z] (body space),
     pole, pose, to, w, back}, legL/legR: {foot:[x,y,z] (world), toe (deg), yaw (deg), pole}} */
  CD.poseDuster = function (dk, p) {
    const r = dk.root, b = dk.body;
    r.position.set(p.x, p.y, p.z); r.rotation.set((p.pitch || 0) * deg, (p.yaw || 0) * deg, (p.roll || 0) * deg, 'YXZ');
    const sx = p.sx || 1, sy = p.sy || 1, sz = p.sz || 1; b.scale.set(sx, sy, sz);
    r.updateMatrixWorld(true);
    // anger tint on the wood (lids share it)
    const red = Math.max(0, Math.min(1, p.red || 0)); dk.M.wood.color.setRGB(1, 1 - 0.42 * red, 1 - 0.52 * red);
    // face
    const f = p.face || {};
    dk.eyes.forEach((e, i) => {
      const lid = f.lid ? f.lid[i] : 0, lo = f.low ? f.low[i] : 0, gz = f.gaze || [0, 0], ps = f.pupil == null ? 1 : f.pupil, heart = f.heart || 0;
      const gx = Math.max(-1, Math.min(1, gz[0])), gy = Math.max(-1, Math.min(1, gz[1]));
      const dir = V(gx * 0.55, gy * 0.5, 1).normalize();
      e.pupil.position.copy(dir.clone().multiplyScalar(D.eyeR * 0.93)); e.pupil.scale.set(ps, ps, 0.5); e.pupil.lookAt(e.pupil.position.clone().multiplyScalar(3).add(e.g.position));
      e.pupil.quaternion.setFromUnitVectors(V(0, 0, 1), dir);
      e.glint.position.copy(e.pupil.position).add(V(-0.38 * ps, 0.42 * ps, 0.42)); e.glint.visible = heart < 0.5;
      e.pupil.visible = heart < 0.5;
      e.heart.visible = heart >= 0.5; if (e.heart.visible) { const hs = 1.2 * (0.6 + 0.4 * Math.min(1, (heart - 0.5) * 2)) * (1 + (f.beat || 0) * 0.18); e.heart.scale.set(hs, hs, hs * 1.4); e.heart.position.set(0, 0, D.eyeR * 0.75); }
      e.up.rotation.x = (-100 + 190 * Math.max(0, Math.min(1, lid))) * deg; e.up.rotation.z = (f.lidTilt ? f.lidTilt[i] : 0) * deg * e.sd;
      e.lo.rotation.x = (100 - 150 * Math.max(0, Math.min(1, lo))) * deg;
      const by = f.brow ? f.brow[i] : 0, bt = f.tilt ? f.tilt[i] : 0;
      e.brow.position.set(e.sd * D.eyeX, D.browY + by * 1.4, D.front + 0.25); e.brow.rotation.set(0.15, 0, -e.sd * bt * deg);
      e.brow.visible = f.noBrow ? false : true;
    });
    drawMouth(dk, f.mouth || {shape: 'line', smile: 0.3});
    const pk = f.pucker || 0; dk.lips.visible = pk > 0.02; dk.mouth.visible = pk < 0.55;
    if (dk.lips.visible) { dk.lips.position.set(0, D.mouthY + 0.2, D.front + 0.15 + pk * 1.3); const s = 0.4 + 0.6 * Math.min(1, pk * 1.6); dk.lips.scale.set(s, s, s); }
    // arms: shoulder on the body (scaled), hand target in body space
    dk.arms.forEach((a, i) => {
      const q = i ? p.armR : p.armL, sd = a.sd; if (!q) return;
      const sh = V(sd * D.shX * sx, D.shY * sy, D.shZ * sz), hand = V(q.hand[0] * sx, q.hand[1] * sy, q.hand[2] * sz);
      const pole = q.pole ? V(...q.pole) : V(sd * 0.4, -1, 0.35);
      const cur = hose(sh, hand, pole, q.len || D.arm); setTube(a.tube, cur, 0.6);
      a.hand.g.position.copy(hand); const tan = cur.getTangent(1); orient(a.hand.g, tan, q.back ? V(...q.back) : V(0, 0, 1));
      poseGlove(a.hand, q.pose || 'open', q.to, q.w); a.hand.g.scale.setScalar(q.scale || 1);
    });
    // legs: hip on the body bottom, foot planted in the world
    dk.legs.forEach((l, i) => {
      const q = i ? p.legR : p.legL, sd = l.sd; if (!q) return;
      const hip = V(sd * D.hipX * sx, D.hipY * sy, D.hipZ * sz);
      const ankleW = V(q.foot[0], q.foot[1], q.foot[2]), ankle = r.worldToLocal(ankleW.clone());
      const pole = q.pole ? V(...q.pole) : V(sd * 1, 0.1, 0.55);
      setTube(l.tube, hose(hip, ankle, pole, q.len || D.leg), 0.66);
      l.foot.position.copy(ankle);
      // shoes point along world yaw (toe) and pitch; express in root space
      const qw = new T.Quaternion().setFromEuler(new T.Euler((q.toe || 0) * deg, (q.yaw == null ? sd * 12 : q.yaw) * deg, (q.roll || 0) * deg, 'YXZ'));
      const rq = new T.Quaternion(); r.getWorldQuaternion(rq); l.foot.quaternion.copy(rq.invert().multiply(qw));
    });
    r.updateMatrixWorld(true);
  };

  /* The felt pad's back face, as world corners [x, y, z] (for erasing chalk). */
  CD.feltQuad = function (dk) {
    const out = [], hw = (D.w + 0.5) / 2 - 0.6, hh = (D.h + 0.4) / 2 - 0.6, z = D.feltZ - 1.25;
    for (const [a, b] of [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]]) { _tmp.set(a, b, z); dk.body.localToWorld(_tmp); out.push([_tmp.x, _tmp.y, _tmp.z]); }
    return out;
  };
  CD.buildDuster = build;
})(window);
