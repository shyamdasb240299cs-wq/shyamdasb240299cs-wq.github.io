/* Chalk vs Duster: the 3D set (three.js r149, WebGL).
   Renderer, camera, lights, the room, the blackboard (its face is a live canvas the chalk drawings are painted into),
   the varnished oak frame and chalk tray, a cardboard chalk box, chalk sticks and crumbs, small 3D effects.
   Every surface carries procedural colour, normal and roughness maps, so it reads as a real material under a soft,
   directional key light (a large spot with a natural fall-off across the board) and a dim fill.
   Units: cm. The board face is z = 0, its bottom edge (the stickman's floor) y = 0, +z towards the camera.
   Everything is set from the time on every frame, so render workers stay deterministic. */
(function (G) {
  'use strict';
  const T = G.THREE, CD = G.CD = G.CD || {};
  const hash = CD.hash = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; h ^= h >>> 16; return ((h >>> 0) % 100000) / 100000; };

  // ------------------------------------------------------------------ measurements
  // the board's paintable face: x0..x1, y0..y1 cm at px pixels per cm (28 px/cm: sharper than the 1440 px frame needs)
  const B = CD.B = {x0: -46, x1: 46, y0: 0, y1: 76, px: 28};
  const BOARD = CD.BOARD = {x0: -65, x1: 65, y0: 0, y1: 100};
  B.W = Math.round((B.x1 - B.x0) * B.px); B.H = Math.round((B.y1 - B.y0) * B.px);
  CD.cv = (x, y) => [(x - B.x0) * B.px, (B.y1 - y) * B.px]; // board cm -> canvas px
  CD.bd = (cx, cy) => [cx / B.px + B.x0, B.y1 - cy / B.px]; // canvas px -> board cm
  // the rail under the board (top at y = 0, front at z = 1.2), the tray trough (floor top y = -2, z 1.2..9.4), its lip
  const TRAY = CD.TRAY = {floor: -2.0, z0: 1.2, z1: 9.4, lip: -0.4, rail: 1.2};
  const ROOM = CD.ROOM = {floor: -85, wall: -1.4};
  const BOX = CD.BOXDIM = {w: 9, h: 5.6, d: 5.5, th: 0.13};

  // ------------------------------------------------------------------ procedural textures
  const cvs = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  CD.cvs = cvs;
  const c255 = v => v < 0 ? 0 : v > 255 ? 255 : v;
  const smooth = (a, b, x) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
  /* value noise on a gw x gh grid that wraps; returns (u, v) -> 0..1 */
  function noise2(gw, gh, seed) {
    const g = new Float32Array(gw * gh); for (let i = 0; i < g.length; i++) g[i] = hash(i, seed);
    return (u, v) => {
      const fx = (u - Math.floor(u)) * gw, fy = (v - Math.floor(v)) * gh, ix = fx | 0, iy = fy | 0, tx = fx - ix, ty = fy - iy;
      const x1 = ix + 1 === gw ? 0 : ix + 1, y1 = iy + 1 === gh ? 0 : iy + 1, a = g[iy * gw + ix], b = g[iy * gw + x1], c = g[y1 * gw + ix], d = g[y1 * gw + x1];
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty); return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
    };
  }
  CD.noise2 = noise2;
  function grain(x, w, h, seed, amp, mono = true) { // per-pixel noise, +-amp
    const id = x.getImageData(0, 0, w, h), d = id.data;
    for (let i = 0, k = 0; i < d.length; i += 4, k++) {
      const n = (hash(k, seed) - 0.5) * 2 * amp;
      d[i] = c255(d[i] + n); d[i + 1] = c255(d[i + 1] + (mono ? n : (hash(k, seed + 1) - 0.5) * 2 * amp)); d[i + 2] = c255(d[i + 2] + n);
    }
    x.putImageData(id, 0, 0);
  }
  /* Normal and roughness maps from a canvas' luminance: dark reads as low (grain, pores, dents) and, if asked, rough.
     o.strength: relief; o.blur: soften pixel noise first; o.rough: [r0, r1] -> roughness = r0 + r1 * darkness. */
  function deriveMaps(c, o = {}) {
    const w = c.width, h = c.height, src = c.getContext('2d').getImageData(0, 0, w, h).data, N = w * h, L = new Float32Array(N);
    for (let i = 0, k = 0; k < N; i += 4, k++) L[k] = (src[i] * 0.3 + src[i + 1] * 0.59 + src[i + 2] * 0.11) / 255;
    if (o.blur) {
      const t = new Float32Array(N);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) t[y * w + x] = (L[y * w + (x ? x - 1 : w - 1)] + 2 * L[y * w + x] + L[y * w + (x < w - 1 ? x + 1 : 0)]) * 0.25;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) L[y * w + x] = (t[(y ? y - 1 : h - 1) * w + x] + 2 * t[y * w + x] + t[(y < h - 1 ? y + 1 : 0) * w + x]) * 0.25;
    }
    const s = o.strength || 3, n = cvs(w, h), nx = n.getContext('2d'), nd = nx.createImageData(w, h), d = nd.data;
    for (let y = 0; y < h; y++) {
      const yu = (y ? y - 1 : h - 1) * w, yd = (y < h - 1 ? y + 1 : 0) * w, yc = y * w;
      for (let x = 0; x < w; x++) {
        const xl = x ? x - 1 : w - 1, xr = x < w - 1 ? x + 1 : 0;
        const gx = (L[yc + xl] - L[yc + xr]) * s, gy = (L[yd + x] - L[yu + x]) * s, il = 1 / Math.sqrt(gx * gx + gy * gy + 1), j = (yc + x) * 4;
        d[j] = (gx * il * 0.5 + 0.5) * 255; d[j + 1] = (gy * il * 0.5 + 0.5) * 255; d[j + 2] = (il * 0.5 + 0.5) * 255; d[j + 3] = 255;
      }
    }
    nx.putImageData(nd, 0, 0);
    let r = null;
    if (o.rough) {
      r = cvs(w, h); const rx = r.getContext('2d'), rd = rx.createImageData(w, h), q = rd.data, [r0, r1] = o.rough;
      let lo = 1, hi = 0; for (let k = 0; k < N; k += 7) { if (L[k] < lo) lo = L[k]; if (L[k] > hi) hi = L[k]; } const sp = Math.max(1e-3, hi - lo);
      for (let k = 0; k < N; k++) { const v = c255((r0 + r1 * (1 - (L[k] - lo) / sp)) * 255); q[k * 4] = q[k * 4 + 1] = q[k * 4 + 2] = v; q[k * 4 + 3] = 255; }
      rx.putImageData(rd, 0, 0);
    }
    return {normal: n, rough: r};
  }
  CD.deriveMaps = deriveMaps;
  /* Varnished oak, grain along u: growth-ring stripes that drift and arch, fine fibre streaks, open pores (short
     dark dashes), a few lighter ray flecks, and a slow colour drift between boards. */
  function oakCanvas(w, h, o) {
    const c = cvs(w, h), x = c.getContext('2d'), sd = o.seed || 1, img = x.createImageData(w, h), d = img.data;
    const nA = noise2(9, 2, sd + 1), nB = noise2(40, 5, sd + 2), nF = noise2(Math.round(w / 34), Math.round(h / 2.6), sd + 3), nC = noise2(5, 2, sd + 4);
    const base = o.base, dark = o.dark, light = o.light, rings = o.rings || 5;
    for (let y = 0; y < h; y++) {
      const v = y / h;
      for (let i = 0; i < w; i++) {
        const u = i / w, warp = (nA(u, v) - 0.5) * 0.85 + (nB(u, v) - 0.5) * 0.22;
        const r = (v + warp * 0.32) * rings + (nC(u, v * 0.5) - 0.5) * 1.1, f = r - Math.floor(r);
        const late = smooth(0.42, 0.66, f) * (1 - smooth(0.8, 0.97, f));
        const k = 0.6 * late + 0.26 * (nF(u, v) - 0.5) + (nC(u * 1.7 + 0.37, v) - 0.5) * 0.16, j = (y * w + i) * 4;
        if (k >= 0) { d[j] = base[0] + (dark[0] - base[0]) * k; d[j + 1] = base[1] + (dark[1] - base[1]) * k; d[j + 2] = base[2] + (dark[2] - base[2]) * k; }
        else { d[j] = base[0] + (light[0] - base[0]) * -k; d[j + 1] = base[1] + (light[1] - base[1]) * -k; d[j + 2] = base[2] + (light[2] - base[2]) * -k; }
        d[j + 3] = 255;
      }
    }
    x.putImageData(img, 0, 0);
    for (let i = 0; i < (o.pores || 9000); i++) { // pores
      const px = hash(i, sd + 11) * w, py = hash(i, sd + 12) * h, L = 2 + hash(i, sd + 13) * 10;
      x.fillStyle = `rgba(${o.pore || '52,30,14'},${(0.16 + hash(i, sd + 14) * 0.34).toFixed(3)})`; x.fillRect(px, py, L, hash(i, sd + 15) > 0.82 ? 2 : 1);
    }
    for (let i = 0; i < (o.flecks || 260); i++) { // ray flecks
      const px = hash(i, sd + 21) * w, py = hash(i, sd + 22) * h;
      x.fillStyle = `rgba(${hash(i, sd + 23) > 0.5 ? '214,170,118' : '96,58,28'},${(0.08 + hash(i, sd + 24) * 0.12).toFixed(3)})`;
      x.beginPath(); x.ellipse(px, py, 4 + hash(i, sd + 25) * 14, 0.8 + hash(i, sd + 26) * 1.6, 0, 0, 7); x.fill();
    }
    grain(x, w, h, sd + 77, 4);
    return c;
  }
  /* Slate: very fine tooth for the board's normal map (tiles). */
  function slateTooth(n, seed) {
    const c = cvs(n, n), x = c.getContext('2d'), id = x.createImageData(n, n), d = id.data, nB = noise2(24, 24, seed), nM = noise2(96, 96, seed + 1);
    for (let y = 0, k = 0; y < n; y++) for (let i = 0; i < n; i++, k++) {
      const v = 128 + (nB(i / n, y / n) - 0.5) * 40 + (nM(i / n, y / n) - 0.5) * 30 + (hash(k, seed + 2) - 0.5) * 34;
      d[k * 4] = d[k * 4 + 1] = d[k * 4 + 2] = c255(v); d[k * 4 + 3] = 255;
    }
    x.putImageData(id, 0, 0); return c;
  }
  /* Painted plaster for the wall under the board. */
  function plasterCanvas(n, seed) {
    const c = cvs(n, n), x = c.getContext('2d'), id = x.createImageData(n, n), d = id.data, nA = noise2(6, 6, seed), nB = noise2(40, 40, seed + 1), nC = noise2(160, 160, seed + 2);
    for (let y = 0, k = 0; y < n; y++) for (let i = 0; i < n; i++, k++) {
      const u = i / n, v = y / n, s = (nA(u, v) - 0.5) * 0.08 + (nB(u, v) - 0.5) * 0.07 + (nC(u, v) - 0.5) * 0.06 + (hash(k, seed + 3) - 0.5) * 0.05;
      d[k * 4] = c255(92 * (1 + s)); d[k * 4 + 1] = c255(96 * (1 + s)); d[k * 4 + 2] = c255(90 * (1 + s)); d[k * 4 + 3] = 255;
    }
    x.putImageData(id, 0, 0); return c;
  }
  /* Chalk: matte powdery white with tiny pits and faint lengthwise drag marks (u around, v along). */
  function chalkSkin(seed) {
    const w = 256, h = 512, c = cvs(w, h), x = c.getContext('2d'), id = x.createImageData(w, h), d = id.data, nA = noise2(8, 24, seed), nB = noise2(64, 12, seed + 1);
    for (let y = 0, k = 0; y < h; y++) for (let i = 0; i < w; i++, k++) {
      const u = i / w, v = y / h, pit = hash(k, seed + 2) > 0.985 ? -38 : 0, s = (nA(u, v) - 0.5) * 16 + (nB(u, v) - 0.5) * 10 + (hash(k, seed + 3) - 0.5) * 12 + pit;
      d[k * 4] = c255(240 + s); d[k * 4 + 1] = c255(237 + s); d[k * 4 + 2] = c255(229 + s); d[k * 4 + 3] = 255;
    }
    x.putImageData(id, 0, 0); return c;
  }
  /* The chalk box's printed front (no brand): cream board, a deep blue band with CHALK knocked out, a stick drawn
     beside it, small print, then wear: rubbed corners and edges showing the grey board, and a film of chalk dust. */
  function boxPrint(w, h, front) {
    const c = cvs(w, h), x = c.getContext('2d');
    x.fillStyle = '#EFE9DA'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#1F4479'; x.fillRect(0, h * 0.27, w, h * 0.42); x.fillStyle = '#C8452F'; x.fillRect(0, h * 0.69, w, h * 0.045);
    if (front) {
      x.fillStyle = '#F7F3E8'; x.font = `900 ${Math.round(h * 0.25)}px "Bricolage Slam", Arial Black, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText('CHALK', w * 0.56, h * 0.485);
      // a little chalk stick on the band
      x.save(); x.translate(w * 0.13, h * 0.48); x.rotate(-0.5); x.fillStyle = '#F4F1E8'; x.fillRect(-w * 0.07, -h * 0.035, w * 0.14, h * 0.07); x.fillStyle = '#D9D4C6'; x.fillRect(w * 0.045, -h * 0.035, w * 0.025, h * 0.07); x.restore();
      x.fillStyle = '#1F4479'; x.font = `700 ${Math.round(h * 0.09)}px "JetBrains Mono", monospace`; x.fillText('12 WHITE STICKS', w * 0.5, h * 0.83);
      x.font = `600 ${Math.round(h * 0.075)}px "JetBrains Mono", monospace`; x.fillText('LOW DUST - SCHOOL GRADE', w * 0.5, h * 0.14);
    }
    // wear: soft lighter rubbing along every edge, a few scuffs, grey board at the corners
    const edge = (x0, y0, x1, y1) => { const g = x.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, 'rgba(206,200,186,0.85)'); g.addColorStop(1, 'rgba(206,200,186,0)'); return g; };
    const e = Math.min(w, h) * 0.05;
    x.fillStyle = edge(0, 0, 0, e); x.fillRect(0, 0, w, e); x.fillStyle = edge(0, h, 0, h - e); x.fillRect(0, h - e, w, e);
    x.fillStyle = edge(0, 0, e, 0); x.fillRect(0, 0, e, h); x.fillStyle = edge(w, 0, w - e, 0); x.fillRect(w - e, 0, e, h);
    for (let i = 0; i < 46; i++) { x.strokeStyle = `rgba(190,184,170,${(0.2 + hash(i, 61) * 0.4).toFixed(2)})`; x.lineWidth = 1 + hash(i, 62) * 2.5; const sx = hash(i, 63) * w, sy = hash(i, 64) * h;
      x.beginPath(); x.moveTo(sx, sy); x.lineTo(sx + (hash(i, 65) - 0.5) * w * 0.08, sy + (hash(i, 66) - 0.5) * h * 0.04); x.stroke(); }
    for (let i = 0; i < 1400; i++) { x.fillStyle = `rgba(246,244,238,${(0.04 + hash(i, 71) * 0.16).toFixed(3)})`; x.beginPath(); x.arc(hash(i, 72) * w, Math.pow(hash(i, 73), 0.7) * h, 0.6 + hash(i, 74) * 2.2, 0, 7); x.fill(); }
    grain(x, w, h, 81, 7);
    return c;
  }
  function kraftCanvas(w, h, seed) {
    const c = cvs(w, h), x = c.getContext('2d'); x.fillStyle = '#A89474'; x.fillRect(0, 0, w, h); grain(x, w, h, seed, 16, false);
    for (let i = 0; i < 500; i++) { x.fillStyle = `rgba(240,236,226,${(0.05 + hash(i, seed + 3) * 0.25).toFixed(3)})`; x.beginPath(); x.arc(hash(i, seed + 4) * w, hash(i, seed + 5) * h, 0.5 + hash(i, seed + 6) * 2, 0, 7); x.fill(); }
    return c;
  }
  /* A fine layer of chalk dust for the trough: heavier along the back (against the rail), specks and short drag streaks. */
  function dustCanvas(w, h) {
    const c = cvs(w, h), x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(236,233,225,0.30)'); g.addColorStop(0.22, 'rgba(236,233,225,0.10)'); g.addColorStop(1, 'rgba(236,233,225,0.03)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    const nA = noise2(48, 3, 5); const id = x.getImageData(0, 0, w, h), d = id.data;
    for (let y = 0, k = 0; y < h; y++) for (let i = 0; i < w; i++, k++) d[k * 4 + 3] = c255(d[k * 4 + 3] * (0.35 + 1.3 * nA(i / w, y / h)));
    x.putImageData(id, 0, 0);
    for (let i = 0; i < 5200; i++) { x.globalAlpha = 0.08 + hash(i, 6) * 0.42; x.fillStyle = '#F1EEE6'; x.beginPath(); x.arc(hash(i, 7) * w, Math.pow(hash(i, 8), 1.7) * h, 0.4 + hash(i, 9) * 1.5, 0, 7); x.fill(); }
    for (let i = 0; i < 90; i++) { x.globalAlpha = 0.05 + hash(i, 10) * 0.08; x.strokeStyle = '#F1EEE6'; x.lineWidth = 1 + hash(i, 11) * 3; const sx = hash(i, 12) * w, sy = hash(i, 13) * h;
      x.beginPath(); x.moveTo(sx, sy); x.lineTo(sx + 20 + hash(i, 14) * 90, sy + (hash(i, 15) - 0.5) * 5); x.stroke(); }
    x.globalAlpha = 1; return c;
  }
  const tex = (c, o = {}) => { const t = new T.CanvasTexture(c); t.encoding = o.linear ? T.LinearEncoding : T.sRGBEncoding; t.anisotropy = o.aniso || 8;
    if (o.repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(o.repeat[0], o.repeat[1]); } if (o.offset) t.offset.set(o.offset[0], o.offset[1]); return t; };
  CD.tex = tex; CD.oakCanvas = oakCanvas;
  /* colour + normal + roughness textures for a material, sharing repeat/offset */
  function maps(c, o) { const m = deriveMaps(c, o), r = {repeat: o.repeat, offset: o.offset, aniso: 8};
    return {map: tex(c, r), normalMap: tex(m.normal, Object.assign({linear: true}, r)), roughnessMap: m.rough ? tex(m.rough, Object.assign({linear: true}, r)) : null}; }
  CD.maps = maps;

  // ------------------------------------------------------------------ geometry helpers
  /* A box with rounded edges (after three.js' RoundedBoxGeometry, MIT), with box-projected UVs (u along x, v along y,
     or along z on the top/bottom), so wood grain runs along the length. */
  function roundedBox(w, h, d, segs = 3, r = 0.5) {
    segs = segs * 2 + 1; r = Math.min(w / 2, h / 2, d / 2, r);
    const g = new T.BoxGeometry(1, 1, 1, segs, segs, segs).toNonIndexed();
    const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv, half = 0.5 / segs;
    const bx = w / 2 - r, by = h / 2 - r, bz = d / 2 - r, v = new T.Vector3(), n = new T.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i); n.copy(v); n.x -= Math.sign(n.x) * half; n.y -= Math.sign(n.y) * half; n.z -= Math.sign(n.z) * half; n.normalize();
      const X = bx * Math.sign(v.x) + n.x * r, Y = by * Math.sign(v.y) + n.y * r, Z = bz * Math.sign(v.z) + n.z * r;
      pos.setXYZ(i, X, Y, Z); nor.setXYZ(i, n.x, n.y, n.z);
      const ay = Math.abs(n.y) > Math.max(Math.abs(n.x), Math.abs(n.z));
      uv.setXY(i, (X + w / 2) / w, ay ? (Z + d / 2) / d * (d / h) : (Y + h / 2) / h);
    }
    g.computeBoundingSphere(); g.computeTangents && g.index && g.computeTangents(); return g;
  }
  CD.roundedBox = roundedBox;
  const mesh = (g, m, o = {}) => { const k = new T.Mesh(g, m); k.castShadow = o.cast !== false; k.receiveShadow = o.receive !== false; if (o.pos) k.position.set(...o.pos); if (o.rot) k.rotation.set(...o.rot); return k; };
  CD.mesh = mesh;
  function shapeMesh(shape, depth, mat, bevel = 0.25) {
    const g = new T.ExtrudeGeometry(shape, {depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 18});
    g.center(); return mesh(g, mat);
  }
  CD.heartShape = () => { const s = new T.Shape(); s.moveTo(0, -1); s.bezierCurveTo(-0.2, -0.75, -1.15, -0.25, -1.1, 0.35); s.bezierCurveTo(-1.05, 0.9, -0.35, 1.1, 0, 0.55);
    s.bezierCurveTo(0.35, 1.1, 1.05, 0.9, 1.1, 0.35); s.bezierCurveTo(1.15, -0.25, 0.2, -0.75, 0, -1); return s; };
  CD.starShape = () => { const s = new T.Shape(); for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.45 : 1; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); } s.closePath(); return s; };
  CD.zShape = () => { const s = new T.Shape(); s.moveTo(-0.8, 0.8); s.lineTo(0.8, 0.8); s.lineTo(0.8, 0.5); s.lineTo(-0.3, -0.5); s.lineTo(0.8, -0.5); s.lineTo(0.8, -0.8); s.lineTo(-0.8, -0.8); s.lineTo(-0.8, -0.5); s.lineTo(0.3, 0.5); s.lineTo(-0.8, 0.5); s.closePath(); return s; };
  function puffTexture() { const c = cvs(128, 128), x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.45, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return tex(c); }
  /* A chalk stick along +y, centred, length L, radius r: a cylinder with softly chamfered, slightly worn ends and a
     little irregularity. wornTip: the -y end is rounded off from drawing. */
  function chalkGeometry(L = 9, r = 0.62, seed = 1, wornTip = false) {
    const prof = [], h = L / 2;
    const tip = wornTip ? [[0, -h], [r * 0.42, -h + 0.06], [r * 0.72, -h + 0.22], [r * 0.9, -h + 0.5], [r * 0.98, -h + 0.85], [r, -h + 1.2]] : [[0, -h], [r * 0.82, -h + 0.02], [r * 0.95, -h + 0.08], [r, -h + 0.2]];
    prof.push(...tip); for (let i = 1; i < 10; i++) prof.push([r, -h + 1.2 + (L - 1.5) * i / 10]); prof.push([r, h - 0.2], [r * 0.95, h - 0.07], [r * 0.82, h - 0.01], [0, h]);
    const g = new T.LatheGeometry(prof.map(p => new T.Vector2(p[0], p[1])), 28);
    const pos = g.attributes.position; // a hand-rolled stick is never perfectly round
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), rr = Math.hypot(x, z); if (rr < 1e-4) continue;
      const a = Math.atan2(z, x), k = 1 + 0.025 * Math.sin(a * 3 + seed) + 0.018 * Math.sin(y * 1.7 + seed * 2) + 0.012 * Math.sin(a * 7 + y * 3 + seed);
      pos.setX(i, x * k); pos.setZ(i, z * k); }
    g.computeVertexNormals(); return g;
  }
  CD.chalkGeometry = chalkGeometry;

  // ------------------------------------------------------------------ the world
  CD.makeWorld = function (RW, RH, opts = {}) {
    const R = new T.WebGLRenderer({antialias: true, preserveDrawingBuffer: true, alpha: false, powerPreference: 'high-performance'});
    R.setPixelRatio(1); R.setSize(RW, RH, false);
    R.outputEncoding = T.sRGBEncoding; R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = opts.exposure || 1.0;
    R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;
    const S = new T.Scene(); S.background = new T.Color('#1E201F');
    S.environment = new T.PMREMGenerator(R).fromScene(roomEnv(), 0.04).texture;
    const cam = new T.PerspectiveCamera(22, RW / RH, 8, 5000);

    // materials
    const M = {};
    const oakA = maps(oakCanvas(4096, 256, {base: [158, 104, 58], dark: [96, 58, 28], light: [196, 146, 96], seed: 7, rings: 5}), {strength: 2.6, blur: true, rough: [0.3, 0.34]});
    const oakB = maps(oakCanvas(4096, 256, {base: [148, 96, 52], dark: [86, 52, 24], light: [186, 136, 88], seed: 19, rings: 4}), {strength: 2.6, blur: true, rough: [0.32, 0.34]});
    const varnish = (m, o = {}) => new T.MeshPhysicalMaterial(Object.assign({roughness: 1, metalness: 0, normalScale: new T.Vector2(0.55, 0.55), clearcoat: 0.32, clearcoatRoughness: 0.32, envMapIntensity: 0.6}, m, o));
    M.oak = varnish(oakA); M.oakDark = varnish(oakB, {color: '#C9B8A6'});
    M.oakIn = varnish(oakB, {color: '#B7A693', clearcoat: 0.12, clearcoatRoughness: 0.6});
    const wallMaps = maps(plasterCanvas(1024, 21), {strength: 1.4, blur: true, rough: [0.82, 0.14], repeat: [56, 28]});
    M.wall = new T.MeshLambertMaterial({map: wallMaps.map, normalMap: wallMaps.normalMap, normalScale: new T.Vector2(0.5, 0.5)});
    M.base = new T.MeshStandardMaterial({color: '#3B2A20', roughness: 0.5});
    M.floor = new T.MeshStandardMaterial({color: '#5A3F2A', roughness: 0.6});
    const ck = maps(chalkSkin(51), {strength: 1.8, rough: [0.9, 0.1]});
    M.chalk = new T.MeshStandardMaterial(Object.assign({color: '#DCD9D2', roughness: 1, emissive: '#161513', envMapIntensity: 0.18, normalScale: new T.Vector2(0.8, 0.8)}, ck));
    const cardFront = boxPrint(1024, 640, true), cardSide = boxPrint(640, 640, false);
    const paper = (c) => maps(c, {strength: 0.9, rough: [0.72, 0.16]});
    M.cardFront = new T.MeshStandardMaterial(Object.assign({roughness: 1, envMapIntensity: 0.3, normalScale: new T.Vector2(0.4, 0.4)}, paper(cardFront)));
    M.cardSide = new T.MeshStandardMaterial(Object.assign({roughness: 1, envMapIntensity: 0.3, normalScale: new T.Vector2(0.4, 0.4)}, paper(cardSide)));
    M.cardIn = new T.MeshStandardMaterial(Object.assign({roughness: 1, envMapIntensity: 0.15}, paper(kraftCanvas(512, 512, 91))));
    M.cardEdge = new T.MeshStandardMaterial({color: '#9C9585', roughness: 0.95});

    // the board face: a live canvas (slate + chalk), painted by chalk2d.js every frame; a fine tooth in the normal map
    const tooth = tex(deriveMaps(slateTooth(512, 33), {strength: 1.1}).normal, {linear: true, repeat: [(B.x1 - B.x0) / 9, (B.y1 - B.y0) / 9]});
    const boardCanvas = cvs(B.W, B.H), boardTex = new T.CanvasTexture(boardCanvas);
    boardTex.encoding = T.sRGBEncoding; boardTex.generateMipmaps = false; boardTex.minFilter = T.LinearFilter; boardTex.magFilter = T.LinearFilter;
    M.board = new T.MeshLambertMaterial({map: boardTex, normalMap: tooth, normalScale: new T.Vector2(0.35, 0.35)});
    const board = mesh(new T.PlaneGeometry(B.x1 - B.x0, B.y1 - B.y0), M.board, {cast: false, pos: [(B.x0 + B.x1) / 2, (B.y0 + B.y1) / 2, 0.015]});
    S.add(board);
    // the rest of the board (outside the shot): the same slate, static, at a lower resolution
    const SPX = 10, staticCanvas = cvs(Math.round((BOARD.x1 - BOARD.x0) * SPX), Math.round((BOARD.y1 - BOARD.y0) * SPX)), staticTex = new T.CanvasTexture(staticCanvas);
    staticTex.encoding = T.sRGBEncoding; staticTex.generateMipmaps = false; staticTex.minFilter = T.LinearFilter; staticCanvas.px = SPX;
    const tooth2 = tooth.clone(); tooth2.repeat.set((BOARD.x1 - BOARD.x0) / 9, (BOARD.y1 - BOARD.y0) / 9); tooth2.needsUpdate = true;
    M.boardStatic = new T.MeshLambertMaterial({map: staticTex, normalMap: tooth2, normalScale: new T.Vector2(0.35, 0.35)});
    S.add(mesh(new T.PlaneGeometry(BOARD.x1 - BOARD.x0, BOARD.y1 - BOARD.y0), M.boardStatic, {cast: false, pos: [(BOARD.x0 + BOARD.x1) / 2, (BOARD.y0 + BOARD.y1) / 2, 0]}));

    // room: wall, baseboard, floor
    const wallG = new T.PlaneGeometry(1400, 700); S.add(mesh(wallG, M.wall, {cast: false, pos: [0, ROOM.floor + 350, ROOM.wall]}));
    S.add(mesh(new T.BoxGeometry(1400, 10, 1.6), M.base, {pos: [0, ROOM.floor + 5, ROOM.wall + 0.8]}));
    S.add(mesh(new T.PlaneGeometry(1400, 1200), M.floor, {cast: false, pos: [0, ROOM.floor, ROOM.wall + 600], rot: [-Math.PI / 2, 0, 0]}));

    // frame: top and side rails stand 1.2 cm proud of the slate; the bottom rail is the stickman's floor edge
    const fw = 4.2, fz = -0.4, fd = 3.2, BX0 = BOARD.x0, BX1 = BOARD.x1, BY1 = BOARD.y1;
    S.add(mesh(roundedBox(BX1 - BX0 + 2 * fw, fw, fd, 2, 0.5), M.oak, {pos: [0, BY1 + fw / 2, fz]}));
    S.add(mesh(roundedBox(fw, BY1 + fw + 2.4, fd, 2, 0.5), M.oak, {pos: [BX0 - fw / 2, (BY1 + fw - 2.4) / 2, fz]}));
    S.add(mesh(roundedBox(fw, BY1 + fw + 2.4, fd, 2, 0.5), M.oak, {pos: [BX1 + fw / 2, (BY1 + fw - 2.4) / 2, fz]}));
    S.add(mesh(roundedBox(BX1 - BX0 + 2 * fw, 2.4, fd, 2, 0.35), M.oak, {pos: [0, -1.2, fz]}));
    // the tray: trough floor, front lip, end caps, and a bracket underneath
    const trW = BX1 - BX0 + 2 * fw;
    S.add(mesh(roundedBox(trW, 0.9, TRAY.z1 - TRAY.z0 + 0.6, 2, 0.3), M.oakIn, {pos: [0, TRAY.floor - 0.45, (TRAY.z0 + TRAY.z1) / 2 + 0.1]}));
    S.add(mesh(roundedBox(trW, 2.6, 0.9, 3, 0.4), M.oak, {pos: [0, TRAY.floor - 0.9 + 1.3, TRAY.z1 - 0.05]}));
    for (const sx of [-1, 1]) S.add(mesh(roundedBox(0.9, 2.4, TRAY.z1 - TRAY.z0, 1, 0.3), M.oak, {pos: [sx * (trW / 2 - 0.45), TRAY.floor + 0.8, (TRAY.z0 + TRAY.z1) / 2]}));
    S.add(mesh(roundedBox(trW, 2.2, 3, 2, 0.4), M.oakDark, {pos: [0, TRAY.floor - 1.9, 2.0]}));
    // chalk dust in the trough and a little on the lip
    const dustTex = tex(dustCanvas(4096, 128)), dustMat = new T.MeshStandardMaterial({map: dustTex, transparent: true, roughness: 1, depthWrite: false, envMapIntensity: 0.1});
    S.add(mesh(new T.PlaneGeometry(trW - 2, TRAY.z1 - TRAY.z0 - 0.5), dustMat, {cast: false, pos: [0, TRAY.floor + 0.015, (TRAY.z0 + TRAY.z1) / 2 - 0.05], rot: [-Math.PI / 2, 0, 0]}));
    const lipDust = tex(dustCanvas(2048, 32)); lipDust.repeat.set(1, 1);
    S.add(mesh(new T.PlaneGeometry(trW - 2, 0.55), new T.MeshStandardMaterial({map: lipDust, transparent: true, opacity: 0.55, roughness: 1, depthWrite: false}), {cast: false, pos: [0, TRAY.floor - 0.9 + 2.6 + 0.012, TRAY.z1 - 0.05], rot: [-Math.PI / 2, 0, 0]}));

    // chalk box (open, its lid folded back against the board) with sticks standing in it
    const box = new T.Group(), {w: bw, h: bh, d: bd, th} = BOX;
    box.add(mesh(new T.BoxGeometry(bw, th, bd), M.cardIn, {pos: [0, th / 2, 0]}));
    box.add(mesh(new T.BoxGeometry(bw, bh, th), [M.cardSide, M.cardSide, M.cardEdge, M.cardEdge, M.cardFront, M.cardIn], {pos: [0, bh / 2, bd / 2 - th / 2]}));
    box.add(mesh(new T.BoxGeometry(bw, bh, th), [M.cardSide, M.cardSide, M.cardEdge, M.cardEdge, M.cardIn, M.cardSide], {pos: [0, bh / 2, -bd / 2 + th / 2]}));
    for (const sx of [-1, 1]) box.add(mesh(new T.BoxGeometry(th, bh, bd - 2 * th), [sx > 0 ? M.cardSide : M.cardIn, sx > 0 ? M.cardIn : M.cardSide, M.cardEdge, M.cardEdge, M.cardIn, M.cardIn], {pos: [sx * (bw / 2 - th / 2), bh / 2, 0]}));
    const lid = new T.Group(); lid.position.set(0, bh, -bd / 2);
    lid.add(mesh(new T.BoxGeometry(bw, th, bd), [M.cardEdge, M.cardEdge, M.cardSide, M.cardIn, M.cardEdge, M.cardEdge], {pos: [0, th / 2, bd / 2]}));
    const tuck = new T.Group(); tuck.position.set(0, 0, bd); tuck.add(mesh(new T.BoxGeometry(bw - 0.4, th, 1.5), M.cardIn, {pos: [0, th / 2, 0.75]})); tuck.rotation.x = 0.5; lid.add(tuck);
    lid.rotation.x = -110 * Math.PI / 180; box.add(lid);
    const boxChalks = [], CH = [[-2.95, -1.25, 8.2, 0.05, -0.06], [-1.45, -1.3, 7.4, -0.04, 0.03], [0.05, -1.2, 8.5, 0.03, 0.05], [1.55, -1.3, 6.6, -0.05, -0.02], [3.0, -1.2, 8.0, 0.04, 0.06],
      [-2.2, 1.15, 7.8, -0.03, 0.08], [-0.7, 1.2, 8.6, 0.06, -0.04], [0.8, 1.15, 7.1, -0.02, 0.02], [2.3, 1.2, 8.3, 0.05, -0.07]];
    CH.forEach((c, k) => { const s = mesh(chalkGeometry(c[2], 0.58, 11 + k, false), M.chalk); s.position.set(c[0], th + c[2] / 2, c[1]); s.rotation.set(c[3] + c[1] * 0.02, k * 0.7, c[4]); boxChalks.push(s); box.add(s); });
    box.userData = {w: bw, h: bh, d: bd};
    box.position.set(...(opts.box || [-26, TRAY.floor, 4.8])); S.add(box);

    // chalk crumbs in the trough (kept clear of where the duster and the stick move)
    const crumbM = M.chalk, crumbs = new T.Group();
    for (let i = 0; i < 20; i++) {
      const zone = i < 10 ? [-21.2, -18.8] : [13.6, 19.5], x = zone[0] + hash(i, 501) * (zone[1] - zone[0]), z = TRAY.z0 + 0.5 + hash(i, 502) * (TRAY.z1 - TRAY.z0 - 1.2), s = 0.1 + Math.pow(hash(i, 503), 2) * 0.32;
      const m = mesh(new T.IcosahedronGeometry(1, 0), crumbM); m.scale.set(s * (1 + hash(i, 504)), s * 0.7, s * (1 + hash(i, 505) * 0.6)); m.position.set(x, TRAY.floor + s * 0.55, z); m.rotation.set(hash(i, 506) * 3, hash(i, 507) * 3, hash(i, 508) * 3); crumbs.add(m);
    }
    S.add(crumbs);

    // the hero chalk stick: centred group, its tip at local -y (worn round from drawing)
    const chalk = new T.Group(); chalk.add(mesh(chalkGeometry(9, 0.66, 5, true), M.chalk)); S.add(chalk); chalk.userData.len = 9;

    // lights: a large warm key from the upper left (a spot, so the light pools on the board and falls off towards the
    // frame's edges), a dim cool sky fill, a soft rim from the right, and the bulb's point light for the gag
    const key = new T.SpotLight('#FFE7C9', opts.key || 2.1, 0, 0.17, 1, 0);
    key.position.set(-150, 215, 330); key.target.position.set(-6, 20, 0);
    key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.00018; key.shadow.normalBias = 0.02; key.shadow.focus = 0.7;
    key.shadow.camera.near = 200; key.shadow.camera.far = 700;
    S.add(key, key.target);
    const hemi = new T.HemisphereLight('#C8D3E4', '#5B4634', opts.fill || 0.24); S.add(hemi);
    const rim = new T.DirectionalLight('#D7E4FF', 0.32); rim.position.set(190, 120, 110); S.add(rim);
    const amb = new T.AmbientLight('#FFFFFF', 0.02); S.add(amb);
    const bulb = new T.PointLight('#FFC766', 0, 85, 1.6); bulb.position.set(0, 50, 10); S.add(bulb);

    // effects pool: hearts, stars, Zs, puffs (each made visible and placed by the story)
    const FXM = {heart: new T.MeshPhysicalMaterial({color: '#FF3B5C', roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.15, emissive: '#3A0610'}),
      star: new T.MeshPhysicalMaterial({color: '#FFD23F', roughness: 0.3, clearcoat: 1, emissive: '#3A2A00'}),
      z: new T.MeshPhysicalMaterial({color: '#E8F1FF', roughness: 0.35, clearcoat: 0.6, emissive: '#1A2230'})};
    const pool = {heart: [], star: [], z: [], puff: []};
    for (let i = 0; i < 6; i++) { const h = shapeMesh(CD.heartShape(), 0.5, FXM.heart, 0.22); h.visible = false; h.castShadow = true; pool.heart.push(h); S.add(h); }
    for (let i = 0; i < 6; i++) { const s = shapeMesh(CD.starShape(), 0.4, FXM.star, 0.12); s.visible = false; pool.star.push(s); S.add(s); }
    for (let i = 0; i < 4; i++) { const z = shapeMesh(CD.zShape(), 0.35, FXM.z, 0.1); z.visible = false; z.castShadow = false; pool.z.push(z); S.add(z); }
    const puffTex = puffTexture();
    for (let i = 0; i < 48; i++) { const sp = new T.Sprite(new T.SpriteMaterial({map: puffTex, color: '#FFFFFF', transparent: true, depthWrite: false, opacity: 0})); sp.visible = false; pool.puff.push(sp); S.add(sp); }

    const W3 = {R, S, cam, M, boardCanvas, boardTex, board, staticCanvas, staticTex, box, boxChalks, chalk, crumbs, lights: {key, hemi, rim, amb, bulb}, pool, RW, RH};
    CD.W3 = W3; return W3;
  };

  /* Camera shot: look at (x, y) on the board with frame height h (cm at the board), from slightly above (tilt deg).
     pan (deg) swings the camera round the target; roll (deg) for shakes. */
  CD.setShot = function (cam, o) {
    const fov = o.fov || 22, D = o.h / (2 * Math.tan(fov * Math.PI / 360)), tl = (o.tilt == null ? 3.5 : o.tilt) * Math.PI / 180, pn = (o.pan || 0) * Math.PI / 180;
    cam.fov = fov; cam.position.set(o.x + D * Math.sin(pn) * Math.cos(tl), o.y + D * Math.sin(tl), D * Math.cos(pn) * Math.cos(tl));
    cam.up.set(Math.sin((o.roll || 0) * Math.PI / 180), Math.cos((o.roll || 0) * Math.PI / 180), 0);
    cam.lookAt(o.x, o.y, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  };
  /* Lay the rendered frame into the 1080 x 1920 design canvas with a light grade and a soft vignette (the lens and the
     room light falling off towards the corners). */
  CD.composite = function (ctx, W3, o = {}) {
    ctx.save(); if (o.filter) ctx.filter = o.filter; ctx.drawImage(W3.R.domElement, 0, 0, 1080, 1920); ctx.restore();
    const v = o.vignette == null ? 0.3 : o.vignette;
    if (v > 0) { const g = ctx.createRadialGradient(540, 860, 260, 540, 960, 1180); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.55, `rgba(0,0,0,${(v * 0.28).toFixed(3)})`); g.addColorStop(1, `rgba(0,0,0,${v})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, 1080, 1920); }
  };
  const _v = new T.Vector3();
  /* World point -> design-space pixels (1080 × 1920) and NDC depth. */
  CD.toScreen = function (cam, p) { _v.set(p[0], p[1], p[2]).project(cam); return [(_v.x + 1) * 540, (1 - _v.y) * 960, _v.z]; };
  /* Place the chalk stick: tip at a world point, its body along dir (from the tip towards the tail). */
  const _q = new T.Quaternion(), _up = new T.Vector3(0, 1, 0);
  CD.placeChalk = function (chalk, tip, dir, spin = 0) {
    const d = new T.Vector3(dir[0], dir[1], dir[2]).normalize();
    _q.setFromUnitVectors(_up, d); chalk.quaternion.copy(_q); if (spin) chalk.rotateY(spin);
    chalk.position.set(tip[0] + d.x * 4.5, tip[1] + d.y * 4.5, tip[2] + d.z * 4.5);
  };

  // a soft studio environment for reflections (after three.js' RoomEnvironment, MIT)
  function roomEnv() {
    const s = new T.Scene(), g = new T.BoxGeometry(); g.deleteAttribute('uv');
    const room = new T.Mesh(g, new T.MeshStandardMaterial({side: T.BackSide})); room.position.set(-0.757, 13.219, 0.717); room.scale.set(31.713, 28.305, 28.591); s.add(room);
    const pl = new T.PointLight(0xffffff, 5.0, 28, 2); pl.position.set(0.418, 16.199, 0.3); s.add(pl);
    const bm = new T.MeshStandardMaterial();
    [[-10.906, 2.009, 1.846, -0.195, 2.328, 7.905, 4.651], [-5.607, -0.754, -0.758, 0.994, 1.97, 1.534, 3.955], [6.167, 0.857, 7.803, 0.561, 3.927, 6.285, 3.687],
      [-2.017, 0.018, 6.124, 0.333, 2.002, 4.566, 2.064], [2.291, -0.756, -2.621, -0.286, 1.546, 1.552, 1.496], [-2.193, -0.369, -5.547, 0.516, 3.875, 3.487, 2.986]].forEach(b => {
      const m = new T.Mesh(g, bm); m.position.set(b[0], b[1], b[2]); m.rotation.y = b[3]; m.scale.set(b[4], b[5], b[6]); s.add(m); });
    const light = (I, p, sc) => { const m = new T.MeshBasicMaterial(); m.color.setScalar(I); const k = new T.Mesh(g, m); k.position.set(...p); k.scale.set(...sc); s.add(k); };
    light(50, [-16.116, 14.37, 8.208], [0.1, 2.428, 2.739]); light(50, [-16.109, 18.021, -8.207], [0.1, 2.425, 2.751]); light(17, [14.904, 12.198, -1.832], [0.15, 4.265, 6.331]);
    light(43, [-0.462, 8.89, 14.52], [4.38, 5.441, 0.088]); light(20, [3.235, 11.486, -12.541], [2.5, 2.0, 0.1]); light(100, [0, 20, 0], [1.0, 0.1, 1.0]);
    return s;
  }
})(window);
