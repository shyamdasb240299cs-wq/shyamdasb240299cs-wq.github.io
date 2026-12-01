/* The duster: a real blackboard brush-eraser that comes alive (three.js).
   - Body: a natural beech block (satin finish, chamfered edges, finger grooves down both long sides, chalk dust
     on its edges) holding a thick, dense pad of fine natural fibres (instanced, slightly splayed at the edges).
   - Face and limbs are chalk: the face is drawn in white chalk on the wood (like the stickman's), and the stick
     arms and legs are chalk too. Both draw themselves on when it wakes (face.reveal, grow).
   - Collisions: CD.resolveDuster keeps the body out of the board, the bottom rail, the tray floor and its lip.
   Local frame: origin near the body centre; y = the long axis (up when standing); +z = the face; fibres point to -z.
   CD.poseDuster(dk, pose) sets everything from a plain object every frame. */
(function (G) {
  'use strict';
  const T = G.THREE, CD = G.CD;
  const D = CD.DUSTER = {
    H: 15.2, W: 6.0,                                         // block length and width (cm)
    zFront: 2.5, zBack: -0.3, zTip: -2.75,                   // face, the wood's bristle side, fibre tips
    eyeY: 4.1, mouthY: 1.55, shY: -0.6, shZ: 1.1, hipX: 1.4, hipZ: 1.1,
    upper: 3.9, fore: 3.7, thigh: 3.4, shin: 3.4, limbR: 0.29, handR: 0.5, footL: 1.25,
  };
  D.halfW = () => D.W / 2;
  const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
  const deg = Math.PI / 180, clamp01 = v => Math.max(0, Math.min(1, v)), sstep = u => { u = clamp01(u); return u * u * (3 - 2 * u); };

  // the block's outline seen from the front: a rounded rectangle, finely sampled down the long sides (for the grooves)
  function outlinePts(inset, r = 0.85) {
    const w = D.W / 2 - inset, h = D.H / 2 - inset, pts = [], rr = Math.max(0.05, r - inset * 0.5);
    const arc = (cx, cy, a0) => { for (let i = 0; i <= 6; i++) { const a = a0 + i / 6 * Math.PI / 2; pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); } };
    const side = (x, y0, y1) => { for (let i = 1; i < 60; i++) pts.push([x, y0 + (y1 - y0) * i / 60]); };
    arc(w - rr, -h + rr, -Math.PI / 2); side(w, -h + rr, h - rr); arc(w - rr, h - rr, 0); arc(-w + rr, h - rr, Math.PI / 2); side(-w, h - rr, -h + rr); arc(-w + rr, -h + rr, Math.PI);
    return pts;
  }
  D.outlinePts = outlinePts;
  const shapeOf = pts => { const s = new T.Shape(); pts.forEach((p, i) => i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1])); s.closePath(); return s; };

  // ------------------------------------------------------------------ textures
  /* Beech: pale, fine straight grain with pores, a little handling grime at the ends, chalk dust along the edges.
     Mapped with u along the block's length and v across it. */
  function beechCanvas() {
    const w = 2048, h = 896, c = CD.cvs(w, h), x = c.getContext('2d'), H = CD.hash;
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#76502F'); g.addColorStop(0.5, '#805936'); g.addColorStop(1, '#704B2B'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 30; i++) { const y = H(i, 801) * h, bh = 12 + H(i, 802) * 80, q = x.createLinearGradient(0, y - bh, 0, y + bh); const col = H(i, 803) > 0.5 ? 'rgba(74,44,22,0.22)' : 'rgba(170,124,82,0.13)';
      q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(0.5, col); q.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = q; x.fillRect(0, y - bh, w, 2 * bh); }
    x.lineCap = 'round';
    for (let i = 0; i < 520; i++) { const y0 = H(i, 811) * h, a = 1.2 + H(i, 812) * 4.8, f = 0.5 + H(i, 813) * 1.6, ph = H(i, 814) * 6.28;
      x.strokeStyle = `rgba(${62 + (H(i, 815) * 26 | 0)},${38 + (H(i, 816) * 16 | 0)},${18 + (H(i, 817) * 10 | 0)},${(0.12 + H(i, 818) * 0.26).toFixed(3)})`; x.lineWidth = 1.0 + H(i, 819) * 2.4;
      x.beginPath(); for (let px = 0; px <= w; px += 16) { const yy = y0 + Math.sin(px / w * 6.283 * f + ph) * a; px ? x.lineTo(px, yy) : x.moveTo(px, yy); } x.stroke(); }
    for (let i = 0; i < 9000; i++) { x.fillStyle = `rgba(58,34,16,${(0.14 + H(i, 821) * 0.3).toFixed(3)})`; x.fillRect(H(i, 822) * w, H(i, 823) * h, 3 + H(i, 824) * 12, 1 + (H(i, 825) > 0.8 ? 1 : 0)); } // pores
    for (let i = 0; i < 380; i++) { x.fillStyle = `rgba(${H(i, 826) > 0.5 ? '176,128,84' : '84,50,24'},${(0.08 + H(i, 827) * 0.12).toFixed(3)})`; x.beginPath(); x.ellipse(H(i, 828) * w, H(i, 829) * h, 3 + H(i, 830) * 9, 1 + H(i, 831) * 1.6, 0, 0, 7); x.fill(); } // flecks
    for (const u of [0, 1]) { const q = x.createLinearGradient(u ? w : 0, 0, u ? w - 240 : 240, 0); q.addColorStop(0, 'rgba(70,45,25,0.24)'); q.addColorStop(1, 'rgba(70,45,25,0)'); x.fillStyle = q; x.fillRect(u ? w - 240 : 0, 0, 240, h); }
    // chalk dust: along both long edges and the ends, plus a few soft finger smudges
    for (const v of [0.075, 0.925]) for (let i = 0; i < 2400; i++) { const yy = v * h + (H(i, 831 + v * 10 | 0) - 0.5) * 68 * (0.4 + H(i, 832)), xx = H(i, 833 + v * 10 | 0) * w;
      x.fillStyle = `rgba(240,238,232,${(0.05 + H(i, 834) * 0.18).toFixed(3)})`; x.beginPath(); x.ellipse(xx, yy, 2 + H(i, 835) * 6, 1.2 + H(i, 836) * 3.2, 0, 0, 7); x.fill(); }
    for (let i = 0; i < 7; i++) { const cx = H(i, 841) * w, cy = h * (0.2 + H(i, 842) * 0.6), r = 36 + H(i, 843) * 68, q = x.createRadialGradient(cx, cy, 0, cx, cy, r);
      q.addColorStop(0, 'rgba(240,238,232,0.08)'); q.addColorStop(1, 'rgba(240,238,232,0)'); x.fillStyle = q; x.fillRect(cx - r, cy - r, 2 * r, 2 * r); }
    const id = x.getImageData(0, 0, w, h), d = id.data; for (let i = 0, k = 0; i < d.length; i += 4, k++) { const n = (H(k, 851) - 0.5) * 10; d[i] += n; d[i + 1] += n; d[i + 2] += n; } x.putImageData(id, 0, 0);
    return c;
  }

  // ------------------------------------------------------------------ geometry
  /* The wood: the outline extruded with chamfered edges, then finger grooves pressed into both long sides. */
  function woodGeometry() {
    const bevel = 0.34, depth = (D.zFront - D.zBack) - 2 * bevel;
    const g = new T.ExtrudeGeometry(shapeOf(outlinePts(bevel * 0.92)), {depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.92, bevelSegments: 4, curveSegments: 6, steps: 12});
    g.translate(0, 0, D.zBack + bevel);
    const p = g.attributes.position, uv = g.attributes.uv, zc = (D.zFront + D.zBack) / 2, gw = 0.62, gd = 0.32, yEnd = D.H / 2 - 1.7;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i); const y = p.getY(i), z = p.getZ(i);
      if (Math.abs(x) > D.W / 2 - 0.5) { const u = (z - zc) / gw; if (Math.abs(u) < 1) { const fy = sstep((yEnd - Math.abs(y)) / 1.4); x -= Math.sign(x) * gd * Math.pow(Math.cos(u * Math.PI / 2), 2) * fy; p.setX(i, x); } }
    }
    g.computeVertexNormals();
    // UVs by face direction, so the grain runs along the block on every face (no smeared texels on the sides and ends)
    const nrm = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), nx = Math.abs(nrm.getX(i)), ny = Math.abs(nrm.getY(i));
      if (nx > 0.6) uv.setXY(i, (y + D.H / 2 + 0.4) / (D.H + 0.8), 0.18 + (z - D.zBack) / (D.W + 1.0));
      else if (ny > 0.6) uv.setXY(i, 0.04 + (z - D.zBack) / (D.H + 0.8), (x + D.W / 2 + 0.5) / (D.W + 1.0));
      else uv.setXY(i, (y + D.H / 2 + 0.4) / (D.H + 0.8), (x + D.W / 2 + 0.5) / (D.W + 1.0));
    }
    return g;
  }
  /* Fibres: a triangular strand, root at +y (into the wood) and tip at -y, darker at the root. */
  function fibreGeometry() {
    const g = new T.CylinderGeometry(0.036, 0.029, 1, 3, 1, true), p = g.attributes.position, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const k = p.getY(i) > 0 ? 0.55 : 1.6; col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = k; }
    g.setAttribute('color', new T.BufferAttribute(col, 3)); return g;
  }

  // ------------------------------------------------------------------ build
  function build(S, M3 = {}) {
    const root = new T.Group(), body = new T.Group(); root.add(body); S.add(root);
    const bc = beechCanvas(), bm = CD.deriveMaps(bc, {strength: 2.2, blur: true, rough: [0.4, 0.32]});
    const M = {
      wood: new T.MeshPhysicalMaterial({map: CD.tex(bc), normalMap: CD.tex(bm.normal, {linear: true}), normalScale: new T.Vector2(0.75, 0.75), roughnessMap: CD.tex(bm.rough, {linear: true}), roughness: 1,
        clearcoat: 0.2, clearcoatRoughness: 0.42, envMapIntensity: 0.45}),
      fibre: new T.MeshStandardMaterial({color: '#FFFFFF', vertexColors: true, roughness: 0.66, envMapIntensity: 0.22}),
      core: new T.MeshStandardMaterial({color: '#0F0F11', roughness: 1}),
      chalk: M3.chalk || new T.MeshStandardMaterial({color: '#FFFFFF', roughness: 0.96, emissive: '#1E1D1A', envMapIntensity: 0.2}),
    };
    body.add(CD.mesh(woodGeometry(), M.wood));
    // a dark core inside the fibre pad (no see-through gaps); its underside carries the packed fibre tips, and real fibres
    // stand all round its edge, where the pad is seen from the side (the inner ones would only ever be hidden)
    const core = CD.mesh(CD.roundedBox(D.W - 1.0, D.H - 1.0, 1.9, 2, 0.3), M.core); core.position.z = D.zBack - 1.0; body.add(core);
    const tipC = CD.cvs(256, 640), tx = tipC.getContext('2d'); tx.fillStyle = '#161618'; tx.fillRect(0, 0, 256, 640);
    for (let i = 0; i < 9000; i++) { const r = CD.hash(i, 81), k = r < 0.2 ? 30 : r > 0.9 ? 120 + CD.hash(i, 82) * 70 : r > 0.66 ? 70 + CD.hash(i, 83) * 30 : 40 + CD.hash(i, 84) * 20;
      tx.fillStyle = `rgb(${k},${k},${Math.round(k * 1.02)})`; tx.beginPath(); tx.arc(CD.hash(i, 85) * 256, CD.hash(i, 86) * 640, 1.1 + CD.hash(i, 87) * 1.3, 0, 7); tx.fill(); }
    const tips = new T.Mesh(new T.PlaneGeometry(D.W - 0.7, D.H - 0.7), new T.MeshStandardMaterial({map: CD.tex(tipC), roughness: 0.8, envMapIntensity: 0.15}));
    tips.rotation.y = Math.PI; tips.position.z = D.zTip + 0.22; tips.receiveShadow = true; body.add(tips);
    const spots = [], sp = 0.064, hw = D.W / 2 - 0.28, hh = D.H / 2 - 0.28, ring = 0.62;
    for (let iy = 0, y = -hh; y <= hh; iy++, y += sp) for (let ix = 0, x = -hw; x <= hw; ix++, x += sp) {
      const n = iy * 1000 + ix, jx = x + (CD.hash(n, 61) - 0.5) * sp * 0.9, jy = y + (CD.hash(n, 62) - 0.5) * sp * 0.9;
      const cx = Math.max(0, Math.abs(jx) - (hw - 0.55)), cy = Math.max(0, Math.abs(jy) - (hh - 0.55)); if (Math.hypot(cx, cy) > 0.55) continue; // rounded corners
      if (Math.abs(jx) < hw - ring && Math.abs(jy) < hh - ring) continue; // inside: covered by the core and its tips
      spots.push([jx, jy]);
    }
    const fibres = new T.InstancedMesh(fibreGeometry(), M.fibre, spots.length); fibres.castShadow = false; fibres.receiveShadow = true; // the dark core casts the pad's shadow
    const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), col = new T.Color(), base = new T.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2);
    spots.forEach((s, i) => {
      const L = 2.45 + (CD.hash(i, 71) - 0.5) * 0.26, ex = Math.max(0, Math.abs(s[0]) - (hw - 0.6)) / 0.6, ey = Math.max(0, Math.abs(s[1]) - (hh - 0.6)) / 0.6;
      // a little random lean, and the outer fibres splay outwards
      e.set((CD.hash(i, 72) - 0.5) * 0.1 + Math.sign(s[1]) * ey * 0.2, 0, -(CD.hash(i, 73) - 0.5) * 0.1 - Math.sign(s[0]) * ex * 0.2); q.setFromEuler(e).multiply(base);
      const dir = V(0, -1, 0).applyQuaternion(q); // root -> tip
      m4.compose(V(s[0], s[1], D.zBack + 0.15).add(dir.clone().multiplyScalar(L / 2)), q, V(1, L, 1));
      fibres.setMatrixAt(i, m4);
      const r = CD.hash(i, 74), k = r < 0.2 ? 0.05 : r > 0.9 ? 0.38 + CD.hash(i, 75) * 0.18 : r > 0.66 ? 0.2 + CD.hash(i, 77) * 0.1 : 0.09 + CD.hash(i, 76) * 0.07;
      fibres.setColorAt(i, col.setRGB(k, k, k * 1.02));
    });
    fibres.instanceMatrix.needsUpdate = true; body.add(fibres);
    // the chalk face: a live canvas on the flat of the front face
    const fw = D.W - 0.7, fh = D.H - 0.7, fc = CD.cvs(Math.round(fw * 80), Math.round(fh * 80)), ftex = CD.tex(fc); ftex.anisotropy = 4;
    const face = new T.Mesh(new T.PlaneGeometry(fw, fh), new T.MeshStandardMaterial({map: ftex, transparent: true, roughness: 0.95, emissive: '#2C2B27', emissiveMap: ftex, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false}));
    face.position.z = D.zFront + 0.005; face.receiveShadow = true; body.add(face);
    const grain = CD.cvs(fc.width, fc.height); { const gx = grain.getContext('2d'), id = gx.createImageData(fc.width, fc.height), dd = id.data;
      for (let i = 0, k = 0; i < dd.length; i += 4, k++) { const r = CD.hash(k, 93); dd[i + 3] = r > 0.62 ? Math.round(255 * Math.pow((r - 0.62) / 0.38, 1.6)) : 0; } gx.putImageData(id, 0, 0); }
    // chalk limbs
    const arms = [1, -1].map(sd => { const tube = CD.mesh(new T.BufferGeometry(), M.chalk); const hand = CD.mesh(new T.SphereGeometry(D.handR, 20, 14), M.chalk); root.add(tube, hand); return {sd, tube, hand}; });
    const legs = [1, -1].map(sd => { const tube = CD.mesh(new T.BufferGeometry(), M.chalk); const foot = CD.mesh(new T.CapsuleGeometry(D.limbR * 1.05, D.footL, 4, 10), M.chalk); root.add(tube, foot); return {sd, tube, foot}; });
    return {root, body, fibres, face, fc, ftex, grain, faceKey: '', arms, legs, M, fw, fh};
  }

  // ------------------------------------------------------------------ the chalk face (like the stickman's)
  /* f: {open 0..1, happy 0..1 (^ eyes), closed 0..1 (sleepy lids), gaze [x,y], pupil (<0.9: outlined eyes with a dot), dizzy (spiral eyes, spin),
     heart 0/1, browY [l,r], browTilt [l,r] (deg, - angry), mouth: {shape 'arc'|'o'|'open'|'grin'|'wave'|'pucker'|'yawn'|'smirk',
     open, curve -1..1, wide}, blush, reveal 0..1 (draws the face on, stroke by stroke)} */
  function drawFace(dk, f) {
    const key = JSON.stringify(f); if (key === dk.faceKey) return; dk.faceKey = key;
    const c = dk.fc, x = c.getContext('2d'), k = 80, cx = c.width / 2, cy0 = c.height / 2;
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, c.width, c.height);
    const rev = f.reveal == null ? 1 : f.reveal; if (rev <= 0) { dk.ftex.needsUpdate = true; return; }
    const seg = (a, b) => clamp01((rev - a) / (b - a)), ink = '#F3F0E8';
    x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = ink; x.fillStyle = ink; x.lineWidth = 0.22 * k;
    const ey = cy0 - D.eyeY * k, my = cy0 - D.mouthY * k, gz = f.gaze || [0, 0], gx = gz[0] * 0.22 * k, gy = -gz[1] * 0.18 * k;
    // eyes
    for (const [sd, r0] of [[-1, 0], [1, 0.12]]) {
      const pr = seg(r0, r0 + 0.3); if (pr <= 0) continue;
      // the eye stays put; the pupil (a hole in the chalk, so the wood shows dark) follows the gaze, with a catch-light
      const ex = cx + sd * 1.32 * k, eyy = ey, open = (f.open == null ? 1 : f.open) * (1 - (f.blink || 0)), happy = f.happy || 0, closed = f.closed || 0, ps = f.pupil == null ? 1 : f.pupil;
      x.save(); x.globalAlpha = pr;
      if (f.dizzy) { // spiral eyes, turning
        x.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 5 + (f.spin || 0) * sd, rr = (0.08 + 0.42 * i / 40) * k * pr; x[i ? 'lineTo' : 'moveTo'](ex + Math.cos(a) * rr, eyy + Math.sin(a) * rr * 1.15); } x.lineWidth = 0.13 * k; x.stroke(); x.lineWidth = 0.22 * k; }
      else if (f.heart) { const s = 0.62 * k * (1 + (f.beat || 0) * 0.15) * pr; x.beginPath(); for (let i = 0; i <= 30; i++) { const a = i / 30 * Math.PI * 2, hx = 16 * Math.pow(Math.sin(a), 3), hy = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a); x[i ? 'lineTo' : 'moveTo'](ex + hx / 16 * s, eyy - hy / 16 * s); } x.fill(); }
      else if (happy > 0.5) { x.beginPath(); x.moveTo(ex - 0.44 * k, eyy + 0.12 * k); x.quadraticCurveTo(ex, eyy - 0.5 * k * happy, ex + 0.44 * k, eyy + 0.12 * k); x.stroke(); }
      else if (closed > 0.6 || open < 0.12) { x.beginPath(); x.moveTo(ex - 0.44 * k, eyy); x.quadraticCurveTo(ex, eyy + 0.28 * k * (closed > 0.6 ? 1 : 0.2), ex + 0.44 * k, eyy); x.stroke(); }
      else {
        const rx = 0.52 * k * pr * (ps < 1 ? 1.08 : 1), ry = 0.74 * k * Math.max(0.08, open) * pr * (ps < 1 ? 1.1 : 1);
        x.beginPath(); x.ellipse(ex, eyy, rx, ry, 0, 0, 7); x.fill();
        if (pr > 0.6) { x.save(); x.beginPath(); x.ellipse(ex, eyy, rx, ry, 0, 0, 7); x.clip();
          const px = ex + gx * 1.05, py = eyy + gy * 1.15 + 0.05 * k, pr2 = 0.27 * k * ps;
          x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(px, py, pr2, 0, 7); x.fill(); x.globalCompositeOperation = 'source-over';
          x.beginPath(); x.arc(px - pr2 * 0.38, py - pr2 * 0.42, 0.075 * k, 0, 7); x.fill(); x.restore(); }
        if (closed > 0.05) { x.globalCompositeOperation = 'destination-out'; x.fillRect(ex - 0.62 * k, eyy - 0.78 * k, 1.24 * k, 1.34 * k * closed); x.globalCompositeOperation = 'source-over'; x.beginPath(); x.moveTo(ex - 0.46 * k, eyy - 0.6 * k + 1.2 * k * closed); x.lineTo(ex + 0.46 * k, eyy - 0.6 * k + 1.2 * k * closed); x.stroke(); } }
      // brow
      const pb = seg(0.32 + r0 * 0.5, 0.55); const by = (f.browY ? f.browY[sd < 0 ? 0 : 1] : 0), bt = (f.browTilt ? f.browTilt[sd < 0 ? 0 : 1] : 0) * deg;
      if (pb > 0 && (Math.abs(by) > 0.05 || Math.abs(bt) > 0.01 || f.brows)) { const bx = cx + sd * 1.32 * k, byy = ey - 1.12 * k - by * 0.34 * k, L = 0.56 * k * pb;
        x.beginPath(); x.moveTo(bx - sd * L * Math.cos(bt), byy - L * Math.sin(bt)); x.lineTo(bx + sd * L * Math.cos(bt), byy + L * Math.sin(bt)); x.stroke(); } // inner end first; bt < 0 lowers it (angry)
      x.restore();
    }
    // mouth
    const pm = seg(0.55, 0.9);
    if (pm > 0) {
      const m = f.mouth || {shape: 'arc', curve: 0.5}, sh = m.shape || 'arc', W = 1.05 * k * (m.wide || 1) * pm, cv = m.curve == null ? 0.5 : m.curve, op = m.open || 0;
      x.save(); x.lineWidth = 0.2 * k;
      if (sh === 'arc' || sh === 'smirk') { const sk = sh === 'smirk' ? 1 : 0; x.beginPath(); x.moveTo(cx - W, my - cv * 0.2 * k + sk * 0.1 * k); x.quadraticCurveTo(cx + sk * 0.25 * W, my + cv * 0.5 * k, cx + W, my - cv * 0.2 * k - sk * 0.32 * k); x.stroke(); }
      else if (sh === 'wave') { x.beginPath(); for (let i = 0; i <= 20; i++) { const u = i / 20; x[i ? 'lineTo' : 'moveTo'](cx - W + 2 * W * u, my + Math.sin(u * Math.PI * 3) * 0.1 * k); } x.stroke(); }
      else if (sh === 'o' || sh === 'yawn') { const r = sh === 'yawn' ? (0.35 + op * 0.75) * k : (0.16 + op * 0.3) * k; x.beginPath(); x.ellipse(cx, my, r * (sh === 'yawn' ? 0.72 : 0.85), r, 0, 0, 7); x.stroke();
        if (op > 0.4) { x.lineWidth = 0.1 * k; x.beginPath(); x.arc(cx, my + r * 0.55, r * 0.42, Math.PI * 1.15, Math.PI * 1.85); x.stroke(); } }
      else if (sh === 'pucker') { const s = 0.3 * k; x.beginPath(); x.moveTo(cx - s, my); x.quadraticCurveTo(cx - s * 0.6, my - s * 0.8, cx, my - s * 0.35); x.quadraticCurveTo(cx + s * 0.6, my - s * 0.8, cx + s, my); x.quadraticCurveTo(cx, my + s * 0.95, cx - s, my); x.stroke(); x.beginPath(); x.moveTo(cx - s * 0.6, my); x.lineTo(cx + s * 0.6, my); x.stroke(); }
      else { // open smile / grin: a D outline, tongue line or teeth
        const h = (0.22 + op * 0.5) * k; x.beginPath(); x.moveTo(cx - W, my - cv * 0.12 * k); x.quadraticCurveTo(cx, my - cv * 0.02 * k, cx + W, my - cv * 0.12 * k); x.quadraticCurveTo(cx + W * 0.75, my + h, cx, my + h); x.quadraticCurveTo(cx - W * 0.75, my + h, cx - W, my - cv * 0.12 * k); x.closePath(); x.stroke();
        x.lineWidth = 0.1 * k;
        if (sh === 'grin') { x.beginPath(); x.moveTo(cx - W * 0.92, my + h * 0.32); x.lineTo(cx + W * 0.92, my + h * 0.32); for (let i = -2; i <= 2; i++) { x.moveTo(cx + i * W * 0.3, my - 0.06 * k); x.lineTo(cx + i * W * 0.3, my + h * 0.32); } x.stroke(); }
        else { x.beginPath(); x.arc(cx + 0.06 * k, my + h * 0.98, W * 0.38, Math.PI * 1.12, Math.PI * 1.88); x.stroke(); }
      }
      x.restore();
      if (f.blush > 0.05) { x.save(); x.globalAlpha = 0.75 * f.blush * pm; x.lineWidth = 0.08 * k; for (const sd of [-1, 1]) for (let i = -1; i <= 1; i++) { const bx = cx + sd * 2.0 * k + i * 0.2 * k, byy = my - 0.62 * k; x.beginPath(); x.moveTo(bx - 0.08 * k, byy + 0.12 * k); x.lineTo(bx + 0.08 * k, byy - 0.12 * k); x.stroke(); } x.restore(); }
    }
    // chalk breaks up on the wood's grain
    x.globalCompositeOperation = 'destination-out'; x.globalAlpha = 0.6; x.drawImage(dk.grain, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    dk.ftex.needsUpdate = true;
  }

  // ------------------------------------------------------------------ limbs
  function ik2(A, B, L1, L2, pole) {
    const d = B.clone().sub(A); let Dd = d.length(); const maxD = (L1 + L2) * 0.998, minD = Math.abs(L1 - L2) + 0.2;
    if (Dd > maxD) { d.setLength(maxD); Dd = maxD; } if (Dd < minD) { d.setLength(minD); Dd = minD; }
    const u = d.clone().normalize(), a = (L1 * L1 - L2 * L2 + Dd * Dd) / (2 * Dd), h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
    const p = pole.clone().sub(u.clone().multiplyScalar(pole.dot(u))); if (p.lengthSq() < 1e-6) p.set(0, 0, 1); p.normalize();
    return {J: A.clone().add(u.clone().multiplyScalar(a)).add(p.multiplyScalar(h)), B: A.clone().add(d)};
  }
  function limbTube(mesh, pts, grow) {
    if (mesh.geometry) mesh.geometry.dispose();
    const g = clamp01(grow == null ? 1 : grow); if (g <= 0.01) { mesh.geometry = new T.BufferGeometry(); mesh.visible = false; return; }
    const full = new T.CatmullRomCurve3(pts, false, 'centripetal'); mesh.visible = true;
    const curve = g < 1 ? new T.CatmullRomCurve3(full.getSpacedPoints(40).slice(0, Math.max(2, Math.round(40 * g) + 1)), false, 'centripetal') : full;
    mesh.geometry = new T.TubeGeometry(curve, 30, D.limbR, 8, false);
  }

  // ------------------------------------------------------------------ orientation
  const Q = {stand: new T.Quaternion(), lying: new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(V(0, 0, 1), V(1, 0, 0), V(0, 1, 0)))};
  CD.DQ = Q;
  const _q = new T.Quaternion(), _e = new T.Euler();
  function quatOf(p, out = new T.Quaternion()) {
    if (p.q) out.set(p.q[0], p.q[1], p.q[2], p.q[3]); else out.identity();
    _e.set((p.pitch || 0) * deg, (p.yaw || 0) * deg, (p.roll || 0) * deg, 'YXZ'); _q.setFromEuler(_e); return out.premultiply(_q);
  }
  CD.dusterQuat = quatOf;

  // ------------------------------------------------------------------ collisions
  /* Points on the body (wood and fibre pad) in world space for a pose. */
  const _m = new T.Matrix4(), _qq = new T.Quaternion();
  function bodyPoints(p) {
    quatOf(p, _qq); _m.compose(V(p.x, p.y, p.z), _qq, V(p.sx || 1, p.sy || 1, p.sz || 1));
    const out = [], xs = [-D.W / 2, 0, D.W / 2], ys = [-D.H / 2, -D.H / 4, 0, D.H / 4, D.H / 2], zs = [D.zTip, D.zBack, D.zFront];
    for (const x of xs) for (const y of ys) for (const z of zs) out.push(V(x, y, z).applyMatrix4(_m));
    return out;
  }
  /* Push a pose out of the board (z >= 0), the bottom rail (y < 0 -> z >= 1.25), the tray floor (y >= -2 over the
     trough) and the tray lip (below its top, z <= 8.5). Moves p in place; returns how far it moved. */
  CD.resolveDuster = function (p, o = {}) {
    let moved = 0;
    for (let it = 0; it < 4; it++) {
      let dy = 0, dz = 0, dzBack = 0;
      for (const v of bodyPoints(p)) {
        if (v.z < 0.02) dz = Math.max(dz, 0.02 - v.z);
        if (v.y < 0 && v.z < 1.25) { const up = -v.y, fw = 1.25 - v.z; if (up <= fw) dy = Math.max(dy, up); else dz = Math.max(dz, fw); }
        if (v.z >= 1.25 && v.z <= 8.6 && v.y < -2.0) dy = Math.max(dy, -2.0 - v.y);
        if (v.y < -0.4 && v.z > 8.5) dzBack = Math.min(dzBack, 8.5 - v.z);
        if (o.floorY != null && v.y < o.floorY) dy = Math.max(dy, o.floorY - v.y);
      }
      if (dy < 1e-4 && dz < 1e-4 && dzBack > -1e-4) break;
      p.y += dy; p.z += dz + dzBack; moved += dy + dz - dzBack;
    }
    return moved;
  };
  /* The chalk stick (tip point + unit direction to the tail, 9 cm, radius 0.7): keep it out of the same solids. */
  CD.resolveChalk = function (tip, dir, len = 9, r = 0.72) {
    for (let it = 0; it < 4; it++) {
      let dy = 0, dz = 0;
      for (const s of [0, 0.5, 1]) {
        const x = tip[0] + dir[0] * len * s, y = tip[1] + dir[1] * len * s, z = tip[2] + dir[2] * len * s;
        if (z < r) dz = Math.max(dz, r - z);
        if (y < r && z < 1.25 + r) { const up = r - y, fw = 1.25 + r - z; if (up <= fw) dy = Math.max(dy, up); else dz = Math.max(dz, fw); }
        if (z >= 1.25 && z <= 8.6 && y < -2.0 + r) dy = Math.max(dy, -2.0 + r - y);
      }
      if (dy < 1e-4 && dz < 1e-4) break; tip[1] += dy; tip[2] += dz;
    }
    return tip;
  };

  // ------------------------------------------------------------------ pose
  /* p = {x, y, z, q?, yaw, pitch, roll (deg), sx, sy, face: {...chalk face}, grow (limbs 0..1),
     armL/armR: {hand: [x,y,z] body space, pole}, legL/legR: {foot: [x,y,z] world, pole, yaw (deg), toe (deg)}, collide: true} */
  CD.poseDuster = function (dk, p) {
    if (p.collide !== false) CD.resolveDuster(p);
    const r = dk.root, b = dk.body;
    r.position.set(p.x, p.y, p.z); quatOf(p, r.quaternion);
    const sx = p.sx || 1, sy = p.sy || 1, sz = p.sz || 1; b.scale.set(sx, sy, sz); r.updateMatrixWorld(true);
    drawFace(dk, p.face || {reveal: 0});
    const grow = p.grow == null ? 1 : p.grow, ga = p.growArms == null ? grow : p.growArms, gl = p.growLegs == null ? grow : p.growLegs;
    dk.arms.forEach((a, i) => {
      const q = i ? p.armR : p.armL; if (!q || ga <= 0) { a.tube.visible = false; a.hand.visible = false; return; }
      const sd = a.sd, sh = V(sd * (D.W / 2 - 0.2) * sx, D.shY * sy, D.shZ * sz), H = V(...q.hand);
      const {J, B} = ik2(sh, H, D.upper, D.fore, q.pole ? V(...q.pole) : V(sd * 0.5, -1, -0.15));
      limbTube(a.tube, [sh, J, B], Math.min(1, ga * 1.15));
      a.hand.visible = ga > 0.85; if (a.hand.visible) { a.hand.position.copy(B); a.hand.scale.setScalar(Math.min(1, (ga - 0.85) / 0.15)); }
    });
    dk.legs.forEach((l, i) => {
      const q = i ? p.legR : p.legL; if (!q || gl <= 0) { l.tube.visible = false; l.foot.visible = false; return; }
      const sd = l.sd, hip = V(sd * D.hipX * sx, -D.H / 2 * sy + 0.25, D.hipZ * sz), A = r.worldToLocal(V(...q.foot));
      const {J, B} = ik2(hip, A, D.thigh, D.shin, q.pole ? V(...q.pole) : V(sd * 0.35, 0, 1));
      limbTube(l.tube, [hip, J, B], Math.min(1, gl * 1.15));
      l.foot.visible = gl > 0.85; if (l.foot.visible) {
        const qw = new T.Quaternion().setFromEuler(new T.Euler((90 + (q.toe || 0)) * deg, (q.yaw == null ? sd * 35 : q.yaw) * deg, 0, 'YXZ'));
        const rq = new T.Quaternion(); r.getWorldQuaternion(rq); l.foot.quaternion.copy(rq.clone().invert().multiply(qw));
        const dirL = V(0, 1, 0).applyQuaternion(qw).applyQuaternion(rq.clone().invert());
        l.foot.position.copy(B).add(dirL.multiplyScalar(D.footL * 0.5)); l.foot.scale.setScalar(Math.min(1, (gl - 0.85) / 0.15));
      }
    });
    r.updateMatrixWorld(true);
  };

  /* The fibre tips' plane as world corners (for wiping chalk), from a pose object. */
  CD.brushQuad = function (p) {
    quatOf(p, _qq); _m.compose(V(p.x, p.y, p.z), _qq, V(p.sx || 1, p.sy || 1, p.sz || 1));
    const hw = D.W / 2 - 0.3, hh = D.H / 2 - 0.3, out = [];
    for (const [a, b] of [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]]) { const v = V(a, b, D.zTip).applyMatrix4(_m); out.push([v.x, v.y, v.z]); }
    return out;
  };
  /* The part of the brush actually pressed on the board: the fibre-tip quad clipped to z <= depth (fibres within
     `depth` cm of the board bend onto it). Returns a board-space polygon [[x, y], ...] or null when not touching. */
  CD.brushContact = function (p, depth = 0.9) {
    const quad = CD.brushQuad(p); if (Math.min(...quad.map(v => v[2])) > depth) return null;
    const out = [];
    for (let i = 0; i < 4; i++) {
      const a = quad[i], b = quad[(i + 1) % 4], ina = a[2] <= depth, inb = b[2] <= depth;
      if (ina) out.push([a[0], a[1]]);
      if (ina !== inb) { const u = (depth - a[2]) / (b[2] - a[2]); out.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]); }
    }
    return out.length >= 3 ? out : null;
  };
  CD.buildDuster = build;
})(window);
