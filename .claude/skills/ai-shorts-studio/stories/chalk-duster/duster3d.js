/* The duster: an upright blackboard brush-eraser that comes alive (three.js).
   - Body: a varnished wooden back with an hourglass outline and rounded edges, a black brush plate, and a dense pad
     of short, even bristles (instanced tufts with rounded tips, dusty with chalk).
   - Face, on the wooden back: glossy eyes (textured iris and pupil, catch-lights), eyelids with lash lines, dark
     brows, a painted mouth (a live decal) and 3D lips for kisses.
   - Limbs: chalk-white stick arms and legs like the stickman's (two-bone IK, smooth bends). They draw themselves
     on when it wakes (grow 0..1).
   Local frame: origin at the body centre; y = the long axis (up when standing); +z = the face; bristles point to -z.
   CD.poseDuster(dk, pose) sets everything from a plain object every frame. */
(function (G) {
  'use strict';
  const T = G.THREE, CD = G.CD;
  const D = CD.DUSTER = {
    H: 15.5, W: 6.6,                                     // body height and width (cm)
    zTip: -2.85, zBase: -0.65, zWood: -0.15, zFront: 2.85, // depth layers: bristle tips, brush plate, wood, face
    eyeX: 1.5, eyeY: 3.45, eyeR: 1.16, browY: 5.2, mouthY: 0.75,
    shY: -1.0, shZ: 1.3, hipX: 1.45, hipZ: 1.3,
    upper: 3.9, fore: 3.7, thigh: 3.4, shin: 3.4, limbR: 0.3, handR: 0.52, footL: 1.25,
  };
  const halfW = y => D.W / 2 - 0.3 * Math.exp(-Math.pow((y + 1.0) / 4.0, 2)); // a gentle waist
  D.halfW = halfW;
  const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
  const deg = Math.PI / 180;
  const LID0 = new T.Color('#5A2E12'), LID1 = new T.Color('#7A2210');

  // the outline (front view) as points, inset from the full size
  function outlinePts(inset) {
    const h = D.H / 2 - inset, r = 1.4, pts = [], xr = y => halfW(y) - inset, yb = -h + r, yt = h - r;
    const arc = (cx, cy, a0, a1) => { for (let i = 0; i <= 8; i++) { const a = a0 + (a1 - a0) * i / 8; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } };
    arc(xr(yb) - r, yb, -Math.PI / 2, 0);
    for (let i = 1; i < 24; i++) { const y = yb + (yt - yb) * i / 24; pts.push([xr(y), y]); }
    arc(xr(yt) - r, yt, 0, Math.PI / 2); arc(-(xr(yt) - r), yt, Math.PI / 2, Math.PI);
    for (let i = 1; i < 24; i++) { const y = yt - (yt - yb) * i / 24; pts.push([-xr(y), y]); }
    arc(-(xr(yb) - r), yb, Math.PI, Math.PI * 1.5);
    return pts;
  }
  D.outlinePts = outlinePts;
  const shapeOf = pts => { const s = new T.Shape(); pts.forEach((p, i) => i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1])); s.closePath(); return s; };
  const inPoly = (pts, x, y) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j]; if (((a[1] > y) !== (b[1] > y)) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  function extrude(pts, depth, bevel, z0) { // flat front/back along z, rounded edges; spans z0 .. z0 + depth + 2 bevel
    const g = new T.ExtrudeGeometry(shapeOf(pts), {depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.92, bevelSegments: 6, curveSegments: 8, steps: 1});
    g.translate(0, 0, z0 + bevel);
    const p = g.attributes.position, uv = g.attributes.uv; // planar UVs: grain runs along the length (y)
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getY(i) + 8.5) / 17, (p.getX(i) + 4) / 8);
    g.computeVertexNormals(); return g;
  }

  // ------------------------------------------------------------------ textures
  function irisCanvas() {
    const c = CD.cvs(256, 256), x = c.getContext('2d'), R = 128;
    let g = x.createRadialGradient(R, R, 10, R, R, R); g.addColorStop(0, '#000'); g.addColorStop(0.36, '#0A0604'); g.addColorStop(0.4, '#5C3A1E'); g.addColorStop(0.66, '#7E5128'); g.addColorStop(0.9, '#3F2512'); g.addColorStop(1, '#150B05');
    x.fillStyle = g; x.beginPath(); x.arc(R, R, R, 0, 7); x.fill();
    x.globalAlpha = 0.35; x.lineWidth = 1.6; // fibres
    for (let i = 0; i < 90; i++) { const a = i / 90 * Math.PI * 2 + CD.hash(i, 3) * 0.05; x.strokeStyle = CD.hash(i, 4) > 0.5 ? '#B07A44' : '#2A170A';
      x.beginPath(); x.moveTo(R + Math.cos(a) * R * 0.42, R + Math.sin(a) * R * 0.42); x.lineTo(R + Math.cos(a) * R * (0.8 + CD.hash(i, 5) * 0.15), R + Math.sin(a) * R * (0.8 + CD.hash(i, 5) * 0.15)); x.stroke(); }
    x.globalAlpha = 1; x.fillStyle = '#000'; x.beginPath(); x.arc(R, R, R * 0.36, 0, 7); x.fill();
    return c;
  }
  function bristleCanvas() { // along the tuft: dark root, grey middle, chalk-dusty tip
    const c = CD.cvs(8, 256), x = c.getContext('2d'), g = x.createLinearGradient(0, 256, 0, 0);
    g.addColorStop(0, '#16171A'); g.addColorStop(0.45, '#2A2C31'); g.addColorStop(0.72, '#45474D'); g.addColorStop(0.88, '#8C8D8E'); g.addColorStop(1, '#CFCDC6');
    x.fillStyle = g; x.fillRect(0, 0, 8, 256); return c;
  }
  function woodVertical() {
    const w = CD.woodCanvas(1024, 512, {base: '#8E5528', dark: '#4E260D', light: '#B87A43', seed: 13, lines: 190, knot: [0.64, 0.38], pore: 8});
    return w;
  }

  // ------------------------------------------------------------------ build
  function build(S) {
    const root = new T.Group(), body = new T.Group(); root.add(body); S.add(root);
    const woodTex = CD.tex(woodVertical()); woodTex.anisotropy = 8;
    const M = {
      wood: new T.MeshPhysicalMaterial({map: woodTex, roughness: 0.34, clearcoat: 0.6, clearcoatRoughness: 0.18, bumpMap: woodTex, bumpScale: 0.018, envMapIntensity: 0.6}),
      plate: new T.MeshPhysicalMaterial({color: '#0E0E10', roughness: 0.62, clearcoat: 0.15, envMapIntensity: 0.25}),
      bristle: new T.MeshStandardMaterial({map: CD.tex(bristleCanvas()), roughness: 0.82, envMapIntensity: 0.25}),
      white: new T.MeshPhysicalMaterial({color: '#FBFAF7', roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.0}),
      iris: new T.MeshPhysicalMaterial({map: CD.tex(irisCanvas()), roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.0}),
      glint: new T.MeshBasicMaterial({color: '#FFFFFF'}),
      lid: new T.MeshStandardMaterial({color: '#5A2E12', roughness: 0.62, envMapIntensity: 0.1}),
      lash: new T.MeshStandardMaterial({color: '#140904', roughness: 0.8, envMapIntensity: 0}),
      brow: new T.MeshStandardMaterial({color: '#1E0F07', roughness: 0.62, envMapIntensity: 0.15}),
      chalk: new T.MeshStandardMaterial({color: '#FFFFFF', roughness: 0.96, emissive: '#3C3B36', envMapIntensity: 0.2}),
      lips: new T.MeshStandardMaterial({color: '#6E0619', roughness: 0.5, envMapIntensity: 0.1, emissive: '#1E0105'}),
      heart: new T.MeshStandardMaterial({color: '#C00A26', roughness: 0.42, emissive: '#5A0612', envMapIntensity: 0.12}),
    };
    // wooden back, brush plate
    const woodMesh = CD.mesh(extrude(outlinePts(0.62), 1.7, 0.65, D.zWood), M.wood); body.add(woodMesh);
    const plate = CD.mesh(extrude(outlinePts(0.3), 0.3, 0.1, D.zBase), M.plate); body.add(plate);
    // bristles: a dense hex grid of tufts inside the plate, uneven by a hair in length, tilt and tone
    const inner = outlinePts(0.4), spots = [], sp = 0.235;
    for (let row = 0, y = -D.H / 2; y <= D.H / 2; row++, y += sp * 0.866) for (let x = -D.W / 2 + (row % 2) * sp / 2; x <= D.W / 2; x += sp) { const n = spots.length, jx = x + (CD.hash(n, 61) - 0.5) * 0.09, jy = y + (CD.hash(n, 62) - 0.5) * 0.09; if (inPoly(inner, jx, jy)) spots.push([jx, jy]); }
    const tuftL = (D.zBase - D.zTip) + 0.12, tuft = new T.CapsuleGeometry(0.13, tuftL - 0.26, 3, 7);
    const bristles = new T.InstancedMesh(tuft, M.bristle, spots.length); bristles.castShadow = true; bristles.receiveShadow = true;
    const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), col = new T.Color();
    spots.forEach((s, i) => {
      const h = CD.hash(i, 71), L = 1 + (h - 0.5) * 0.06;
      e.set(-Math.PI / 2 + (CD.hash(i, 72) - 0.5) * 0.05, 0, (CD.hash(i, 73) - 0.5) * 0.05); q.setFromEuler(e);
      m4.compose(V(s[0], s[1], D.zBase + 0.06 - tuftL * L / 2), q, V(1 + (CD.hash(i, 74) - 0.5) * 0.14, L, 1 + (CD.hash(i, 74) - 0.5) * 0.14));
      bristles.setMatrixAt(i, m4); const hh = CD.hash(i, 75), k = hh < 0.35 ? 0.55 + hh : 0.82 + hh * 0.22; bristles.setColorAt(i, col.setRGB(k, k, k * 0.98)); // some tufts darker (less dust)
    });
    bristles.instanceMatrix.needsUpdate = true; body.add(bristles);
    // eyes
    const eyes = [];
    for (const sd of [1, -1]) {
      const g = new T.Group(); g.position.set(sd * D.eyeX, D.eyeY, D.zFront - 0.42); g.scale.set(1, 1.14, 0.6); body.add(g);
      const ball = CD.mesh(new T.SphereGeometry(D.eyeR, 48, 32), M.white, {cast: false}); g.add(ball);
      // the iris: a cap lying on the eyeball (a flat disc would poke through a closing lid), planar UVs for the radial texture
      const capT = Math.asin(0.62 / (D.eyeR + 0.006)), ig = new T.SphereGeometry(D.eyeR + 0.006, 48, 10, 0, Math.PI * 2, 0, capT);
      { const ip = ig.attributes.position, iu = ig.attributes.uv, R0 = (D.eyeR + 0.006) * Math.sin(capT); for (let k = 0; k < ip.count; k++) iu.setXY(k, 0.5 + ip.getX(k) / (2 * R0), 0.5 - ip.getZ(k) / (2 * R0)); }
      ig.rotateX(Math.PI / 2);
      const iris = CD.mesh(ig, M.iris, {cast: false}); g.add(iris);
      const glint = new T.Mesh(new T.SphereGeometry(0.14, 12, 8), M.glint), glint2 = new T.Mesh(new T.SphereGeometry(0.07, 10, 6), M.glint); g.add(glint, glint2);
      const heart = CD.mesh(new T.ExtrudeGeometry(CD.heartShape(), {depth: 0.25, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.1, bevelSegments: 3, curveSegments: 16}).center(), M.heart, {cast: false});
      heart.visible = false; g.add(heart);
      const up = CD.mesh(new T.SphereGeometry(D.eyeR + 0.08, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2), M.lid, {cast: false}); g.add(up);
      const lash = new T.Mesh(new T.TorusGeometry(D.eyeR + 0.1, 0.1, 6, 48, Math.PI), M.lash); lash.rotation.x = Math.PI / 2; up.add(lash);
      const lo = CD.mesh(new T.SphereGeometry(D.eyeR + 0.06, 48, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), M.lid, {cast: false}); g.add(lo);
      const bs = new T.Shape(); bs.moveTo(-1.1, -0.05); bs.quadraticCurveTo(0, 0.28, 1.1, 0.02); bs.quadraticCurveTo(1.2, 0.12, 1.05, 0.2); bs.quadraticCurveTo(0, 0.78, -1.08, 0.2); bs.quadraticCurveTo(-1.2, 0.08, -1.1, -0.05);
      const bg = new T.ExtrudeGeometry(bs, {depth: 0.22, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.1, bevelSegments: 4, curveSegments: 16}); bg.center();
      const brow = CD.mesh(bg, M.brow, {cast: false}); if (sd < 0) brow.scale.x = -1; body.add(brow);
      eyes.push({sd, g, ball, iris, glint, glint2, heart, up, lash, lo, brow});
    }
    // painted mouth (decal) and kiss lips
    const mc = CD.cvs(560, 340), mtex = CD.tex(mc); mtex.anisotropy = 4;
    const mouth = new T.Mesh(new T.PlaneGeometry(5.6, 3.4), new T.MeshStandardMaterial({map: mtex, transparent: true, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false}));
    mouth.position.set(0, D.mouthY, D.zFront + 0.012); body.add(mouth);
    const lips = new T.Group(); lips.visible = false; body.add(lips);
    const ring = CD.mesh(new T.TorusGeometry(0.42, 0.3, 14, 32), M.lips, {cast: false}); ring.scale.set(1.18, 0.82, 1); lips.add(ring);
    const hole = new T.Mesh(new T.CircleGeometry(0.3, 20), new T.MeshBasicMaterial({color: '#160505'})); hole.scale.set(1.15, 0.75, 1); hole.position.z = -0.12; lips.add(hole);
    // limbs: chalk tubes rebuilt per frame, dot hands, short foot strokes
    const arms = [1, -1].map(sd => { const tube = CD.mesh(new T.BufferGeometry(), M.chalk); const hand = CD.mesh(new T.SphereGeometry(D.handR, 20, 14), M.chalk); root.add(tube, hand); return {sd, tube, hand}; });
    const legs = [1, -1].map(sd => { const tube = CD.mesh(new T.BufferGeometry(), M.chalk); const foot = CD.mesh(new T.CapsuleGeometry(D.limbR * 1.05, D.footL, 4, 10), M.chalk); root.add(tube, foot); return {sd, tube, foot}; });
    return {root, body, woodMesh, plate, bristles, eyes, mouth, mc, mtex, lips, arms, legs, M, mouthKey: ''};
  }

  // ------------------------------------------------------------------ the mouth decal
  /* m: {shape: 'smile'|'flat'|'frown'|'open'|'o'|'yawn'|'grin'|'smirk'|'wave', open 0..1, smile -1..1, wide, tongue, teeth, blush} */
  function drawMouth(dk, m) {
    const key = JSON.stringify(m); if (key === dk.mouthKey) return; dk.mouthKey = key;
    const c = dk.mc, x = c.getContext('2d'), k = 100; x.clearRect(0, 0, c.width, c.height);
    const cx = 280, cy = 140, sh = m.shape || 'smile', wide = m.wide == null ? 1 : m.wide, sm = m.smile == null ? (sh === 'frown' ? -0.6 : sh === 'flat' ? 0 : 0.6) : m.smile, op = m.open || 0;
    if (m.blush > 0.01) for (const sd of [-1, 1]) { const bx = cx + sd * 2.05 * k, by = cy - 0.55 * k, q = x.createRadialGradient(bx, by, 0, bx, by, 0.7 * k);
      q.addColorStop(0, `rgba(255,90,110,${(0.7 * m.blush).toFixed(3)})`); q.addColorStop(1, 'rgba(255,90,110,0)'); x.fillStyle = q; x.beginPath(); x.ellipse(bx, by, 0.75 * k, 0.46 * k, 0, 0, 7); x.fill(); }
    const ink = '#22100A', inside = '#3B0E0A', tongue = '#D9505F'; x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = ink;
    const W = 1.05 * k * wide;
    const line = (skew = 0) => { x.lineWidth = 0.2 * k; x.beginPath(); x.moveTo(cx - W, cy - sm * 0.28 * k + skew * 0.2 * k); x.quadraticCurveTo(cx + skew * W * 0.25, cy + sm * 0.62 * k, cx + W, cy - sm * 0.28 * k - skew * 0.42 * k); x.stroke();
      if (Math.abs(sm) > 0.35 && !skew) for (const sd of [-1, 1]) { x.lineWidth = 0.13 * k; x.beginPath(); const ex = cx + sd * W, ey = cy - sm * 0.28 * k; x.moveTo(ex - sd * 0.06 * k, ey - Math.sign(sm) * 0.16 * k); x.quadraticCurveTo(ex + sd * 0.14 * k, ey, ex - sd * 0.02 * k, ey + Math.sign(sm) * 0.14 * k); x.stroke(); } };
    if (sh === 'smile' || sh === 'flat' || sh === 'frown') line(0);
    else if (sh === 'smirk') line(1);
    else if (sh === 'wave') { x.lineWidth = 0.18 * k; x.beginPath(); for (let i = 0; i <= 28; i++) { const u = i / 28, px = cx - W + 2 * W * u, py = cy + Math.sin(u * Math.PI * 3) * 0.12 * k; i ? x.lineTo(px, py) : x.moveTo(px, py); } x.stroke(); }
    else { // open shapes: a dark cavity with a tongue (and teeth)
      x.beginPath();
      let ty;
      if (sh === 'o') { const r = (0.24 + op * 0.36) * k; x.ellipse(cx, cy + 0.1 * k, r * 0.82, r, 0, 0, 7); ty = cy + 0.1 * k + r * 0.55; }
      else if (sh === 'yawn') { const h = (0.6 + op * 1.75) * k, w = W * (0.6 + 0.2 * op); x.ellipse(cx, cy + 0.05 * k, w, h / 2, 0, 0, 7); ty = cy + 0.05 * k + h * 0.33; }
      else if (sh === 'grin') { const h = (0.45 + op * 0.4) * k; x.moveTo(cx - W * 1.1, cy - 0.15 * k); x.quadraticCurveTo(cx, cy - 0.05 * k, cx + W * 1.1, cy - 0.15 * k); x.quadraticCurveTo(cx + W * 0.8, cy + h, cx, cy + h); x.quadraticCurveTo(cx - W * 0.8, cy + h, cx - W * 1.1, cy - 0.15 * k); ty = cy + h * 0.9; }
      else { const h = (0.25 + op * 0.85) * k; x.moveTo(cx - W, cy - sm * 0.25 * k); x.quadraticCurveTo(cx, cy - sm * 0.05 * k, cx + W, cy - sm * 0.25 * k); x.quadraticCurveTo(cx + W * 0.7, cy + h, cx, cy + h); x.quadraticCurveTo(cx - W * 0.7, cy + h, cx - W, cy - sm * 0.25 * k); ty = cy + h * 0.92; }
      x.closePath(); const g = x.createRadialGradient(cx, cy, 0, cx, cy, 1.3 * k); g.addColorStop(0, '#24060A'); g.addColorStop(1, inside); x.fillStyle = g; x.fill(); x.save(); x.clip();
      if (sh !== 'o' || op > 0.4) { x.fillStyle = tongue; x.beginPath(); x.ellipse(cx + (sh === 'grin' ? 0 : 0.08 * k), ty, W * 0.5, 0.3 * k, 0, 0, 7); x.fill(); }
      if (m.teeth || sh === 'grin') { const t0 = cy - 0.3 * k, th = (sh === 'grin' ? 0.46 : 0.3) * k; x.fillStyle = '#FFFDF7'; x.fillRect(cx - W * 1.2, t0, W * 2.4, th); if (sh === 'grin') { x.strokeStyle = 'rgba(70,40,30,0.35)'; x.lineWidth = 0.04 * k; for (let i = -3; i <= 3; i++) { x.beginPath(); x.moveTo(cx + i * W * 0.26, t0); x.lineTo(cx + i * W * 0.26, t0 + th); x.stroke(); } } }
      x.restore(); x.strokeStyle = ink; x.lineWidth = 0.16 * k; x.stroke();
    }
    dk.mtex.needsUpdate = true;
  }

  // ------------------------------------------------------------------ limbs
  function ik2(A, B, L1, L2, pole) { // joint position for a two-bone chain A -> J -> B (B clamped to reach)
    const d = B.clone().sub(A); let Dd = d.length(); const maxD = (L1 + L2) * 0.998, minD = Math.abs(L1 - L2) + 0.2;
    if (Dd > maxD) { d.setLength(maxD); Dd = maxD; } if (Dd < minD) { d.setLength(minD); Dd = minD; }
    const u = d.clone().normalize(), a = (L1 * L1 - L2 * L2 + Dd * Dd) / (2 * Dd), h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
    const p = pole.clone().sub(u.clone().multiplyScalar(pole.dot(u))); if (p.lengthSq() < 1e-6) p.set(0, 0, 1); p.normalize();
    return {J: A.clone().add(u.clone().multiplyScalar(a)).add(p.multiplyScalar(h)), B: A.clone().add(d)};
  }
  function limbTube(mesh, pts, grow) { // a smooth chalk stroke through pts, drawn on up to `grow` of its length
    if (mesh.geometry) mesh.geometry.dispose();
    const full = new T.CatmullRomCurve3(pts, false, 'centripetal'), g = Math.max(0, Math.min(1, grow == null ? 1 : grow));
    if (g <= 0.01) { mesh.geometry = new T.BufferGeometry(); mesh.visible = false; return null; }
    mesh.visible = true; const sub = full.getSpacedPoints(40).slice(0, Math.max(2, Math.round(40 * g) + 1));
    const curve = g < 1 ? new T.CatmullRomCurve3(sub, false, 'centripetal') : full;
    mesh.geometry = new T.TubeGeometry(curve, 30, D.limbR, 8, false); return curve.getPoint(1);
  }

  /* Orientation helpers. Lying = brush down in the tray, long axis along world x, face up. */
  const Q = {};
  Q.stand = new T.Quaternion();
  Q.lying = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(V(0, 0, 1), V(1, 0, 0), V(0, 1, 0)));
  CD.DQ = Q;
  const _q = new T.Quaternion(), _e = new T.Euler();
  function quatOf(p, out = new T.Quaternion()) {
    if (p.q) out.set(p.q[0], p.q[1], p.q[2], p.q[3]); else out.identity();
    _e.set((p.pitch || 0) * deg, (p.yaw || 0) * deg, (p.roll || 0) * deg, 'YXZ'); _q.setFromEuler(_e);
    return out.premultiply(_q);
  }
  CD.dusterQuat = quatOf;

  /* Pose the duster: p = {x, y, z, q?, yaw, pitch, roll (deg), sx, sy, red, face: {...}, grow (limbs 0..1),
     armL/armR: {hand: [x,y,z] body space, pole: [x,y,z]}, legL/legR: {foot: [x,y,z] world, pole, yaw (deg), toe (deg)}} */
  CD.poseDuster = function (dk, p) {
    const r = dk.root, b = dk.body;
    r.position.set(p.x, p.y, p.z); quatOf(p, r.quaternion);
    const sx = p.sx || 1, sy = p.sy || 1, sz = p.sz || 1; b.scale.set(sx, sy, sz); r.updateMatrixWorld(true);
    const red = Math.max(0, Math.min(1, p.red || 0)); dk.M.wood.color.setRGB(1, 1 - 0.38 * red, 1 - 0.48 * red); dk.M.lid.color.lerpColors(LID0, LID1, red);
    // face
    const f = p.face || {};
    dk.eyes.forEach((e, i) => {
      const lid = f.lid ? f.lid[i] : 0.16, lo = f.low ? f.low[i] : 0, gz = f.gaze || [0, 0], ps = f.pupil == null ? 1 : f.pupil, heart = f.heart || 0;
      const dir = V(Math.max(-1, Math.min(1, gz[0])) * 0.42, Math.max(-1, Math.min(1, gz[1])) * 0.4, 1).normalize();
      e.iris.position.set(0, 0, 0); e.iris.quaternion.setFromUnitVectors(V(0, 0, 1), dir); e.iris.scale.setScalar(1); e.iris.material = dk.M.iris; e.irisScale = ps;
      const gl = V(-0.36, 0.42, 0.83).normalize().multiplyScalar(D.eyeR + 0.05), gl2 = V(0.2, -0.12, 0.97).normalize().multiplyScalar(D.eyeR + 0.04);
      e.glint.position.copy(gl); e.glint2.position.copy(gl2);
      const hv = heart >= 0.5; e.heart.visible = hv; e.iris.visible = !hv; e.ball.visible = !hv; e.glint2.visible = !hv;
      if (hv) { const hs = 1.05 * (0.7 + 0.3 * Math.min(1, (heart - 0.5) * 2)) * (1 + (f.beat || 0) * 0.18); e.heart.scale.set(hs, hs, hs * 1.6); e.heart.position.set(gz[0] * 0.2, gz[1] * 0.15, 1.0); e.glint.position.set(-0.45, 0.42, 1.5); }
      const ua = (-100 + 190 * Math.max(0, Math.min(1, lid))) * deg, la = (100 - 150 * Math.max(0, Math.min(1, lo))) * deg;
      e.up.rotation.set(ua, 0, (f.lidTilt ? f.lidTilt[i] : 0) * deg * e.sd); e.lo.rotation.x = la;
      const upPole = V(0, Math.cos(ua), Math.sin(ua)), loPole = V(0, -Math.cos(la), -Math.sin(la));
      const covered = v => { const n = v.clone().normalize(); return n.dot(upPole) > -0.02 || n.dot(loPole) > -0.02; };
      e.glint.visible = e.glint.visible && !covered(e.glint.position); e.glint2.visible = e.glint2.visible && !covered(e.glint2.position);
      const by = f.brow ? f.brow[i] : 0, bt = f.tilt ? f.tilt[i] : 0;
      e.brow.position.set(e.sd * D.eyeX, D.browY + by * 0.7, D.zFront + 0.2); e.brow.rotation.set(0.1, 0, -e.sd * bt * deg);
    });
    drawMouth(dk, f.mouth || {shape: 'smile'});
    const pk = f.pucker || 0; dk.lips.visible = pk > 0.02; dk.mouth.visible = pk < 0.6;
    if (dk.lips.visible) { const s = 0.4 + 0.6 * Math.min(1, pk * 1.6); dk.lips.position.set(0, D.mouthY + 0.05, D.zFront + 0.12 + pk * 0.55); dk.lips.scale.set(s, s, s); }
    // limbs (root space; the body's squash moves the shoulders and hips)
    const grow = p.grow == null ? 1 : p.grow;
    dk.arms.forEach((a, i) => {
      const q = i ? p.armR : p.armL; if (!q || grow <= 0) { a.tube.visible = false; a.hand.visible = false; return; }
      const sd = a.sd, sh = V(sd * (halfW(D.shY) - 0.15) * sx, D.shY * sy, D.shZ * sz), H = V(...q.hand);
      const {J, B} = ik2(sh, H, D.upper, D.fore, q.pole ? V(...q.pole) : V(sd * 0.5, -1, -0.15));
      const end = limbTube(a.tube, [sh, J, B], Math.min(1, grow * 1.15));
      a.hand.visible = grow > 0.85; if (a.hand.visible) { a.hand.position.copy(B); a.hand.scale.setScalar(Math.min(1, (grow - 0.85) / 0.15)); }
      void end;
    });
    dk.legs.forEach((l, i) => {
      const q = i ? p.legR : p.legL; if (!q || grow <= 0) { l.tube.visible = false; l.foot.visible = false; return; }
      const sd = l.sd, hip = V(sd * D.hipX * sx, -D.H / 2 * sy + 0.3, D.hipZ * sz), A = r.worldToLocal(V(...q.foot));
      const {J, B} = ik2(hip, A, D.thigh, D.shin, q.pole ? V(...q.pole) : V(sd * 0.35, 0, 1));
      limbTube(l.tube, [hip, J, B], Math.min(1, grow * 1.15));
      l.foot.visible = grow > 0.85; if (l.foot.visible) {
        const qw = new T.Quaternion().setFromEuler(new T.Euler((90 + (q.toe || 0)) * deg, (q.yaw == null ? sd * 35 : q.yaw) * deg, 0, 'YXZ')); // capsule axis (y) along the toe direction
        const rq = new T.Quaternion(); r.getWorldQuaternion(rq); l.foot.quaternion.copy(rq.invert().multiply(qw));
        const dirW = V(0, 1, 0).applyQuaternion(qw), dirL = dirW.clone().applyQuaternion(new T.Quaternion().copy(r.quaternion).invert());
        l.foot.position.copy(B).add(dirL.multiplyScalar(D.footL * 0.5)); l.foot.scale.setScalar(Math.min(1, (grow - 0.85) / 0.15));
      }
    });
    r.updateMatrixWorld(true);
  };

  /* The bristle tips' plane as world corners (for wiping chalk), from a pose object (no rig needed). */
  const _m = new T.Matrix4(), _qq = new T.Quaternion();
  CD.brushQuad = function (p) {
    quatOf(p, _qq); _m.compose(V(p.x, p.y, p.z), _qq, V(p.sx || 1, p.sy || 1, p.sz || 1));
    const hw = D.W / 2 - 0.45, hh = D.H / 2 - 0.45, out = [];
    for (const [a, b] of [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]]) { const v = V(a, b, D.zTip).applyMatrix4(_m); out.push([v.x, v.y, v.z]); }
    return out;
  };
  CD.buildDuster = build;
})(window);
