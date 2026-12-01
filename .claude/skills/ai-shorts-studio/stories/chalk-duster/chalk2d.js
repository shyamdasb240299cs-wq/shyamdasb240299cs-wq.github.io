/* Chalk vs Duster: the board's face, painted every frame into the board texture's canvas (CD.W3.boardCanvas).
   Order: cached slate → smudges (wiped chalk haze) → the chalk layer laid on with 'screen' (white chalk on black,
   broken up by grain, softly bloomed) → light glows. Positions are board cm; CD.cv() converts to canvas px.
   Drawings are lists of strokes in local cm, revealed stroke by stroke (the chalk tip sits on the growing end). */
(function (G) {
  'use strict';
  const CD = G.CD, K = G.Stickman, B = CD.B, hash = CD.hash;
  const P = CD.P2 = {};
  const INK = '#F4F2EB';
  let slate = null, grainC = null, L = null, lx = null, bloom = null, smudges = [], glows = [], dirty = null;

  // ------------------------------------------------------------------ setup
  P.init = function (W3) {
    // the painted area's slate at full resolution; the static rest of the board gets its own (it is outside the shot),
    // with a scaled copy of the painted area's slate pasted in where the two meet, so there is no seam
    slate = makeSlate(B.W, B.H, B.px, 0);
    if (W3) {
      const sc = W3.staticCanvas, spx = sc.px || B.px, BD = CD.BOARD, sx = sc.getContext('2d');
      sx.drawImage(makeSlate(sc.width, sc.height, spx, 5), 0, 0);
      sx.drawImage(slate, (B.x0 - BD.x0) * spx, (BD.y1 - B.y1) * spx, (B.x1 - B.x0) * spx, (B.y1 - B.y0) * spx);
      W3.staticTex.needsUpdate = true;
    }
    grainC = makeGrain();
    L = CD.cvs(B.W, B.H); lx = L.getContext('2d');
    bloom = CD.cvs(Math.round(B.W / 4), Math.round(B.H / 4));
  };
  /* Slate: near-black with soft cloudy variation, a few ghost arcs of old wiping, fine speckle. pc = px per cm. */
  function makeSlate(SW, SH, pc, seed) {
    const c = CD.cvs(SW, SH), x = c.getContext('2d'), B = {W: SW, H: SH}, k = pc / 24;
    const g = x.createLinearGradient(0, 0, 0, B.H); g.addColorStop(0, '#1C1F22'); g.addColorStop(1, '#17191C'); x.fillStyle = g; x.fillRect(0, 0, B.W, B.H);
    for (let i = 0; i < 70; i++) { const cx = hash(i, 301 + seed) * B.W, cy = hash(i, 302 + seed) * B.H, r = (120 + hash(i, 303) * 520) * k, light = hash(i, 304) > 0.6;
      const q = x.createRadialGradient(cx, cy, 0, cx, cy, r); q.addColorStop(0, light ? 'rgba(210,218,224,0.024)' : 'rgba(0,0,0,0.13)'); q.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = q; x.fillRect(cx - r, cy - r, 2 * r, 2 * r); }
    // a few ghostly arcs of old wiping, barely there
    x.save(); x.filter = `blur(${Math.round(18 * k)}px)`; x.lineCap = 'round';
    for (let i = 0; i < 7; i++) { const cx = hash(i, 311 + seed) * B.W, cy = hash(i, 312 + seed) * B.H * 0.85, R = (200 + hash(i, 313) * 420) * k, a0 = hash(i, 314) * 6.28;
      x.strokeStyle = `rgba(225,230,236,${(0.007 + hash(i, 316) * 0.008).toFixed(4)})`; x.lineWidth = (110 + hash(i, 317) * 120) * k; x.beginPath(); x.arc(cx, cy, R, a0, a0 + 1 + hash(i, 315) * 1.4); x.stroke(); }
    x.restore();
    const id = x.getImageData(0, 0, B.W, B.H), d = id.data;
    for (let i = 0, j = 0; i < d.length; i += 4, j++) { const n = (hash(j, 77 + seed) - 0.5) * 9; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    x.putImageData(id, 0, 0);
    for (let i = 0; i < 420 * (SW * SH) / (2208 * 1824); i++) { x.fillStyle = `rgba(232,236,240,${(0.03 + hash(i, 331) * 0.07).toFixed(3)})`; x.beginPath(); x.arc(hash(i, 333 + seed) * B.W, hash(i, 334 + seed) * B.H, (0.7 + hash(i, 332) * 1.6) * Math.max(0.6, k), 0, 7); x.fill(); }
    return c;
  }
  /* Grey grain multiplied into the chalk: the board's tooth breaks the strokes up (fine specks + soft blotches). */
  function makeGrain() {
    const c = CD.cvs(B.W, B.H), x = c.getContext('2d'), id = x.createImageData(B.W, B.H), d = id.data;
    const sw = 160, sh = Math.round(160 * B.H / B.W), sm = new Float32Array(sw * sh);
    for (let i = 0; i < sm.length; i++) sm[i] = hash(i, 91);
    for (let y = 0, k = 0; y < B.H; y++) for (let xx = 0; xx < B.W; xx++, k++) {
      const fx = xx / B.W * (sw - 1), fy = y / B.H * (sh - 1), ix = fx | 0, iy = fy | 0, ux = fx - ix, uy = fy - iy;
      const a = sm[iy * sw + ix], b = sm[iy * sw + Math.min(ix + 1, sw - 1)], cc = sm[Math.min(iy + 1, sh - 1) * sw + ix], dd = sm[Math.min(iy + 1, sh - 1) * sw + Math.min(ix + 1, sw - 1)];
      const blot = (a * (1 - ux) + b * ux) * (1 - uy) + (cc * (1 - ux) + dd * ux) * uy;
      const r = hash(k, 92); let v = 1 - Math.pow(r, 3.2) * 0.85 - (r > 0.93 ? 0.35 : 0);
      v *= 0.78 + 0.22 * blot; v = Math.max(0.05, Math.min(1, v)) * 255;
      d[k * 4] = d[k * 4 + 1] = d[k * 4 + 2] = v; d[k * 4 + 3] = 255;
    }
    x.putImageData(id, 0, 0); return c;
  }

  // ------------------------------------------------------------------ frame
  P.begin = function () {
    lx.setTransform(1, 0, 0, 1, 0, 0); lx.globalCompositeOperation = 'source-over'; lx.globalAlpha = 1; lx.filter = 'none';
    lx.fillStyle = '#000'; lx.fillRect(0, 0, B.W, B.H); smudges = []; glows = []; dirty = null;
  };
  const mark = (x0, y0, x1, y1) => { const m = 60; if (!dirty) dirty = [x0 - m, y0 - m, x1 + m, y1 + m]; else { dirty[0] = Math.min(dirty[0], x0 - m); dirty[1] = Math.min(dirty[1], y0 - m); dirty[2] = Math.max(dirty[2], x1 + m); dirty[3] = Math.max(dirty[3], y1 + m); } };
  P.markPx = mark;
  P.markCm = (x0, y0, x1, y1) => { const a = CD.cv(x0, y1), b = CD.cv(x1, y0); mark(a[0], a[1], b[0], b[1]); };
  P.ctx = () => lx;
  /* Lay the chalk onto the board: slate, smudges, chalk (screen), bloom, glows. */
  P.end = function (bc) {
    bc.setTransform(1, 0, 0, 1, 0, 0); bc.globalCompositeOperation = 'source-over'; bc.globalAlpha = 1;
    bc.drawImage(slate, 0, 0);
    for (const s of smudges) drawSmudge(bc, s);
    if (dirty) {
      const x0 = Math.max(0, Math.floor(dirty[0])), y0 = Math.max(0, Math.floor(dirty[1])), x1 = Math.min(B.W, Math.ceil(dirty[2])), y1 = Math.min(B.H, Math.ceil(dirty[3])), w = x1 - x0, h = y1 - y0;
      if (w > 0 && h > 0) {
        lx.globalCompositeOperation = 'multiply'; lx.drawImage(grainC, x0, y0, w, h, x0, y0, w, h); lx.globalCompositeOperation = 'source-over';
        const bxx = bloom.getContext('2d'); bxx.setTransform(1, 0, 0, 1, 0, 0); bxx.clearRect(0, 0, bloom.width, bloom.height); bxx.imageSmoothingQuality = 'high';
        bxx.drawImage(L, x0, y0, w, h, x0 / 4, y0 / 4, w / 4, h / 4);
        bc.globalCompositeOperation = 'screen'; bc.drawImage(L, x0, y0, w, h, x0, y0, w, h);
        bc.globalAlpha = 0.32; bc.imageSmoothingQuality = 'high'; bc.drawImage(bloom, x0 / 4, y0 / 4, w / 4, h / 4, x0 - 4, y0 - 4, w + 8, h + 8); bc.globalAlpha = 1;
        bc.globalCompositeOperation = 'source-over';
      }
    }
    for (const g of glows) { const c = CD.cv(g.x, g.y), r = g.r * B.px, q = bc.createRadialGradient(c[0], c[1], 0, c[0], c[1], r);
      q.addColorStop(0, g.col.replace('A', (0.55 * g.a).toFixed(3))); q.addColorStop(0.35, g.col.replace('A', (0.22 * g.a).toFixed(3))); q.addColorStop(1, g.col.replace('A', '0'));
      bc.globalCompositeOperation = 'screen'; bc.fillStyle = q; bc.fillRect(c[0] - r, c[1] - r, 2 * r, 2 * r); bc.globalCompositeOperation = 'source-over'; }
  };
  P.glow = (x, y, r, a, col = 'rgba(255,214,120,A)') => { if (a > 0.003) glows.push({x, y, r, a, col}); };

  // ------------------------------------------------------------------ strokes
  const xfPt = (xf, p) => { const c = Math.cos(xf.rot || 0), s = Math.sin(xf.rot || 0), X = p[0] * (xf.sx || 1), Y = p[1] * (xf.sy || 1);
    return [xf.x + X * c - Y * s, xf.y + X * s + Y * c]; };
  P.xfPt = xfPt;
  /* one chalk line through board-cm points (already transformed), width w cm, revealed to u; returns the pen point (cm) */
  function chalkLine(pts, w, u = 1, seed = 1, o = {}) {
    if (pts.length < 2 || u <= 0) return null;
    const px = pts.map(p => CD.cv(p[0], p[1]));
    const poly = u < 1 ? K.cut(px, u) : px; if (poly.length < 2) return CD.bd(px[0][0], px[0][1]);
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const q of poly) { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); } mark(x0, y0, x1, y1);
    lx.fillStyle = o.color || INK; lx.globalAlpha = o.alpha == null ? 1 : o.alpha;
    K.ribbon(lx, poly, w * B.px, seed, {swell: o.swell == null ? 0.07 : o.swell, wobble: o.wobble == null ? 0.5 : o.wobble});
    lx.globalAlpha = 1; const e = poly[poly.length - 1]; return CD.bd(e[0], e[1]);
  }
  P.line = chalkLine;
  P.dot = (x, y, r, o = {}) => { const c = CD.cv(x, y); mark(c[0] - r * B.px, c[1] - r * B.px, c[0] + r * B.px, c[1] + r * B.px); lx.fillStyle = o.color || INK; lx.globalAlpha = o.alpha == null ? 1 : o.alpha; lx.beginPath(); lx.arc(c[0], c[1], r * B.px, 0, 7); lx.fill(); lx.globalAlpha = 1; };
  P.fillPoly = (pts, o = {}) => { lx.fillStyle = o.color || INK; lx.globalAlpha = o.alpha == null ? 1 : o.alpha; lx.beginPath(); pts.forEach((p, i) => { const c = CD.cv(p[0], p[1]); i ? lx.lineTo(c[0], c[1]) : lx.moveTo(c[0], c[1]); }); lx.closePath(); lx.fill(); lx.globalAlpha = 1; };

  /* A drawing: strokes [{pts (local cm, spline control points), w, closed, dot: r, fill}] drawn through xf, revealed by u (0..1 across
     the strokes by length, with pen travel between them). Returns {pen (board cm) | null, penUp (0..1), done}. */
  const lenCache = new Map();
  function strokePoly(s) { if (s.dot) return [s.pts[0]]; const pts = s.closed ? s.pts.concat([s.pts[0]]) : s.pts; return s.raw ? pts : K.spline(pts, s.tau == null ? 0.5 : s.tau, 8); }
  function plen(p) { let l = 0; for (let i = 1; i < p.length; i++) l += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return l; }
  /* Layout of a drawing: segments (strokes and the pen's travel between them) with their arc lengths, and the share of
     the drawing time each one gets (a hand slows into and out of every stroke, and a short stroke still takes a moment). */
  P.layout = function (key, strokes) {
    let lay = key ? lenCache.get(key) : null; if (lay && lay.n === strokes.length) return lay;
    const segs = []; let acc = 0, prev = null;
    strokes.forEach((s, i) => { const poly = strokePoly(s), L0 = s.dot ? s.dot * 4 : Math.max(0.2, plen(poly));
      if (prev) { const d = Math.hypot(poly[0][0] - prev[0], poly[0][1] - prev[1]) * 0.55 + 0.8; segs.push({travel: true, from: prev, to: poly[0], a: acc, b: acc + d}); acc += d; }
      segs.push({i, a: acc, b: acc + L0, poly}); acc += L0; prev = poly[poly.length - 1]; });
    let tw = 0; for (const sg of segs) { sg.wa = tw; tw += sg.travel ? 0.55 * Math.pow(sg.b - sg.a, 0.8) + 0.12 : Math.pow(sg.b - sg.a, 0.9) + 0.3; sg.wb = tw; }
    for (const sg of segs) { sg.ta = sg.wa / tw; sg.tb = sg.wb / tw; }
    lay = {segs, total: acc, n: strokes.length}; if (key) lenCache.set(key, lay); return lay;
  };
  /* time fraction u -> arc length U; eased: each segment eases in and out (never quite stopping) */
  function arcAt(lay, u, eased) {
    u = Math.max(0, Math.min(1, u)); if (!eased) return u * lay.total;
    for (const sg of lay.segs) if (u <= sg.tb) { const f = (u - sg.ta) / Math.max(1e-6, sg.tb - sg.ta), e = 0.65 * f * f * (3 - 2 * f) + 0.35 * f; return sg.a + (sg.b - sg.a) * e; }
    return lay.total;
  }
  /* Where the chalk is for a drawing at u, without drawing it: {pen, penUp, stroke (index or -1), done} */
  P.penAt = function (strokes, xf, u, o = {}) {
    const lay = P.layout(o.key || null, strokes), U = arcAt(lay, u, o.ease !== false);
    for (const sg of lay.segs) {
      if (U >= sg.b) continue; if (U < sg.a) break;
      const w = (U - sg.a) / (sg.b - sg.a);
      if (sg.travel) { const e = w * w * (3 - 2 * w); return {pen: xfPt(xf, [sg.from[0] + (sg.to[0] - sg.from[0]) * e, sg.from[1] + (sg.to[1] - sg.from[1]) * e]), penUp: Math.sin(Math.PI * w), stroke: -1, done: false}; }
      const s = strokes[sg.i]; if (s.dot) return {pen: xfPt(xf, s.pts[0]), penUp: 0, stroke: sg.i, done: false};
      const pts = K.cut(sg.poly, w); return {pen: xfPt(xf, pts[pts.length - 1]), penUp: 0, stroke: sg.i, done: false};
    }
    return {pen: null, penUp: 0, stroke: -1, done: U >= lay.total - 1e-6};
  };
  /* The strokes' time windows within the drawing (fractions of its duration), for the chalk sounds. */
  P.strokeTimes = function (strokes, o = {}) { const lay = P.layout(o.key || null, strokes); return lay.segs.filter(sg => !sg.travel).map(sg => ({u0: sg.ta, u1: sg.tb, len: sg.b - sg.a, dot: !!strokes[sg.i].dot})); };
  /* A drawing: strokes [{pts (local cm, spline control points), w, closed, dot: r, fill}] drawn through xf, revealed by u
     (0..1 of the drawing's time; eased per stroke unless o.ease === false). Returns {pen (board cm) | null, penUp, done}. */
  P.drawing = function (strokes, xf, u = 1, o = {}) {
    const lay = P.layout(o.key || null, strokes), U = arcAt(lay, u, o.ease !== false); let pen = null, penUp = 0;
    for (const sg of lay.segs) {
      if (sg.travel) { if (U > sg.a && U < sg.b) { const w = (U - sg.a) / (sg.b - sg.a), e = w * w * (3 - 2 * w); pen = xfPt(xf, [sg.from[0] + (sg.to[0] - sg.from[0]) * e, sg.from[1] + (sg.to[1] - sg.from[1]) * e]); penUp = Math.sin(Math.PI * w); } continue; }
      const s = strokes[sg.i], por = Math.max(0, Math.min(1, (U - sg.a) / (sg.b - sg.a))); if (por <= 0) continue;
      const col = s.color || o.color, al = (s.alpha == null ? 1 : s.alpha) * (o.alpha == null ? 1 : o.alpha);
      if (s.dot) { const c = xfPt(xf, s.pts[0]); P.dot(c[0], c[1], s.dot * Math.min(1, por * 1.5) * (xf.sx || 1), {color: col, alpha: al}); if (por < 1) pen = c; continue; }
      const poly = sg.poly.map(p => xfPt(xf, p));
      if (s.fill && por >= 1) P.fillPoly(poly, {color: col, alpha: al * (s.fill === true ? 1 : s.fill)});
      const e = chalkLine(poly, (s.w || 0.7) * (o.wk || 1), por, 11 + sg.i * 7, {color: col, alpha: al}); if (por < 1) pen = e;
    }
    return {pen, penUp, done: U >= lay.total - 1e-6};
  };

  // ------------------------------------------------------------------ erasing and smudges
  /* Wipe chalk under brush footprints (board-cm quads). The chalk that was there is smeared, not deleted: a blurred
     copy of it comes back faintly inside the wiped area (a blackboard's grey haze). strength 0..1. */
  const smearC = {c: null};
  P.erase = function (quads, strength = 1, smear = 0.015) {
    if (!quads.length) return;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const q of quads) for (const p of q) { const c = CD.cv(p[0], p[1]); x0 = Math.min(x0, c[0]); y0 = Math.min(y0, c[1]); x1 = Math.max(x1, c[0]); y1 = Math.max(y1, c[1]); }
    x0 = Math.max(0, Math.floor(x0 - 8)); y0 = Math.max(0, Math.floor(y0 - 8)); x1 = Math.min(B.W, Math.ceil(x1 + 8)); y1 = Math.min(B.H, Math.ceil(y1 + 8)); const w = x1 - x0, h = y1 - y0; if (w <= 2 || h <= 2) return;
    const sw = Math.max(1, Math.round(w / 10)), sh = Math.max(1, Math.round(h / 10));
    if (!smearC.c || smearC.c.width < sw || smearC.c.height < sh) smearC.c = CD.cvs(Math.max(sw, 64), Math.max(sh, 64));
    const sx = smearC.c.getContext('2d'); sx.setTransform(1, 0, 0, 1, 0, 0); sx.clearRect(0, 0, smearC.c.width, smearC.c.height); sx.imageSmoothingQuality = 'high'; sx.drawImage(L, x0, y0, w, h, 0, 0, sw, sh);
    const path = () => { lx.beginPath(); for (const q of quads) { q.forEach((p, i) => { const c = CD.cv(p[0], p[1]); i ? lx.lineTo(c[0], c[1]) : lx.moveTo(c[0], c[1]); }); lx.closePath(); } };
    lx.save(); path(); lx.fillStyle = '#000'; lx.globalAlpha = strength; lx.fill(); lx.restore();
    if (smear > 0) { lx.save(); path(); lx.clip(); lx.globalCompositeOperation = 'lighter'; lx.globalAlpha = smear; lx.imageSmoothingQuality = 'high'; lx.drawImage(smearC.c, 0, 0, sw, sh, x0 - 6, y0 + 4, w + 12, h); lx.restore(); }
  };
  /* faint streaks a brush leaves on bare slate where it wiped (a = 0..1) */
  P.smudge = (quads, a, dir = 0) => { if (a > 0.003 && quads.length) smudges.push({quads, a, dir}); };
  function drawSmudge(bc, s) {
    bc.save(); bc.beginPath(); for (const q of s.quads) { q.forEach((p, i) => { const c = CD.cv(p[0], p[1]); i ? bc.lineTo(c[0], c[1]) : bc.moveTo(c[0], c[1]); }); bc.closePath(); }
    bc.clip();
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const q of s.quads) for (const p of q) { const c = CD.cv(p[0], p[1]); x0 = Math.min(x0, c[0]); y0 = Math.min(y0, c[1]); x1 = Math.max(x1, c[0]); y1 = Math.max(y1, c[1]); }
    bc.lineCap = 'round'; bc.globalAlpha = Math.min(1, s.a) * 0.45;
    for (let i = 0; i < 22; i++) { const y = y0 + hash(i, 711) * (y1 - y0); bc.strokeStyle = `rgba(225,228,230,${(0.008 + hash(i, 712) * 0.016).toFixed(3)})`; bc.lineWidth = 2 + hash(i, 713) * 7;
      bc.beginPath(); bc.moveTo(x0, y); bc.lineTo(x1, y + (hash(i, 714) - 0.5) * 10); bc.stroke(); }
    bc.restore();
  }

  // ------------------------------------------------------------------ the stickman in chalk
  /* K.draw into the chalk layer. view: {x, y: board cm of his root on the floor, yaw}, scale k (board cm per figure cm). */
  P.stickman = function (pose, at, style) {
    const v = {x: CD.cv(at.x, 0)[0], y: CD.cv(0, at.floor || 0)[1], s: at.k * B.px, yaw: at.yaw || 0};
    const st = Object.assign({ink: INK, bg: '#000000', width: 3.3, gap: 0.32, shadow: false, boil: 0, swell: 0.06, hair: 'none', smear: false}, style);
    const out = K.draw(lx, pose, v, st, st.drawing || 0, null);
    // dirty rect from the joints and head
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const n in out.screen) { const q = out.screen[n]; x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); }
    if (out.head) { x0 = Math.min(x0, out.head.x - out.head.r * 1.6); y0 = Math.min(y0, out.head.y - out.head.r * 1.6); x1 = Math.max(x1, out.head.x + out.head.r * 1.6); }
    mark(x0, y0, x1, y1); out.view = v; return out;
  };

  // ------------------------------------------------------------------ drawings (local cm, origin on the floor line unless noted)
  const circle = (cx, cy, rx, ry, a0 = 0, a1 = Math.PI * 2, n = 14) => { const o = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; o.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]); } return o; };
  const rrect = (x0, y0, x1, y1, r) => { const o = []; const c = (cx, cy, a0) => { for (let i = 0; i <= 4; i++) { const a = a0 + i / 4 * Math.PI / 2; o.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } };
    c(x0 + r, y1 - r, Math.PI / 2); c(x0 + r, y0 + r, Math.PI); c(x1 - r, y0 + r, Math.PI * 1.5); c(x1 - r, y1 - r, 0); return o; };
  P.shapes = {circle, rrect};
  /* The lady duster the stickman draws: the same real brush-eraser (a rounded block over a dense fibre fringe) with
     stick limbs, drawn in chalk with female features: lashes, soft brows, heart lips, blush, a bow, little heels.
     Origin: between her feet on the floor line. Lean and squash go in the transform (P.drawing xf.rot / xf.sy).
     q: {blink, lash (flutter phase), pucker, gaze, smile, surprise, cheek (a hand to her cheek), hug (arms out), kick (heel pop)} */
  P.lady = function (q = {}) {
    const D = CD.DUSTER, k = 0.86, bh = D.H * k, bw = D.W * k, by0 = 5.0, by = by0 + bh / 2, s = [];
    const bl = q.blink || 0, pk = q.pucker || 0, lash = q.lash || 0, gz = q.gaze || [0.3, 0], su = q.surprise || 0, sm = q.smile == null ? 0.6 : q.smile;
    s.push({pts: rrect(-bw / 2, by0 + 0.4, bw / 2, by0 + bh, 0.75), w: 0.6, closed: true, raw: true});      // the wooden block
    for (const sd of [-1, 1]) { const zz = []; for (let i = 0; i <= 38; i++) { const yy = by0 + 0.9 + (bh - 1.6) * i / 38; zz.push([sd * (bw / 2 + 0.12 + (i % 2) * 0.32), yy]); } s.push({pts: zz, w: 0.22, raw: true, alpha: 0.9}); } // fibre fringe
    { const zz = []; for (let i = 0; i <= 22; i++) { const xx = -bw / 2 + 0.5 + (bw - 1) * i / 22; zz.push([xx, by0 + 0.35 - (i % 2) * 0.32]); } s.push({pts: zz, w: 0.22, raw: true, alpha: 0.9}); }
    const ey = by + D.eyeY * k * 0.82, my = by + D.mouthY * k * 0.75;
    for (const sd of [-1, 1]) {
      const ex = sd * 1.1, ry = (0.62 + 0.18 * su) * (1 - 0.92 * bl), rx = 0.42 + 0.1 * su;
      if (su > 0.4) s.push({pts: circle(ex, ey, rx, Math.max(0.1, ry), Math.PI / 2, Math.PI / 2 + Math.PI * 2, 16), w: 0.2});
      s.push({pts: [[ex + gz[0] * 0.18, ey + gz[1] * 0.15 - (su > 0.4 ? 0 : 0.02)]], dot: su > 0.4 ? 0.18 : Math.max(0.001, Math.min(rx, Math.max(0.06, ry)) * (1 - bl * 0.85))});
      if (su <= 0.4) s.push({pts: circle(ex + gz[0] * 0.18, ey + gz[1] * 0.15, rx * 0.85, Math.max(0.08, ry * 0.92), 0, Math.PI * 2, 14), w: 0.12, fill: true}); // filled eye like the stickman's
      for (let j = 0; j < 3; j++) { // lashes over the outer top, fluttering
        const wob = Math.sin(lash * Math.PI * 6 + j) * 0.3 * Math.min(1, lash * 4), a0 = Math.PI / 2 - sd * (0.25 + j * 0.42), a1 = a0 - sd * 0.38 + wob;
        const bx = ex + Math.cos(a0) * rx, byy = ey + Math.sin(a0) * Math.max(0.12, ry);
        s.push({pts: [[bx, byy], [bx + Math.cos(a1) * 0.42, byy + Math.sin(a1) * 0.42], [bx + Math.cos(a1 - sd * 0.45) * 0.68, byy + Math.sin(a1 - sd * 0.45) * 0.68]], w: 0.16}); }
      s.push({pts: circle(ex, ey + 1.05 + su * 0.25, 0.5, 0.2, Math.PI * 0.18, Math.PI * 0.82, 8), w: 0.16, alpha: 0.85}); // soft brow
    }
    const lw = 0.62 * (1 - 0.45 * pk), lh = 0.32 * (1 + 0.7 * pk) + 0.12 * sm * (1 - pk), mx = 0.05 * pk;
    s.push({pts: [[mx - lw, my], [mx - lw * 0.5, my + lh * 0.85], [mx, my + lh * 0.35], [mx + lw * 0.5, my + lh * 0.85], [mx + lw, my], [mx, my - lh * (1 + 0.6 * sm * (1 - pk))], [mx - lw, my]], w: 0.18, fill: 0.55});
    for (const sd of [-1, 1]) s.push({pts: [[sd * 1.75 - 0.3, my + 0.42], [sd * 1.75 - 0.1, my + 0.62], [sd * 1.75 + 0.1, my + 0.42], [sd * 1.75 + 0.3, my + 0.62]], w: 0.12, raw: true, alpha: 0.7}); // blush
    const tx = 1.25, ty = by0 + bh + 0.15;
    s.push({pts: [[tx, ty], [tx - 1.0, ty + 0.8], [tx - 1.15, ty - 0.05], [tx, ty], [tx + 1.0, ty + 0.8], [tx + 1.15, ty - 0.05], [tx, ty]], w: 0.22});   // bow
    const ay = by + D.shY * k, hug = q.hug || 0, cheek = q.cheek || 0;                                     // stick arms with dot hands
    for (const sd of [-1, 1]) {
      const x0 = sd * bw / 2; let hx = x0 + sd * 1.9, hy = ay - 3.0;
      if (sd < 0 && cheek > 0) { hx = lerp2(hx, -1.95, cheek); hy = lerp2(hy, my + 0.5, cheek); }
      if (hug > 0) { hx = lerp2(hx, x0 + 2.6, hug); hy = lerp2(hy, ay + 0.6, hug); }
      const ex2 = (x0 + hx) / 2 + sd * 0.7 * (1 - hug), ey2 = (ay + hy) / 2 - 0.6;
      s.push({pts: [[x0, ay], [ex2, ey2], [hx, hy]], w: 0.3}); s.push({pts: [[hx, hy]], dot: 0.36});
    }
    const kick = q.kick || 0;                                                                              // legs with little heels; the right one pops up behind
    for (const sd of [-1, 1]) {
      const hx = sd * 1.1, kk = sd > 0 ? kick : 0, fx = hx + sd * 0.05 + 1.6 * kk, fy = 0.45 + 2.6 * kk, kx = (hx + fx) / 2 + 0.9 * kk, ky = (by0 + fy) / 2 - 0.4 * kk;
      s.push({pts: [[hx, by0 + 0.4], [kx, ky], [fx, fy]], w: 0.3});
      const tA = -0.15 + kk * 1.3; s.push({pts: [[fx, fy], [fx + sd * 0.75 * Math.cos(tA), fy + 0.75 * Math.sin(tA) * (kk ? 1 : 0.2)], [fx + sd * 1.0 * Math.cos(tA), fy + 0.12]], w: 0.24});
      s.push({pts: [[fx + 0.05, fy], [fx + 0.02, fy - 0.28 + 0.28 * kk]], w: 0.18});
    }
    return s;
  };
  const lerp2 = (a, b, u) => a + (b - a) * u;
  /* The ground line the chalk draws for the stickman (x0..x1 at height y): one long, slightly wavy stroke. */
  P.ground = function (x0, x1, y) { const pts = []; for (let i = 0; i <= 24; i++) { const u = i / 24; pts.push([x0 + (x1 - x0) * u, y + Math.sin(u * 9.3) * 0.12 + Math.sin(u * 23) * 0.05]); } return [{pts, w: 0.78, raw: true}]; };
  /* The idea bulb (origin at the glass centre). */
  P.bulb = function (rays = 0) {
    const s = [];
    s.push({pts: [[-1.5, -3.9], [-2.1, -2.6], [-3.3, -1.1], [-3.7, 1.0], [-2.9, 3.1], [-1.1, 4.2], [1.1, 4.2], [2.9, 3.1], [3.7, 1.0], [3.3, -1.1], [2.1, -2.6], [1.5, -3.9]], w: 0.62});
    s.push({pts: [[-1.5, -3.9], [1.5, -3.9]], w: 0.55}); s.push({pts: [[-1.45, -4.7], [1.45, -4.7]], w: 0.55}); s.push({pts: [[-1.35, -5.5], [1.35, -5.5]], w: 0.55});
    s.push({pts: [[-0.75, -6.1], [0.75, -6.1]], w: 0.5});
    s.push({pts: [[-0.7, -3.6], [-0.7, -0.6], [-0.35, 0.2], [0, -0.6], [0.35, 0.2], [0.7, -0.6], [0.7, -3.6]], w: 0.36, raw: true});
    if (rays > 0) for (let i = 0; i < 7; i++) { const a = Math.PI * (0.05 + i * 0.15), r0 = 5.4, r1 = 5.4 + 1.9 * Math.min(1, rays * 1.4 - i * 0.05);
      if (r1 > r0 + 0.1) s.push({pts: [[Math.cos(a) * r0, Math.sin(a) * r0 + 0.6], [Math.cos(a) * r1, Math.sin(a) * r1 + 0.6]], w: 0.5}); }
    return s;
  };
  /* The oil can (origin at the middle of its base). Handle grip at (5.3, 3.4); spout tip at (-9.9, 11.4). */
  P.oilcan = function () {
    const s = [];
    s.push({pts: [[-4.6, 0.3], [-3.6, 4.1], [-2.6, 6.2]], w: 0.7}); s.push({pts: [[4.6, 0.3], [3.6, 4.1], [2.6, 6.2]], w: 0.7});
    s.push({pts: [[-4.6, 0.3], [0, -0.25], [4.6, 0.3]], w: 0.7}); s.push({pts: [[-2.6, 6.2], [0, 6.5], [2.6, 6.2]], w: 0.62});
    s.push({pts: [[-0.9, 6.4], [-0.9, 7.6], [0.9, 7.6], [0.9, 6.4]], w: 0.5, raw: true});
    s.push({pts: [[-2.0, 5.0], [-6.0, 8.3], [-9.6, 11.1]], w: 0.5}); s.push({pts: [[-1.2, 5.9], [-5.6, 9.0], [-9.4, 11.7]], w: 0.5});
    s.push({pts: [[-9.6, 11.1], [-10.1, 11.5], [-9.4, 11.7]], w: 0.45});
    s.push({pts: [[3.0, 5.0], [5.8, 5.6], [6.9, 4.0], [5.6, 2.0], [3.8, 1.6]], w: 0.6});
    s.push({pts: circle(-1.7, 2.7, 0.85, 1.0, Math.PI / 2, Math.PI / 2 + Math.PI * 2, 12), w: 0.42}); // O
    s.push({pts: [[0.2, 3.7], [0.2, 1.7]], w: 0.42}); s.push({pts: [[1.4, 3.7], [1.4, 1.7], [2.7, 1.7]], w: 0.42, raw: true}); // I L
    return s;
  };
  P.OIL = {grip: [5.6, 3.5], tip: [-10.0, 11.45]};
  /* A puddle lying on the floor line, w cm wide (origin at its middle). */
  P.puddle = function (w) {
    if (w < 0.4) return [];
    const h = Math.min(1.7, 0.4 + w * 0.1), s = [], top = [];
    for (let i = 0; i <= 10; i++) { const u = i / 10, x = -w / 2 + w * u; top.push([x, 0.1 + h * Math.pow(Math.sin(Math.PI * u), 0.6) * (1 + 0.12 * Math.sin(u * 17))]); }
    s.push({pts: top, w: 0.55}); s.push({pts: [[-w / 2 - 0.3, 0.1], [w / 2 + 0.3, 0.1]], w: 0.5});
    if (w > 4) { s.push({pts: [[-w * 0.22, h * 0.72], [-w * 0.08, h * 0.86]], w: 0.36}); s.push({pts: [[w * 0.12, h * 0.8], [w * 0.2, h * 0.84]], w: 0.36}); }
    return s;
  };
  P.drop = function (r = 0.55) { return [{pts: [[0, r * 2.2], [-r * 0.8, r * 0.2], [-r * 0.6, -r * 0.7], [0, -r], [r * 0.6, -r * 0.7], [r * 0.8, r * 0.2], [0, r * 2.2]], w: 0.34, fill: 0.6}]; };
  P.heart = function (r = 1) { const s = []; const pts = []; for (let i = 0; i <= 24; i++) { const a = i / 24 * Math.PI * 2, x = 16 * Math.pow(Math.sin(a), 3), y = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a); pts.push([x / 16 * r, y / 16 * r]); }
    s.push({pts, w: 0.4, raw: true, fill: 0.45}); return s; };
})(window);
