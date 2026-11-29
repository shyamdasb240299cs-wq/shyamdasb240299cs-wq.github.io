/* ai-shorts-studio engine v2: a hand-drawn board with outline characters and mixed transitions.
   Deterministic: every frame is a pure function of time, so the browser preview (player.html /
   preview page) and the MP4 render (bin/render.cjs) draw exactly the same pictures.
   API: ShortsEngine.init({canvas, spec, words, brand, assetBase}) -> Promise
        .render(t) .duration .events() .qa() .sheet(times, cols, cellW) .timeline() */
(function (global) {
'use strict';
const W = 1080, H = 1920;
const SAFE = {x0: 72, x1: 936, y0: 290, y1: 1250};
const FLOOR = 1246;
const CAP = {x0: 64, x1: 916, yLow: 1384, yTop: 326};
const CELL = {w: 1320, h: 2160};

/* =============================== math =============================== */
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const P = (t, a, b) => b <= a ? (t >= b ? 1 : 0) : clamp((t - a) / (b - a));
const lerp = (a, b, u) => a + (b - a) * u;
const lerp2 = (p, q, u) => [lerp(p[0], q[0], u), lerp(p[1], q[1], u)];
const eo = u => 1 - Math.pow(1 - clamp(u), 3);
const ei = u => Math.pow(clamp(u), 3);
const eio = u => { u = clamp(u); return u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; };
const es = u => (1 - Math.cos(Math.PI * clamp(u))) / 2;
const eback = (u, s = 1.5) => { u = clamp(u); const c3 = s + 1; return 1 + c3 * Math.pow(u - 1, 3) + s * Math.pow(u - 1, 2); };
const elastic = u => u <= 0 ? 0 : u >= 1 ? 1 : Math.pow(2, -9 * u) * Math.sin((u * 10 - .75) * (2 * Math.PI / 3)) + 1;
const bump = (t, a, b, c, d) => P(t, a, b) * (1 - P(t, c, d));
const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const deg = d => d * Math.PI / 180;
function R(a, b = 0, c = 0, d = 0) {
  let x = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2246822519) ^ Math.imul(d | 0, 3266489917);
  x = Math.imul(x ^ (x >>> 13), 1274126177); x ^= x >>> 16; return (x >>> 0) / 4294967296;
}
const hashStr = s => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
const norm = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
function hexRgb(h) { h = String(h).replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
const rgba = (h, a) => { const [r, g, b] = hexRgb(h); return `rgba(${r},${g},${b},${a})`; };
const lum = h => { const [r, g, b] = hexRgb(h).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * r + .7152 * g + .0722 * b; };
const mix = (h1, h2, u) => { const a = hexRgb(h1), b = hexRgb(h2); return '#' + a.map((v, i) => Math.round(lerp(v, b[i], u)).toString(16).padStart(2, '0')).join(''); };

/* =============================== state =============================== */
let cv, MAIN, ctx, S = 1, B, C, spec, words = [], lines = [], env = null, dur = 0, assetBase = '';
let FH = '', FS = '', FC = '', FM = '';
let scenes = [], captions = [], images = {}, warnings = [], errors = [], sfxEvents = [], fx = [], shakes = [];
let actors = {}, ending = null, bounds = null, connectors = [];
let BOIL = 0, CZ = 1, NOW = 0;
let BOARD = null, GRAIN = [], INKMASK = null, BUF = null, BX = null, MSK = null, MX = null;
const PAT = new Map(), TL = new Map(), MEMO = new Map();
const COMP = {};
const NOTE = {yellow: '#FFE27A', pink: '#FFB3D1', mint: '#A8F0D1', orange: '#FFC09A', blue: '#BFE3FF', lilac: '#D9CCFF', white: '#F5F1E8'};
function col(name, fallback) { if (!name) return fallback || C.ink; if (String(name).startsWith('#')) return name; return C[name] || NOTE[name] || fallback || C.ink; }
function warn(m) { if (!warnings.includes(m)) warnings.push(m); }
function err(m) { if (!errors.includes(m)) errors.push(m); }

/* =============================== textures =============================== */
function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function vnoise(size, cells, seed) {
  const g = new Float32Array(cells * cells); for (let i = 0; i < g.length; i++) g[i] = R(seed, i, 3);
  const out = new Float32Array(size * size); const k = size / cells;
  for (let y = 0; y < size; y++) {
    const gy = y / k, y0 = Math.floor(gy), fy = gy - y0, sy = fy * fy * (3 - 2 * fy), ya = y0 % cells, yb = (y0 + 1) % cells;
    for (let x = 0; x < size; x++) {
      const gx = x / k, x0 = Math.floor(gx), fx = gx - x0, sx = fx * fx * (3 - 2 * fx), xa = x0 % cells, xb = (x0 + 1) % cells;
      const a = g[ya * cells + xa], b = g[ya * cells + xb], c = g[yb * cells + xa], d = g[yb * cells + xb];
      const top = a + (b - a) * sx, bot = c + (d - c) * sx; out[y * size + x] = top + (bot - top) * sy;
    }
  }
  return out;
}
function buildTextures() {
  const N = 512, c = makeCanvas(N, N), g = c.getContext('2d'), img = g.createImageData(N, N); const [br, bgc, bb] = hexRgb(C.board);
  const n1 = vnoise(N, 4, 11), n2 = vnoise(N, 16, 12), n3 = vnoise(N, 64, 13);
  for (let i = 0; i < N * N; i++) {
    const v = (n1[i] - .5) * .18 + (n2[i] - .5) * .09 + (n3[i] - .5) * .07 + (R(i, 14) - .5) * .08; const f = 1 + v;
    img.data[i * 4] = clamp(br * f, 0, 255); img.data[i * 4 + 1] = clamp(bgc * f, 0, 255); img.data[i * 4 + 2] = clamp(bb * f, 0, 255); img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0); BOARD = MAIN.createPattern(c, 'repeat');
  const M = 256, m = makeCanvas(M, M), mg = m.getContext('2d'), mi = mg.createImageData(M, M); const q1 = vnoise(M, 32, 21), q2 = vnoise(M, 128, 22);
  for (let i = 0; i < M * M; i++) {
    const v = q1[i] * .55 + q2[i] * .45; let a = v < .3 ? .5 + v : .87 + .13 * R(i, 23); if (R(i, 24) < .02) a *= .4;
    mi.data[i * 4] = 255; mi.data[i * 4 + 1] = 255; mi.data[i * 4 + 2] = 255; mi.data[i * 4 + 3] = Math.round(clamp(a) * 255);
  }
  mg.putImageData(mi, 0, 0); INKMASK = m;
  GRAIN = [];
  for (let k = 0; k < 4; k++) {
    const gc = makeCanvas(256, 256), gg = gc.getContext('2d'), gi = gg.createImageData(256, 256);
    for (let i = 0; i < 256 * 256; i++) { const r = R(i, k, 31); const v = r < .5 ? 0 : 255; gi.data[i * 4] = v; gi.data[i * 4 + 1] = v; gi.data[i * 4 + 2] = v; gi.data[i * 4 + 3] = Math.round(Math.abs(r - .5) * 2 * 22); }
    gg.putImageData(gi, 0, 0); GRAIN.push(MAIN.createPattern(gc, 'repeat'));
  }
  BUF = makeCanvas(cv.width, cv.height); BX = BUF.getContext('2d'); MSK = makeCanvas(cv.width, cv.height); MX = MSK.getContext('2d');
}
function ink(color) {
  let p = PAT.get(color);
  if (!p) { const c = makeCanvas(256, 256), g = c.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, 256, 256); g.globalCompositeOperation = 'destination-in'; g.drawImage(INKMASK, 0, 0); p = MAIN.createPattern(c, 'repeat'); PAT.set(color, p); }
  if (p.setTransform && typeof DOMMatrix !== 'undefined') { const k = BOIL % 3; p.setTransform(new DOMMatrix([1, 0, 0, 1, k * 37, k * 61])); }
  return p;
}

/* =============================== shapes =============================== */
function rrPath(x, y, w, h, r) { r = Math.max(0, Math.min(r, w / 2, h / 2)); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function rrPts(x, y, w, h, r) {
  r = Math.max(1, Math.min(r, w / 2, h / 2)); const pts = [];
  const cs = [[x + r, y + r, Math.PI], [x + w - r, y + r, 1.5 * Math.PI], [x + w - r, y + h - r, 0], [x + r, y + h - r, .5 * Math.PI]];
  for (const [cx, cy, a0] of cs) for (let k = 0; k <= 3; k++) { const a = a0 + k * Math.PI / 6; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return pts;
}
function ellPts(cx, cy, rx, ry, o = {}) {
  const {turns = 1.07, n = 40, rot = -.4, seed = 1} = o; const pts = [];
  for (let i = 0; i <= n; i++) { const a = rot + i / n * Math.PI * 2 * turns; const wob = 1 + (R(seed, i, 77) - .5) * .05; pts.push([cx + Math.cos(a) * rx * wob, cy + Math.sin(a) * ry * wob]); }
  return pts;
}
function arcPts(cx, cy, r, a0, a1, n = 16) { const p = []; for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n); p.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return p; }
function curvePts(a, b, bend = .2, n = 24) { const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, dx = b[0] - a[0], dy = b[1] - a[1]; const cx = mx - dy * bend, cy = my + dx * bend; const p = []; for (let i = 0; i <= n; i++) { const u = i / n; p.push([(1 - u) * (1 - u) * a[0] + 2 * (1 - u) * u * cx + u * u * b[0], (1 - u) * (1 - u) * a[1] + 2 * (1 - u) * u * cy + u * u * b[1]]); } return p; }
function rough(pts, o = {}) {
  const {closed = false, p = 1, seed = 1, w = 4.6, color = C.ink, amp = 1.5, passes = 2, alpha = 1, bow = 1, boil = true, dash = null, solid = false} = o;
  if (p <= 0 || alpha <= 0 || !pts || pts.length < 2) return;
  const Q = closed ? pts.concat([pts[0]]) : pts; const n = Q.length - 1; const lens = []; let L = 0;
  for (let i = 0; i < n; i++) { const l = Math.hypot(Q[i + 1][0] - Q[i][0], Q[i + 1][1] - Q[i][1]); lens.push(l); L += l; }
  if (L < .5) return;
  const target = L * clamp(p); const bo = boil ? BOIL : 0;
  ctx.save(); const base = ctx.globalAlpha; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = solid ? color : ink(color); if (dash) ctx.setLineDash(dash);
  for (let pass = 0; pass < passes; pass++) {
    ctx.globalAlpha = base * alpha * (pass ? .5 : 1); ctx.lineWidth = pass ? w * .6 : w;
    const vj = (i, k) => { const l = Math.min(lens[Math.max(0, i - 1)] || 40, lens[Math.min(n - 1, i)] || 40); return (R(seed, bo, i * 9 + k, pass) - .5) * 2 * amp * Math.min(1, l / 40); };
    ctx.beginPath(); let acc = 0;
    for (let i = 0; i < n && acc < target; i++) {
      const l = Math.max(lens[i], 1e-6); const f = Math.min(1, (target - acc) / l); acc += lens[i];
      const ii = (closed && i + 1 === n) ? 0 : i + 1;
      const ax = Q[i][0] + vj(i, 1), ay = Q[i][1] + vj(i, 2), bx = Q[i + 1][0] + vj(ii, 1), by = Q[i + 1][1] + vj(ii, 2);
      const bw = (R(seed, bo, i * 9 + 5, pass) - .5) * Math.min(l * .018, 5) * bow;
      const cx = (ax + bx) / 2 - (by - ay) / l * bw, cy = (ay + by) / 2 + (bx - ax) / l * bw;
      if (i === 0) ctx.moveTo(ax, ay);
      if (f >= 1) ctx.quadraticCurveTo(cx, cy, bx, by);
      else { const q1x = lerp(ax, cx, f), q1y = lerp(ay, cy, f); ctx.quadraticCurveTo(q1x, q1y, lerp(q1x, lerp(cx, bx, f), f), lerp(q1y, lerp(cy, by, f), f)); }
    }
    ctx.stroke();
  }
  ctx.restore();
}
const roughRect = (x, y, w, h, o = {}) => rough(rrPts(x, y, w, h, o.r ?? 18), {...o, closed: true});
const roughCircle = (cx, cy, r, o = {}) => rough(ellPts(cx, cy, r, r, {seed: o.seed || 1, turns: o.turns ?? 1.07}), o);
function fillRR(x, y, w, h, r, fill, alpha = 1) { if (alpha <= 0) return; ctx.save(); ctx.globalAlpha *= alpha; rrPath(x, y, w, h, r); ctx.fillStyle = fill; ctx.fill(); ctx.restore(); }
function hachure(x, y, w, h, o = {}) {
  const {r = 14, color = C.ink, gap = 15, angle = -.78, lw = 3, p = 1, seed = 3, alpha = .8, clipFn = null} = o; if (p <= 0) return;
  ctx.save(); if (clipFn) clipFn(); else rrPath(x, y, w, h, r); ctx.clip();
  const dx = Math.cos(angle), dy = Math.sin(angle), nx = -dy, ny = dx; const cx = x + w / 2, cy = y + h / 2; const ext = Math.hypot(w, h) / 2 + 12;
  const cnt = Math.ceil(2 * ext / gap); const shown = cnt * clamp(p);
  for (let i = 0; i < cnt && i < shown; i++) { const s = -ext + i * gap; const px = cx + nx * s, py = cy + ny * s;
    rough([[px - dx * ext, py - dy * ext], [px + dx * ext, py + dy * ext]], {p: clamp(shown - i), seed: seed + i * 3, w: lw, color, passes: 1, amp: 1.4, alpha, bow: .6}); }
  ctx.restore();
}
function marker(x, y, w, h, color, p, seed = 9, alpha = .85) {
  if (p <= 0) return; const x1 = x + w * eo(p); const j = k => (R(seed, Math.floor(BOIL / 2), k) - .5) * 4;
  ctx.save(); ctx.globalAlpha *= alpha; ctx.fillStyle = ink(color); ctx.beginPath();
  ctx.moveTo(x - 5 + j(1), y + 4 + j(2)); ctx.lineTo(x1 + j(3), y + j(4)); ctx.lineTo(x1 + 6 + j(5), y + h + j(6)); ctx.lineTo(x - 2 + j(7), y + h - 3 + j(8)); ctx.closePath(); ctx.fill(); ctx.restore();
}
function softShadow(x, y, w, h, r, k = 1) { ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 34 * S * CZ * k; ctx.shadowOffsetY = 14 * S * CZ * k; rrPath(x, y, w, h, r); ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fill(); ctx.restore(); }
function paperPath(x, y, w, h, seed) { const j = (k, a = 4) => (R(seed, k, 401) - .5) * a; ctx.beginPath(); ctx.moveTo(x + j(1), y + j(2)); ctx.lineTo(x + w * .5, y + j(3, 3)); ctx.lineTo(x + w + j(4), y + j(5)); ctx.lineTo(x + w + j(6, 3), y + h * .5); ctx.lineTo(x + w + j(7), y + h + j(8)); ctx.lineTo(x + w * .5, y + h + j(9, 3)); ctx.lineTo(x + j(10), y + h + j(11)); ctx.lineTo(x + j(12, 3), y + h * .5); ctx.closePath(); }

/* =============================== text =============================== */
const font = (fam, w, s) => `${w} ${Math.round(s * 10) / 10}px ${fam}`;
function measure(text, f) { ctx.font = f; return ctx.measureText(text).width; }
function parseRich(text) {
  const toks = []; let wi = 0;
  String(text).split(/(\*[^*]+\*)/).forEach(seg => { if (!seg) return; const acc = /^\*[^*]+\*$/.test(seg); const s = acc ? seg.slice(1, -1) : seg;
    s.split(/(\s+)/).forEach(w => { if (w && !/^\s+$/.test(w)) toks.push({t: w, acc, wi: wi++}); }); });
  return toks;
}
function layText(text, fam, wt, size, maxW, maxLines = 3, minSize = 40, who = null) {
  const key = [text, fam, wt, size, Math.round(maxW), maxLines, minSize].join('|'); if (TL.has(key)) return TL.get(key);
  const toks = parseRich(text); let res = null;
  for (let s = size; ; s -= 2) {
    const f = font(fam, wt, s); ctx.font = f; const sp = ctx.measureText(' ').width; const out = []; let line = [], lw = 0;
    for (const tk of toks) { const w = ctx.measureText(tk.t).width; if (line.length && lw + sp + w > maxW) { out.push({toks: line, w: lw}); line = []; lw = 0; } lw += (line.length ? sp : 0) + w; line.push({...tk, w}); }
    if (line.length) out.push({toks: line, w: lw});
    res = {size: s, f, sp, lines: out, lh: s * 1.17};
    if ((out.length <= maxLines && out.every(l => l.w <= maxW + 1)) || s <= minSize) break;
  }
  if (who && (res.lines.length > maxLines || res.lines.some(l => l.w > maxW + 1))) warn(`${who}: text does not fit at ${minSize}px in ${maxLines} line(s): "${text}"`);
  let gi = 0; ctx.font = res.f;
  res.lines.forEach(L => { let x = 0; L.glyphs = []; L.toks.forEach((tk, k) => { if (k) x += res.sp; for (let i = 0; i < tk.t.length; i++) { const pre = ctx.measureText(tk.t.slice(0, i)).width; const cw = ctx.measureText(tk.t.slice(0, i + 1)).width - pre; L.glyphs.push({ch: tk.t[i], x: x + pre, w: cw, acc: tk.acc, wi: tk.wi, gi: gi++}); } tk.x = x; x += tk.w; }); });
  res.n = gi; res.h = res.lines.length * res.lh; res.w = Math.max(0, ...res.lines.map(l => l.w)); TL.set(key, res); return res;
}
function lineX(lay, L, x, boxW, align) { return x + (align === 'center' ? (boxW - L.w) / 2 : align === 'right' ? boxW - L.w : 0); }
function textPen(lay, x, y, boxW, align, p) {
  const shown = clamp(p) * lay.n; let last = null;
  for (let li = 0; li < lay.lines.length; li++) { const L = lay.lines[li]; const lx = lineX(lay, L, x, boxW, align); const by = y + li * lay.lh + lay.size * .82;
    for (const g of L.glyphs) { if (g.gi + 1 > shown) { const part = clamp(shown - g.gi); return [lx + g.x + g.w * part, by - lay.size * .28]; } last = [lx + g.x + g.w, by - lay.size * .28]; } }
  return last || [x, y];
}
function drawText(lay, x, y, boxW, o = {}) {
  const {color = C.ink, acc = C.accent, align = 'left', p = 1, deco = 'underline', seed = 5, alpha = 1, jitter = 1, solid = false} = o;
  if (alpha <= 0 || p <= 0) return;
  const shown = clamp(p) * lay.n; const b4 = Math.floor(BOIL / 2);
  ctx.save(); ctx.globalAlpha *= alpha; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'; ctx.font = lay.f;
  const words = new Map();
  lay.lines.forEach((L, li) => { const lx = lineX(lay, L, x, boxW, align), by = y + li * lay.lh + lay.size * .82; for (const g of L.glyphs) if (g.acc) { const e = words.get(g.wi) || {x0: 1e9, x1: -1e9, by, last: 0}; e.x0 = Math.min(e.x0, lx + g.x); e.x1 = Math.max(e.x1, lx + g.x + g.w); e.last = Math.max(e.last, g.gi); words.set(g.wi, e); } });
  if (deco === 'highlight') for (const [wi, e] of words) marker(e.x0 - 8, e.by - lay.size * .74, e.x1 - e.x0 + 16, lay.size * .86, acc, clamp((shown - e.last - 1) / 4), seed + wi);
  const fillSolid = solid ? color : null;
  lay.lines.forEach((L, li) => {
    const lx = lineX(lay, L, x, boxW, align), by = y + li * lay.lh + lay.size * .82;
    for (const g of L.glyphs) {
      if (g.gi >= shown) break; const part = clamp(shown - g.gi);
      const jx = (R(seed, g.gi, b4, 1) - .5) * 1.6 * jitter, jy = (R(seed, g.gi, b4, 2) - .5) * 2.4 * jitter, rot = (R(seed, g.gi, b4, 3) - .5) * .05 * jitter;
      const c = g.acc && deco !== 'highlight' ? acc : (g.acc && deco === 'highlight' ? C.board : color);
      ctx.save(); ctx.translate(lx + g.x + g.w / 2 + jx, by + jy); ctx.rotate(rot);
      if (part < 1) { ctx.beginPath(); ctx.rect(-g.w / 2 - 3, -lay.size * 1.1, (g.w + 6) * part, lay.size * 1.5); ctx.clip(); }
      ctx.fillStyle = fillSolid || ink(c); ctx.fillText(g.ch, -g.w / 2, 0); ctx.restore();
    }
  });
  if (deco === 'underline' || deco === 'circle') for (const [wi, e] of words) {
    const q = clamp((shown - e.last - 1) / 5); if (q <= 0) continue;
    if (deco === 'underline') rough([[e.x0 - 4, e.by + 14], [e.x1 + 6, e.by + 8]], {p: q, seed: seed + wi * 7, color: acc, w: 7, amp: 2});
    else rough(ellPts((e.x0 + e.x1) / 2, e.by - lay.size * .32, (e.x1 - e.x0) / 2 + 22, lay.size * .62, {seed: seed + wi}), {p: q, seed: seed + wi, color: acc, w: 6});
  }
  ctx.restore();
}
const writeDur = (lay, speed = 24) => clamp(lay.n / speed, .3, 2.6);

/* =============================== icons & doodles =============================== */
const ICON = {
  mic: [['r', 38, 8, 24, 50, 12], ['a', 50, 48, 24, 0, Math.PI], ['l', 50, 72, 50, 88], ['l', 34, 90, 66, 90]],
  megaphone: [['l', 22, 40, 64, 20, 64, 80, 22, 60, 22, 40], ['r', 10, 40, 14, 20, 4], ['a', 68, 50, 14, -.9, .9], ['a', 68, 50, 26, -.8, .8]],
  stopwatch: [['c', 50, 57, 32], ['l', 50, 57, 50, 37], ['l', 50, 57, 64, 64], ['r', 42, 12, 16, 10, 3], ['l', 50, 22, 50, 25], ['l', 76, 28, 82, 22]],
  globe: [['c', 50, 50, 34], ['e', 50, 50, 14, 34], ['l', 16, 50, 84, 50], ['l', 22, 32, 78, 32], ['l', 22, 68, 78, 68]],
  trophy: [['l', 30, 18, 70, 18, 66, 48, 50, 60, 34, 48, 30, 18], ['a', 30, 30, 12, Math.PI * .5, Math.PI * 1.5], ['a', 70, 30, 12, -Math.PI * .5, Math.PI * .5], ['l', 50, 60, 50, 74], ['r', 34, 74, 32, 10, 3]],
  speaker: [['r', 14, 38, 16, 24, 3], ['l', 30, 38, 52, 20, 52, 80, 30, 62], ['a', 56, 50, 12, -.9, .9], ['a', 56, 50, 24, -.8, .8]],
  headphones: [['a', 50, 54, 32, Math.PI, Math.PI * 2], ['r', 12, 52, 16, 28, 6], ['r', 72, 52, 16, 28, 6]],
  bolt: [['l', 58, 8, 30, 54, 50, 54, 42, 92, 72, 42, 52, 42, 58, 8]],
  warn: [['l', 50, 10, 92, 86, 8, 86, 50, 10], ['l', 50, 36, 50, 60], ['c', 50, 73, 3]],
  star: [['l', 50, 8, 61, 38, 93, 38, 67, 57, 77, 89, 50, 70, 23, 89, 33, 57, 7, 38, 39, 38, 50, 8]],
  check: [['l', 16, 52, 40, 76, 86, 24]],
  cross: [['l', 22, 22, 78, 78], ['l', 78, 22, 22, 78]],
  clock: [['c', 50, 50, 34], ['l', 50, 50, 50, 28], ['l', 50, 50, 66, 58]],
  robot: [['r', 20, 30, 60, 46, 12], ['c', 39, 53, 4], ['c', 61, 53, 4], ['l', 50, 30, 50, 18], ['c', 50, 14, 4], ['l', 42, 66, 58, 66]],
  doc: [['l', 26, 10, 60, 10, 76, 26, 76, 90, 26, 90, 26, 10], ['l', 60, 10, 60, 26, 76, 26], ['l', 36, 44, 66, 44], ['l', 36, 58, 66, 58], ['l', 36, 72, 56, 72]],
  code: [['l', 38, 30, 16, 50, 38, 70], ['l', 62, 30, 84, 50, 62, 70]],
  heart: [['l', 50, 86, 14, 48], ['a', 32, 36, 19, Math.PI * .8, Math.PI * 1.95], ['a', 68, 36, 19, Math.PI * 1.05, Math.PI * 2.2], ['l', 86, 48, 50, 86]],
  spark: [['l', 50, 6, 57, 43, 94, 50, 57, 57, 50, 94, 43, 57, 6, 50, 43, 43, 50, 6]],
  wave: [['l', 10, 50, 18, 50], ['l', 24, 34, 24, 66], ['l', 34, 20, 34, 80], ['l', 44, 38, 44, 62], ['l', 54, 14, 54, 86], ['l', 64, 30, 64, 70], ['l', 74, 42, 74, 58], ['l', 84, 50, 90, 50]],
  rocket: [['e', 50, 42, 14, 30], ['c', 50, 38, 6], ['l', 37, 58, 24, 76, 38, 72], ['l', 63, 58, 76, 76, 62, 72], ['l', 44, 74, 50, 92, 56, 74]],
  user: [['c', 50, 32, 16], ['a', 50, 92, 34, Math.PI * 1.08, Math.PI * 1.92]],
  lock: [['r', 22, 44, 56, 44, 8], ['a', 50, 44, 18, Math.PI, Math.PI * 2], ['c', 50, 64, 4]]
};
function iconParts(name) { return ICON[name] || ICON.star; }
function drawIcon(name, x, y, size, o = {}) {
  const k = size / 100; const {p = 1, color = C.ink, w = 5, seed = hashStr(name), fill = null} = o; const parts = iconParts(name); const n = parts.length;
  parts.forEach((pt, i) => {
    const q = clamp(p * n - i); if (q <= 0) return; const sx = v => x + v * k, sy = v => y + v * k; let pts, closed = false;
    if (pt[0] === 'l') { pts = []; for (let j = 1; j < pt.length; j += 2) pts.push([sx(pt[j]), sy(pt[j + 1])]); }
    else if (pt[0] === 'c') { pts = ellPts(sx(pt[1]), sy(pt[2]), pt[3] * k, pt[3] * k, {seed: seed + i}); }
    else if (pt[0] === 'e') { pts = ellPts(sx(pt[1]), sy(pt[2]), pt[3] * k, pt[4] * k, {seed: seed + i}); }
    else if (pt[0] === 'r') { pts = rrPts(sx(pt[1]), sy(pt[2]), pt[3] * k, pt[4] * k, pt[5] * k); closed = true; }
    else if (pt[0] === 'a') { pts = arcPts(sx(pt[1]), sy(pt[2]), pt[3] * k, pt[4], pt[5]); }
    if (fill && i === 0 && (closed || pt[0] === 'c')) { ctx.save(); ctx.beginPath(); pts.forEach((q2, j) => j ? ctx.lineTo(q2[0], q2[1]) : ctx.moveTo(q2[0], q2[1])); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.restore(); }
    rough(pts, {p: q, seed: seed + i * 13, color, w, closed, amp: 1.1});
  });
}
function doodle(kind, x, y, s, o = {}) {
  const {p = 1, color = C.accent, seed = 1, w = 5} = o; if (p <= 0) return;
  if (kind === 'sparkle') { for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + .3; rough([[x + Math.cos(a) * s * .35, y + Math.sin(a) * s * .35], [x + Math.cos(a) * s, y + Math.sin(a) * s]], {p, seed: seed + i, color, w}); } }
  else if (kind === 'burst') { for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 + .15; rough([[x + Math.cos(a) * s * .62, y + Math.sin(a) * s * .62], [x + Math.cos(a) * s, y + Math.sin(a) * s]], {p, seed: seed + i, color, w}); } }
  else if (kind === 'swirl') { const pts = []; for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 4; const r = s * (1 - i / 48); pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r * .8]); } rough(pts, {p, seed, color, w}); }
  else if (kind === 'exclaim' || kind === 'question') { ctx.save(); ctx.globalAlpha *= clamp(p * 2); ctx.font = font(FC, 700, s * 1.5); ctx.fillStyle = ink(color); ctx.textAlign = 'center'; ctx.fillText(kind === 'exclaim' ? '!' : '?', x, y + s * .5); ctx.restore(); }
  else if (kind === 'lines') { for (let i = 0; i < 3; i++) rough([[x - s, y + (i - 1) * s * .45], [x - s * .2, y + (i - 1) * s * .45]], {p, seed: seed + i, color, w: w * .8}); }
  else if (kind === 'sweat') { const pts = [[x, y - s * .6], [x + s * .38, y + s * .1], [x, y + s * .45], [x - s * .38, y + s * .1], [x, y - s * .6]]; rough(pts, {p, seed, color: C.sky, w: w * .8}); }
  else drawIcon(kind, x - s, y - s, s * 2, {p, color, w, seed});
}

/* =============================== time anchors =============================== */
function lineById(id) { return lines.find(l => l.id === id); }
function findWord(w, from, occ = 1, lineId = null) {
  const n = norm(w); let k = 0;
  for (const x of words) { if (x.start < from - .05) continue; if (lineId && x.line !== lineId) continue;
    if (norm(x.text) === n || norm(x.spoken || '') === n || (x.parts || []).map(norm).includes(n)) { k++; if (k === occ) return x; } }
  return null;
}
function resolve(a, base, who) {
  if (a === undefined || a === null) return null; if (typeof a === 'number') return a;
  const s = String(a).trim(); const m = s.match(/^(.*?)([+-]\d*\.?\d+)?$/); const head = m[1].trim(); const off = m[2] ? parseFloat(m[2]) : 0; let t;
  if (head === '') t = base;
  else if (/^\d*\.?\d+$/.test(head)) t = parseFloat(head);
  else if (/^L\d+(\.end)?$/i.test(head)) { const [id, e] = head.split('.'); const L = lineById(id.toUpperCase()); if (!L) { err(`${who}: unknown line "${id}"`); return null; } t = e ? L.end : L.start; }
  else if (/^w:/i.test(head)) {
    let body = head.slice(2), lineId = null, occ = 1; const at = body.match(/@(L\d+)$/i); if (at) { lineId = at[1].toUpperCase(); body = body.slice(0, at.index); }
    const hs = body.match(/#(\d+)$/); if (hs) { occ = +hs[1]; body = body.slice(0, hs.index); } const end = /\.end$/.test(body); if (end) body = body.slice(0, -4);
    const x = findWord(body, lineId ? 0 : base, occ, lineId); if (!x) { err(`${who}: word "${body}" not found after ${base.toFixed(2)}s`); return null; } t = end ? x.end : x.start;
  } else { err(`${who}: cannot read time "${s}"`); return null; }
  return t + off;
}

/* =============================== layout =============================== */
function prefH(el, w) { const c = COMP[el.type]; return c && c.h ? c.h(el, w) : 200; }
function layoutScene(sc) {
  const area = sc.area || [SAFE.x0, SAFE.y0, SAFE.x1, SAFE.y1]; const [ax0, ay0, ax1, ay1] = area;
  const flow = sc.elements.filter(e => !e.box && !e.at_xy && !COMP[e.type]?.overlay); const gap = sc.gap ?? 40, w = ax1 - ax0;
  flow.forEach(e => { e._w = e.width ? Math.min(e.width, w) : (COMP[e.type]?.w ? Math.min(COMP[e.type].w(e), w) : w); e._h = prefH(e, e._w); });
  const total = flow.reduce((a, e) => a + e._h, 0) + gap * Math.max(0, flow.length - 1); const ah = ay1 - ay0;
  if (total > ah + 1) warn(`scene ${sc.id}: stacked content is ${Math.round(total)}px tall but its area is ${ah}px`);
  let y = sc.place === 'top' ? ay0 : sc.place === 'bottom' ? ay1 - total : ay0 + (ah - total) / 2;
  flow.forEach(e => { const x = e.align === 'right' ? ax1 - e._w : e.align === 'left' ? ax0 : ax0 + (w - e._w) / 2; e.rect = {x, y, w: e._w, h: e._h}; y += e._h + gap; });
  sc.elements.forEach(e => { if (e.box) { const [x, y2, bw, bh] = e.box; e.rect = {x, y: y2, w: bw, h: bh ?? prefH(e, bw)}; } if (COMP[e.type]?.overlay && !e.rect) e.rect = {x: 0, y: 0, w: 0, h: 0}; });
}
const center = r => [r.x + r.w / 2, r.y + r.h / 2];
function elPoint(sc, ref) {
  if (Array.isArray(ref)) return [sc.pos[0] + ref[0], sc.pos[1] + ref[1]];
  const [key, part] = String(ref).split('.'); const el = sc.elements.find(e => e.key === key);
  if (!el) { err(`scene ${sc.id}: target "${ref}" not found`); return [sc.pos[0] + 540, sc.pos[1] + 700]; }
  let r = el.rect; if (part !== undefined && COMP[el.type]?.part) r = COMP[el.type].part(el, el.rect, part) || r;
  if (['top', 'bottom', 'left', 'right'].includes(part)) { const c = center(el.rect); const q = part === 'top' ? [c[0], el.rect.y] : part === 'bottom' ? [c[0], el.rect.y + el.rect.h] : part === 'left' ? [el.rect.x, c[1]] : [el.rect.x + el.rect.w, c[1]]; return [sc.pos[0] + q[0], sc.pos[1] + q[1]]; }
  const c = center(r); return [sc.pos[0] + c[0], sc.pos[1] + c[1]];
}

/* =============================== components =============================== */
const comp = (name, def) => { COMP[name] = def; };
const accentOf = el => col(el.color, C.accent);

comp('title', {
  in: 'write',
  lay: (el, w) => layText(el.text, FH, 800, el.size || 92, w, el.lines || 3, 52, 'title'),
  h(el, w) { return this.lay(el, w).h; },
  wd(el) { return writeDur(this.lay(el, el.rect.w), el.speed || 24); },
  pen(el, r, lt) { const lay = this.lay(el, r.w); return textPen(lay, r.x, r.y, r.w, el.align || 'left', el.in === 'none' ? 1 : lt / (el._wd || .8)); },
  draw(el, r, lt) { const lay = this.lay(el, r.w); const p = el.in === 'none' ? 1 : lt / (el._wd || .8);
    drawText(lay, r.x, r.y, r.w, {color: col(el.ink, C.ink), acc: accentOf(el), align: el.align || 'left', p, deco: el.deco || 'underline', seed: el._seed}); }
});
comp('text', {
  in: 'write',
  lay: (el, w) => layText(el.text, FH, 600, el.size || 50, w, el.lines || 4, 40, 'text'),
  h(el, w) { return this.lay(el, w).h; },
  wd(el) { return writeDur(this.lay(el, el.rect.w), el.speed || 34); },
  pen(el, r, lt) { return textPen(this.lay(el, r.w), r.x, r.y, r.w, el.align || 'left', lt / (el._wd || .6)); },
  draw(el, r, lt) { drawText(this.lay(el, r.w), r.x, r.y, r.w, {color: col(el.ink, C.muted), acc: accentOf(el), align: el.align || 'left', p: el.in === 'none' ? 1 : lt / (el._wd || .6), deco: el.deco || 'color', seed: el._seed}); }
});
comp('scrawl', {
  in: 'write',
  lay: (el, w) => layText(el.text, FC, 700, el.size || 62, w, el.lines || 2, 44, 'scrawl'),
  w(el) { return Math.min(864, measure(el.text.replace(/\*/g, ''), font(FC, 700, el.size || 62)) + 20); },
  h(el, w) { return this.lay(el, w).h; },
  wd(el) { return writeDur(this.lay(el, el.rect.w), el.speed || 26); },
  pen(el, r, lt) { return textPen(this.lay(el, r.w), r.x, r.y, r.w, el.align || 'left', lt / (el._wd || .6)); },
  draw(el, r, lt) { drawText(this.lay(el, r.w), r.x, r.y, r.w, {color: accentOf(el), acc: C.ink, align: el.align || 'left', p: el.in === 'none' ? 1 : lt / (el._wd || .6), deco: 'color', seed: el._seed}); }
});

comp('note', {
  in: 'slap',
  lay(el, w) { return layText(el.text, FH, 700, el.size || 52, w - 70, el.lines || 4, 40, 'note'); },
  w(el) { return el.width || 520; },
  h(el, w) { return 76 + this.lay(el, w).h + 46; },
  draw(el, r, lt) {
    const paper = col(el.color || 'yellow'); const lay = this.lay(el, r.w); softShadow(r.x + 6, r.y + 10, r.w - 12, r.h - 8, 6, .8);
    ctx.save(); paperPath(r.x, r.y, r.w, r.h, el._seed); ctx.fillStyle = ink(paper); ctx.fill();
    const g = ctx.createLinearGradient(0, r.y, 0, r.y + r.h); g.addColorStop(0, 'rgba(255,255,255,.12)'); g.addColorStop(.7, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.14)'); ctx.fillStyle = g; ctx.fill(); ctx.restore();
    if (el.tape !== false) { ctx.save(); ctx.translate(r.x + r.w / 2, r.y + 4); ctx.rotate(deg(-3)); ctx.globalAlpha *= .55; ctx.fillStyle = '#F3EFE6'; ctx.fillRect(-70, -18, 140, 40); ctx.restore(); }
    const p = el.write ? clamp((lt - .1) / (el._wd || .8)) : 1;
    drawText(lay, r.x + 35, r.y + 70, r.w - 70, {color: C.noteInk, acc: el.accentInk ? col(el.accentInk) : '#C2410C', align: el.align || 'left', p, deco: 'color', seed: el._seed, jitter: .6});
  },
  pen(el, r, lt) { return textPen(this.lay(el, r.w), r.x + 35, r.y + 70, r.w - 70, el.align || 'left', clamp((lt - .1) / (el._wd || .8))); },
  wd(el) { return el.write ? writeDur(this.lay(el, el.rect.w), 26) : 0; }
});

comp('box', {
  in: 'draw',
  w: el => el.width || 520,
  h: el => el.sub ? 150 : 118,
  draw(el, r, lt) {
    const c = col(el.color, C.ink); const pd = el.in === 'none' ? 1 : P(lt, 0, .45);
    fillRR(r.x, r.y, r.w, r.h, 18, C.panel, pd);
    if (el.hachure) hachure(r.x, r.y, r.w, r.h, {color: col(el.hachure === true ? el.color : el.hachure, C.accent), p: P(lt, .2, .7), alpha: .32, seed: el._seed, r: 18, gap: 18});
    roughRect(r.x, r.y, r.w, r.h, {p: pd, seed: el._seed, color: c, w: 5});
    const tp = el.in === 'none' ? 1 : P(lt, .35, .35 + .6);
    const lay = layText(el.label, FH, 800, el.size || 56, r.w - (el.value ? 240 : 60), 1, 40, 'box label');
    drawText(lay, r.x + 30, r.y + (el.sub ? 18 : (r.h - lay.lh) / 2 + 2), r.w - 60, {p: tp, seed: el._seed + 3, color: C.ink, acc: accentOf(el)});
    if (el.sub) drawText(layText(el.sub, FH, 600, 42, r.w - 60, 1, 40, 'box sub'), r.x + 30, r.y + 84, r.w - 60, {p: tp, seed: el._seed + 5, color: C.muted});
    if (el.value) { const lv = layText(String(el.value), FH, 800, 52, 220, 1, 40, 'box value'); drawText(lv, r.x + r.w - 30 - lv.w, r.y + (r.h - lv.lh) / 2 + 2, lv.w, {p: tp, seed: el._seed + 7, color: c === C.ink ? C.sky : c}); }
    if (el.flag) { const fl = P(lt, .7, 1); if (fl > 0) { ctx.save(); ctx.translate(r.x + r.w - 20, r.y - 4); ctx.rotate(deg(10)); ctx.globalAlpha *= clamp(fl * 2); const s = lerp(1.6, 1, eback(fl)); ctx.scale(s, s); ctx.font = font(FC, 700, 58); ctx.fillStyle = ink(C.accent); ctx.textAlign = 'center'; ctx.fillText(el.flag, 0, 0); ctx.restore(); doodle('sparkle', r.x + r.w + 26, r.y - 40, 22, {p: fl, seed: el._seed, color: C.yellow}); } }
  },
  pen(el, r, lt) { return [r.x + 30 + (r.w - 60) * P(lt, .35, .95), r.y + r.h * .55]; },
  wd: () => .95
});

comp('card', {
  in: 'draw',
  w: el => el.width || 820,
  h(el) { return 150 + 28 + (el.nameSize || 112) * 1.05 + (el.badges?.length ? 92 : 12) + (el.stats?.length || 0) * 90 + 26; },
  draw(el, r, lt, t) {
    const T = col(el.tint, C.accent); const none = el.in === 'none'; const pd = none ? 1 : P(lt, 0, .55);
    softShadow(r.x + 8, r.y + 12, r.w - 16, r.h - 10, 26, pd);
    fillRR(r.x, r.y, r.w, r.h, 26, C.panel, pd);
    hachure(r.x, r.y, r.w, 150, {color: T, p: none ? 1 : P(lt, .25, .75), alpha: .55, gap: 13, seed: el._seed, clipFn: () => { ctx.beginPath(); ctx.moveTo(r.x + 26, r.y); ctx.arcTo(r.x + r.w, r.y, r.x + r.w, r.y + 150, 26); ctx.lineTo(r.x + r.w, r.y + 150); ctx.lineTo(r.x, r.y + 150); ctx.arcTo(r.x, r.y, r.x + r.w, r.y, 26); ctx.closePath(); }});
    roughRect(r.x, r.y, r.w, r.h, {r: 26, p: pd, seed: el._seed, w: 5.5});
    rough([[r.x + 6, r.y + 150], [r.x + r.w - 6, r.y + 150]], {p: none ? 1 : P(lt, .3, .6), seed: el._seed + 1, w: 4});
    const mp = none ? 1 : P(lt, .35, .7); const mx = r.x + 44 + 44, my = r.y + 75;
    if (mp > 0) { fillRR(mx - 46, my - 46, 92, 92, 46, C.board, mp); roughCircle(mx, my, 46, {p: mp, seed: el._seed + 2, w: 4.5}); const ml = layText(el.mono || (el.maker || '?').slice(0, 2).toUpperCase(), FH, 800, 40, 80, 1, 30); drawText(ml, mx - 40, my - ml.lh / 2 + 2, 80, {align: 'center', p: mp, seed: el._seed + 3}); }
    const tp = none ? 1 : P(lt, .45, 1.0);
    drawText(layText(el.maker || '', FH, 800, 48, r.w - 360, 1, 40, 'card maker'), r.x + 156, r.y + 26, r.w - 360, {p: tp, seed: el._seed + 4, color: C.ink});
    if (el.date) drawText(layText(String(el.date), FH, 600, 40, r.w - 360, 1, 40, 'card date'), r.x + 158, r.y + 86, r.w - 360, {p: tp, seed: el._seed + 5, color: C.ink, alpha: .85});
    const nl = layText(el.name, FH, 800, el.nameSize || 112, r.w - 80, 1, 60, 'card name');
    drawText(nl, r.x + 40, r.y + 150 + 22, r.w - 80, {p: none ? 1 : P(lt, .55, .55 + writeDur(nl, 18)), seed: el._seed + 6, color: C.ink});
    let y = r.y + 150 + 28 + (el.nameSize || 112) * 1.05;
    if (el.badges?.length) { let bx = r.x + 40; el.badges.forEach((b, i) => { const bp = none ? 1 : P(lt, .9 + i * .12, 1.2 + i * .12); bx += labelPill(bx, y + 4, b, {p: bp, color: [C.sky, C.mint, C.pink, C.lilac][i % 4], seed: el._seed + 10 + i}) + 16; }); y += 92; } else y += 12;
    (el.stats || []).forEach((s, i) => {
      const ta = el._statsT?.[i] ?? (el.t0 + 1.0 + i * .2); const u = P(t, ta, ta + .5); if (u <= 0) return; const yy = y + i * 90;
      rough([[r.x + 36, yy], [r.x + r.w - 36, yy]], {p: u, seed: el._seed + 30 + i, w: 3, color: C.dim, dash: [10, 10]});
      drawText(layText(String(s[0]), FH, 600, 44, r.w * .5, 1, 40, 'card stat label'), r.x + 40, yy + 18, r.w * .5, {p: u, seed: el._seed + 40 + i, color: C.muted});
      const vl = layText(String(s[1]), FH, 800, 54, r.w * .42, 1, 40, 'card stat value'); drawText(vl, r.x + r.w - 40 - vl.w, yy + 14, vl.w, {p: P(t, ta + .15, ta + .6), seed: el._seed + 50 + i, color: col(s[2], C.ink)});
    });
    if (el.flag) { const fl = none ? 1 : P(lt, 1.0, 1.3); if (fl > 0) { ctx.save(); ctx.translate(r.x + r.w - 70, r.y + 70); ctx.rotate(deg(12)); const s = lerp(1.8, 1, eback(fl)); ctx.scale(s, s); ctx.globalAlpha *= clamp(fl * 2); fillRR(-80, -40, 160, 80, 40, C.accent); ctx.font = font(FH, 800, 46); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(el.flag, 0, 3); ctx.restore(); } }
  }
});
function labelPill(x, y, text, o = {}) {
  const {p = 1, color = C.sky, seed = 1, size = 42, align = 'left', fill = null, ink: inkc = null} = o; const lay = layText(String(text), FH, 700, size, 820, 1, 36);
  const w = lay.w + 52, h = size * 1.62; const x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x; if (p <= 0) return w;
  if (fill) fillRR(x0, y, w, h, h / 2, fill, clamp(p * 2));
  rough(rrPts(x0, y, w, h, h / 2), {closed: true, p: clamp(p * 1.6), seed, color, w: 4});
  drawText(lay, x0 + 26, y + (h - lay.lh) / 2 + 2, lay.w, {p: P(p, .3, 1), seed: seed + 1, color: inkc || color});
  return w;
}
comp('label', {
  in: 'pop', w(el) { return layText(el.text, FH, 700, el.size || 44, 820, 1, 36).w + 56; }, h: el => (el.size || 44) * 1.62,
  draw(el, r, lt) { labelPill(r.x, r.y, el.text, {p: el.in === 'none' ? 1 : P(lt, 0, .5), color: col(el.color, C.sky), seed: el._seed, size: el.size || 44, fill: el.fill ? col(el.fill) : null, ink: el.ink ? col(el.ink) : null}); }
});

function odometer(v, x, y, size, color, dec, prefix, suffix, align, seed) {
  const f = font(FH, 800, size); ctx.font = f; let cw = 0; for (let d = 0; d < 10; d++) cw = Math.max(cw, ctx.measureText(String(d)).width);
  const target = Math.abs(v); const parts = []; for (const ch of Math.floor(target).toLocaleString('en-US')) parts.push(ch);
  if (dec) { parts.push('.'); for (const ch of (target - Math.floor(target)).toFixed(dec).slice(2)) parts.push(ch); }
  const pw = prefix ? ctx.measureText(prefix).width : 0, sw = suffix ? ctx.measureText(suffix).width : 0;
  const widths = parts.map(ch => /\d/.test(ch) ? cw : ctx.measureText(ch).width); const tw = pw + widths.reduce((a, b) => a + b, 0) + sw;
  let cx = align === 'center' ? x - tw / 2 : align === 'right' ? x - tw : x; const fill = ink(color); ctx.fillStyle = fill; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  const b4 = Math.floor(BOIL / 2); const jit = (k) => [(R(seed, k, b4, 1) - .5) * 2, (R(seed, k, b4, 2) - .5) * 3];
  if (prefix) { const j = jit(90); ctx.fillText(prefix, cx + j[0], y + j[1]); cx += pw; }
  const scaled = target * Math.pow(10, dec || 0); let place = parts.filter(c => /\d/.test(c)).length - 1;
  parts.forEach((ch, i) => {
    const w = widths[i]; const j = jit(i); if (!/\d/.test(ch)) { ctx.fillText(ch, cx + j[0], y + j[1]); cx += w; return; }
    const pk = Math.pow(10, place--); const rr = scaled / pk; const dg = Math.floor(rr) % 10; const f2 = pk === 1 ? rr - Math.floor(rr) : clamp((scaled % pk) - (pk - 1));
    ctx.save(); ctx.beginPath(); ctx.rect(cx - 6, y - size * .95, w + 12, size * 1.14); ctx.clip();
    ctx.fillText(String(dg), cx + (w - ctx.measureText(String(dg)).width) / 2 + j[0], y - f2 * size + j[1]);
    ctx.fillText(String((dg + 1) % 10), cx + (w - ctx.measureText(String((dg + 1) % 10)).width) / 2 + j[0], y + (1 - f2) * size + j[1]);
    ctx.restore(); cx += w;
  });
  if (suffix) { const j = jit(91); ctx.fillText(suffix, cx + j[0], y + j[1]); }
  return tw;
}
comp('number', {
  in: 'pop',
  h(el) { return (el.size || 220) * .95 + (el.label ? 82 : 0) + (el.source ? 74 : 0); },
  draw(el, r, lt, t) {
    const al = el.align || 'center'; const ax = al === 'center' ? r.x + r.w / 2 : r.x; let y = r.y;
    const c0 = el._countT ?? el.t0 + .1, cd = el.countDur || 1.2; const u = eo(P(t, c0, c0 + cd)); const v = (el.from || 0) + (el.value - (el.from || 0)) * u;
    let size = el.size || 220; const finalStr = (el.prefix || '') + Number(el.value).toLocaleString('en-US', {minimumFractionDigits: el.decimals || 0, maximumFractionDigits: el.decimals || 0}) + (el.suffix || '');
    while (size > 90 && measure(finalStr, font(FH, 800, size)) > r.w - 20) size -= 4;
    const color = col(el.color, C.accent);
    const tw = odometer(v, ax, y + size * .82, size, color, el.decimals || 0, el.prefix || '', el.suffix || '', al, el._seed);
    const bu = P(t, c0 + cd - .05, c0 + cd + .45); if (bu > 0 && bu < 1) { const cx = al === 'center' ? ax : ax + tw / 2; doodle('burst', cx, y + size * .45, tw * .5 + 70 * eo(bu), {p: 1, color: C.yellow, seed: el._seed, w: 6}); }
    y += size * .95;
    if (el.label) { const lay = layText(el.label, FH, 700, 54, r.w, 1, 40, 'number label'); drawText(lay, al === 'center' ? r.x : r.x, y + 4, r.w, {align: al, p: P(t, c0 + .2, c0 + .2 + writeDur(lay, 30)), seed: el._seed + 1, color: C.ink}); y += 82; }
    if (el.source) { const lay = layText(el.source, FC, 700, 50, r.w, 1, 40, 'number source'); drawText(lay, r.x, y + 6, r.w, {align: al, p: P(t, c0 + cd * .6, c0 + cd * .6 + writeDur(lay, 30)), seed: el._seed + 2, color: C.muted, deco: 'color'}); }
  }
});

comp('bars', {
  in: 'none',
  h(el) { return (el.title ? 78 : 0) + el.items.length * 150; },
  part(el, r, i) { const y = r.y + (el.title ? 78 : 0) + (+i) * 150; const max = el.max || Math.max(...el.items.map(q => q.value)) * 1.06; const it = el.items[+i]; return it && {x: r.x, y: y + 62, w: Math.max(40, (r.w - 4) * (it.value / max)), h: 62}; },
  draw(el, r, lt, t) {
    let y = r.y; if (el.title) { const lay = layText(el.title, FC, 700, 58, r.w, 1, 44); drawText(lay, r.x, y, r.w, {p: P(lt, 0, writeDur(lay, 26)), seed: el._seed, color: C.muted, deco: 'color'}); y += 78; }
    const max = el.max || Math.max(...el.items.map(i => i.value)) * 1.06;
    el.items.forEach((it, i) => {
      const ta = el._itemsT?.[i] ?? (el.t0 + .2 + i * .3); const a = P(t, ta, ta + .25); if (a <= 0) return; const u = eo(P(t, ta + .1, ta + .85)); const yy = y + i * 150;
      const c = it.highlight ? col(it.color, C.accent) : col(it.color, C.sky);
      const ll = layText(it.label, FH, 700, 46, r.w - 220, 1, 40, 'bars label'); drawText(ll, r.x, yy, r.w - 220, {p: P(t, ta, ta + writeDur(ll, 34)), seed: el._seed + i * 5, color: it.highlight ? C.ink : C.muted});
      const bw = Math.max(40, (r.w - 4) * (it.value / max)) * u; const by = yy + 62;
      hachure(r.x, by, bw, 62, {color: c, alpha: it.highlight ? .95 : .7, gap: it.highlight ? 9 : 13, lw: it.highlight ? 4 : 3, seed: el._seed + i * 9, r: 10});
      roughRect(r.x, by, Math.max(bw, 12), 62, {r: 10, seed: el._seed + i * 11, color: c, w: 4.5, p: a});
      const vs = (it.prefix || '') + Math.round(it.value * u).toLocaleString('en-US') + (it.suffix ?? el.suffix ?? '');
      const vl = layText(vs, FH, 800, 48, 240, 1, 40); drawText(vl, r.x + r.w - vl.w, yy, vl.w, {seed: el._seed + i * 13, color: it.highlight ? c : C.muted, p: a});
    });
  }
});

comp('podium', {
  in: 'draw', w: el => el.width || 640, h: () => 340,
  blocks(r) { const bw = (r.w - 24) / 3; return [{n: '2', x: r.x, h: r.h * .62}, {n: '1', x: r.x + bw + 12, h: r.h * .88}, {n: '3', x: r.x + 2 * (bw + 12), h: r.h * .46}].map(b => ({...b, w: bw, y: r.y + r.h - b.h})); },
  part(el, r, i) { const b = this.blocks(r)[i === 'first' ? 1 : +i]; return b && {x: b.x, y: b.y, w: b.w, h: b.h}; },
  draw(el, r, lt) {
    this.blocks(r).forEach((b, i) => { const p = el.in === 'none' ? 1 : P(lt, i * .15, i * .15 + .45); const hl = b.n === '1';
      fillRR(b.x, b.y, b.w, b.h, 10, C.panel, p); if (hl) hachure(b.x, b.y, b.w, b.h, {color: C.yellow, p, alpha: .45, seed: el._seed + i, r: 10});
      roughRect(b.x, b.y, b.w, b.h, {r: 10, p, seed: el._seed + i * 4, w: 5, color: hl ? C.yellow : C.ink});
      const lay = layText(b.n, FH, 800, Math.min(hl ? 110 : 80, b.h * .55), b.w, 1, 40); drawText(lay, b.x, b.y + (b.h - lay.lh) / 2, b.w, {align: 'center', p: P(p, .5, 1), seed: el._seed + 20 + i, color: hl ? C.yellow : C.ink}); });
    if (el.label) { const lay = layText(el.label, FC, 700, 54, r.w, 1, 40); drawText(lay, r.x, r.y + r.h + 10, r.w, {align: 'center', p: P(lt, .5, 1.1), seed: el._seed + 30, color: C.muted, deco: 'color'}); }
  }
});

comp('terminal', {
  in: 'draw', h(el) { return 92 + el.lines.length * 66 + 34; },
  draw(el, r, lt, t) {
    const pd = el.in === 'none' ? 1 : P(lt, 0, .45); fillRR(r.x, r.y, r.w, r.h, 20, '#101318', pd);
    roughRect(r.x, r.y, r.w, r.h, {r: 20, p: pd, seed: el._seed, w: 5}); rough([[r.x + 8, r.y + 74], [r.x + r.w - 8, r.y + 74]], {p: pd, seed: el._seed + 1, w: 3.5});
    [C.red, C.yellow, C.green].forEach((c, i) => roughCircle(r.x + 42 + i * 36, r.y + 38, 11, {p: pd, seed: el._seed + 3 + i, color: c, w: 4}));
    if (el.title) drawText(layText(el.title, FH, 700, 40, r.w - 260, 1, 40), r.x + 180, r.y + 14, r.w - 260, {p: pd, seed: el._seed + 9, color: C.muted});
    const cps = el.cps || 32; let tt = t - (el._typeT ?? el.t0 + .35);
    el.lines.forEach((ln, i) => {
      const isIn = ln.startsWith('$ '); const body = isIn ? ln.slice(2) : ln; const y = r.y + 92 + i * 66 + 44; const f = font(FM, 600, 38);
      if (measure(body, f) > r.w - 120) warn(`terminal line too long: "${body}"`);
      const n = isIn ? Math.floor(clamp(tt * cps, 0, body.length)) : (tt > 0 ? body.length : 0); if (tt < 0) return;
      ctx.save(); ctx.font = f; ctx.textBaseline = 'alphabetic';
      if (isIn) { ctx.fillStyle = ink(C.accent); ctx.fillText('$', r.x + 34, y); }
      const shown = body.slice(0, n); let x = r.x + (isIn ? 70 : 34);
      shown.split(/(\[[^\]]*\]?)/).forEach(seg => { if (!seg) return; ctx.fillStyle = ink(/^\[/.test(seg) ? C.yellow : (isIn ? C.ink : C.mint)); ctx.fillText(seg, x, y); x += ctx.measureText(seg).width; });
      if (isIn && n < body.length && Math.sin(t * 12) > -.2) { ctx.fillStyle = C.ink; ctx.fillRect(x + 4, y - 32, 18, 38); }
      ctx.restore(); tt -= isIn ? body.length / cps + .25 : .2;
    });
  }
});

comp('chips', {
  in: 'none',
  rows(el, maxW) { const size = el.size || 46; const gap = 22; const rows = []; let row = {items: [], w: 0};
    el.items.forEach((it, k) => { const tx = typeof it === 'string' ? it : it.text; const w = layText(tx, FH, 700, size, 800, 1, 36).w + 56; if (row.items.length && row.w + gap + w > maxW) { rows.push(row); row = {items: [], w: 0}; } row.w += (row.items.length ? gap : 0) + w; row.items.push({tx, w, k, color: typeof it === 'object' ? it.color : null}); });
    if (row.items.length) rows.push(row); return rows; },
  h(el, w) { return this.rows(el, w).length * ((el.size || 46) * 1.62 + 22) - 22; },
  slot(el, r, k) { const rows = this.rows(el, r.w); const size = el.size || 46, h = size * 1.62; for (let ri = 0; ri < rows.length; ri++) { let x = el.align === 'left' ? r.x : r.x + (r.w - rows[ri].w) / 2; for (const it of rows[ri].items) { if (it.k === k) return {x, y: r.y + ri * (h + 22), w: it.w, h}; x += it.w + 22; } } return null; },
  part(el, r, k) { return this.slot(el, r, +k); },
  draw(el, r, lt, t) {
    const palette = [C.yellow, C.mint, C.pink, C.sky, C.lilac, C.accent];
    el.items.forEach((it, k) => {
      const s = this.slot(el, r, k); const ta = el._itemsT?.[k] ?? (el.t0 + k * .15); const u = P(t, ta, ta + .45); if (u <= 0) return; const c = col(typeof it === 'object' && it.color, palette[k % palette.length]);
      let dx = 0, dy = 0, sc = 1, rot = 0;
      if (el._emit && u < 1) { const src = el._emit(ta); if (src) { const tx = s.x + s.w / 2, ty = s.y + s.h / 2; const e = eo(u); dx = lerp(src[0] - tx, 0, e); dy = lerp(src[1] - ty, 0, e) - Math.sin(Math.PI * e) * 120; sc = lerp(.3, 1, eback(u)); rot = (1 - e) * .8; } }
      else { sc = lerp(.6, 1, eback(u)); }
      ctx.save(); const cx = s.x + s.w / 2, cy = s.y + s.h / 2; ctx.translate(cx + dx, cy + dy); ctx.rotate(rot); ctx.scale(sc, sc); ctx.translate(-cx, -cy);
      labelPill(s.x, s.y, typeof it === 'string' ? it : it.text, {p: el._emit ? clamp(u * 3) : clamp(u * 1.6), color: c, seed: el._seed + k * 7, size: el.size || 46}); ctx.restore();
    });
  }
});

comp('list', {
  in: 'none', h: el => el.items.length * 112,
  part(el, r, k) { return {x: r.x, y: r.y + (+k) * 112, w: 84, h: 84}; },
  markPath(el, r, k, kind) { const b = this.part(el, r, k); const x = b.x + 8, y = b.y + 8, s = 68; return kind === 'cross' ? [[x + 12, y + 12], [x + s - 10, y + s - 10], [x + s - 10, y + 12], [x + 12, y + s - 10]] : [[x + 10, y + s * .52], [x + s * .4, y + s - 8], [x + s + 14, y - 10]]; },
  draw(el, r, lt, t) {
    el.items.forEach((it0, k) => {
      const it = typeof it0 === 'string' ? {text: it0} : it0; const ta = el._itemsT?.[k] ?? (el.t0 + k * .3); const u = P(t, ta, ta + .3); if (u <= 0) return; const y = r.y + k * 112;
      roughRect(r.x + 8, y + 8, 68, 68, {r: 10, p: u, seed: el._seed + k, w: 4.5});
      const lay = layText(it.text, it.mono ? FM : FH, it.mono ? 600 : 700, it.mono ? 40 : 50, r.w - 120, 1, 36, 'list item'); drawText(lay, r.x + 110, y + (84 - lay.lh) / 2 + 4, r.w - 120, {p: P(t, ta + .1, ta + .1 + writeDur(lay, 30)), seed: el._seed + k * 3, color: it.dim ? C.muted : C.ink, solid: !!it.mono});
      const mk = it.mark; if (mk) { const mt = el._markT?.[k] ?? it._mt ?? (ta + .5); const md = .35; const q = P(t, mt, mt + md); if (q > 0) { const pts = this.markPath(el, r, k, mk); const c = mk === 'cross' ? C.red : C.green; if (mk === 'cross') { rough(pts.slice(0, 2), {p: clamp(q * 2), seed: el._seed + 60 + k, color: c, w: 8}); rough(pts.slice(2), {p: clamp(q * 2 - 1), seed: el._seed + 61 + k, color: c, w: 8}); } else rough(pts, {p: q, seed: el._seed + 60 + k, color: c, w: 8}); } }
      if (it.strike) { const st = el._strikeT?.[k] ?? it._st ?? (ta + .8); const q = P(t, st, st + .35); if (q > 0) rough([[r.x + 100, y + 48], [r.x + 110 + lay.w + 12, y + 38]], {p: q, seed: el._seed + 80 + k, color: C.red, w: 8}); }
    });
  }
});

comp('verdict', {
  in: 'none',
  rows(el) { return [{lab: el.useLabel || 'use it for', text: el.use, mark: 'check', c: C.green}, {lab: el.skipLabel || 'skip it if', text: el.skip, mark: 'cross', c: C.red}]; },
  rowH(el, w, i) { return 70 + layText(this.rows(el)[i].text, FH, 700, 54, w - 140, 3, 42).h + 30; },
  h(el, w) { return this.rowH(el, w, 0) + this.rowH(el, w, 1) + 34; },
  part(el, r, k) { const y = r.y + (+k ? this.rowH(el, r.w, 0) + 34 : 0); return {x: r.x + 12, y: y + 14, w: 92, h: 92}; },
  markPath(el, r, k) { const b = this.part(el, r, k); const x = b.x + 10, y = b.y + 10, s = 72; return +k ? [[x + 8, y + 8], [x + s - 6, y + s - 6], [x + s - 6, y + 8], [x + 8, y + s - 6]] : [[x + 6, y + s * .55], [x + s * .38, y + s - 4], [x + s + 18, y - 16]]; },
  draw(el, r, lt, t) {
    this.rows(el).forEach((row, k) => {
      const y = r.y + (k ? this.rowH(el, r.w, 0) + 34 : 0); const ta = (k ? el._skipT : el._useT) ?? (el.t0 + k * 1.2); const u = P(t, ta, ta + .3); if (u <= 0) return; const h = this.rowH(el, r.w, k);
      fillRR(r.x, y, r.w, h, 20, C.panel, u); roughRect(r.x, y, r.w, h, {r: 20, p: u, seed: el._seed + k * 5, w: 4.5, color: row.c});
      const b = this.part(el, r, k); roughRect(b.x, b.y, b.w, b.h, {r: 12, p: u, seed: el._seed + 20 + k, w: 5});
      drawText(layText(row.lab, FC, 700, 56, r.w - 160, 1, 42), r.x + 128, y + 10, r.w - 160, {p: P(t, ta + .1, ta + .5), seed: el._seed + 30 + k, color: row.c, deco: 'color'});
      const lay = layText(row.text, FH, 700, 54, r.w - 140, 3, 42, 'verdict'); drawText(lay, r.x + 128, y + 76, r.w - 140, {p: P(t, ta + .3, ta + .3 + writeDur(lay, 30)), seed: el._seed + 40 + k, color: C.ink});
      const mt = (k ? el._skipMarkT : el._useMarkT) ?? (ta + .2); const q = P(t, mt, mt + .35); if (q > 0) { const pts = this.markPath(el, r, k); if (k) { rough(pts.slice(0, 2), {p: clamp(q * 2), seed: el._seed + 50, color: row.c, w: 9}); rough(pts.slice(2), {p: clamp(q * 2 - 1), seed: el._seed + 51, color: row.c, w: 9}); } else rough(pts, {p: q, seed: el._seed + 52, color: row.c, w: 9}); }
    });
  }
});

comp('catch', {
  in: 'draw',
  lay(el, w) { return layText(el.text, FH, 700, el.size || 54, w - 90, 5, 42, 'catch'); },
  h(el, w) { return 140 + this.lay(el, w).h + (el.source ? 84 : 40); },
  draw(el, r, lt, t) {
    const pd = el.in === 'none' ? 1 : P(lt, 0, .5); softShadow(r.x + 8, r.y + 12, r.w - 16, r.h - 10, 24, pd);
    fillRR(r.x, r.y, r.w, r.h, 24, '#24161A', pd); roughRect(r.x, r.y, r.w, r.h, {r: 24, p: pd, seed: el._seed, w: 6, color: C.red}); roughRect(r.x + 12, r.y + 12, r.w - 24, r.h - 24, {r: 18, p: P(lt, .2, .7), seed: el._seed + 1, w: 2.5, color: C.red, alpha: .6});
    const hl = layText(el.label || 'the catch...', FC, 700, 76, r.w - 200, 1, 50); ctx.save(); ctx.translate(r.x + 44, r.y + 26); ctx.rotate(deg(-3)); drawText(hl, 0, 0, r.w - 200, {p: P(lt, .25, .25 + writeDur(hl, 20)), seed: el._seed + 2, color: C.red, deco: 'color'}); ctx.restore();
    const wp = P(lt, .4, .75); if (wp > 0) { const sh = Math.sin(t * 40) * 4 * (1 - P(lt, .75, 1.3)); ctx.save(); ctx.translate(r.x + r.w - 110 + sh, r.y + 70); const s = lerp(1.7, 1, eback(wp)); ctx.scale(s, s); drawIcon('warn', -55, -55, 110, {color: C.yellow, w: 6, seed: el._seed + 3, fill: rgba(C.yellow, .14)}); ctx.restore(); }
    const lay = this.lay(el, r.w); drawText(lay, r.x + 46, r.y + 140, r.w - 90, {p: P(lt, .55, .55 + writeDur(lay, 28)), seed: el._seed + 4, color: C.ink, acc: C.red, deco: 'underline'});
    if (el.source) drawText(layText(el.source, FC, 700, 46, r.w - 90, 1, 40), r.x + 46, r.y + r.h - 70, r.w - 90, {p: P(lt, 1.2, 1.9), seed: el._seed + 5, color: C.muted, deco: 'color'});
  }
});

comp('stamp', {
  in: 'none', h: el => el.sub ? 430 : 340,
  draw(el, r, lt) {
    const u = clamp(lt / .28); if (u <= 0) return; const c = col(el.color, C.accent); const cx = r.x + r.w / 2, cy = r.y + 170;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(deg(el.rot ?? -8)); const s = lerp(2.3, 1, eo(u)); ctx.scale(s, s); ctx.globalAlpha *= clamp(u * 3);
    roughCircle(0, 0, 150, {seed: el._seed, color: c, w: 10}); roughCircle(0, 0, 124, {seed: el._seed + 1, color: c, w: 4});
    const lay = layText(el.text, FS, 800, 150, 220, 1, 60, 'stamp'); drawText(lay, -110, -lay.lh / 2 + 6, 220, {align: 'center', seed: el._seed + 2, color: c, jitter: .5}); ctx.restore();
    if (u >= 1 && lt < .7) doodle('burst', cx, cy, 190 + 60 * eo(P(lt, .28, .7)), {color: c, seed: el._seed + 3, w: 6});
    if (el.sub) { const lay = layText(el.sub, FC, 700, 60, r.w, 1, 42, 'stamp sub'); drawText(lay, r.x, r.y + 352, r.w, {align: 'center', p: P(lt, .35, .35 + writeDur(lay, 26)), seed: el._seed + 4, color: C.ink, deco: 'color'}); }
  }
});

comp('slam', {
  in: 'none',
  lay(el, w) { return layText(String(el.text).toUpperCase(), FS, 800, el.size || 190, w, el.lines || 2, 80, 'slam'); },
  h(el, w) { return this.lay(el, w).h * .92 + 30; },
  draw(el, r, lt) {
    const lay = this.lay(el, r.w); const c = col(el.color, C.yellow); const u = clamp(lt / .26); if (u <= 0) return;
    ctx.save(); const cx = r.x + r.w / 2, cy = r.y + r.h / 2; ctx.translate(cx, cy); const s = lerp(1.7, 1, eo(u)); ctx.scale(s, s); ctx.rotate(deg(el.rot ?? -3)); ctx.translate(-cx, -cy); ctx.globalAlpha *= clamp(u * 2.5);
    drawText({...lay, lh: lay.lh * .92}, r.x, r.y, r.w, {align: el.align || 'center', seed: el._seed, color: c, acc: C.ink, deco: 'color', jitter: .4}); ctx.restore();
    if (u >= 1) rough([[r.x + r.w * .12, r.y + r.h - 6], [r.x + r.w * .88, r.y + r.h - 14]], {p: P(lt, .3, .6), seed: el._seed + 1, color: C.accent, w: 10});
  }
});

comp('icon', {
  in: 'pop', w: el => el.size || 220, h: el => (el.size || 220) + (el.label ? 80 : 0),
  draw(el, r, lt) { const s = el.size || 220; const p = el.in === 'none' ? 1 : P(lt, 0, .7); drawIcon(el.name, r.x + (r.w - s) / 2, r.y, s, {p, color: col(el.color, C.ink), w: el.stroke || 6, seed: el._seed, fill: el.fill ? rgba(col(el.fill), .18) : null});
    if (el.label) { const lay = layText(el.label, FH, 700, 52, r.w + 200, 1, 40); drawText(lay, r.x - 100, r.y + s + 14, r.w + 200, {align: 'center', p: P(lt, .4, .4 + writeDur(lay, 26)), seed: el._seed + 1, color: col(el.labelColor, C.ink)}); } }
});

comp('wave', {
  in: 'none', h: () => 220,
  draw(el, r, lt, t) { const n = el.bars || 26; const bw = r.w / n; const c = col(el.color, C.accent); const a0 = envAt(t); const grow = eo(P(lt, 0, .5));
    for (let i = 0; i < n; i++) { const ph = Math.sin(i * .9 + t * 7) * .5 + .5; const h = (14 + (r.h - 30) * (.18 + .82 * a0) * (.35 + .65 * ph) * Math.sin((i + .5) / n * Math.PI)) * grow; const x = r.x + i * bw + bw / 2;
      rough([[x, r.y + r.h / 2 - h / 2], [x, r.y + r.h / 2 + h / 2]], {seed: el._seed + i, color: c, w: 7, passes: 1, alpha: .6 + .4 * ph}); } }
});

comp('image', {
  in: 'slap', h: (el, w) => el.h || Math.round(w * .66) + 90,
  draw(el, r, lt, t) {
    const im = images[el.src]; softShadow(r.x + 8, r.y + 12, r.w - 16, r.h - 10, 6, .9); ctx.save(); paperPath(r.x, r.y, r.w, r.h, el._seed); ctx.fillStyle = ink('#F2EEE4'); ctx.fill(); ctx.restore();
    const ix = r.x + 24, iy = r.y + 24, iw = r.w - 48, ih = r.h - 110; ctx.save(); ctx.beginPath(); ctx.rect(ix, iy, iw, ih); ctx.clip();
    if (im && im.complete && im.naturalWidth) { const s = Math.max(iw / im.naturalWidth, ih / im.naturalHeight) * (1.03 + .04 * P(t, el.t0, el.t0 + 6)); ctx.drawImage(im, ix + (iw - im.naturalWidth * s) / 2, iy + (ih - im.naturalHeight * s) / 2, im.naturalWidth * s, im.naturalHeight * s); }
    else { ctx.fillStyle = '#2A2D33'; ctx.fillRect(ix, iy, iw, ih); warn(`image "${el.src}" is missing; a placeholder is drawn`); }
    ctx.restore();
    if (el.caption) drawText(layText(el.caption, FC, 700, 50, r.w - 60, 1, 40), r.x + 30, r.y + r.h - 82, r.w - 60, {align: 'center', color: C.noteInk, seed: el._seed, deco: 'color'});
    ctx.save(); ctx.translate(r.x + r.w / 2, r.y + 2); ctx.rotate(deg(4)); ctx.globalAlpha *= .55; ctx.fillStyle = '#F3EFE6'; ctx.fillRect(-80, -20, 160, 42); ctx.restore();
  }
});

comp('bubble', {
  in: 'pop',
  lay(el) { return layText(el.text, FH, 700, el.size || 48, el.maxW || 460, 3, 40, 'bubble'); },
  w(el) { return this.lay(el).w + 70; }, h(el) { return this.lay(el).h + 60; },
  draw(el, r, lt, t, sc) {
    const lay = this.lay(el); let x = r.x, y = r.y; const w = lay.w + 70, h = lay.h + 60; let tail = el.tail ? [el.tail[0], el.tail[1]] : null;
    if (el.who && actors[el.who]) { const ps = solveAt(actors[el.who], t); if (ps) { const hx = ps.head[0] - sc.pos[0], hy = ps.head[1] - sc.pos[1]; x = hx + (el.side === 'left' ? -w - 40 : 40); y = hy - h - 70; tail = [hx + (el.side === 'left' ? -18 : 18), hy - 34]; x = clamp(x, SAFE.x0, SAFE.x1 - w); } }
    el._drawRect = {x, y, w, h};
    fillRR(x, y, w, h, 34, C.panel, 1); roughRect(x, y, w, h, {r: 34, seed: el._seed, w: 4.5});
    if (tail) { const bx = clamp(tail[0], x + 50, x + w - 50); fillRR(bx - 16, y + h - 20, 32, 24, 4, C.panel); rough([[bx - 22, y + h - 2], tail, [bx + 18, y + h - 2]], {seed: el._seed + 1, w: 4.5}); }
    drawText(lay, x + 35, y + 30, lay.w, {p: P(lt, .05, .05 + writeDur(lay, 30)), seed: el._seed + 2, color: C.ink, acc: C.accent});
  }
});

comp('arrow', {
  overlay: true, in: 'none',
  draw(el, r, lt, t, sc) { const a = el._from(t), b = el._to(t); if (!a || !b) return; const pts = curvePts(a, b, el.bend ?? .22); const p = P(lt, 0, .45); const c = col(el.color, C.accent);
    rough(pts, {p, seed: el._seed, color: c, w: el.w || 6}); if (p >= .98) { const q = pts[pts.length - 1], q0 = pts[pts.length - 4]; const ang = Math.atan2(q[1] - q0[1], q[0] - q0[0]); const hd = 30; rough([[q[0] - hd * Math.cos(ang - .5), q[1] - hd * Math.sin(ang - .5)], q, [q[0] - hd * Math.cos(ang + .5), q[1] - hd * Math.sin(ang + .5)]], {seed: el._seed + 1, color: c, w: el.w || 6}); }
    if (el.label) { const lay = layText(el.label, FC, 700, el.labelSize || 54, 520, 2, 40); const lp = el.labelAt === 'end' ? b : a; drawText(lay, lp[0] - lay.w / 2 + (el.labelDx || 0), lp[1] - lay.h - 16 + (el.labelDy || 0), lay.w, {p: P(lt, .3, .3 + writeDur(lay, 26)), seed: el._seed + 2, color: c, deco: 'color'}); } }
});

comp('annotate', {
  overlay: true, in: 'none',
  draw(el, r, lt) {
    const tg = el._target; if (!tg) return; let R2 = tg.rect; if (el.part !== undefined && COMP[tg.type]?.part) R2 = COMP[tg.type].part(tg, tg.rect, el.part) || R2;
    const p = P(lt, 0, el.dur || .45), pad = el.pad ?? 22, c = col(el.color, C.accent);
    if (el.kind === 'underline') rough([[R2.x - 6, R2.y + R2.h + 12], [R2.x + R2.w + 8, R2.y + R2.h + 4]], {p, seed: el._seed, w: 8, color: c});
    else if (el.kind === 'strike') rough([[R2.x - 10, R2.y + R2.h * .58], [R2.x + R2.w + 10, R2.y + R2.h * .42]], {p, seed: el._seed, w: 8, color: col(el.color, C.red)});
    else if (el.kind === 'box') rough(rrPts(R2.x - pad, R2.y - pad, R2.w + pad * 2, R2.h + pad * 2, 16), {closed: true, p, seed: el._seed, w: 7, color: c});
    else if (el.kind === 'highlight') marker(R2.x - 10, R2.y + R2.h * .15, R2.w + 20, R2.h * .78, col(el.color, C.yellow), p, el._seed, .38);
    else rough(ellPts(R2.x + R2.w / 2, R2.y + R2.h / 2, R2.w / 2 + pad, R2.h / 2 + pad, {seed: el._seed}), {p, seed: el._seed, w: 7, color: c});
    if (el.label) { const lay = layText(el.label, FC, 700, 56, 520, 2, 40); drawText(lay, R2.x + R2.w - lay.w + (el.labelDx || 0), R2.y - pad - lay.h - 6 + (el.labelDy || 0), lay.w, {p: P(lt, .3, .3 + writeDur(lay, 26)), seed: el._seed + 1, color: c, deco: 'color'}); }
  }
});

comp('doodle', {
  in: 'none', w: el => (el.size || 60) * 2, h: el => (el.size || 60) * 2,
  draw(el, r, lt) { const s = el.size || 60; doodle(el.kind || 'sparkle', r.x + r.w / 2, r.y + r.h / 2, s, {p: P(lt, 0, .4), color: col(el.color, C.yellow), seed: el._seed, w: el.stroke || 6}); }
});

comp('quote', {
  in: 'draw',
  lay(el, w) { return layText(el.text, FH, 700, el.size || 56, w - 110, 5, 42, 'quote'); },
  h(el, w) { return 70 + this.lay(el, w).h + (el.by ? 96 : 40); },
  draw(el, r, lt) { const pd = el.in === 'none' ? 1 : P(lt, 0, .45); fillRR(r.x, r.y, r.w, r.h, 24, C.panel, pd); roughRect(r.x, r.y, r.w, r.h, {r: 24, p: pd, seed: el._seed, w: 5});
    ctx.save(); ctx.globalAlpha *= pd; ctx.font = font(FC, 700, 190); ctx.fillStyle = ink(C.accent); ctx.fillText('“', r.x + 22, r.y + 150); ctx.restore();
    const lay = this.lay(el, r.w); drawText(lay, r.x + 70, r.y + 56, r.w - 110, {p: P(lt, .3, .3 + writeDur(lay, 30)), seed: el._seed + 1, color: C.ink});
    if (el.by) drawText(layText('— ' + el.by, FC, 700, 54, r.w - 110, 1, 40), r.x + 70, r.y + r.h - 86, r.w - 110, {p: P(lt, .8, 1.4), seed: el._seed + 2, color: C.muted, deco: 'color'}); }
});

comp('versus', {
  in: 'none', h: () => 430,
  part(el, r, k) { const w2 = (r.w - 80) / 2; return {x: r.x + (+k === 1 || k === 'b' ? w2 + 80 : 0), y: r.y, w: w2, h: r.h}; },
  draw(el, r, lt, t) {
    const w2 = (r.w - 80) / 2; const winT = el._winT ?? (el.t0 + 1.2);
    [el.a, el.b].forEach((sd, i) => { if (!sd) return; const x = r.x + i * (w2 + 80); const ta = el.t0 + i * .25; const u = P(t, ta, ta + .45); if (u <= 0) return; const win = el.winner === (i ? 'b' : 'a'); const wu = P(t, winT, winT + .4);
      const c = win && wu > 0 ? C.green : C.ink; fillRR(x, r.y, w2, r.h, 22, C.panel, u); roughRect(x, r.y, w2, r.h, {r: 22, p: u, seed: el._seed + i * 5, w: win && wu > 0 ? 6 : 5, color: c});
      drawText(layText(sd.label, FC, 700, 56, w2 - 40, 2, 40, 'versus label'), x + 20, r.y + 26, w2 - 40, {align: 'center', p: P(t, ta + .2, ta + .7), seed: el._seed + 10 + i, color: C.muted, deco: 'color'});
      const vl = layText(String(sd.value), FH, 800, 104, w2 - 40, 1, 52, 'versus value'); drawText(vl, x + 20, r.y + 140, w2 - 40, {align: 'center', p: P(t, ta + .35, ta + .9), seed: el._seed + 20 + i, color: win && wu > 0 ? C.green : C.ink});
      if (sd.sub) drawText(layText(sd.sub, FH, 600, 44, w2 - 40, 2, 40, 'versus sub'), x + 20, r.y + 280, w2 - 40, {align: 'center', p: P(t, ta + .6, ta + 1.1), seed: el._seed + 30 + i, color: C.muted});
      if (win && wu > 0) { ctx.save(); ctx.translate(x + w2 / 2, r.y - 8); ctx.rotate(deg(-6)); const s2 = lerp(1.7, 1, eback(wu)); ctx.scale(s2, s2); ctx.globalAlpha *= clamp(wu * 2); drawText(layText(el.winLabel || 'winner!', FC, 700, 62, 400, 1, 40), -200, -50, 400, {align: 'center', seed: el._seed + 40, color: C.green, deco: 'color'}); ctx.restore(); } });
    const vu = P(t, el.t0 + .3, el.t0 + .6); if (vu > 0) { const cx = r.x + r.w / 2, cy = r.y + r.h / 2; ctx.save(); ctx.translate(cx, cy); const s2 = lerp(1.6, 1, eback(vu)); ctx.scale(s2, s2); fillRR(-50, -50, 100, 100, 50, C.board, 1); roughCircle(0, 0, 50, {seed: el._seed + 50, w: 5, color: C.accent}); const lay = layText('vs', FH, 800, 52, 90, 1, 40); drawText(lay, -45, -lay.lh / 2 + 2, 90, {align: 'center', seed: el._seed + 51, color: C.accent}); ctx.restore(); }
  }
});
comp('timeline', {
  in: 'none', h: () => 360,
  part(el, r, k) { const n = el.items.length, x0 = r.x + 70, x1 = r.x + r.w - 70; const x = n === 1 ? (x0 + x1) / 2 : lerp(x0, x1, (+k) / (n - 1)); return {x: x - 30, y: r.y + 150, w: 60, h: 60}; },
  draw(el, r, lt, t) {
    const n = el.items.length, y = r.y + 180, x0 = r.x + 70, x1 = r.x + r.w - 70; const lu = P(lt, 0, .6);
    rough([[r.x + 10, y], [lerp(r.x + 10, r.x + r.w - 10, lu), y]], {seed: el._seed, w: 5}); if (lu >= 1) rough([[r.x + r.w - 40, y - 18], [r.x + r.w - 10, y], [r.x + r.w - 40, y + 18]], {seed: el._seed + 1, w: 5});
    el.items.forEach((it, i) => { const x = n === 1 ? (x0 + x1) / 2 : lerp(x0, x1, i / (n - 1)); const ta = el._itemsT?.[i] ?? (el.t0 + .3 + i * .35); const u = P(t, ta, ta + .45); if (u <= 0) return; const c = it.highlight ? col(it.color, C.accent) : C.ink;
      ctx.save(); const s2 = eback(P(t, ta, ta + .3)); ctx.translate(x, y); ctx.scale(s2, s2); fillRR(-18, -18, 36, 36, 18, it.highlight ? ink(c) : C.board); roughCircle(0, 0, 18, {seed: el._seed + 10 + i, w: 5, color: c}); ctx.restore();
      const dl = layText(String(it.date), FC, 700, 54, (x1 - x0) / Math.max(1, n - 1) + 60, 1, 40, 'timeline date'); drawText(dl, x - dl.w / 2, y - 96, dl.w, {p: P(t, ta + .1, ta + .5), seed: el._seed + 20 + i, color: it.highlight ? c : C.muted, deco: 'color'});
      const ll = layText(it.label, FH, 700, 50, (x1 - x0) / Math.max(1, n - 1) + 60, 2, 40, 'timeline label'); drawText(ll, x - ll.w / 2, y + 38, ll.w, {align: 'center', p: P(t, ta + .2, ta + .7), seed: el._seed + 30 + i, color: it.highlight ? C.ink : C.muted}); });
    if (el.gap && n >= 2) { const ga = el._gapT ?? (el.t0 + .3 + n * .35); const u = P(t, ga, ga + .5); if (u > 0) { const xa = lerp(x0, x1, (n - 2) / (n - 1)), xb = x1; rough([[xa + 8, y + 150], [xa + 8, y + 168], [xb - 8, y + 168], [xb - 8, y + 150]], {p: u, seed: el._seed + 40, w: 5, color: C.accent}); const gl = layText(el.gap, FC, 700, 56, xb - xa + 200, 1, 40); drawText(gl, (xa + xb) / 2 - gl.w / 2, y + 176, gl.w, {p: P(t, ga + .3, ga + .8), seed: el._seed + 41, color: C.accent, deco: 'color'}); } }
  }
});
comp('chat', {
  in: 'none',
  lays(el, w) { return [layText(el.user, FH, 600, 46, w * .72 - 60, 4, 40, 'chat user'), layText(el.reply, FH, 600, 46, w * .82 - 60, 6, 40, 'chat reply')]; },
  h(el, w) { const [a, b] = this.lays(el, w); return a.h + 64 + 34 + b.h + 64; },
  draw(el, r, lt, t) {
    const [a, b] = this.lays(el, r.w); const aw = a.w + 60, ah = a.h + 64; const u = P(lt, 0, .35); if (u <= 0) return;
    const ax = r.x + r.w - aw; fillRR(ax, r.y, aw, ah, 30, C.panel, u); roughRect(ax, r.y, aw, ah, {r: 30, p: u, seed: el._seed, w: 5, color: C.accent});
    drawText(a, ax + 30, r.y + 32, a.w, {p: P(lt, .2, .2 + writeDur(a, 34)), seed: el._seed + 1, color: C.ink});
    const by = r.y + ah + 34, rt = el._replyT ?? (el.t0 + .3 + writeDur(a, 34) + .6); const bu = P(t, rt - .7, rt - .45); if (bu <= 0) return;
    const bw = t < rt ? 170 : b.w + 60, bh = t < rt ? 90 : b.h + 64; fillRR(r.x, by, bw, bh, 30, C.panel, bu); roughRect(r.x, by, bw, bh, {r: 30, p: bu, seed: el._seed + 2, w: 5, color: C.sky});
    if (t < rt) { for (let i = 0; i < 3; i++) { ctx.save(); ctx.globalAlpha *= .35 + .65 * Math.max(0, Math.sin(t * 9 - i * .8)); roughCircle(r.x + 50 + i * 36, by + 45, 9, {seed: el._seed + 3 + i, w: 4, color: C.ink, passes: 1}); ctx.restore(); } }
    else drawText(b, r.x + 30, by + 32, b.w, {p: P(t, rt, rt + writeDur(b, 40)), seed: el._seed + 6, color: C.ink, acc: C.accent});
  }
});
comp('fx', { overlay: true, in: 'none', draw() {} });

/* =============================== actors =============================== */
const RIG = {hip: 132, torso: 100, tw: 76, neck: 8, head: 40, shDrop: 24, ua: 56, fa: 54, hand: 11.5, lw: 5.2, limb: 19, thigh: 70, shin: 66, leg: 22, foot: 32, hipW: 12};
function mkActor(id, cfg = {}) {
  return {id, s: cfg.scale ?? 1.18, look: cfg.look || 'messy', acc: cfg.accessory || null, color: col(cfg.color, C.ink), dashed: cfg.style === 'dashed', seed: hashStr(id) % 997,
    start: cfg.start || null, loco: [], up: [], vis: [], wear: [], x: -400, floor: FLOOR, facing: 1, scene0: null};
}
function ik2(a, b, l1, l2, bend) {
  const dx = b[0] - a[0], dy = b[1] - a[1]; let d = Math.hypot(dx, dy); const maxd = (l1 + l2) * .995; let tx = b[0], ty = b[1];
  if (d > maxd) { tx = a[0] + dx / d * maxd; ty = a[1] + dy / d * maxd; d = maxd; } const mind = Math.abs(l1 - l2) + 2; if (d < mind) d = mind;
  const ang = Math.atan2(ty - a[1], tx - a[0]); const A = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)); const th = ang + A * bend;
  return {j: [a[0] + Math.cos(th) * l1, a[1] + Math.sin(th) * l1], e: [tx, ty]};
}
/* locomotion: x/floor/facing + gait */
function locoAt(a, t) {
  let x = a.x0, fl = a.floor0, facing = a.facing0, ground = null, out = {walking: false, feet: null, bob: 0, crouch: 0, lean: 0, air: 0, squash: 1, armSwing: 0};
  for (const s of a.loco) {
    if (t < s.t0) break;
    if (s.kind === 'teleport') { x = s.x; fl = s.floor; if (s.facing) facing = s.facing; continue; }
    if (t >= s.t1) { x = s.x1 ?? x; fl = s.f1 ?? fl; if (s.x1 !== undefined && s.x1 !== s.x0) facing = Math.sign(s.x1 - s.x0); if (s.kind === 'face') facing = s.facing; continue; }
    const u = (t - s.t0) / (s.t1 - s.t0);
    if (s.kind === 'walk') {
      const d = s.x1 - s.x0, dir = Math.sign(d) || facing, D = Math.abs(d); const e = es(u); x = s.x0 + d * e; fl = lerp(s.f0, s.f1, e); facing = dir;
      if (D > 4) {
        const n = Math.max(1, Math.round(D / (54 * a.s * Math.pow(Math.max(1, s.spd || 1), .55)))), L = D / n; const trav = D * e; const ph = trav / (2 * L); const lift = 20 * a.s;
        const foot = k => { const f = ((ph + k * .5) % 1 + 1) % 1; let rel, up = 0; if (f < .5) rel = L * (.5 - 2 * f); else { const q = (f - .5) / .5; rel = -L / 2 + L * es(q); up = Math.sin(Math.PI * q) * lift; } return [x + dir * rel, fl - up]; };
        const spd = Math.sin(Math.PI * u); out.walking = true; out.feet = {f: foot(0), b: foot(1)}; out.bob = 4 * a.s * Math.cos(4 * Math.PI * ph) * spd; out.lean = .07 * spd + (s.lean || 0); out.armSwing = Math.sin(2 * Math.PI * ph) * spd; out.gaitPh = ph;
      }
    } else if (s.kind === 'hop') {
      const pre = .22, land = .78; const e = P(u, pre, land); x = lerp(s.x0, s.x1, es(e)); const h = s.h ?? 110 * a.s; const base = lerp(s.f0, s.f1, e); ground = base; fl = base - Math.sin(Math.PI * e) * h * (e > 0 && e < 1 ? 1 : 0);
      out.crouch = u < pre ? Math.sin(Math.PI * u / pre) * .7 : u > land ? Math.sin(Math.PI * (u - land) / (1 - land)) * .55 : 0; out.air = e > 0 && e < 1 ? 1 : 0; facing = Math.sign(s.x1 - s.x0) || facing;
      if (out.air) out.feet = {f: [x + facing * 10 * a.s, fl - 14 * a.s], b: [x - facing * 14 * a.s, fl - 4 * a.s]};
    } else if (s.kind === 'jump') {
      const pre = .25, land = .75; const e = P(u, pre, land); ground = s.f0; fl = s.f0 - Math.sin(Math.PI * e) * (s.h ?? 90 * a.s) * (e > 0 && e < 1 ? 1 : 0); x = s.x0;
      out.crouch = u < pre ? Math.sin(Math.PI * u / pre) * .65 : u > land ? Math.sin(Math.PI * (u - land) / (1 - land)) * .5 : 0; out.air = e > 0 && e < 1 ? 1 : 0; out.squash = 1 + (out.air ? .05 : -.06 * out.crouch);
      if (out.air) out.feet = {f: [x + facing * 8 * a.s, fl - 12 * a.s], b: [x - facing * 10 * a.s, fl - 18 * a.s]};
    } else if (s.kind === 'crouch') { out.crouch = Math.sin(Math.PI * u) * (s.depth ?? .8); }
    else if (s.kind === 'face') { facing = s.facing; }
  }
  return {x, floor: fl, facing, ground: ground ?? fl, ...out};
}
/* upper body poses */
const UP = {
  idle: () => ({}),
  point: (s, t, b) => { const tg = s.target(t); const sh = b.sh; const d = dist(sh, tg); const reach = (RIG.ua + RIG.fa) * b.s * .97; const k = Math.min(1, reach / d); return {face: Math.sign(tg[0] - b.hip[0]) || b.f, hf: [sh[0] + (tg[0] - sh[0]) * k, sh[1] + (tg[1] - sh[1]) * k], hb: [b.hip[0] - b.f * 14 * b.s, b.hip[1] - 14 * b.s], look: tg, lean: .05, expr: 'smile', finger: true}; },
  present: (s, t, b) => { const tg = s.target(t); const f = Math.sign(tg[0] - b.hip[0]) || b.f; return {face: f, hf: [b.sh[0] + f * 96 * b.s, b.sh[1] + 20 * b.s], hb: [b.sh[0] + f * 50 * b.s, b.sh[1] + 64 * b.s], look: tg, expr: 'smile', palm: true}; },
  hips: (s, t, b) => ({hf: [b.hip[0] + b.f * 44 * b.s, b.hip[1] - 14 * b.s], hb: [b.hip[0] - b.f * 44 * b.s, b.hip[1] - 14 * b.s], expr: 'smile', elbowOut: true}),
  shrug: (s, t, b) => { const k = eback(P(t, s.t0, s.t0 + .35)); const up = Math.sin(t * 3) * 3; return {hf: [b.sh[0] + b.f * 72 * b.s, b.sh[1] + (18 - 34 * k + up) * b.s], hb: [b.sh[0] - b.f * 72 * b.s, b.sh[1] + (18 - 34 * k + up) * b.s], expr: 'wavy', brows: 'worried', tilt: .14, shoulders: 8 * k, palm: true, sweat: s.sweat}; },
  think: (s, t, b) => ({hf: [b.head[0] + b.f * 10 * b.s, b.head[1] + 34 * b.s], hb: [b.hip[0] + b.f * 30 * b.s, b.hip[1] - 52 * b.s], look: [b.head[0] + b.f * 60, b.head[1] - 120], expr: 'flat', brows: 'focus', tilt: -.12, dots: true}),
  wave: (s, t, b) => { const ph = Math.sin((t - s.t0) * 13); return {hf: [b.sh[0] + b.f * (40 + 22 * ph) * b.s, b.sh[1] - 88 * b.s], hb: null, expr: 'grin', look: s.look ? s.look(t) : null}; },
  cheer: (s, t, b) => { const ph = Math.sin((t - s.t0) * 14) * 6; return {hf: [b.sh[0] + b.f * 52 * b.s, b.sh[1] - 100 * b.s + ph], hb: [b.sh[0] - b.f * 52 * b.s, b.sh[1] - 100 * b.s - ph], expr: 'open', brows: 'up'}; },
  look: (s, t, b) => { const tg = s.target(t); return {face: Math.sign(tg[0] - b.hip[0]) || b.f, look: tg}; },
  write: (s, t, b) => { const pen = s.pen(t); if (!pen) return {}; const f = s.facing || b.f; const L = s.len * b.s; const ang = s.ang ?? deg(-55); const dir = [Math.cos(ang) * f, Math.sin(ang)]; const grip = [pen[0] - dir[0] * L, pen[1] - dir[1] * L];
    return {face: f, hf: grip, hb: [b.hip[0] - f * 12 * b.s, b.hip[1] - 10 * b.s], look: pen, expr: 'flat', brows: 'focus', prop: {kind: s.len > 90 ? 'pencil' : 'marker', from: grip, to: pen, color: s.color}}; },
  mark: (s, t, b) => UP.write(s, t, b),
  carry: (s, t, b) => { const g = s.grip(t, b); return {hf: g.f, hb: g.b, expr: s.strain ? 'o' : 'smile', lean: s.over ? -.05 : .04, look: s.look ? s.look(t) : null}; },
  push: (s, t, b) => ({hf: [b.sh[0] + b.f * 74 * b.s, b.sh[1] + 30 * b.s], hb: [b.sh[0] + b.f * 64 * b.s, b.sh[1] + 52 * b.s], lean: .32, expr: 'o', brows: 'focus'}),
  toss: (s, t, b) => { const r = s.tr; const u = t; let hf;
    if (u < r - .3) hf = [b.sh[0] + b.f * 40 * b.s, b.sh[1] + 50 * b.s]; else if (u < r - .06) { const k = es(P(u, r - .3, r - .06)); hf = lerp2([b.sh[0] + b.f * 40 * b.s, b.sh[1] + 50 * b.s], [b.sh[0] - b.f * 66 * b.s, b.sh[1] + 40 * b.s], k); }
    else { const k = eo(P(u, r - .06, r + .14)); hf = lerp2([b.sh[0] - b.f * 66 * b.s, b.sh[1] + 40 * b.s], [b.sh[0] + b.f * 100 * b.s, b.sh[1] - 70 * b.s], k); }
    return {face: s.facing, hf, hb: [b.sh[0] + b.f * 30 * b.s, b.sh[1] + 70 * b.s], lean: u < r ? -.04 : .1, expr: u < r ? 'flat' : 'grin', look: s.look(t)}; },
  megaphone: (s, t, b) => { const tg = s.target(t); const f = Math.sign(tg[0] - b.hip[0]) || b.f; const mouth = [b.head[0] + f * 22 * b.s, b.head[1] + 8 * b.s]; return {face: f, hf: [mouth[0] + f * 26 * b.s, mouth[1] + 12 * b.s], hb: [mouth[0] + f * 70 * b.s, mouth[1] + 4 * b.s], expr: 'open', prop: {kind: 'megaphone', at: [mouth[0] + f * 20 * b.s, mouth[1]], f}, look: tg, lean: .06}; },
  mic: (s, t, b) => { const f = s.facing || b.f; const m = [b.head[0] + f * 34 * b.s, b.head[1] + 30 * b.s]; return {face: f, hf: [m[0], m[1] + 26 * b.s], hb: [b.hip[0] - f * 16 * b.s, b.hip[1] - 10 * b.s], expr: 'open', prop: {kind: 'mic', at: m, f}}; },
  pin: (s, t, b) => { const g = s.grip(t, b); return {face: s.facing, hf: g.f, hb: [b.hip[0] - b.f * 14 * b.s, b.hip[1] - 12 * b.s], expr: 'smile', look: g.f}; }
};
function relaxed(b, L, t, a) { const br = Math.sin(t * 2.1 + a.seed) * 2.5 * b.s; const sw = L.armSwing * 24 * b.s;
  return {hf: [b.sh[0] + b.f * (14 * b.s + sw), b.sh[1] + 100 * b.s + br], hb: [b.sh[0] - b.f * (10 * b.s + sw * .8), b.sh[1] + 100 * b.s + br]}; }
function upperAt(a, t, L, bodyFn) {
  let cur = null, prev = null;
  for (const s of a.up) { if (s.t0 <= t && t < s.t1) cur = s; }
  if (cur) { for (const s of a.up) if (s !== cur && s.t0 < cur.t0 && s.t1 >= cur.t0 - .001 && (!prev || s.t0 > prev.t0)) prev = s; }
  else { let last = null; for (const s of a.up) if (s.t1 <= t && (!last || s.t1 > last.t1)) last = s; if (last && t - last.t1 < .3) prev = last; }
  const ev = (s, tt) => { if (!s) return {}; const facing0 = s.facing ?? null; const b = bodyFn(facing0 ?? L.facing, 0); return UP[s.kind] ? UP[s.kind](s, tt, b) : {}; };
  const A = cur ? ev(cur, t) : {}; let Bp = null, k = 1;
  if (cur) { k = eo(P(t, cur.t0, cur.t0 + (cur.blend ?? .22))); if (k < 1) Bp = prev ? ev(prev, Math.min(t, prev.t1 - .001)) : {}; }
  else if (prev) { k = 1 - eo(P(t, prev.t1, prev.t1 + .28)); return {from: ev(prev, prev.t1 - .001), k, idle: true}; }
  return {pose: A, from: Bp, k};
}
function solveAt(a, t) {
  const key = a.id + '|' + t.toFixed(4); if (MEMO.has(key)) return MEMO.get(key);
  const vis = actorAlpha(a, t); if (vis <= 0) { MEMO.set(key, null); return null; }
  const L = locoAt(a, t); const s = a.s;
  const body = (f, lean) => { const hipY = L.floor - RIG.hip * s * (1 - .3 * L.crouch) + L.bob; const hip = [L.x, hipY]; const ln = (L.lean || 0) + lean;
    const sp = [Math.sin(ln) * f, -Math.cos(ln)]; const neck = [hip[0] + sp[0] * RIG.torso * s, hip[1] + sp[1] * RIG.torso * s]; const sh = [neck[0] - sp[0] * RIG.shDrop * s, neck[1] - sp[1] * RIG.shDrop * s];
    const head = [neck[0] + sp[0] * (RIG.neck + RIG.head) * s, neck[1] + sp[1] * (RIG.neck + RIG.head) * s]; return {hip, neck, sh, head, f, s, sp, lean: ln}; };
  const U = upperAt(a, t, L, body);
  const pick = (k1, d) => { const A = U.pose ? U.pose[k1] : undefined; const Bv = U.from ? U.from[k1] : undefined; return A ?? Bv ?? d; };
  let f = L.facing; if (!(L.walking || L.air)) { const pf = U.idle ? (U.k > .5 ? U.from?.face : null) : (U.k >= .5 ? (U.pose?.face ?? U.from?.face) : (U.from?.face ?? U.pose?.face)); if (pf) f = pf; }
  const leanA = U.pose?.lean ?? 0, leanB = U.from?.lean ?? 0; const lean = U.idle ? lerp(0, leanB, U.k) : lerp(leanB, leanA, U.k);
  const b = body(f, lean); const rl = relaxed(b, L, t, a);
  const blendPt = (ka) => { const A0 = U.idle ? rl[ka] : (U.pose?.[ka] || rl[ka]); const B0 = U.idle ? (U.from?.[ka] || rl[ka]) : (U.from ? (U.from[ka] || rl[ka]) : A0); return U.idle ? lerp2(rl[ka], B0, U.k) : lerp2(B0, A0, U.k); };
  const hf = blendPt('hf'), hb = blendPt('hb');
  const sh = b.sh; const shF = [sh[0] + f * 5 * s, sh[1] - (U.pose?.shoulders || 0)], shB = [sh[0] - f * 5 * s, sh[1] - (U.pose?.shoulders || 0)];
  const elbowBend = (U.pose?.elbowOut) ? -f : f;
  const armF = ik2(shF, hf, RIG.ua * s, RIG.fa * s, f), armB = ik2(shB, hb, RIG.ua * s, RIG.fa * s, elbowBend);
  const hpF = [b.hip[0] + f * RIG.hipW * s, b.hip[1]], hpB = [b.hip[0] - f * RIG.hipW * s, b.hip[1]];
  const ftF = L.feet ? L.feet.f : [L.x + f * 19 * s, L.floor], ftB = L.feet ? L.feet.b : [L.x - f * 15 * s, L.floor];
  const legF = ik2(hpF, ftF, RIG.thigh * s, RIG.shin * s, -f), legB = ik2(hpB, ftB, RIG.thigh * s, RIG.shin * s, -f);
  const pz = U.idle ? (U.k > .5 ? U.from : {}) : (U.k > .5 ? U.pose : (U.from || {}));
  const look = pz?.look || null; const expr = pz?.expr || 'smile'; const brows = pz?.brows || null; const tilt = lerp(U.idle ? 0 : (U.from?.tilt || 0), U.idle ? (U.from?.tilt || 0) * U.k : (U.pose?.tilt || 0), U.idle ? 1 : U.k);
  const res = {hip: b.hip, neck: b.neck, head: b.head, sh, shF, shB, elF: armF.j, elB: armB.j, hF: armF.e, hB: armB.e, knF: legF.j, knB: legB.j, ftF: legF.e, ftB: legB.e, f, s, sp: b.sp, lean: b.lean,
    look, expr, brows, tilt, prop: pz?.prop || null, finger: pz?.finger, palm: pz?.palm, dots: pz?.dots, sweat: pz?.sweat, alpha: vis, floor: L.floor, ground: L.ground, air: L.air, squash: L.squash, crouch: L.crouch};
  MEMO.set(key, res); return res;
}
function actorAlpha(a, t) { let v = a.vis.length && a.vis[0].kind === 'in' ? 0 : 1; for (const s of a.vis) { if (t < s.t0) continue; if (s.kind === 'in') v = P(t, s.t0, s.t0 + (s.d || .35)); else if (s.kind === 'out') v = 1 - P(t, s.t0, s.t0 + (s.d || .35)); } if (ending && t > ending.t2) v *= ending.fadeActor(t, a); return v; }
function tubePath(pts) { ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); }
function tube(pts, wid, a, seed) {
  const lw = RIG.lw * a.s; const j = (p, i, k) => [p[0] + (R(a.seed + seed, BOIL, i * 4 + k, 1) - .5) * 2.2, p[1] + (R(a.seed + seed, BOIL, i * 4 + k, 2) - .5) * 2.2];
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; const base = ctx.globalAlpha;
  if (a.dashed) ctx.setLineDash([11, 9]);
  for (let pass = 0; pass < 2; pass++) { ctx.globalAlpha = base * (pass ? .5 : 1); ctx.strokeStyle = ink(a.color); ctx.lineWidth = wid + lw * (pass ? 1.3 : 2); tubePath(pts.map((p, i) => j(p, i, pass))); ctx.stroke(); }
  ctx.setLineDash([]); ctx.globalAlpha = base; ctx.strokeStyle = BOARD; ctx.lineWidth = wid; tubePath(pts); ctx.stroke(); ctx.restore();
}
function drawProp(ps, a) {
  const pr = ps.prop; if (!pr) return; const s = ps.s;
  if (pr.kind === 'marker' || pr.kind === 'pencil') {
    const A = ps.hF, Bp = pr.to; const d = Math.max(1, dist(A, Bp)); const ux = (Bp[0] - A[0]) / d, uy = (Bp[1] - A[1]) / d; const nx = -uy, ny = ux; const wdt = (pr.kind === 'pencil' ? 15 : 10) * s;
    const tipL = pr.kind === 'pencil' ? 34 * s : 14 * s; const body0 = [A[0] - ux * 16 * s, A[1] - uy * 16 * s], body1 = [Bp[0] - ux * tipL, Bp[1] - uy * tipL];
    const poly = [[body0[0] + nx * wdt, body0[1] + ny * wdt], [body1[0] + nx * wdt, body1[1] + ny * wdt], Bp, [body1[0] - nx * wdt, body1[1] - ny * wdt], [body0[0] - nx * wdt, body0[1] - ny * wdt]];
    ctx.save(); ctx.beginPath(); poly.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.fillStyle = pr.kind === 'pencil' ? ink(C.yellow) : ink(col(pr.color, C.accent)); ctx.globalAlpha *= pr.kind === 'pencil' ? .9 : 1; ctx.fill(); ctx.restore();
    rough(poly, {closed: true, seed: a.seed + 71, w: 4 * s, color: a.color, amp: .8});
    if (pr.kind === 'pencil') rough([[body1[0] + nx * wdt * .5, body1[1] + ny * wdt * .5], Bp, [body1[0] - nx * wdt * .5, body1[1] - ny * wdt * .5]], {seed: a.seed + 72, w: 3.5 * s, color: a.color});
  } else if (pr.kind === 'megaphone') { ctx.save(); ctx.translate(pr.at[0], pr.at[1]); ctx.scale(pr.f, 1); drawIcon('megaphone', -14 * s, -55 * s, 110 * s, {color: a.color, w: 4.5 * s, seed: a.seed + 73, fill: rgba(C.accent, .5)}); ctx.restore(); }
  else if (pr.kind === 'mic') { ctx.save(); ctx.translate(pr.at[0], pr.at[1]); ctx.rotate(pr.f * .5); drawIcon('mic', -26 * s, -30 * s, 60 * s, {color: a.color, w: 4 * s, seed: a.seed + 74}); ctx.restore(); }
}
function drawFace(ps, a) {
  const s = ps.s, f = ps.f, hx = ps.head[0], hy = ps.head[1]; const look = ps.look ? [clamp((ps.look[0] - hx) / 260, -1, 1), clamp((ps.look[1] - hy) / 260, -1, 1)] : [f * .4, 0];
  const ex = hx + f * 11 * s, ey = hy - 4 * s; const blink = ((NOW + a.seed * .37) % 3.6) < .12; const eyes = [[ex - 11 * s, ey], [ex + 11 * s, ey]];
  const worn = wornAt(a, NOW); const r = RIG.head * s;
  ctx.save(); ctx.fillStyle = ink(a.color);
  if (worn === 'blindfold') { ctx.save(); ctx.beginPath(); ctx.rect(hx - r * 1.04, ey - 9 * s, r * 2.08, 18 * s); ctx.fillStyle = ink(C.accent); ctx.fill(); ctx.restore(); rough([[hx - r * 1.02, ey - 9 * s], [hx + r * 1.02, ey - 9 * s]], {seed: a.seed + 60, w: 3.4 * s, color: a.color, passes: 1}); rough([[hx - r * 1.02, ey + 9 * s], [hx + r * 1.02, ey + 9 * s]], {seed: a.seed + 61, w: 3.4 * s, color: a.color, passes: 1});
    const kx = hx - f * r * 1.02; rough([[kx, ey], [kx - f * 22 * s, ey + 14 * s + Math.sin(NOW * 6) * 3]], {seed: a.seed + 62, w: 3.4 * s, color: a.color, passes: 1}); rough([[kx, ey], [kx - f * 18 * s, ey + 26 * s + Math.sin(NOW * 5) * 3]], {seed: a.seed + 63, w: 3.4 * s, color: a.color, passes: 1}); }
  if (worn !== 'blindfold') eyes.forEach(([x, y]) => { const px = x + look[0] * 3 * s, py = y + look[1] * 2.5 * s; if (blink) rough([[px - 4 * s, py], [px + 4 * s, py]], {seed: a.seed + 5, w: 3 * s, passes: 1, color: a.color}); else { ctx.beginPath(); ctx.arc(px, py, 4.4 * s, 0, Math.PI * 2); ctx.fill(); } });
  if (ps.brows) { const tilt = ps.brows === 'up' ? -.2 : ps.brows === 'worried' ? .35 : ps.brows === 'focus' ? -.3 : 0; const by = ey - (ps.brows === 'up' ? 13 : 10) * s;
    eyes.forEach(([x], i) => { const sgn = i ? 1 : -1; rough([[x - 6 * s, by + sgn * tilt * 6 * s * f], [x + 6 * s, by - sgn * tilt * 6 * s * f]], {seed: a.seed + 6 + i, w: 3 * s, passes: 1, color: a.color}); }); }
  const mx = hx + f * 13 * s, my = hy + 16 * s; const m = ps.expr;
  if (m === 'open') { ctx.beginPath(); ctx.ellipse(mx, my + 2 * s, 7 * s, 8 * s, 0, 0, Math.PI * 2); ctx.fill(); }
  else if (m === 'o') { rough(ellPts(mx, my + 2 * s, 5 * s, 6 * s, {seed: a.seed + 7}), {seed: a.seed + 7, w: 3 * s, passes: 1, color: a.color}); }
  else if (m === 'grin') { rough(arcPts(mx, my - 6 * s, 12 * s, .25, Math.PI - .25, 10), {seed: a.seed + 8, w: 3.6 * s, passes: 1, color: a.color}); rough([[mx - 10 * s, my - 2 * s], [mx + 10 * s, my - 2 * s]], {seed: a.seed + 9, w: 3 * s, passes: 1, color: a.color}); }
  else if (m === 'flat') rough([[mx - 7 * s, my + 2 * s], [mx + 7 * s, my + 2 * s]], {seed: a.seed + 10, w: 3.4 * s, passes: 1, color: a.color});
  else if (m === 'wavy') rough([[mx - 9 * s, my + 3 * s], [mx - 3 * s, my - 1 * s], [mx + 3 * s, my + 4 * s], [mx + 9 * s, my]], {seed: a.seed + 11, w: 3.2 * s, passes: 1, color: a.color});
  else rough(arcPts(mx, my - 5 * s, 10 * s, .45, Math.PI - .45, 10), {seed: a.seed + 12, w: 3.6 * s, passes: 1, color: a.color});
  ctx.restore();
  if (ps.dots) for (let i = 0; i < 3; i++) { const q = P((NOW * 2.2 + i * .3) % 1.6, 0, .3); ctx.save(); ctx.globalAlpha *= q; roughCircle(hx + f * (40 + i * 22) * s, hy - (60 + i * 26) * s, (5 + i * 3) * s, {seed: a.seed + 30 + i, w: 3 * s, passes: 1, color: a.color}); ctx.restore(); }
  if (ps.sweat) doodle('sweat', hx - f * 44 * s, hy - 26 * s + (NOW * 30 % 12), 16 * s, {color: C.sky, seed: a.seed + 40});
}
function wornAt(a, t) { let w = a.acc; for (const e of a.wear) { if (e.t <= t) w = e.item; } return w; }
function drawHair(ps, a) {
  const s = ps.s, f = ps.f, hx = ps.head[0], hy = ps.head[1], r = RIG.head * s;
  if (a.look === 'messy') { [[-.9, -1.15, -.3, -1.32], [-.4, -1.32, .2, -1.42], [.1, -1.3, .7, -1.2], [-1.1, -.7, -1.28, -1.05]].forEach((q, i) => rough([[hx + q[0] * r * f, hy + q[1] * r * .82], [hx + q[2] * r * f, hy + q[3] * r * .82]], {seed: a.seed + 50 + i, w: 4 * s, color: a.color, passes: 1})); }
  else if (a.look === 'cap') { rough(arcPts(hx, hy - 2 * s, r * 1.02, Math.PI * 1.05, Math.PI * 1.95, 12), {seed: a.seed + 52, w: 4.6 * s, color: a.color}); rough([[hx - f * r * .2, hy - r * .52], [hx + f * r * 1.6, hy - r * .42]], {seed: a.seed + 53, w: 5 * s, color: a.color}); }
  else if (a.look === 'bun') { fillRR(hx - f * r * .85 - 13 * s, hy - r * 1.05 - 13 * s, 26 * s, 26 * s, 13 * s, BOARD); roughCircle(hx - f * r * .85, hy - r * 1.05, 13 * s, {seed: a.seed + 54, w: 4 * s, color: a.color}); }
  const worn = wornAt(a, NOW);
  if (worn === 'headphones') { rough(arcPts(hx, hy, r * 1.18, Math.PI * 1.08, Math.PI * 1.92, 14), {seed: a.seed + 55, w: 5 * s, color: a.color}); const ex = hx - f * r * .15; fillRR(ex - 12 * s, hy - 12 * s, 24 * s, 34 * s, 9 * s, ink(C.accent)); rough(rrPts(ex - 12 * s, hy - 12 * s, 24 * s, 34 * s, 9 * s), {closed: true, seed: a.seed + 56, w: 4 * s, color: a.color}); }
  if (worn === 'glasses') { [-9, 9].forEach((o, i) => roughCircle(hx + f * 9 * s + o * s, hy - 3 * s, 8.5 * s, {seed: a.seed + 57 + i, w: 3 * s, passes: 1, color: a.color})); }
}
function drawActor(a, t) {
  const ps = solveAt(a, t); if (!ps) return; const s = ps.s;
  ctx.save(); ctx.globalAlpha *= ps.alpha;
  if (ps.squash !== 1) { ctx.translate(ps.hip[0], ps.floor); ctx.scale(2 - ps.squash, ps.squash); ctx.translate(-ps.hip[0], -ps.floor); }
  const shadowA = ps.air ? .2 : .38; ctx.save(); ctx.globalAlpha *= shadowA; rough([[ps.hip[0] - 46 * s, FLOOR_OF(ps) + 4], [ps.hip[0] + 46 * s, FLOOR_OF(ps) + 2]], {seed: a.seed + 1, w: 4, color: C.ink, passes: 1}); rough([[ps.hip[0] - 26 * s, FLOOR_OF(ps) + 12], [ps.hip[0] + 30 * s, FLOOR_OF(ps) + 11]], {seed: a.seed + 2, w: 3, color: C.ink, passes: 1}); ctx.restore();
  const handF = () => { fillRR(ps.hF[0] - RIG.hand * s, ps.hF[1] - RIG.hand * s, RIG.hand * 2 * s, RIG.hand * 2 * s, RIG.hand * s, BOARD); roughCircle(ps.hF[0], ps.hF[1], RIG.hand * s, {seed: a.seed + 20, w: RIG.lw * s * .9, color: a.color, passes: 1}); };
  const handB = () => { fillRR(ps.hB[0] - RIG.hand * s, ps.hB[1] - RIG.hand * s, RIG.hand * 2 * s, RIG.hand * 2 * s, RIG.hand * s, BOARD); roughCircle(ps.hB[0], ps.hB[1], RIG.hand * s, {seed: a.seed + 21, w: RIG.lw * s * .9, color: a.color, passes: 1}); };
  tube([ps.shB, ps.elB, ps.hB], RIG.limb * s, a, 3); handB();
  const foot = (an, k, sd) => { const toe = [an[0] + ps.f * RIG.foot * s, an[1] + 2 * s]; tube([[an[0] - ps.f * 4 * s, an[1] - 3 * s], toe], 15 * s, a, sd); };
  tube([[ps.hip[0] - ps.f * RIG.hipW * s, ps.hip[1]], ps.knB, ps.ftB], RIG.leg * s, a, 4); foot(ps.ftB, 0, 8);
  tube([[ps.hip[0] + ps.f * RIG.hipW * s, ps.hip[1]], ps.knF, ps.ftF], RIG.leg * s, a, 5); foot(ps.ftF, 1, 9);
  const neckTop = [ps.neck[0] + ps.sp[0] * 4 * s, ps.neck[1] + ps.sp[1] * 4 * s]; tube([[ps.hip[0], ps.hip[1] + 6 * s], [lerp(ps.hip[0], neckTop[0], .55) + ps.f * 3 * s, lerp(ps.hip[1], neckTop[1], .55)], neckTop], RIG.tw * s, a, 6);
  const hr = RIG.head * s; fillRR(ps.head[0] - hr, ps.head[1] - hr, hr * 2, hr * 2, hr, BOARD);
  ctx.save(); if (a.dashed) ctx.setLineDash([11, 9]); rough(ellPts(ps.head[0], ps.head[1], hr, hr * 1.02, {seed: a.seed + 13, turns: 1.04}), {seed: a.seed + 13, w: RIG.lw * s * 1.05, color: a.color, amp: 1}); ctx.restore();
  drawHair(ps, a); drawFace(ps, a);
  if (ps.prop && (ps.prop.kind === 'marker' || ps.prop.kind === 'pencil')) drawProp(ps, a);
  tube([ps.shF, ps.elF, ps.hF], RIG.limb * s, a, 7); handF();
  if (ps.finger) { const d = dist(ps.elF, ps.hF) || 1; const ux = (ps.hF[0] - ps.elF[0]) / d, uy = (ps.hF[1] - ps.elF[1]) / d; tube([[ps.hF[0] + ux * 6 * s, ps.hF[1] + uy * 6 * s], [ps.hF[0] + ux * 20 * s, ps.hF[1] + uy * 20 * s]], 6 * s, a, 10); }
  if (ps.prop && ps.prop.kind !== 'marker' && ps.prop.kind !== 'pencil') drawProp(ps, a);
  ctx.restore();
}
const FLOOR_OF = ps => ps.ground ?? ps.floor;

/* ---------- action expansion (scene cast -> actor tracks) ---------- */
function expandActions() {
  const all = [];
  scenes.forEach(sc => (sc.cast || []).forEach((ac, k) => all.push({...ac, _sc: sc, _k: k})));
  Object.values(actors).forEach(a => { a.x0 = a.start ? a.start.x : -500; a.floor0 = FLOOR; a.facing0 = 1; });
  for (const a of Object.values(actors)) {
    const st = a.start; if (st) { const sc = scenes.find(s => s.id === st.scene) || scenes[0]; a.x0 = sc.pos[0] + st.x; a.floor0 = sc.pos[1] + (st.floor ?? FLOOR); a.facing0 = st.facing ?? 1; }
    else { a.x0 = scenes[0].pos[0] - 500; a.floor0 = scenes[0].pos[1] + FLOOR; }
  }
  const pending = all.map(ac => ({...ac, t: resolve(ac.at, ac._sc.t0, `cast ${ac.who}/${ac.do}`) ?? ac._sc.t0}));
  pending.sort((x, y) => x.t - y.t);
  const state = {}; Object.values(actors).forEach(a => state[a.id] = {x: a.x0, fl: a.floor0, f: a.facing0, busyTo: -1});
  for (const ac of pending) {
    const a = actors[ac.who]; if (!a) { err(`cast: unknown actor "${ac.who}" (declare it in "cast")`); continue; }
    const sc = ac._sc, st = state[a.id]; const fl = sc.pos[1] + (ac.floor ?? FLOOR); const X = v => sc.pos[0] + v; const speed = (ac.speed || 330) * a.s;
    const spd = (ac.speed || 330) / 330;
    const walk = (t0, x1, f1 = fl, lean = 0) => { const d = Math.abs(x1 - st.x); if (d < 2 && Math.abs(f1 - st.fl) < 2) return t0; const t1 = t0 + Math.max(.35, d / speed); a.loco.push({kind: 'walk', t0, t1, x0: st.x, x1, f0: st.fl, f1, lean, spd}); footsteps(a, t0, t1, d, spd); st.x = x1; st.fl = f1; st.f = Math.sign(x1 - a.loco[a.loco.length - 1].x0) || st.f; return t1; };
    const walkDur = (x1) => Math.max(.35, Math.abs(x1 - st.x) / speed);
    const tgtFn = ref => { const p = elPoint(sc, ref); return () => p; };
    const el = ac.target && !Array.isArray(ac.target) ? sc.elements.find(e => e.key === String(ac.target).split('.')[0]) : null;
    if (ac.target && !Array.isArray(ac.target) && !el && !['point', 'look', 'present', 'megaphone'].includes(ac.do)) { err(`cast ${ac.who}/${ac.do}: target "${ac.target}" not in scene ${sc.id}`); continue; }
    const T = ac.t;
    switch (ac.do) {
      case 'appear': { a.loco.push({kind: 'teleport', t0: T, t1: T, x: X(ac.x ?? 700), floor: fl, facing: ac.facing ?? st.f}); st.x = X(ac.x ?? 700); st.fl = fl; a.vis.push({kind: 'in', t0: T, d: ac.dur ?? .5}); fx.push({t: T, kind: 'sparkle', x: st.x + 60 * a.s, y: fl - 390 * a.s, s: 46, color: C.yellow}); sfxEvents.push({t: T, type: 'ding'}); break; }
      case 'vanish': a.vis.push({kind: 'out', t0: T, d: ac.dur ?? .4}); break;
      case 'wear': a.wear.push({t: T, item: ac.item || null}); sfxEvents.push({t: T, type: 'pop', p: .8}); break;
      case 'place': { a.loco.push({kind: 'teleport', t0: T, t1: T, x: X(ac.x), floor: fl, facing: ac.facing ?? st.f}); st.x = X(ac.x); st.fl = fl; if (ac.facing) st.f = ac.facing; break; }
      case 'enter': { const from = ac.from === 'right' ? X(1080 + 160) : X(-160); a.loco.push({kind: 'teleport', t0: T - .001, t1: T - .001, x: from, floor: fl, facing: ac.from === 'right' ? -1 : 1}); st.x = from; st.fl = fl; walk(T, X(ac.to ?? 300)); break; }
      case 'walk': walk(T, X(ac.to), fl); break;
      case 'exit': walk(T, ac.to === 'left' ? X(-200) : X(1280)); break;
      case 'face': a.loco.push({kind: 'face', t0: T, t1: T + .01, facing: ac.facing}); st.f = ac.facing; break;
      case 'hop': { const x1 = ac.to !== undefined ? X(ac.to) : st.x; const f1 = ac.onto ? (sc.pos[1] + (() => { const [k, part] = String(ac.onto).split('.'); const e = sc.elements.find(z => z.key === k); if (!e) { err(`hop onto "${ac.onto}" not found`); return FLOOR; } const r = part !== undefined && COMP[e.type]?.part ? COMP[e.type].part(e, e.rect, part) : e.rect; return r.y; })()) : fl;
        const xa = ac.onto && ac.to === undefined ? (() => { const [k, part] = String(ac.onto).split('.'); const e = sc.elements.find(z => z.key === k); const r = part !== undefined && COMP[e.type]?.part ? COMP[e.type].part(e, e.rect, part) : e.rect; return X(r.x + r.w / 2); })() : x1;
        const d = .8; a.loco.push({kind: 'hop', t0: T - d * .78, t1: T + d * .22, x0: st.x, x1: xa, f0: st.fl, f1, h: ac.height ?? 120 * a.s}); sfxEvents.push({t: T - d * .55, type: 'boing'}); sfxEvents.push({t: T, type: 'step', p: 1.4}); fx.push({t: T, kind: 'puff', x: xa, y: f1, s: 50}); st.x = xa; st.fl = f1; break; }
      case 'jump': case 'cheer': { const d = ac.dur ?? .9; a.loco.push({kind: 'jump', t0: T, t1: T + .75, x0: st.x, f0: st.fl, h: ac.height}); a.up.push({kind: 'cheer', t0: T, t1: T + d}); sfxEvents.push({t: T + .15, type: 'boing'}); fx.push({t: T + .3, kind: 'sparkle', x: st.x + 80 * a.s, y: st.fl - 400 * a.s, s: 44, color: C.yellow}); break; }
      case 'point': case 'look': case 'present': { a.up.push({kind: ac.do, t0: T - .15, t1: T + (ac.dur ?? 1.4), target: tgtFn(ac.target)}); break; }
      case 'hips': case 'think': case 'wave': case 'shrug': { a.up.push({kind: ac.do, t0: T, t1: T + (ac.dur ?? 1.5), sweat: ac.sweat}); if (ac.do === 'shrug') sfxEvents.push({t: T, type: 'pop', p: .7}); break; }
      case 'megaphone': { a.up.push({kind: 'megaphone', t0: T - .2, t1: T + (ac.dur ?? 2), target: tgtFn(ac.target)}); break; }
      case 'mic': { a.up.push({kind: 'mic', t0: T - .2, t1: T + (ac.dur ?? 2), facing: ac.facing}); break; }
      case 'write': case 'mark': case 'strike': {
        if (!el) break; const isMark = ac.do !== 'write'; const C0 = COMP[el.type];
        let penFn, d;
        if (!isMark) { el.t0 = T; d = el._wd = C0.wd ? C0.wd(el) : .8; penFn = tt => { const p = C0.pen ? C0.pen(el, el.rect, tt - el.t0) : null; return p ? [sc.pos[0] + p[0], sc.pos[1] + p[1]] : null; }; }
        else { const part = String(ac.target).split('.')[1] ?? '0'; const kind = ac.do === 'strike' ? 'strike' : (ac.kind || 'check'); d = .38;
          let pts; if (kind === 'strike') { const pr = C0.part ? C0.part(el, el.rect, part) : el.rect; const lw2 = el.type === 'list' ? layText((typeof el.items[+part] === 'string' ? el.items[+part] : el.items[+part].text), el.items[+part]?.mono ? FM : FH, el.items[+part]?.mono ? 600 : 700, el.items[+part]?.mono ? 40 : 50, el.rect.w - 120, 1, 36).w : el.rect.w; pts = [[el.rect.x + 100, pr.y + 48], [el.rect.x + 110 + lw2 + 12, pr.y + 38]];
            if (el.type === 'list') { el.items[+part] = typeof el.items[+part] === 'string' ? {text: el.items[+part]} : el.items[+part]; el.items[+part].strike = true; el.items[+part]._st = T; } }
          else { pts = C0.markPath ? C0.markPath(el, el.rect, part, kind) : [[el.rect.x, el.rect.y], [el.rect.x + 50, el.rect.y + 50]];
            if (el.type === 'list') { el.items[+part] = typeof el.items[+part] === 'string' ? {text: el.items[+part]} : el.items[+part]; el.items[+part].mark = kind; el.items[+part]._mt = T; }
            if (el.type === 'verdict') { if (+part) el._skipMarkT = T; else el._useMarkT = T; } }
          const poly = pts.map(p => [sc.pos[0] + p[0], sc.pos[1] + p[1]]); const lens = []; let Ltot = 0; for (let i = 1; i < poly.length; i++) { const l = dist(poly[i - 1], poly[i]); lens.push(l); Ltot += l; }
          penFn = tt => { let q = clamp((tt - T) / d) * Ltot; for (let i = 0; i < lens.length; i++) { if (q <= lens[i]) return lerp2(poly[i], poly[i + 1], q / lens[i]); q -= lens[i]; } return poly[poly.length - 1]; }; }
        const p0 = penFn(T + .001), p1 = penFn(T + d - .001); const f = ac.facing || (p1[0] >= p0[0] ? 1 : -1);
        const shY = fl - (RIG.hip + RIG.torso - RIG.shDrop) * a.s; const so = ac.standOff !== undefined ? ac.standOff * a.s : Math.max(86 * a.s, (shY - Math.min(p0[1], p1[1])) * .5);
        const reachX = (px) => px - f * so;
        const startX = reachX(p0[0]); const pre = walkDur(startX); const tw0 = T - pre - .1; walk(tw0, startX, fl);
        const endX = reachX(p1[0]); const walking = Math.abs(endX - startX) > 40 && !isMark; if (walking) { a.loco.push({kind: 'walk', t0: T, t1: T + d, x0: startX, x1: endX, f0: fl, f1: fl}); footsteps(a, T, T + d, Math.abs(endX - startX)); st.x = endX; }
        let maxD = 0; for (let q = 0; q <= 8; q++) { const bx = walking ? lerp(startX, endX, es(q / 8)) : startX; maxD = Math.max(maxD, dist([bx + f * 8 * a.s, shY], penFn(T + d * q / 8))); }
        const len = clamp(maxD - (RIG.ua + RIG.fa) * a.s * .6, 30, 420) / a.s;
        a.up.push({kind: isMark ? 'mark' : 'write', t0: tw0 + pre * .5, t1: T + d + .25, pen: tt => penFn(clamp(tt, T, T + d)), len, facing: f, color: ac.color || (isMark ? (ac.kind === 'cross' || ac.do === 'strike' ? C.red : C.green) : C.accent), blend: .3});
        sfxEvents.push({t: T, type: 'scribble', p: d}); st.f = f; break;
      }
      case 'bring': case 'push': case 'move': case 'toss': case 'pin': {
        if (!el) break; const r = el.rect; const ctr = [sc.pos[0] + r.x + r.w / 2, sc.pos[1] + r.y + r.h / 2]; const cs = ac.scale ?? clamp(300 / r.w, .35, 1);
        if (ac.do === 'toss') {
          const land = T, fly = .42, tr = land - fly, hold0 = tr - .65; const f = ac.facing || (ctr[0] >= st.x ? 1 : -1);
          a.up.push({kind: 'toss', t0: hold0, t1: land + .45, tr, facing: f, look: () => ctr, blend: .2});
          el.t0 = land; el._entry = {kind: 'toss', t0: hold0, t1: land, tr, actor: a, cs, ctr, spin: ac.spin ?? (f > 0 ? -1 : 1) * .14}; sfxEvents.push({t: tr - .02, type: 'swish'}); sfxEvents.push({t: land, type: el.type === 'note' || el.type === 'image' ? 'slap' : 'pop'}); fx.push({t: land, kind: 'puff', x: ctr[0], y: sc.pos[1] + r.y + r.h, s: Math.min(110, r.w * .3)});
          st.f = f; break; }
        if (ac.do === 'pin') {
          const f = ac.facing || (ctr[0] >= st.x ? 1 : -1); const standX = ctr[0] - f * 120 * a.s; const pre = walkDur(standX); walk(T - .55 - pre, standX, fl);
          a.up.push({kind: 'pin', t0: T - .6, t1: T + .35, facing: f, grip: (tt, b) => { const k = es(P(tt, T - .5, T)); const hand = lerp2([b.sh[0] + b.f * 60 * b.s, b.sh[1] + 20 * b.s], [ctr[0] - f * 30, ctr[1] + 10], k); return {f: hand}; }});
          el.t0 = T; el._entry = {kind: 'pin', t0: T - .6, t1: T, actor: a, cs, ctr}; sfxEvents.push({t: T, type: 'slap'}); st.f = f; break; }
        const over = (ac.hold || (r.h > 200 ? 'front' : 'over')) === 'over';
        const lowerD = .4; const land = T;
        if (ac.do === 'push') {
          const from = ac.from === 'right' ? 1 : -1; const f = -from; const contact = (RIG.ua + RIG.fa) * a.s * .78 + r.w / 2; const endX = ctr[0] - f * contact; const startX = endX + from * (1080 + r.w); const d = Math.abs(endX - startX) / ((ac.speed || 380) * a.s);
          a.loco.push({kind: 'teleport', t0: land - d - .001, t1: land - d - .001, x: startX, floor: fl, facing: f}); a.loco.push({kind: 'walk', t0: land - d, t1: land, x0: startX, x1: endX, f0: fl, f1: fl, lean: .25}); footsteps(a, land - d, land, Math.abs(endX - startX));
          a.up.push({kind: 'push', t0: land - d, t1: land + .25, blend: .05}); el.t0 = land; el._entry = {kind: 'push', t0: land - d, t1: land, actor: a, ctr, contact, f, endX}; st.x = endX; st.fl = fl; st.f = f; sfxEvents.push({t: land, type: 'thud'}); fx.push({t: land, kind: 'puff', x: ctr[0] + f * r.w / 2, y: sc.pos[1] + r.y + r.h, s: 60}); break; }
        const from = ac.do === 'move' ? null : (ac.from === 'right' ? 1 : -1);
        const side = from ?? (st.x <= ctr[0] ? -1 : 1); const dropX = ctr[0] + (over ? 0 : side * (r.w * cs / 2 + 40 * a.s)); let t0;
        if (ac.do === 'bring') { const startX = dropX + from * (700 + r.w * cs); const d = Math.abs(dropX - startX) / speed; t0 = land - lowerD - d; a.loco.push({kind: 'teleport', t0: t0 - .001, t1: t0 - .001, x: startX, floor: fl, facing: -from}); st.x = startX; st.fl = fl; walk(t0, dropX, fl); }
        else { if (!ac.fromPos) { err(`cast ${ac.who}/move: give "fromPos": [x, y] (scene-local centre where the element starts)`); break; } el._moveFrom = [sc.pos[0] + ac.fromPos[0], sc.pos[1] + ac.fromPos[1]]; el._vis0 = resolve(el.at ?? sc.t0, sc.t0, 'move') ?? sc.t0; const src = el._moveFrom; const pickX = src[0]; const pre = walkDur(pickX); const carryD = Math.abs(dropX - pickX) / speed; t0 = land - lowerD - carryD - .45; walk(t0 - pre, pickX, fl); a.loco.push({kind: 'crouch', t0, t1: t0 + .45, depth: .9}); st.x = pickX; walk(t0 + .45, dropX, fl); }
        const ent = {kind: ac.do, t0: ac.do === 'move' ? t0 + .2 : t0, t1: land, lower0: land - lowerD, actor: a, cs: ac.do === 'move' ? (ac.scale ?? 1) : cs, ctr, over, from: el._moveFrom || null, vis0: ac.do === 'move' ? el._vis0 : undefined};
        a.up.push({kind: 'carry', t0: ent.t0 - .05, t1: land + .2, over, strain: r.w > 400, blend: .18, grip: (tt, b) => carryGrip(el, ent, tt, sc, b)});
        el.t0 = land; el._entry = ent; sfxEvents.push({t: land, type: 'thud'}); fx.push({t: land, kind: 'puff', x: ctr[0], y: sc.pos[1] + r.y + r.h, s: Math.min(120, r.w * .3)});
        if (ac.after !== false) { const away = st.x + (ac.do === 'bring' ? from : -st.f) * (ac.stepBack ?? 130) * a.s; walk(land + .25, away, fl); }
        break;
      }
      case 'say': { const b = {type: 'bubble', key: `_say${ac._k}_${a.id}`, who: a.id, text: ac.text, at: T, out: ac.out ?? `+${ac.dur ?? 2}`, side: ac.side, _auto: true}; sc.elements.push(b); b.t0 = T; b.t1 = Math.min(resolve(b.out, T, 'say') ?? T + 2, sc.t1 - .03); b.rect = {x: 0, y: 0, w: 0, h: 0}; b._seed = hashStr(b.key) % 997; sfxEvents.push({t: T, type: 'pop', p: 1.3}); break; }
      default: err(`cast ${ac.who}: unknown action "${ac.do}"`);
    }
  }
  Object.values(actors).forEach(a => { a.wear.sort((x, y) => x.t - y.t); a.loco.sort((x, y) => x.t0 - y.t0); a.vis.sort((x, y) => x.t0 - y.t0); a.up.sort((x, y) => x.t0 - y.t0); for (let i = 1; i < a.up.length; i++) if (a.up[i - 1].t1 > a.up[i].t0) a.up[i - 1].t1 = a.up[i].t0; });
}
function footsteps(a, t0, t1, D, spd = 1) { const n = Math.max(1, Math.round(D / (54 * a.s * Math.pow(Math.max(1, spd), .55)))); for (let k = 1; k <= n; k++) { const tr = k / n; const u = Math.acos(1 - 2 * tr) / Math.PI; sfxEvents.push({t: lerp(t0, t1, u), type: 'step', p: .9 + R(a.seed, k) * .2}); } }
function carryGrip(el, ent, t, sc, b) { const w = el.rect.w * ent.cs, h = el.rect.h * ent.cs; const c = carryCenter(el, ent, t, sc, b); const off = Math.min(w / 2 - 8, 40 * b.s); return {f: [c[0] + b.f * off, c[1] + h / 2], b: [c[0] - b.f * off, c[1] + h / 2]}; }
function carryCenter(el, ent, t, sc, b) {
  const w = el.rect.w * ent.cs, h = el.rect.h * ent.cs;
  const held = ent.over ? [b.head[0], b.head[1] - RIG.head * b.s + 14 - h / 2] : [b.sh[0] + b.f * (34 * b.s + w / 2), b.sh[1] + 40 * b.s];
  if (ent.kind === 'move' && t < ent.t0 + .35) { const k = es(P(t, ent.t0 - .2, ent.t0 + .35)); return lerp2(ent.from || ent.ctr, held, k); }
  if (t >= ent.lower0) { const k = es(P(t, ent.lower0, ent.t1)); return lerp2(held, ent.ctr, k); }
  return held;
}
function entryTransform(el, sc, t) {
  const en = el._entry; if (!en || t >= en.t1 + 1e-6) return null;
  if (t < en.t0) { if (en.kind === 'move' && en.from && t >= (en.vis0 ?? en.t0)) return {c: en.from, s: 1, rot: 0}; return {hide: true}; }
  const a = en.actor; const ps = solveAt(a, t); if (!ps) return {hide: true}; const b = {head: ps.head, sh: ps.sh, f: ps.f, s: ps.s, hip: ps.hip};
  const r = el.rect;
  if (en.kind === 'bring' || en.kind === 'move') { const c = carryCenter(el, en, t, sc, b); const k = t >= en.lower0 ? es(P(t, en.lower0, en.t1)) : 0; const sc2 = lerp(en.cs, 1, k); return {c, s: sc2, rot: Math.sin(t * 6) * .025 * (1 - k)}; }
  if (en.kind === 'push') { return {c: [en.ctr[0] + (ps.hip[0] - en.endX), en.ctr[1]], s: 1, rot: 0}; }
  if (en.kind === 'toss') { if (t < en.tr) { const c = [ps.hF[0] + ps.f * 10, ps.hF[1] - r.h * en.cs / 2 + 6]; return {c, s: en.cs * eback(P(t, en.t0, en.t0 + .3)), rot: Math.sin(t * 9) * .08}; }
    const st = en.start || (en.start = (() => { const p2 = solveAt(a, en.tr); return [p2.hF[0] + p2.f * 10, p2.hF[1] - r.h * en.cs / 2 + 6]; })()); const u = P(t, en.tr, en.t1); const e = es(u);
    const c = [lerp(st[0], en.ctr[0], e), lerp(st[1], en.ctr[1], e) - Math.sin(Math.PI * e) * Math.max(160, Math.abs(en.ctr[0] - st[0]) * .35)]; return {c, s: lerp(en.cs, 1, eo(u)), rot: (1 - eo(u)) * en.spin * Math.PI}; }
  if (en.kind === 'pin') { const c = [ps.hF[0] + ps.f * 30, ps.hF[1] - 10]; const k = P(t, en.t1 - .15, en.t1); return {c: lerp2(c, en.ctr, k), s: lerp(en.cs, 1, k), rot: (1 - k) * .2}; }
  return null;
}

/* =============================== fx =============================== */
function drawFx(t) {
  for (const e of fx) { const life = e.life || .55; if (t < e.t || t > e.t + life) continue; const u = (t - e.t) / life;
    if (e.kind === 'puff') { for (let i = 0; i < 5; i++) { const a = Math.PI * (1 + i / 4); const r = e.s * (.25 + .75 * eo(u)); const x = e.x + Math.cos(a) * r * 1.4, y = e.y + Math.sin(a) * r * .35 - 6; ctx.save(); ctx.globalAlpha *= (1 - u) * .8; roughCircle(x, y, e.s * .2 * (1 - u * .5), {seed: 900 + i, w: 3.5, color: C.ink, passes: 1}); ctx.restore(); } }
    else if (e.kind === 'sparkle') { ctx.save(); ctx.globalAlpha *= 1 - P(u, .6, 1); doodle('sparkle', e.x, e.y, e.s * eback(P(u, 0, .4)), {color: e.color || C.yellow, seed: 931}); doodle('sparkle', e.x + e.s * 1.3, e.y + e.s * .5, e.s * .5 * eback(P(u, .1, .5)), {color: e.color || C.yellow, seed: 932}); ctx.restore(); }
    else if (e.kind === 'burst') { ctx.save(); ctx.globalAlpha *= 1 - u; doodle('burst', e.x, e.y, e.s * (1 + .5 * eo(u)), {color: e.color || C.yellow, seed: 941}); ctx.restore(); }
  }
}

/* =============================== camera, transitions, ending =============================== */
const CAMTR = ['pan', 'whip', 'follow'];
function trInfo(sc, i) {
  const tr = sc.transition || {type: 'pan'}; const type = tr.type || 'pan'; const prev = scenes[i - 1];
  let d = tr.dur; const D = prev ? dist(prev.focus, sc.focus) : 0;
  if (!d) d = type === 'pan' ? clamp(.62 + D / 5200, .62, 1.0) : type === 'whip' ? .38 : type === 'follow' ? 1.3 : type === 'dive' ? .72 : type === 'scribble' ? .78 : type === 'erase' ? .85 : type === 'cut' ? .3 : .45;
  const k = type === 'cut' ? 0 : (type === 'scribble' || type === 'erase') ? .5 : .5; const ts = sc.t0 - d * k;
  return {type, tr, d, ts, te: ts + d, seed: hashStr(sc.id) % 997};
}
function sceneCam(sc, t) {
  const cm = sc.camera || {}; const z0 = cm.zoom || 1; const u = P(t, sc.t0, sc.t1); let z = z0 * (1 + (cm.drift ?? .025) * es(u)); let x = sc.focus[0] + (cm.offset ? cm.offset[0] : 0), y = sc.focus[1] + (cm.offset ? cm.offset[1] : 0);
  for (const pt of sc._punches) { const k = t - pt; if (k >= 0 && k < .7) z *= 1 + .045 * (k < .12 ? eo(k / .12) : 1 - eo((k - .12) / .58)); }
  if (cm.follow && actors[cm.follow]) { const ps = solveAt(actors[cm.follow], Math.max(0, t - .12)); if (ps) x = clamp(ps.hip[0], sc.focus[0] - (cm.range ?? 260), sc.focus[0] + (cm.range ?? 260)); }
  let sx = 0, sy = 0; for (const s of shakes) { const k = t - s.t; if (k >= 0 && k < s.d) { const a = s.a * (1 - k / s.d); sx += Math.sin(k * 71 + s.t) * a; sy += Math.cos(k * 59 + s.t) * a; } }
  return {x: x + sx, y: y + sy, z, rot: 0};
}
function camTrans(i, t) {
  const sc = scenes[i], prev = scenes[i - 1], info = sc._tr; const A = sceneCam(prev, info.ts), Bc = sceneCam(sc, info.te); const u = P(t, info.ts, info.te);
  if (info.type === 'follow') { const who = actors[info.tr.who]; const k = es(u);
    if (who) { const a0 = solveAt(who, info.ts), a1 = solveAt(who, info.te), an = solveAt(who, t); if (a0 && a1 && an) {
      const offA = A.x - a0.hip[0], offB = Bc.x - a1.hip[0]; return {x: an.hip[0] + lerp(offA, offB, k), y: lerp(A.y, Bc.y, k), z: lerp(A.z, Bc.z, k) * (1 - .05 * Math.sin(Math.PI * k)), rot: 0}; } }
    return {x: lerp(A.x, Bc.x, k), y: lerp(A.y, Bc.y, k), z: lerp(A.z, Bc.z, k), rot: 0}; }
  const e = eio(u); const breathe = info.type === 'whip' ? .07 : .17;
  return {x: lerp(A.x, Bc.x, e), y: lerp(A.y, Bc.y, e), z: Math.exp(lerp(Math.log(A.z), Math.log(Bc.z), e)) * (1 - breathe * Math.sin(Math.PI * e)), rot: info.type === 'whip' ? Math.sin(Math.PI * e) * .035 * (Bc.x >= A.x ? 1 : -1) : 0};
}
function sceneIndexAt(t) { let i = 0; for (let k = 1; k < scenes.length; k++) if (t >= scenes[k]._tr.ts) i = k; return i; }
function sceneAt(t) { let i = 0; for (let k = 1; k < scenes.length; k++) if (t >= scenes[k].t0) i = k; return scenes[i]; }
function mainCam(t) { if (ending && t >= ending.t0) return endingCam(t); const i = sceneIndexAt(t); const sc = scenes[i]; if (i > 0 && t < sc._tr.te && CAMTR.includes(sc._tr.type)) return camTrans(i, t); return sceneCam(sc, t); }
function endingCam(t) {
  const e = ending; const last = scenes[scenes.length - 1]; const A = sceneCam(last, e.t0); const M = e.map; const S0 = sceneCam(scenes[0], 0);
  if (t < e.t1) { const k = eio(P(t, e.t0, e.t1)); return {x: lerp(A.x, M.x, k), y: lerp(A.y, M.y, k), z: Math.exp(lerp(Math.log(A.z), Math.log(M.z), k)), rot: 0}; }
  if (t < e.t2) return {x: M.x, y: M.y, z: M.z * (1 + .02 * P(t, e.t1, e.t2)), rot: 0};
  const k = eio(P(t, e.t2, e.t3)); return {x: lerp(M.x, S0.x, k), y: lerp(M.y, S0.y, k), z: Math.exp(lerp(Math.log(M.z * 1.02), Math.log(S0.z), k)), rot: 0};
}

/* =============================== drawing a shot =============================== */
function withCtx(c2, fn) { const prev = ctx; ctx = c2; try { fn(); } finally { ctx = prev; } }
function drawShot(t, cam) {
  ctx.save(); ctx.setTransform(S, 0, 0, S, 0, 0); ctx.translate(W / 2, H / 2); if (cam.rot) ctx.rotate(cam.rot); ctx.scale(cam.z, cam.z); ctx.translate(-cam.x, -cam.y); CZ = cam.z;
  const vw = (W / cam.z) * 1.3, vh = (H / cam.z) * 1.3, vx = cam.x - vw / 2, vy = cam.y - vh / 2;
  ctx.fillStyle = BOARD; ctx.fillRect(vx, vy, vw, vh);
  drawSmudges(vx, vy, vw, vh);
  for (const c of connectors) { const p = P(t, c.t0, c.t0 + .5); if (p > 0) { ctx.save(); ctx.globalAlpha *= .5 * endFade(t); rough(curvePts(c.a, c.b, .15), {p, seed: c.seed, w: 8, color: C.dim, dash: [26, 22]}); ctx.restore(); } }
  const inView = sc => sc.pos[0] - 300 < vx + vw && sc.pos[0] + W + 300 > vx && sc.pos[1] - 300 < vy + vh && sc.pos[1] + H + 300 > vy;
  for (const a of Object.values(actors)) if (a._behind && a._behind(t)) drawActor(a, t);
  for (const sc of scenes) if (inView(sc)) drawSceneEls(sc, t, false);
  for (const sc of scenes) drawSceneEls(sc, t, true);
  for (const a of Object.values(actors)) if (!(a._behind && a._behind(t))) drawActor(a, t);
  drawFx(t);
  ctx.restore();
}
function drawSmudges(vx, vy, vw, vh) { const step = 700; const i0 = Math.floor(vx / step), i1 = Math.ceil((vx + vw) / step), j0 = Math.floor(vy / step), j1 = Math.ceil((vy + vh) / step);
  ctx.save(); for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const r = R(i, j, 501); if (r > .55) continue; const x = i * step + R(i, j, 502) * step, y = j * step + R(i, j, 503) * step, rr = 140 + R(i, j, 504) * 220;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rr); g.addColorStop(0, rgba(C.ink, .035)); g.addColorStop(1, rgba(C.ink, 0)); ctx.fillStyle = g; ctx.fillRect(x - rr, y - rr, rr * 2, rr * 2); } ctx.restore(); }
function endFade(t, el) { if (!ending || t < ending.t2) return 1; if (el && el.t0 <= .05 && el.in === 'none') return 1; return 1 - P(t, ending.t2, ending.t2 + (ending.t3 - ending.t2) * .7); }
function drawSceneEls(sc, t, carriedPass) {
  for (const el of sc.elements) {
    if (el.t0 == null) continue; const en = el._entry; const carried = en && t >= (en.vis0 ?? en.t0) && t < en.t1;
    if (carriedPass !== !!carried) continue; if (!carried && t < el.t0) continue; if (el.t1 != null && t > el.t1 + .3) continue;
    const fa = endFade(t, el); if (fa <= 0) continue;
    ctx.save(); ctx.globalAlpha *= fa;
    if (carried) { const tf = entryTransform(el, sc, t); if (!tf || tf.hide) { ctx.restore(); continue; } const r = el.rect; const c0 = [sc.pos[0] + r.x + r.w / 2, sc.pos[1] + r.y + r.h / 2];
      ctx.translate(tf.c[0], tf.c[1]); ctx.rotate(tf.rot || 0); ctx.scale(tf.s, tf.s); ctx.translate(-c0[0], -c0[1]); ctx.translate(sc.pos[0], sc.pos[1]); drawEl(el, sc, t, true); }
    else { ctx.translate(sc.pos[0], sc.pos[1]); drawEl(el, sc, t, false); }
    ctx.restore();
  }
}
function drawEl(el, sc, t, carried) {
  const c = COMP[el.type]; if (!c) return; const r = el.rect; const lt = t - el.t0; let kind = el._entry ? 'none' : (el.in || c.in || 'pop');
  if (carried) { c.draw(el, r, Math.max(lt, 3), t, sc); return; }
  ctx.save(); const cx = r.x + r.w / 2, cy = r.y + r.h / 2; let a = 1;
  if (el.t1 != null && t > el.t1) { const uo = P(t, el.t1, el.t1 + .25); a *= 1 - uo; ctx.translate(0, 20 * uo); }
  const rot = deg(el.rot || 0);
  if (kind === 'pop') { const u = P(lt, 0, .38); const s = lerp(.6, 1, eback(u)); a *= clamp(u * 2.2); ctx.translate(cx, cy); ctx.rotate(rot); ctx.scale(s, s); ctx.translate(-cx, -cy); }
  else if (kind === 'slap') { const u = P(lt, 0, .34); const s = lerp(1.28, 1, eback(u, 2)); a *= clamp(u * 3); ctx.translate(cx, cy); ctx.rotate(rot + (1 - eo(u)) * deg(9)); ctx.scale(s, s); ctx.translate(-cx, -cy); }
  else if (kind === 'drop') { const u = P(lt, 0, .5); const y = (1 - elastic(u)) * -260; a *= clamp(u * 4); ctx.translate(cx, cy + y); ctx.rotate(rot); ctx.translate(-cx, -cy); }
  else if (kind === 'slide') { const u = P(lt, 0, .4); ctx.translate((1 - eo(u)) * -140, 0); a *= clamp(u * 2); if (rot) { ctx.translate(cx, cy); ctx.rotate(rot); ctx.translate(-cx, -cy); } }
  else if (kind === 'fade') { a *= P(lt, 0, .35); if (rot) { ctx.translate(cx, cy); ctx.rotate(rot); ctx.translate(-cx, -cy); } }
  else if (rot) { ctx.translate(cx, cy); ctx.rotate(rot); ctx.translate(-cx, -cy); }
  if (el._entry && lt >= 0 && lt < .3 && el._entry.kind !== 'push') { const u = P(lt, 0, .3); const sq = 1 + Math.sin(Math.PI * u) * .05; ctx.translate(cx, r.y + r.h); ctx.scale(sq, 2 - sq); ctx.translate(-cx, -(r.y + r.h)); }
  ctx.globalAlpha *= a; if (a > 0) c.draw(el, r, lt, t, sc); ctx.restore();
}

/* composites for screen-space transitions */
function scribblePath() { const pts = []; const K = 13; for (let k = 0; k <= K; k++) { const y = -140 + k * (H + 280) / K; pts.push(k % 2 ? [W + 120, y + 40] : [-120, y]); } return pts; }
function strokeScreen(pts, p0, p1, w, color, seed) { const n = pts.length - 1; const lens = []; let L = 0; for (let i = 0; i < n; i++) { const l = dist(pts[i], pts[i + 1]); lens.push(l); L += l; }
  const a = L * clamp(p0), b = L * clamp(p1); if (b <= a) return; const pt = q => { for (let i = 0; i < n; i++) { if (q <= lens[i]) return lerp2(pts[i], pts[i + 1], q / lens[i]); q -= lens[i]; } return pts[n]; };
  const seg = []; const steps = 90; for (let i = 0; i <= steps; i++) seg.push(pt(lerp(a, b, i / steps)));
  ctx.save(); ctx.setTransform(S, 0, 0, S, 0, 0); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = typeof color === 'string' ? ink(color) : color.solid; ctx.lineWidth = w; ctx.beginPath();
  seg.forEach((q, i) => { const j = (R(seed, i, Math.floor(BOIL / 2)) - .5) * 14; i ? ctx.lineTo(q[0] + j, q[1] - j) : ctx.moveTo(q[0], q[1]); }); ctx.stroke(); ctx.restore(); return seg[seg.length - 1]; }
function composite(i, t) {
  const sc = scenes[i], prev = scenes[i - 1], info = sc._tr; const u = P(t, info.ts, info.te); const camA = sceneCam(prev, t), camB = sceneCam(sc, t);
  if (info.type === 'cut') { if (t < sc.t0) drawShot(t, camA); else { const k = P(t, sc.t0, sc.t0 + .3); drawShot(t, {...camB, z: camB.z * lerp(1.08, 1, eo(k))}); const fl = 1 - P(t, sc.t0, sc.t0 + .1); if (fl > 0) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = .3 * fl; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height); ctx.restore(); } } return; }
  if (info.type === 'scribble') { const pts = scribblePath(); const col1 = col(info.tr.color, C.accent);
    if (u < .5) { drawShot(t, camA); strokeScreen(pts, 0, eio(u / .5), 300, col1, info.seed); } else { drawShot(t, camB); strokeScreen(pts, eio((u - .5) / .5), 1, 300, col1, info.seed); } return; }
  if (info.type === 'erase') { drawShot(t, camA); withCtx(BX, () => { BX.setTransform(1, 0, 0, 1, 0, 0); BX.globalCompositeOperation = 'source-over'; BX.clearRect(0, 0, BUF.width, BUF.height); drawShot(t, camB); });
    withCtx(MX, () => { MX.setTransform(1, 0, 0, 1, 0, 0); MX.clearRect(0, 0, MSK.width, MSK.height); strokeScreen(scribblePath(), 0, eio(u), 330, {solid: '#ffffff'}, info.seed + 1); });
    BX.save(); BX.setTransform(1, 0, 0, 1, 0, 0); BX.globalCompositeOperation = 'destination-in'; BX.drawImage(MSK, 0, 0); BX.restore(); ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(BUF, 0, 0); ctx.restore();
    const pts = scribblePath(); const n = pts.length - 1; let L = 0; const lens = []; for (let k = 0; k < n; k++) { const l = dist(pts[k], pts[k + 1]); lens.push(l); L += l; } let q = L * eio(u), hp = pts[n]; for (let k = 0; k < n; k++) { if (q <= lens[k]) { hp = lerp2(pts[k], pts[k + 1], q / lens[k]); break; } q -= lens[k]; }
    if (u < .98) { ctx.save(); ctx.setTransform(S, 0, 0, S, 0, 0); ctx.translate(hp[0], hp[1]); ctx.rotate(-.5); fillRR(-120, -60, 240, 120, 18, '#3A3F4A'); fillRR(-120, 10, 240, 50, 12, ink('#E8E2D6')); roughRect(-120, -60, 240, 120, {r: 18, seed: 77, w: 5}); ctx.restore(); }
    return; }
  if (info.type === 'dive') { const tg = info.tr.key ? prev.elements.find(e => e.key === info.tr.key) : null; const c = tg ? [prev.pos[0] + tg.rect.x + tg.rect.w / 2, prev.pos[1] + tg.rect.y + tg.rect.h / 2] : [camA.x, camA.y]; const kz = tg ? Math.max(2.2, W / Math.max(140, tg.rect.w) * 1.1) : 3;
    drawShot(t, {...camB, z: camB.z * lerp(1.35, 1, eo(P(u, .35, 1)))});
    withCtx(BX, () => { BX.setTransform(1, 0, 0, 1, 0, 0); BX.globalCompositeOperation = 'source-over'; BX.clearRect(0, 0, BUF.width, BUF.height); const e = eio(P(u, 0, .75)); drawShot(t, {x: lerp(camA.x, c[0], e), y: lerp(camA.y, c[1], e), z: camA.z * Math.exp(Math.log(kz) * e), rot: 0}); });
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1 - P(u, .45, .8); ctx.drawImage(BUF, 0, 0); ctx.restore(); return; }
  drawShot(t, camB); withCtx(BX, () => { BX.setTransform(1, 0, 0, 1, 0, 0); BX.globalCompositeOperation = 'source-over'; BX.clearRect(0, 0, BUF.width, BUF.height); drawShot(t, camA); }); ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1 - eio(u); ctx.drawImage(BUF, 0, 0); ctx.restore();
}
function smear(c1, c0) { const dx = (c1.x - c0.x) * c1.z * S, dy = (c1.y - c0.y) * c1.z * S; const sp = Math.hypot(dx, dy); if (sp < 10 * S) return; const n = Math.min(4, Math.ceil(sp / (14 * S)));
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); for (let i = 1; i <= n; i++) { ctx.globalAlpha = .13; ctx.drawImage(cv, -dx * i / n * .55, -dy * i / n * .55); } ctx.restore(); }
function overlay(t) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); const k = Math.floor(t * 12) % 4; const pat = GRAIN[k]; if (pat.setTransform) pat.setTransform(new DOMMatrix([S * 1.5, 0, 0, S * 1.5, (k * 97) % 256, (k * 53) % 256])); ctx.globalAlpha = .4; ctx.fillStyle = pat; ctx.fillRect(0, 0, cv.width, cv.height); ctx.globalAlpha = 1;
  const g = ctx.createRadialGradient(cv.width / 2, cv.height * .45, cv.width * .45, cv.width / 2, cv.height * .45, cv.height * .78); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.5)'); ctx.fillStyle = g; ctx.fillRect(0, 0, cv.width, cv.height); ctx.restore(); }
function envAt(t) { if (!env || !env.data.length) return 0; return env.data[clamp(Math.floor(t * env.fps), 0, env.data.length - 1)] || 0; }

/* =============================== captions =============================== */
function buildCaptions() {
  captions = []; let cur = null;
  words.forEach(w => { const tl = cur ? cur.words.map(x => x.text).join(' ').length : 0; if (!cur || cur.words.length >= 3 || tl + w.text.length > 20 || w.line !== cur.line) { cur = {start: w.start, end: w.end, line: w.line, words: []}; captions.push(cur); } cur.words.push(w); cur.end = w.end; if (/[.?!,:;…—]$/.test(w.text)) cur = null; });
  for (let i = 0; i < captions.length - 1; i++) { const c = captions[i], nx = captions[i + 1]; const chars = c.words.concat(nx.words).map(x => x.text).join(' ').length; if (c.line === nx.line && (nx.start - c.start < .5 || nx.end - nx.start < .35) && c.words.length + nx.words.length <= 4 && chars <= 26) { c.words = c.words.concat(nx.words); c.end = nx.end; captions.splice(i + 1, 1); i--; } }
  captions.forEach((c, i) => { const nx = captions[i + 1]; c.end = nx ? Math.min(nx.start, c.end + .9) : c.end + .8; if (nx && nx.start - c.end < .25) c.end = nx.start; });
}
function drawCaptions(t, sc) {
  const mode = sc?.captions || 'low'; if (mode === 'off') return; const ck = captions.find(c => t >= c.start && t < c.end); if (!ck) return;
  const size = 68, f = font(FH, 800, size); ctx.save(); ctx.setTransform(S, 0, 0, S, 0, 0); ctx.font = f; const sp = ctx.measureText(' ').width; const maxW = CAP.x1 - CAP.x0;
  const rows = []; let row = [], rw = 0; for (const w of ck.words) { const ww = ctx.measureText(w.text).width; if (row.length && rw + sp + ww > maxW) { rows.push({row, rw}); row = []; rw = 0; } rw += (row.length ? sp : 0) + ww; row.push({...w, ww}); } if (row.length) rows.push({row, rw});
  const yb = mode === 'top' ? CAP.yTop : CAP.yLow; const lh = size * 1.2; const intro = eo(P(t, ck.start, ck.start + .14)); let cur = -1; ck.words.forEach((w, i) => { if (w.start <= t) cur = i; });
  const cx = (CAP.x0 + CAP.x1) / 2; ctx.translate(cx, yb); const s = lerp(.86, 1, eback(intro)); ctx.scale(s, s); ctx.rotate(deg(-1.2)); ctx.translate(-cx, -yb); ctx.globalAlpha *= clamp(intro * 1.5);
  let k = 0;
  rows.forEach((r, ri) => { let x = cx - r.rw / 2; const y = yb + (ri - (rows.length - 1) / 2) * lh + size * .34;
    for (const w of r.row) { const isCur = k === cur;
      if (isCur) marker(x - 10, y - size * .78, w.ww + 20, size * .98, C.accent, P(t, w.start, w.start + .12), 300 + k, .95);
      ctx.lineJoin = 'round'; ctx.lineWidth = 13; ctx.strokeStyle = 'rgba(8,9,12,.92)'; if (!isCur) ctx.strokeText(w.text, x, y);
      ctx.fillStyle = isCur ? '#16181D' : C.ink; ctx.fillText(w.text, x, y);
      if (w.emph && !isCur) rough([[x, y + 14], [x + w.ww, y + 10]], {seed: 400 + k, color: C.accent, w: 6, passes: 1});
      x += w.ww + sp; k++; } });
  ctx.restore();
}

/* =============================== build =============================== */
function placeScenes() {
  const occ = new Set(); const key = c => c[0] + ',' + c[1]; let cur = [0, 0];
  scenes.forEach((sc, i) => {
    let cell;
    if (sc.cell) cell = sc.cell; else if (i === 0) cell = [0, 0];
    else { const tr = sc.transition || {}; const pref = tr.dir || (tr.type === 'follow' || tr.type === 'whip' || tr.type === 'pan' || !tr.type ? 'right' : 'down');
      const dirs = {right: [1, 0], left: [-1, 0], down: [0, 1], up: [0, -1]}; const order = [pref, 'right', 'down', 'up', 'left'];
      for (const d of order) { const c = [cur[0] + dirs[d][0], cur[1] + dirs[d][1]]; if (!occ.has(key(c))) { cell = c; break; } } if (!cell) cell = [cur[0] + 1, cur[1] + 1]; }
    occ.add(key(cell)); cur = cell; sc.cell = cell; sc.pos = [cell[0] * CELL.w, cell[1] * CELL.h]; sc.focus = [sc.pos[0] + 540, sc.pos[1] + 960];
  });
  const xs = scenes.map(s => s.pos[0]), ys = scenes.map(s => s.pos[1]); bounds = {x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs) + W, y1: Math.max(...ys) + H};
}
function build() {
  warnings = []; errors = []; sfxEvents = []; fx = []; shakes = []; connectors = []; TL.clear(); MEMO.clear();
  dur = (words.length ? Math.max(words[words.length - 1].end, lines.length ? lines[lines.length - 1].end : 0) : 10) + (spec.tail ?? .9); if (spec.duration) dur = spec.duration;
  scenes = spec.scenes.map(s => ({...s, elements: (s.elements || []).map(e => ({...e, items: e.items ? JSON.parse(JSON.stringify(e.items)) : e.items})), cast: (s.cast || []).map(c => ({...c}))}));
  scenes.forEach((sc, i) => { const t0 = i === 0 ? 0 : resolve(sc.at, 0, `scene ${sc.id}`); sc.t0 = t0 == null ? (i ? scenes[i - 1].t0 + 2 : 0) : t0; });
  scenes.forEach((sc, i) => { sc.t1 = i < scenes.length - 1 ? scenes[i + 1].t0 : dur; if (i && sc.t0 <= scenes[i - 1].t0) err(`scene ${sc.id} starts before the previous scene`); });
  placeScenes();
  actors = {}; const castCfg = spec.cast || {}; Object.entries(castCfg).forEach(([id, cfg]) => { actors[id] = mkActor(id, cfg); });
  scenes.forEach(sc => {
    layoutScene(sc);
    sc.elements.forEach((el, k) => {
      const who = `${sc.id}/${el.key || el.type + k}`; el._seed = (hashStr(sc.id + '/' + (el.key || k)) % 9973) + 1; el._sc = sc;
      el.t0 = el.at === undefined ? sc.t0 : resolve(el.at, sc.t0, who); if (el.t0 == null) el.t0 = sc.t0;
      if (el.out !== undefined) el.t1 = resolve(el.out, sc.t0, who);
      const arr = (name, key) => { if (Array.isArray(el[name])) el[key] = el[name].map(a => a == null ? null : resolve(a, sc.t0, who)); };
      arr('statsAt', '_statsT'); arr('itemsAt', '_itemsT'); arr('markAt', '_markT'); arr('strikeAt', '_strikeT');
      ['countAt:_countT', 'typeAt:_typeT', 'useAt:_useT', 'skipAt:_skipT', 'winAt:_winT', 'gapAt:_gapT', 'replyAt:_replyT'].forEach(p => { const [a, b] = p.split(':'); if (el[a] !== undefined) el[b] = resolve(el[a], sc.t0, who); });
      if (!COMP[el.type]) err(`${who}: unknown component "${el.type}"`);
      if (el.type === 'annotate') { el._target = sc.elements.find(x => x.key === el.target); if (!el._target) err(`${who}: annotate target "${el.target}" not found`); }
      if (el.type === 'arrow') { const ref = (v) => { if (Array.isArray(v)) return () => v; const [key, part] = String(v).split('.'); const e = sc.elements.find(x => x.key === key); if (!e) { err(`${who}: arrow end "${v}" not found`); return () => null; }
        return () => { const r = e.rect; const c = center(r); return part === 'top' ? [c[0], r.y - 10] : part === 'bottom' ? [c[0], r.y + r.h + 10] : part === 'left' ? [r.x - 10, c[1]] : part === 'right' ? [r.x + r.w + 10, c[1]] : c; }; }; el._from = ref(el.from); el._to = ref(el.to); }
      if (el.type === 'chips' && el.emitFrom) el._emit = tt => { const a = actors[el.emitFrom]; const ps = a && solveAt(a, tt); if (!ps) return null; const p = ps.prop?.at || ps.hF; return [p[0] - sc.pos[0] + ps.f * 60, p[1] - sc.pos[1]]; };
      if (COMP[el.type]?.wd && !el._wd) { try { el._wd = COMP[el.type].wd(el); } catch (e) { el._wd = .8; } }
    });
  });
  scenes.forEach((sc, i) => { sc._tr = i ? trInfo(sc, i) : {type: 'none', ts: 0, te: 0}; });
  expandActions();
  scenes.forEach(sc => { const tr = sc._tr; if (tr.type !== 'follow') return; const who = actors[tr.tr.who]; if (!who) { err(`scene ${sc.id}: follow needs "who" (a cast member)`); return; }
    const segs = who.loco.filter(q => q.kind === 'walk' && q.t0 <= sc.t0 + 1 && q.t1 >= sc.t0 - 1); if (!segs.length) { warn(`scene ${sc.id}: follow transition but ${tr.tr.who} is not walking around ${sc.t0.toFixed(2)}s; using a pan`); tr.type = 'pan'; return; }
    const w = segs.reduce((m, q) => Math.abs(q.x1 - q.x0) > Math.abs(m.x1 - m.x0) ? q : m); tr.ts = Math.min(w.t0, sc.t0 - .05); tr.te = Math.max(w.t1, sc.t0 + .05); tr.d = tr.te - tr.ts; });
  scenes.forEach(sc => { sc.elements.forEach(el => { const t0 = el.t0; if (t0 != null && t0 > sc.t1 + .05 && !el._entry && el.type !== 'bubble') warn(`${sc.id}/${el.key || el.type} appears at ${t0.toFixed(2)}s, after its scene ends (${sc.t1.toFixed(2)}s)`); }); });
  scenes.forEach((sc, i) => {
    sc._punches = []; (sc.camera?.punch || []).forEach(a => { const tt = resolve(a, sc.t0, `scene ${sc.id} punch`); if (tt != null) sc._punches.push(tt); });
    if (sc.camera?.autoPunch !== false) { let last = -9; words.filter(w => w.emph && w.start >= sc.t0 + .3 && w.start < sc.t1 - .2).forEach(w => { if (w.start - last > 1.2) { sc._punches.push(w.start); last = w.start; } }); }
    sc.elements.forEach(el => { if (el.type === 'stamp' || el.type === 'slam') shakes.push({t: el.t0 + .2, d: .35, a: el.type === 'slam' ? 14 : 10}); });
    if (i) { const tr = sc._tr; if (tr.type === 'cut') shakes.push({t: sc.t0, d: .25, a: 9}); if (['pan', 'whip', 'follow'].includes(tr.type)) connectors.push({a: [scenes[i - 1].pos[0] + 540 + (sc.pos[0] - scenes[i - 1].pos[0]) * .42, scenes[i - 1].pos[1] + 960 + (sc.pos[1] - scenes[i - 1].pos[1]) * .42], b: [sc.pos[0] + 540 - (sc.pos[0] - scenes[i - 1].pos[0]) * .42, sc.pos[1] + 960 - (sc.pos[1] - scenes[i - 1].pos[1]) * .42], t0: tr.ts, seed: 600 + i}); }
  });
  if (spec.ending) { const e0 = resolve(spec.ending.at, scenes[scenes.length - 1].t0, 'ending'); if (e0 != null) { const bw = bounds.x1 - bounds.x0 + 300, bh = bounds.y1 - bounds.y0 + 300; const z = Math.min(W / bw, H / bh);
    ending = {t0: e0, t1: e0 + .9, t2: e0 + .9 + (spec.ending.hold ?? .8), map: {x: (bounds.x0 + bounds.x1) / 2, y: (bounds.y0 + bounds.y1) / 2, z}, fadeActor: (t, a) => 1};
    ending.t3 = ending.t2 + .85; dur = Math.max(dur, ending.t3 + .02);
    sfxEvents.push({t: e0, type: 'whoosh'}); sfxEvents.push({t: ending.t2, type: 'rise'});
    const s0 = scenes[0]; Object.values(actors).forEach(a => { if (a.start) { const st = a.start; const sc = scenes.find(s => s.id === st.scene) || s0; a.loco.push({kind: 'teleport', t0: ending.t2 + .3, t1: ending.t2 + .3, x: sc.pos[0] + st.x, floor: sc.pos[1] + (st.floor ?? FLOOR), facing: st.facing ?? 1}); a.up.push({kind: 'idle', t0: ending.t2 + .29, t1: ending.t2 + .31}); } else a.vis.push({kind: 'out', t0: ending.t2, d: .3}); });
    Object.values(actors).forEach(a => a.loco.sort((x, y) => x.t0 - y.t0)); } } else ending = null;
  chaptersCheck();
  buildCaptions();
  scenes.forEach((sc, i) => { if (i) { const tr = sc._tr; const snd = {pan: 'whoosh', whip: 'whip', follow: null, dive: 'rise', scribble: 'scribble', erase: 'erase', cut: 'hit', fade: null}[tr.type]; if (snd) sfxEvents.push({t: Math.max(0, tr.ts), type: snd, p: tr.type === 'scribble' || tr.type === 'erase' ? tr.d : 1}); }
    sc._punches.forEach(p => sfxEvents.push({t: p, type: 'thump'}));
    sc.elements.forEach(el => { const t0 = el.t0; if (t0 == null || el._entry) return; const ty = el.type;
      if (['title', 'text', 'scrawl'].includes(ty) && el.in !== 'none') sfxEvents.push({t: t0, type: 'scribble', p: el._wd || .6});
      if (['card', 'box', 'catch', 'quote', 'terminal', 'podium'].includes(ty) && el.in !== 'none') sfxEvents.push({t: t0, type: 'scribble', p: .5});
      if (ty === 'note' || ty === 'image') sfxEvents.push({t: t0, type: 'slap'});
      if (ty === 'number') { const c0 = el._countT ?? t0 + .1, cd = el.countDur || 1.2; sfxEvents.push({t: t0, type: 'pop'}); for (let k = 0; k < 12; k++) sfxEvents.push({t: c0 + cd * eo(k / 12) * .92, type: 'tick', p: 1 + k * .03}); sfxEvents.push({t: c0 + cd, type: 'ding'}); }
      if (ty === 'stamp' || ty === 'slam') sfxEvents.push({t: t0 + .2, type: 'stamp'});
      if (ty === 'catch') sfxEvents.push({t: t0 + .45, type: 'boing', p: .6});
      if (ty === 'label' || ty === 'icon') sfxEvents.push({t: t0, type: 'pop'});
      if (['chips', 'list', 'bars'].includes(ty)) (el.items || []).forEach((x, k) => sfxEvents.push({t: el._itemsT?.[k] ?? t0 + k * .2, type: 'pop', p: 1 + k * .07}));
      if (ty === 'verdict') { sfxEvents.push({t: el._useT ?? t0, type: 'scribble', p: .5}); sfxEvents.push({t: el._skipT ?? t0 + 1.2, type: 'scribble', p: .5}); }
      if (ty === 'terminal') sfxEvents.push({t: el._typeT ?? t0 + .35, type: 'type', p: 1.4}); });
  });
  sfxEvents = sfxEvents.filter(e => e.t >= 0 && e.t < dur).sort((a, b) => a.t - b.t);
}
function chaptersCheck() { scenes.forEach(sc => { const n = sc.elements.filter(e => !e._auto && !COMP[e.type]?.overlay).length; if (n > 4) warn(`scene ${sc.id} has ${n} elements; keep it to 3–4 so the idea reads`); }); }

/* =============================== render =============================== */
function render(t) {
  MEMO.clear(); NOW = t; BOIL = Math.floor(t * 8); ctx = MAIN; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.shadowBlur = 0; ctx.globalCompositeOperation = 'source-over';
  const i = sceneIndexAt(t); const sc = scenes[i]; const tr = sc._tr;
  if (ending && t >= ending.t0) { const c = endingCam(t); drawShot(t, c); smear(c, endingCam(t - 1 / 60)); }
  else if (i > 0 && t < tr.te && !CAMTR.includes(tr.type)) composite(i, t);
  else { const cam = mainCam(t); drawShot(t, cam); if (i > 0 && t < tr.te + .05) smear(cam, mainCam(t - 1 / 60)); }
  overlay(t);
  drawCaptions(t, sceneAt(t));
  if (global.__SHOW_SAFE) { ctx.save(); ctx.setTransform(S, 0, 0, S, 0, 0); ctx.fillStyle = 'rgba(255,60,60,.22)'; ctx.fillRect(0, 0, W, 180); ctx.fillRect(0, 1500, W, 420); ctx.fillRect(946, 880, 134, 700); ctx.strokeStyle = 'rgba(80,255,180,.6)'; ctx.setLineDash([12, 10]); ctx.lineWidth = 3; ctx.strokeRect(SAFE.x0, SAFE.y0, SAFE.x1 - SAFE.x0, SAFE.y1 - SAFE.y0); ctx.restore(); }
}

/* =============================== QA =============================== */
function qa() {
  const out = {errors: [...errors], warnings: [...warnings], info: []};
  const skipT = ['annotate', 'arrow', 'doodle', 'fx', 'bubble'];
  const inside = r => r.x >= SAFE.x0 - 1 && r.x + r.w <= SAFE.x1 + 1 && r.y >= SAFE.y0 - 1 && r.y + r.h <= SAFE.y1 + 1;
  scenes.forEach(sc => {
    const els = sc.elements.filter(e => e.rect && !skipT.includes(e.type) && !e._auto);
    els.forEach(e => { if (!inside(e.rect) && !e.allowOutside) out.errors.push(`${sc.id}/${e.key || e.type}: box ${JSON.stringify(rr2(e.rect))} leaves the safe stage x ${SAFE.x0}–${SAFE.x1}, y ${SAFE.y0}–${SAFE.y1}`); });
    for (let a = 0; a < els.length; a++) for (let b = a + 1; b < els.length; b++) { const A = els[a], Bx = els[b]; const la = [A.t0, A.t1 ?? 1e9], lb = [Bx.t0, Bx.t1 ?? 1e9]; if (la[1] <= lb[0] || lb[1] <= la[0]) continue;
      const r1 = A.rect, r2 = Bx.rect; const ix = Math.min(r1.x + r1.w, r2.x + r2.w) - Math.max(r1.x, r2.x), iy = Math.min(r1.y + r1.h, r2.y + r2.h) - Math.max(r1.y, r2.y);
      if (ix > 6 && iy > 6 && !A.allowOverlap && !Bx.allowOverlap) out.errors.push(`${sc.id}: "${A.key || A.type}" overlaps "${Bx.key || Bx.type}" by ${Math.round(ix)}×${Math.round(iy)}px`); }
  });
  const s0 = scenes[0]; const vis0 = s0 ? s0.elements.filter(e => e.t0 != null && e.t0 <= .01 && e.in === 'none' && !e._entry && e.rect && e.rect.w * e.rect.h > 100000) : [];
  if (!vis0.length) out.errors.push('frame 0 shows no large subject: the first scene needs a big element at "0" with "in":"none" (hook rule)');
  const evts = []; scenes.forEach(sc => { evts.push(sc.t0); sc._punches.forEach(p => evts.push(p)); sc.elements.forEach(e => { if (e.t0 != null) evts.push(e.t0); if (e._entry) evts.push(e._entry.t0); ['_statsT', '_itemsT', '_markT', '_strikeT'].forEach(k => (e[k] || []).forEach(x => x != null && evts.push(x))); ['_countT', '_useT', '_skipT', '_typeT', '_useMarkT', '_skipMarkT'].forEach(k => e[k] != null && evts.push(e[k])); }); });
  Object.values(actors).forEach(a => { a.up.forEach(s => evts.push(s.t0)); a.loco.forEach(s => { if (s.kind !== 'teleport') evts.push(s.t0); }); });
  if (ending) evts.push(ending.t0, ending.t1, ending.t2, ending.t3);
  evts.sort((a, b) => a - b); for (let i = 1; i < evts.length; i++) if (evts[i] - evts[i - 1] > 2.6) out.warnings.push(`nothing new happens on screen between ${evts[i - 1].toFixed(1)}s and ${evts[i].toFixed(1)}s`);
  lines.forEach(L => { if (!evts.some(x => x >= L.start - .3 && x <= L.end + .1)) out.warnings.push(`line ${L.id} has no visual change while it is spoken`); });
  scenes.forEach(sc => sc.elements.forEach(e => { if (e.type === 'number' && e._countT != null && e._countT - e.t0 > 1.0) out.warnings.push(`${sc.id}/${e.key}: shows its start value for ${(e._countT - e.t0).toFixed(1)}s before counting; start it closer to countAt`); }));
  Object.values(actors).forEach(a => a.up.forEach(s => { if ((s.kind === 'write' || s.kind === 'mark') && s.len > 240) out.info.push(`${a.id} uses a giant pencil (${Math.round(s.len)}px) to reach a target at ${s.t0.toFixed(1)}s`); }));
  out.scenes = scenes.map(s => ({id: s.id, t0: +s.t0.toFixed(2), t1: +s.t1.toFixed(2), transition: s._tr.type, cell: s.cell})); out.duration = +dur.toFixed(2);
  return out;
}
const rr2 = r => ({x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h)});

/* =============================== init / API =============================== */
async function init(o) {
  cv = o.canvas; MAIN = cv.getContext('2d'); ctx = MAIN; spec = o.spec; B = Object.assign({}, o.brand || {}); C = Object.assign({}, B.colors || {}); assetBase = o.assetBase || '';
  if (spec.brand) { Object.assign(B, spec.brand); Object.assign(C, spec.brand.colors || {}); }
  const F = B.fonts || {}; FH = `"${F.hand || 'Shantell Hand'}", "Comic Sans MS", cursive`; FS = `"${F.slam || 'Bricolage Slam'}", Impact, sans-serif`; FC = `"${F.scrawl || 'Caveat'}", cursive`; FM = `"${F.mono || 'JetBrains Mono'}", ui-monospace, monospace`;
  const wd = o.words || {}; words = wd.words || []; lines = wd.lines || []; env = wd.env || null;
  S = cv.width / W;
  if (document.fonts) { try { await Promise.all([font(FH, 800, 60), font(FH, 700, 60), font(FH, 600, 60), font(FS, 800, 60), font(FC, 700, 60), font(FM, 600, 40)].map(f => document.fonts.load(f))); await document.fonts.ready; } catch (e) {} }
  buildTextures();
  const srcs = new Set(); (spec.scenes || []).forEach(s => (s.elements || []).forEach(e => { if (e.type === 'image' && e.src) srcs.add(e.src); }));
  await Promise.all([...srcs].map(src => new Promise(res => { const im = new Image(); im.onload = () => res(); im.onerror = () => res(); im.src = /^(data:|blob:|https?:|file:)/.test(src) ? src : assetBase + src; images[src] = im; })));
  build();
  return {duration: dur, warnings, errors};
}
function sheet(times, cols = 4, cellW = 270) {
  const cellH = Math.round(cellW * H / W), rows = Math.ceil(times.length / cols); const oc = makeCanvas(cols * cellW + (cols + 1) * 10, rows * (cellH + 46) + 10); const o = oc.getContext('2d'); o.fillStyle = '#1b1f2a'; o.fillRect(0, 0, oc.width, oc.height);
  times.forEach((t, i) => { render(t); const x = 10 + (i % cols) * (cellW + 10), y = 10 + Math.floor(i / cols) * (cellH + 46); o.drawImage(cv, x, y + 36, cellW, cellH); o.fillStyle = '#fff'; o.font = '600 22px "JetBrains Mono", monospace'; o.fillText(`${t.toFixed(2)}s`, x, y + 26); });
  return oc.toDataURL('image/jpeg', .9);
}
global.ShortsEngine = {init, render, qa, sheet, get duration() { return dur; }, events: () => sfxEvents.slice(), timeline: () => scenes.map(s => ({id: s.id, t0: s.t0, t1: s.t1, transition: s._tr.type})), captions: () => captions, W, H, SAFE, FLOOR};
})(typeof window !== 'undefined' ? window : globalThis);
