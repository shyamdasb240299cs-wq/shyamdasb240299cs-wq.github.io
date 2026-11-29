/* ai-shorts-studio engine: deterministic canvas renderer for 1080×1920 Shorts.
   Same code drives the browser preview (player.html) and the MP4 render (bin/render.cjs).
   Public API: ShortsEngine.init({canvas, spec, words, brand, assetBase}) -> Promise
               ShortsEngine.render(t), .duration, .events(), .qa(), .sheet(times, cols, cellW), .timeline() */
(function (global) {
'use strict';
const W = 1080, H = 1920;
const SAFE = {x0: 72, x1: 936, y0: 290, y1: 1250};
const CAP = {x0: 72, x1: 900, yLow: 1336, yTop: 318};
const MIN_TEXT = 40;

/* ---------------- math ---------------- */
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const P = (t, a, b) => b === a ? (t >= b ? 1 : 0) : clamp((t - a) / (b - a));
const lerp = (a, b, u) => a + (b - a) * u;
const eo = u => 1 - Math.pow(1 - u, 3);
const eio = u => u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
const eback = u => { const c1 = 1.25, c3 = c1 + 1; return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2); };
function R(a, b = 0, c = 0, d = 0) {
  let x = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2246822519) ^ Math.imul(d | 0, 3266489917);
  x = Math.imul(x ^ (x >>> 13), 1274126177); x ^= x >>> 16; return (x >>> 0) / 4294967296;
}
const norm = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
function hexRgb(h) { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
const rgba = (h, a) => { const [r, g, b] = hexRgb(h); return `rgba(${r},${g},${b},${a})`; };
const lum = h => { const [r, g, b] = hexRgb(h).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * r + .7152 * g + .0722 * b; };
const mix = (h1, h2, u) => { const a = hexRgb(h1), b = hexRgb(h2); return '#' + a.map((v, i) => Math.round(lerp(v, b[i], u)).toString(16).padStart(2, '0')).join(''); };

/* ---------------- state ---------------- */
let cv, ctx, S = 1, B, C, FD, FB, FM, spec, words = [], lines = [], env = null, dur = 0, assetBase = '';
let scenes = [], chapters = [], captions = [], images = {}, warnings = [], errors = [], sfxEvents = [];
let tint = '#38D9E8';
const COMP = {};

/* ---------------- text ---------------- */
const font = (fam, w, s) => `${w} ${s}px ${fam}`;
function measure(text, f) { ctx.font = f; return ctx.measureText(text).width; }
function fitSize(text, fam, w, size, maxW, min, who) {
  let s = size; while (s > min && measure(text, font(fam, w, s)) > maxW) s -= 2;
  if (measure(text, font(fam, w, s)) > maxW + 1 && who) warn(`${who}: "${text}" is too long to fit at the minimum ${min}px`);
  return s;
}
function parseRich(text) {
  const toks = []; String(text).split(/(\*[^*]+\*)/).forEach(seg => {
    if (!seg) return; const acc = seg.startsWith('*') && seg.endsWith('*'); const s = acc ? seg.slice(1, -1) : seg;
    s.split(/(\s+)/).forEach(w => { if (w && !/^\s+$/.test(w)) toks.push({t: w, acc}); });
  });
  return toks;
}
function wrapRich(toks, f, maxW) {
  ctx.font = f; const sp = ctx.measureText(' ').width; const out = []; let line = [], lw = 0;
  for (const tk of toks) { const w = ctx.measureText(tk.t).width; if (line.length && lw + sp + w > maxW) { out.push({toks: line, w: lw}); line = []; lw = 0; } lw += (line.length ? sp : 0) + w; line.push({...tk, w}); }
  if (line.length) out.push({toks: line, w: lw});
  return {lines: out, sp};
}
function fitRich(text, fam, w, size, maxW, maxLines, min, who) {
  const toks = parseRich(text); let s = size, wr;
  for (; s >= min; s -= 2) { wr = wrapRich(toks, font(fam, w, s), maxW); if (wr.lines.length <= maxLines && wr.lines.every(l => l.w <= maxW + 1)) return {size: s, ...wr}; }
  if (who) warn(`${who}: text does not fit in ${maxLines} line(s) at the minimum ${min}px: "${text}"`);
  return {size: min, ...wrapRich(toks, font(fam, w, min), maxW)};
}
function txt(s, x, y, f, color, align = 'left', alpha = 1) {
  if (alpha <= 0) return; ctx.save(); ctx.globalAlpha *= alpha; ctx.font = f; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'alphabetic'; ctx.fillText(s, x, y); ctx.restore();
}

/* ---------------- shapes ---------------- */
function rrPath(x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function panel(x, y, w, h, o = {}) {
  const {r = 28, fill = C.panel, stroke = C.line, lw = 2, shadow = 0, glow = null} = o;
  ctx.save();
  if (shadow) { ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = shadow * S; ctx.shadowOffsetY = shadow * .35 * S; }
  if (glow) { ctx.shadowColor = glow; ctx.shadowBlur = 40 * S; }
  rrPath(x, y, w, h, r); ctx.fillStyle = fill; ctx.fill(); ctx.restore();
  if (stroke && lw) { ctx.save(); rrPath(x + lw / 2, y + lw / 2, w - lw, h - lw, r); ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); ctx.restore(); }
  ctx.save(); rrPath(x, y, w, h, r); ctx.clip(); const g = ctx.createLinearGradient(0, y, 0, y + 80); g.addColorStop(0, 'rgba(255,255,255,.06)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fillRect(x, y, w, 80); ctx.restore();
}
function pill(x, y, text, o = {}) {
  const {f = font(FM, 600, 40), fill = C.panelHi, stroke = C.line, color = C.text, padX = 26, h = 72, align = 'left', dot = null, alpha = 1} = o;
  ctx.font = f; const tw = ctx.measureText(text).width; const w = tw + padX * 2 + (dot ? 34 : 0);
  const x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  ctx.save(); ctx.globalAlpha *= alpha;
  rrPath(x0, y, w, h, h / 2); ctx.fillStyle = fill; ctx.fill(); if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); }
  if (dot) { ctx.beginPath(); ctx.arc(x0 + padX + 9, y + h / 2, 9, 0, Math.PI * 2); ctx.fillStyle = dot; ctx.fill(); }
  ctx.font = f; ctx.fillStyle = color; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillText(text, x0 + padX + (dot ? 34 : 0), y + h / 2 + 2);
  ctx.restore(); return w;
}
function marker(pts, o = {}) {
  const {p = 1, id = 1, w = 8, color = C.accent, amp = 2.4} = o; if (p <= 0) return;
  const n = pts.length - 1, lens = []; let L = 0;
  for (let i = 0; i < n; i++) { const l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); lens.push(l); L += l; }
  const target = L * clamp(p); ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (let pass = 0; pass < 2; pass++) {
    ctx.globalAlpha *= pass ? .45 : 1; ctx.beginPath(); let acc = 0;
    for (let i = 0; i < n && acc < target; i++) {
      const l = lens[i]; if (l < .01) continue; const f = Math.min(1, (target - acc) / l); acc += l;
      const a2 = amp * Math.min(1, l / 60), j = k => (R(id, i * 7 + k, pass) - .5) * 2 * a2;
      const ax = pts[i][0] + j(1), ay = pts[i][1] + j(2), bx = pts[i + 1][0] + j(3), by = pts[i + 1][1] + j(4);
      if (i === 0 || pass) ctx.moveTo(ax, ay);
      ctx.lineTo(lerp(ax, bx, f), lerp(ay, by, f));
    }
    ctx.stroke();
  }
  ctx.restore();
}
function ellipsePts(cx, cy, rx, ry, turns = 1.08, n = 48, rot = -.25) { const p = []; for (let i = 0; i <= n; i++) { const a = rot + i / n * Math.PI * 2 * turns; p.push([cx + Math.cos(a) * rx * (1 + .03 * Math.sin(i)), cy + Math.sin(a) * ry]); } return p; }

const ICONS = {
  check: (s) => { ctx.beginPath(); ctx.moveTo(-s * .35, 0); ctx.lineTo(-s * .08, s * .28); ctx.lineTo(s * .4, -s * .3); ctx.stroke(); },
  x: (s) => { ctx.beginPath(); ctx.moveTo(-s * .3, -s * .3); ctx.lineTo(s * .3, s * .3); ctx.moveTo(s * .3, -s * .3); ctx.lineTo(-s * .3, s * .3); ctx.stroke(); },
  bolt: (s) => { ctx.beginPath(); ctx.moveTo(s * .08, -s * .45); ctx.lineTo(-s * .25, s * .05); ctx.lineTo(0, s * .05); ctx.lineTo(-s * .08, s * .45); ctx.lineTo(s * .25, -s * .05); ctx.lineTo(0, -s * .05); ctx.closePath(); ctx.fill(); },
  globe: (s) => { ctx.beginPath(); ctx.arc(0, 0, s * .4, 0, Math.PI * 2); ctx.moveTo(-s * .4, 0); ctx.lineTo(s * .4, 0); ctx.stroke(); ctx.beginPath(); ctx.ellipse(0, 0, s * .17, s * .4, 0, 0, Math.PI * 2); ctx.stroke(); },
  clock: (s) => { ctx.beginPath(); ctx.arc(0, 0, s * .4, 0, Math.PI * 2); ctx.moveTo(0, -s * .22); ctx.lineTo(0, 0); ctx.lineTo(s * .17, s * .1); ctx.stroke(); },
  mic: (s) => { rrPath(-s * .13, -s * .42, s * .26, s * .5, s * .13); ctx.stroke(); ctx.beginPath(); ctx.arc(0, -s * .05, s * .27, 0, Math.PI); ctx.moveTo(0, s * .22); ctx.lineTo(0, s * .42); ctx.stroke(); },
  wave: (s) => { ctx.beginPath(); [-.36, -.18, 0, .18, .36].forEach((x, i) => { const h = [.2, .38, .5, .3, .16][i] * s; ctx.moveTo(x * s, -h); ctx.lineTo(x * s, h); }); ctx.stroke(); },
  user: (s) => { ctx.beginPath(); ctx.arc(0, -s * .14, s * .16, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.arc(0, s * .38, s * .32, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); },
  code: (s) => { ctx.beginPath(); ctx.moveTo(-s * .12, -s * .26); ctx.lineTo(-s * .38, 0); ctx.lineTo(-s * .12, s * .26); ctx.moveTo(s * .12, -s * .26); ctx.lineTo(s * .38, 0); ctx.lineTo(s * .12, s * .26); ctx.stroke(); },
  coin: (s) => { ctx.beginPath(); ctx.arc(0, 0, s * .4, 0, Math.PI * 2); ctx.stroke(); ctx.font = font(FD, 800, s * .5); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('$', 0, s * .03); },
  warn: (s) => { ctx.beginPath(); ctx.moveTo(0, -s * .4); ctx.lineTo(s * .42, s * .34); ctx.lineTo(-s * .42, s * .34); ctx.closePath(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, -s * .12); ctx.lineTo(0, s * .1); ctx.moveTo(0, s * .2); ctx.lineTo(0, s * .22); ctx.stroke(); },
  spark: (s) => { ctx.beginPath(); ctx.moveTo(0, -s * .45); ctx.quadraticCurveTo(s * .05, -s * .05, s * .45, 0); ctx.quadraticCurveTo(s * .05, s * .05, 0, s * .45); ctx.quadraticCurveTo(-s * .05, s * .05, -s * .45, 0); ctx.quadraticCurveTo(-s * .05, -s * .05, 0, -s * .45); ctx.fill(); },
  layers: (s) => { [-.2, 0, .2].forEach(o => { ctx.beginPath(); ctx.moveTo(-s * .4, o * s); ctx.lineTo(0, (o - .16) * s); ctx.lineTo(s * .4, o * s); ctx.lineTo(0, (o + .16) * s); ctx.closePath(); ctx.stroke(); }); },
  lock: (s) => { rrPath(-s * .3, -s * .05, s * .6, s * .45, s * .08); ctx.stroke(); ctx.beginPath(); ctx.arc(0, -s * .08, s * .2, Math.PI, 0); ctx.stroke(); }
};
function icon(name, x, y, s, color, lw = 6) { const f = ICONS[name]; if (!f) return; ctx.save(); ctx.translate(x, y); ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; f(s); ctx.restore(); }

/* ---------------- logging ---------------- */
function warn(m) { if (!warnings.includes(m)) warnings.push(m); }
function err(m) { if (!errors.includes(m)) errors.push(m); }

/* ---------------- time anchors ---------------- */
function lineById(id) { return lines.find(l => l.id === id); }
function findWord(w, from, occ = 1, lineId = null) {
  const n = norm(w); let k = 0;
  for (const x of words) {
    if (x.start < from - .05) continue; if (lineId && x.line !== lineId) continue;
    if (norm(x.text) === n || norm(x.spoken || '') === n || (x.parts || []).map(norm).includes(n)) { k++; if (k === occ) return x; }
  }
  return null;
}
function resolve(a, base, who) {
  if (a === undefined || a === null) return null;
  if (typeof a === 'number') return a;
  const s = String(a).trim(); const m = s.match(/^(.*?)([+-]\d*\.?\d+)?$/); const head = m[1].trim(); const off = m[2] ? parseFloat(m[2]) : 0;
  let t;
  if (head === '') t = base;
  else if (/^\d*\.?\d+$/.test(head)) t = parseFloat(head);
  else if (/^L\d+(\.end)?$/i.test(head)) { const [id, e] = head.split('.'); const L = lineById(id.toUpperCase()); if (!L) { err(`${who}: unknown line "${id}"`); return null; } t = e ? L.end : L.start; }
  else if (/^w:/i.test(head)) {
    let body = head.slice(2), lineId = null, occ = 1;
    const at = body.match(/@(L\d+)$/i); if (at) { lineId = at[1].toUpperCase(); body = body.slice(0, at.index); }
    const hs = body.match(/#(\d+)$/); if (hs) { occ = +hs[1]; body = body.slice(0, hs.index); }
    const end = /\.end$/.test(body); if (end) body = body.slice(0, -4);
    const x = findWord(body, lineId ? 0 : base, occ, lineId); if (!x) { err(`${who}: word "${body}" not found after ${base.toFixed(2)}s`); return null; }
    t = end ? x.end : x.start;
  } else { err(`${who}: cannot read time "${s}"`); return null; }
  return t + off;
}

/* ---------------- layout ---------------- */
function prefH(el, w) { const c = COMP[el.type]; return c && c.h ? c.h(el, w) : 200; }
function layoutScene(sc) {
  const flow = sc.elements.filter(e => !e.box && !COMP[e.type]?.overlay);
  const gap = sc.gap ?? 36, w = SAFE.x1 - SAFE.x0;
  flow.forEach(e => { e._w = e.width ? Math.min(e.width, w) : w; e._h = prefH(e, e._w); });
  const total = flow.reduce((a, e) => a + e._h, 0) + gap * Math.max(0, flow.length - 1);
  const area = SAFE.y1 - SAFE.y0; let y;
  const place = sc.place || 'center';
  if (total > area) warn(`scene ${sc.id}: auto-stacked content is ${Math.round(total)}px tall but the stage is ${area}px; give boxes or remove an element`);
  y = place === 'top' ? SAFE.y0 : place === 'bottom' ? SAFE.y1 - total : SAFE.y0 + (area - total) / 2;
  flow.forEach(e => { const x = e.align === 'right' ? SAFE.x1 - e._w : e.align === 'left' ? SAFE.x0 : SAFE.x0 + (w - e._w) / 2; e.rect = {x, y, w: e._w, h: e._h}; y += e._h + gap; });
  sc.elements.forEach(e => { if (e.box) { const [x, y2, bw, bh] = e.box; e.rect = {x, y: y2, w: bw, h: bh ?? prefH(e, bw)}; } });
}

/* ---------------- intros / outros ---------------- */
function enterExit(el, t) {
  const lt = t - el.t0; const kind = el.in || COMP[el.type]?.in || 'pop'; const d = el.inDur || .34;
  let a = 1, tx = 0, ty = 0, sx = 1, sy = 1;
  if (kind !== 'none' && !el._morphIn) {
    const u = clamp(lt / d);
    if (kind === 'pop') { const s = lerp(.84, 1, eback(u)); sx = sy = s; a = eo(clamp(u * 1.7)); }
    else if (kind === 'rise') { ty = (1 - eo(u)) * 80; a = eo(clamp(u * 1.4)); }
    else if (kind === 'slide') { tx = (1 - eo(u)) * -110; a = eo(clamp(u * 1.4)); }
    else if (kind === 'slideR') { tx = (1 - eo(u)) * 110; a = eo(clamp(u * 1.4)); }
    else if (kind === 'fade') { a = eo(u); }
    else if (kind === 'flip') { sx = Math.max(.02, eback(u)); ty = (1 - eo(u)) * 50; a = clamp(u * 3); }
    else if (kind === 'drop') { const s = lerp(1.6, 1, eo(u)); sx = sy = s; a = clamp(u * 2.5); }
  }
  if (el.t1 != null) { const uo = clamp((t - el.t1) / .22); a *= 1 - uo; ty += 24 * uo; }
  return {a, tx, ty, sx, sy};
}

/* ---------------- scene drawing ---------------- */
function sceneCam(sc, t) {
  const drift = sc.camera?.drift ?? .03; const u = P(t, sc.t0, sc.t1); let s = 1 + drift * u;
  for (const pt of sc._punches) { const k = t - pt; if (k >= 0 && k < .6) s += .05 * (k < .12 ? eo(k / .12) : 1 - eo((k - .12) / .48)); }
  return s;
}
function drawScene(sc, t, o = {}) {
  ctx.save();
  const cam = sceneCam(sc, t); const cx = 540, cy = 770;
  ctx.translate(o.tx || 0, o.ty || 0);
  if (o.rot) { ctx.translate(cx, cy); ctx.rotate(o.rot); ctx.translate(-cx, -cy); }
  const s = (o.sc || 1) * cam; const ax = o.ax ?? cx, ay = o.ay ?? cy;
  ctx.translate(ax, ay); ctx.scale(s, s); ctx.translate(-ax, -ay);
  ctx.globalAlpha *= (o.alpha ?? 1);
  for (const el of sc.elements) {
    if (el.t0 == null || t < el.t0) continue;
    if (o.hideKey && el.key === o.hideKey) continue;
    drawElement(el, t);
  }
  ctx.restore();
}
function drawElement(el, t, rectOverride) {
  const c = COMP[el.type]; if (!c) return;
  const r = rectOverride || el.rect; const st = enterExit(el, t); if (st.a <= 0) return;
  ctx.save(); ctx.globalAlpha *= st.a;
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
  ctx.translate(cx + st.tx, cy + st.ty); ctx.scale(st.sx, st.sy); ctx.translate(-cx, -cy);
  c.draw(el, r, t - el.t0, t);
  ctx.restore();
}

/* ---------------- transitions ---------------- */
const TR = {
  push: {dur: .42, whoosh: 'whoosh'}, whip: {dur: .34, whoosh: 'whip'}, dive: {dur: .62, whoosh: 'rise'},
  morph: {dur: .6, whoosh: 'whoosh'}, wipe: {dur: .5, whoosh: 'wipe'}, cut: {dur: .14, whoosh: 'hit'}, fade: {dur: .4, whoosh: null}
};
function trWindow(sc) { const tr = sc.transition || {type: 'push'}; const d = tr.dur || TR[tr.type]?.dur || .42; const ts = sc.t0 - d * .45; return {tr, d, ts, te: ts + d}; }
function drawTransition(prev, sc, t) {
  const {tr, ts, te} = trWindow(sc); const u = P(t, ts, te), e = eio(u); const type = tr.type || 'push';
  const dir = tr.dir === 'right' ? -1 : tr.dir === 'up' ? 2 : tr.dir === 'down' ? -2 : 1;
  const vx = Math.abs(dir) === 1 ? dir : 0, vy = Math.abs(dir) === 2 ? Math.sign(dir) : 0;
  if (type === 'push' || type === 'whip') {
    const k = type === 'whip' ? 1.15 : 1; const dx = -vx * W * k, dy = -vy * H * .62 * k; const rot = type === 'whip' ? Math.sin(u * Math.PI) * .035 * (vx || 1) : 0;
    const ghosts = u > .06 && u < .94 ? 6 : 0; const gs = type === 'whip' ? .014 : .011;
    for (let g = ghosts; g >= 0; g--) {
      const eg = eio(clamp(u - g * gs)); const al = g ? .1 : 1;
      drawScene(prev, t, {tx: dx * eg, ty: dy * eg, rot, alpha: al});
      drawScene(sc, t, {tx: dx * eg - dx, ty: dy * eg - dy, rot, alpha: al});
    }
  } else if (type === 'dive') {
    const target = prev.elements.find(x => x.key === tr.key) || prev.elements[prev.elements.length - 1];
    const r = target?.rect || {x: 340, y: 670, w: 400, h: 200}; const ax = r.x + r.w / 2, ay = r.y + r.h / 2;
    const k = Math.max(2.4, W / Math.max(120, r.w) * 1.15);
    drawScene(prev, t, {sc: Math.exp(Math.log(k) * eio(clamp(u / .7))), ax, ay, alpha: 1 - P(u, .5, .85)});
    drawScene(sc, t, {sc: lerp(.55, 1, eo(P(u, .45, 1))), ax: 540, ay: 770, alpha: P(u, .45, .8)});
  } else if (type === 'morph') {
    const a = prev.elements.find(x => x.key === tr.key), b = sc.elements.find(x => x.key === tr.key);
    drawScene(prev, t, {ty: 90 * e, alpha: 1 - P(u, 0, .55), hideKey: tr.key});
    drawScene(sc, t, {ty: 90 * (1 - e), alpha: P(u, .45, 1), hideKey: tr.key});
    if (a && b) {
      const ra = a.rect, rb = b.rect; const ri = {x: lerp(ra.x, rb.x, e), y: lerp(ra.y, rb.y, e), w: lerp(ra.w, rb.w, e), h: lerp(ra.h, rb.h, e)};
      const lift = Math.sin(u * Math.PI);
      const drawMapped = (el, from, alpha) => { if (alpha <= 0) return; ctx.save(); ctx.globalAlpha *= alpha; const s = ri.w / from.w; ctx.translate(ri.x + ri.w / 2, ri.y + ri.h / 2); ctx.scale(s, s); ctx.translate(-(from.x + from.w / 2), -(from.y + from.h / 2)); ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 50 * lift * S; drawElement(el, Math.max(t, el.t0 + 2)); ctx.restore(); };
      drawMapped(a, ra, 1 - P(u, .35, .65)); drawMapped(b, rb, P(u, .35, .65));
    }
  } else if (type === 'wipe') {
    const k = .18, bx = lerp(-60, W + k * H + 60, e);   // band edge: x = bx - k*y
    ctx.save(); ctx.beginPath(); ctx.moveTo(bx, 0); ctx.lineTo(W * 3, 0); ctx.lineTo(W * 3, H); ctx.lineTo(bx - k * H, H); ctx.closePath(); ctx.clip(); drawScene(prev, t, {}); ctx.restore();
    ctx.save(); ctx.beginPath(); ctx.moveTo(-W * 2, 0); ctx.lineTo(bx, 0); ctx.lineTo(bx - k * H, H); ctx.lineTo(-W * 2, H); ctx.closePath(); ctx.clip(); drawScene(sc, t, {tx: (1 - e) * -60}); ctx.restore();
    ctx.save(); ctx.translate(bx, 0); ctx.transform(1, 0, -k, 1, 0, 0); ctx.shadowColor = rgba(C.accent, .8); ctx.shadowBlur = 30 * S; ctx.fillStyle = C.accent; ctx.fillRect(-26, 0, 52, H); ctx.restore();
  } else if (type === 'cut') {
    if (t < sc.t0) drawScene(prev, t, {}); else drawScene(sc, t, {sc: lerp(1.06, 1, eo(P(t, sc.t0, sc.t0 + .3)))});
    const fl = 1 - P(t, sc.t0, sc.t0 + .1); if (t >= sc.t0 && fl > 0) { ctx.save(); ctx.globalAlpha = .35 * fl; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  } else { drawScene(prev, t, {alpha: 1 - e}); drawScene(sc, t, {alpha: e}); }
}

/* ---------------- background & chrome ---------------- */
function bgShift(t) {
  let x = -t * 7, y = -t * 3;
  for (let i = 1; i < scenes.length; i++) { const {tr, ts, te} = trWindow(scenes[i]); const e = eio(P(t, ts, te)); const d = tr.dir === 'right' ? -1 : 1; if (tr.type === 'push' || tr.type === 'whip' || !tr.type) { if (tr.dir === 'up' || tr.dir === 'down') y -= e * 300 * (tr.dir === 'up' ? 1 : -1); else x -= e * 320 * d; } }
  return [x, y];
}
function drawBg(t, noFill) {
  if (!noFill) { ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H); }
  const g = ctx.createRadialGradient(540, 760, 80, 540, 760, 1100); g.addColorStop(0, C.bgGlow); g.addColorStop(1, rgba(C.bg, 0)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const [sx, sy] = bgShift(t); const step = 60; const ox = ((sx % step) + step) % step, oy = ((sy % step) + step) % step;
  ctx.save(); ctx.strokeStyle = rgba(C.grid, .05); ctx.lineWidth = 1.5; ctx.beginPath();
  for (let x = ox; x < W; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, H); } for (let y = oy; y < H; y += step) { ctx.moveTo(0, y); ctx.lineTo(W, y); } ctx.stroke();
  ctx.strokeStyle = rgba(C.grid, .14); ctx.lineWidth = 2; ctx.beginPath();
  const bx = ((sx % (step * 4)) + step * 4) % (step * 4), by = ((sy % (step * 4)) + step * 4) % (step * 4);
  for (let x = bx; x < W; x += step * 4) for (let y = by; y < H; y += step * 4) { ctx.moveTo(x - 7, y); ctx.lineTo(x + 7, y); ctx.moveTo(x, y - 7); ctx.lineTo(x, y + 7); }
  ctx.stroke(); ctx.restore();
  const v = ctx.createRadialGradient(540, 900, 600, 540, 900, 1250); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.45)'); ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
}
function envAt(t) { if (!env || !env.data.length) return 0; const i = Math.floor(t * env.fps); return env.data[clamp(i, 0, env.data.length - 1)] || 0; }
function drawChrome(t) {
  const idx = Math.max(0, chapters.findIndex((c, i) => t >= c.t0 && (i === chapters.length - 1 || t < chapters[i + 1].t0)));
  const ch = chapters[idx]; const n = chapters.length; const y = 196;
  if (ch) {
    const swap = idx === 0 ? 1 : P(t, ch.t0 - .05, ch.t0 + .25);
    txt(String(idx + 1).padStart(2, '0'), SAFE.x0, y + 40, font(FM, 700, 40), C.accent);
    ctx.save(); ctx.beginPath(); ctx.rect(SAFE.x0 + 70, y, 460, 56); ctx.clip();
    txt(ch.label, SAFE.x0 + 76, y + 40 + (1 - eo(swap)) * 46, font(FM, 700, 40), C.text, 'left', swap);
    ctx.restore();
    const segW = 46, gap = 10, x0 = SAFE.x1 - n * segW - (n - 1) * gap;
    for (let i = 0; i < n; i++) {
      const x = x0 + i * (segW + gap); rrPath(x, y + 22, segW, 12, 6); ctx.fillStyle = C.line; ctx.fill();
      const c0 = chapters[i].t0, c1 = i < n - 1 ? chapters[i + 1].t0 : dur; const f = P(t, c0, c1);
      if (f > 0) { rrPath(x, y + 22, Math.max(12, segW * f), 12, 6); ctx.fillStyle = i === idx ? C.accent : rgba(C.text, .55); ctx.fill(); }
    }
  }
  // signal line: the line that listens
  const amp = envAt(t); const yl = 266; ctx.save(); ctx.strokeStyle = C.accent; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.shadowColor = rgba(C.accent, .7); ctx.shadowBlur = 14 * S;
  ctx.beginPath();
  for (let i = 0; i <= 96; i++) {
    const u = i / 96, x = lerp(SAFE.x0, SAFE.x1, u); const win = Math.sin(u * Math.PI);
    const yv = yl + win * (amp * 20 * Math.sin(u * 31 + t * 19) * Math.sin(u * 7.3 - t * 7) + .8 * Math.sin(u * 50 + t * 6));
    i ? ctx.lineTo(x, yv) : ctx.moveTo(x, yv);
  }
  ctx.stroke(); ctx.restore();
}
function drawCaptions(t, sc) {
  const mode = sc?.captions || 'low'; if (mode === 'off') return;
  const ck = captions.find(c => t >= c.start && t < c.end); if (!ck) return;
  const size = 66, f = font(FB, 800, size); ctx.font = f; const sp = ctx.measureText(' ').width; const maxW = CAP.x1 - CAP.x0;
  const rows = []; let row = [], rw = 0;
  for (const w of ck.words) { const ww = ctx.measureText(w.text).width; if (row.length && rw + sp + ww > maxW) { rows.push({row, rw}); row = []; rw = 0; } rw += (row.length ? sp : 0) + ww; row.push({...w, ww}); }
  if (row.length) rows.push({row, rw});
  const yb = mode === 'top' ? CAP.yTop : CAP.yLow; const lh = size * 1.18; const intro = eo(P(t, ck.start, ck.start + .12));
  let cur = -1; ck.words.forEach((w, i) => { if (w.start <= t) cur = i; });
  ctx.save(); const cx = (CAP.x0 + CAP.x1) / 2; ctx.translate(cx, yb); ctx.scale(lerp(.9, 1, intro), lerp(.9, 1, intro)); ctx.translate(-cx, -yb); ctx.globalAlpha *= intro;
  let k = 0;
  rows.forEach((r, ri) => {
    let x = cx - r.rw / 2; const y = yb + (ri - (rows.length - 1) / 2) * lh + size * .35;
    for (const w of r.row) {
      const isCur = k === cur; ctx.font = f; ctx.lineJoin = 'round'; ctx.lineWidth = 12; ctx.strokeStyle = 'rgba(5,7,12,.92)'; ctx.strokeText(w.text, x, y);
      ctx.fillStyle = isCur ? C.accent : C.text; ctx.fillText(w.text, x, y);
      if (w.emph) { ctx.fillStyle = C.accent; ctx.fillRect(x, y + 12, w.ww * (isCur ? 1 : .999), 7); }
      x += w.ww + sp; k++;
    }
  });
  ctx.restore();
}

/* ---------------- components ---------------- */
const comp = (name, def) => { COMP[name] = def; };

comp('kicker', {
  in: 'rise', h: () => 72,
  draw(el, r, lt, t) { const al = el.align || 'left'; const x = al === 'center' ? r.x + r.w / 2 : al === 'right' ? r.x + r.w : r.x; const pulse = .55 + .45 * Math.sin(t * 6); pill(x, r.y, el.text.toUpperCase(), {align: al, dot: rgba(el.color || C.accent, pulse), color: C.text}); }
});

comp('title', {
  in: 'none',
  h(el, w) { const s = el.size || 104; const ft = fitRich(el.text, FD, 800, s, w, el.lines || 3, 72, null); return ft.lines.length * ft.size * 1.1; },
  draw(el, r, lt) {
    const ft = fitRich(el.text, FD, 800, el.size || 104, r.w, el.lines || 3, 72, `title`); const lh = ft.size * 1.1; const al = el.align || 'left'; let k = 0;
    ft.lines.forEach((ln, li) => {
      let x = al === 'center' ? r.x + (r.w - ln.w) / 2 : r.x; const y = r.y + lh * li + ft.size * .86;
      for (const tk of ln.toks) {
        const u = clamp((lt - k * .055) / .3); const a = eo(clamp(u * 1.5));
        if (a > 0) { ctx.save(); ctx.globalAlpha *= a; ctx.beginPath(); ctx.rect(x - 8, y - ft.size * 1.05, tk.w + 16, ft.size * 1.35); ctx.clip(); txt(tk.t, x, y + (1 - eo(u)) * ft.size * .7, font(FD, 800, ft.size), tk.acc ? C.accent : C.text); ctx.restore(); }
        if (tk.acc) marker([[x - 4, y + 16], [x + tk.w + 4, y + 10]], {p: P(lt, .25 + k * .055, .55 + k * .055), id: 7 + k, w: 7});
        x += tk.w + ft.sp; k++;
      }
    });
  }
});

comp('text', {
  in: 'rise',
  h(el, w) { const ft = fitRich(el.text, FB, 600, el.size || 52, w, el.lines || 4, 44, null); return ft.lines.length * ft.size * 1.3; },
  draw(el, r) { const ft = fitRich(el.text, FB, 600, el.size || 52, r.w, el.lines || 4, 44, 'text'); const lh = ft.size * 1.3; ft.lines.forEach((ln, i) => { let x = (el.align === 'center') ? r.x + (r.w - ln.w) / 2 : r.x; for (const tk of ln.toks) { txt(tk.t, x, r.y + lh * i + ft.size, font(FB, 600, ft.size), tk.acc ? C.accent : (el.color || C.muted)); x += tk.w + ft.sp; } }); }
});

comp('specCard', {
  in: 'flip',
  h(el) { return 150 + 34 + 124 + 84 + (el.stats?.length || 0) * 96 + 36; },
  draw(el, r, lt, t) {
    const T = el.tint || tint; const dark = lum(T) > .45; const hc = dark ? '#0A0D14' : '#FFFFFF';
    panel(r.x, r.y, r.w, r.h, {r: 36, fill: C.panel, stroke: rgba(T, .55), lw: 3, shadow: 60});
    ctx.save(); rrPath(r.x, r.y, r.w, r.h, 36); ctx.clip();
    const g = ctx.createLinearGradient(r.x, r.y, r.x + r.w, r.y + 150); g.addColorStop(0, T); g.addColorStop(1, mix(T, '#000000', .35)); ctx.fillStyle = g; ctx.fillRect(r.x, r.y, r.w, 150);
    ctx.restore();
    const mx = r.x + 40 + 48, my = r.y + 75; ctx.beginPath(); ctx.arc(mx, my, 48, 0, Math.PI * 2); ctx.fillStyle = dark ? 'rgba(10,13,20,.88)' : 'rgba(255,255,255,.92)'; ctx.fill();
    ctx.font = font(FD, 800, 38); ctx.fillStyle = dark ? T : mix(T, '#000000', .2); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(el.mono || (el.maker || '?').slice(0, 2).toUpperCase(), mx, my + 2);
    txt(el.maker || '', r.x + 160, r.y + 66, font(FB, 800, 46), hc);
    txt((el.date || '').toUpperCase(), r.x + 160, r.y + 118, font(FM, 600, 40), rgba(hc, .78));
    if (el.flag) { ctx.font = font(FM, 700, 40); pill(r.x + r.w - 34, r.y + 39, el.flag, {align: 'right', fill: C.accent, stroke: null, color: '#fff', h: 72, f: font(FM, 700, 40)}); }
    const ns = fitSize(el.name, FD, 800, el.nameSize || 118, r.w - 80, 72, 'specCard name');
    txt(el.name, r.x + 40, r.y + 150 + 34 + ns * .86, font(FD, 800, ns), C.text);
    let bx = r.x + 40; const by = r.y + 150 + 34 + 124 + 2;
    (el.badges || []).forEach(b => { bx += pill(bx, by, b.toUpperCase(), {f: font(FM, 600, 40), color: C.data, stroke: rgba(C.data, .5), fill: rgba(C.data, .08)}) + 14; });
    const sy = r.y + 150 + 34 + 124 + 84;
    (el.stats || []).forEach((s, i) => {
      const ta = el._statsT?.[i] ?? (el.t0 + .55 + i * .14); const u = clamp((t - ta) / .3); if (u <= 0) return;
      const y = sy + i * 96; ctx.save(); ctx.globalAlpha *= eo(u); ctx.translate((1 - eo(u)) * 50, 0);
      ctx.strokeStyle = C.line; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(r.x + 40, y); ctx.lineTo(r.x + r.w - 40, y); ctx.stroke();
      txt(String(s[0]).toUpperCase(), r.x + 40, y + 62, font(FM, 600, 40), C.muted);
      const vs = fitSize(String(s[1]), FD, 700, 54, r.w - 80 - measure(String(s[0]).toUpperCase(), font(FM, 600, 40)) - 40, 40, 'specCard stat');
      txt(String(s[1]), r.x + r.w - 40, y + 64, font(FD, 700, vs), s[2] === 'accent' ? C.accent : s[2] === 'good' ? C.good : C.text, 'right');
      ctx.restore();
    });
    const sw = P(lt, .25, 1.05); if (sw > 0 && sw < 1) { ctx.save(); rrPath(r.x, r.y, r.w, r.h, 36); ctx.clip(); const x = lerp(r.x - 300, r.x + r.w + 300, eio(sw)); const gg = ctx.createLinearGradient(x - 160, 0, x + 160, 0); gg.addColorStop(0, 'rgba(255,255,255,0)'); gg.addColorStop(.5, 'rgba(255,255,255,.16)'); gg.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = gg; ctx.translate(x, r.y + r.h / 2); ctx.rotate(.35); ctx.fillRect(-160, -r.h, 320, r.h * 2); ctx.restore(); }
  }
});

comp('ladder', {
  in: 'none',
  h(el) { const n = el.items.length; return (el.title ? 72 : 0) + n * 116 + (n - 1) * 18; },
  draw(el, r, lt, t) {
    let y0 = r.y; if (el.title) { txt(el.title.toUpperCase(), r.x, r.y + 46, font(FM, 600, 40), C.muted, 'left', eo(clamp(lt / .3))); y0 += 72; }
    const n = el.items.length, rh = 116, gp = 18; const hi = el.items.findIndex(i => i.highlight); const ins = el._insertT ?? null;
    const iu = ins == null ? 1 : eo(P(t, ins, ins + .45)); const timeline = el.mode === 'timeline';
    if (timeline) { ctx.save(); ctx.strokeStyle = C.line; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(r.x + 26, y0 + 20); ctx.lineTo(r.x + 26, y0 + n * (rh + gp) - gp - 20); ctx.stroke(); ctx.restore(); }
    const lsz = Math.min(...el.items.map((it, i) => { const H2 = i === hi; const lx = (timeline ? 64 : 0) + 30 + (it.tag ? Math.max(150, measure(String(it.tag).toUpperCase(), font(FM, 600, 40)) + 28) : 0); const vw = it.value ? measure(String(it.value), font(FM, 700, 44)) + 40 : 0; const chipW = H2 && el.newLabel !== false ? 140 : 0; return fitSize(it.label, FD, 700, 54, r.w - lx - vw - chipW - 30, 40, 'ladder label'); }));
    el.items.forEach((it, i) => {
      let y = y0 + i * (rh + gp); if (hi >= 0 && i > hi) y -= (1 - iu) * (rh + gp);
      const ra = i === hi ? iu : 1; const ri = clamp((lt - i * .09) / .3); if (ri <= 0 || ra <= 0) return;
      const x = r.x + (timeline ? 64 : 0), w = r.w - (timeline ? 64 : 0);
      ctx.save(); ctx.globalAlpha *= eo(ri) * (i === hi ? eo(clamp(ra * 1.4)) : 1); ctx.translate(i === hi ? (1 - ra) * 140 : (1 - eo(ri)) * 60, 0);
      const T = it.tint || el.tint || tint; const H2 = i === hi;
      panel(x, y, w, rh, {r: 24, fill: H2 ? C.panelHi : C.panel, stroke: H2 ? T : C.line, lw: H2 ? 4 : 2, glow: H2 ? rgba(T, .35 * (.7 + .3 * Math.sin(t * 4))) : null});
      if (timeline) { ctx.beginPath(); ctx.arc(r.x + 26, y + rh / 2, H2 ? 15 : 11, 0, Math.PI * 2); ctx.fillStyle = H2 ? T : C.muted; ctx.fill(); }
      const left = it.tag ? String(it.tag).toUpperCase() : null; let lx = x + 30;
      if (left) { txt(left, lx, y + 70, font(FM, 600, 40), H2 ? T : C.muted); lx += Math.max(150, measure(left, font(FM, 600, 40)) + 28); }
      const vw = it.value ? measure(String(it.value), font(FM, 700, 44)) + 40 : 0; const chipW = H2 && el.newLabel !== false ? 140 : 0;
      txt(it.label, lx, y + 74, font(FD, 700, lsz), C.text);
      if (it.value) txt(String(it.value), x + w - 30 - chipW, y + 72, font(FM, 700, 44), H2 ? C.data : C.muted, 'right');
      if (chipW) pill(x + w - 22, y + 22, el.newLabel || 'NEW', {align: 'right', fill: C.accent, stroke: null, color: '#fff', h: 72, padX: 20, f: font(FM, 700, 40)});
      ctx.restore();
    });
  }
});

function drawOdometer(v, x, y, size, color, dec, prefix, suffix, align) {
  const f = font(FD, 800, size); ctx.font = f; let cw = 0; for (let d = 0; d < 10; d++) cw = Math.max(cw, ctx.measureText(String(d)).width);
  const target = Math.abs(v); const parts = []; const intStr = Math.floor(target).toLocaleString('en-US'); for (const ch of intStr) parts.push(ch);
  if (dec) { parts.push('.'); const frac = (target - Math.floor(target)).toFixed(dec).slice(2); for (const ch of frac) parts.push(ch); }
  const pw = prefix ? ctx.measureText(prefix).width : 0, sw = suffix ? ctx.measureText(suffix).width : 0;
  const widths = parts.map(ch => /\d/.test(ch) ? cw : ctx.measureText(ch).width); const tw = pw + widths.reduce((a, b) => a + b, 0) + sw;
  let cx = align === 'center' ? x - tw / 2 : align === 'right' ? x - tw : x;
  ctx.fillStyle = color; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  if (prefix) { ctx.fillText(prefix, cx, y); cx += pw; }
  const scaled = target * Math.pow(10, dec || 0); let place = parts.filter(c => /\d/.test(c)).length - 1;
  parts.forEach((ch, i) => {
    const w = widths[i]; if (!/\d/.test(ch)) { ctx.fillText(ch, cx, y); cx += w; return; }
    const pk = Math.pow(10, place--); const rr = scaled / pk; const dg = Math.floor(rr) % 10;
    const f2 = pk === 1 ? rr - Math.floor(rr) : clamp((scaled % pk) - (pk - 1));
    ctx.save(); ctx.beginPath(); ctx.rect(cx - 4, y - size * .9, w + 8, size * 1.04); ctx.clip();
    ctx.fillText(String(dg), cx + (w - ctx.measureText(String(dg)).width) / 2, y - f2 * size);
    ctx.fillText(String((dg + 1) % 10), cx + (w - ctx.measureText(String((dg + 1) % 10)).width) / 2, y + (1 - f2) * size);
    ctx.restore(); cx += w;
  });
  if (suffix) ctx.fillText(suffix, cx, y);
  return tw;
}
comp('number', {
  in: 'pop',
  h(el) { return (el.kicker ? 76 : 0) + (el.size || 230) * .92 + (el.label ? 78 : 0) + ((el.delta || el.source) ? 96 : 0); },
  draw(el, r, lt, t) {
    let y = r.y; const al = el.align || 'center'; const ax = al === 'center' ? r.x + r.w / 2 : r.x;
    if (el.kicker) { txt(el.kicker.toUpperCase(), ax, y + 46, font(FM, 600, 40), C.muted, al); y += 76; }
    const c0 = el._countT ?? el.t0 + .1; const cd = el.countDur || 1.3; const u = eo(P(t, c0, c0 + cd)); const v = (el.from || 0) + (el.value - (el.from || 0)) * u;
    let size = el.size || 230; ctx.font = font(FD, 800, size);
    const finalStr = (el.prefix || '') + Number(el.value).toLocaleString('en-US', {minimumFractionDigits: el.decimals || 0, maximumFractionDigits: el.decimals || 0}) + (el.suffix || '');
    while (size > 90 && measure(finalStr, font(FD, 800, size)) > r.w) size -= 4;
    const col = el.color === 'accent' ? C.accent : el.color === 'good' ? C.good : el.color === 'tint' ? (el.tint || tint) : C.data;
    ctx.save(); if (u > 0 && u < 1) { ctx.shadowColor = rgba(col, .6); ctx.shadowBlur = 30 * S; }
    drawOdometer(v, ax, y + size * .82, size, col, el.decimals || 0, el.prefix || '', el.suffix || '', al); ctx.restore(); y += size * .92;
    if (el.label) { const ls = fitSize(el.label, FB, 700, 56, r.w, 44, 'number label'); txt(el.label, ax, y + 58, font(FB, 700, ls), C.text, al); y += 78; }
    if (el.delta || el.source) {
      const ca = eo(P(t, c0 + cd * .7, c0 + cd * .7 + .3)); const items = [];
      if (el.delta) items.push({t: el.delta, fill: rgba(C.good, .14), stroke: rgba(C.good, .6), color: C.good});
      if (el.source) items.push({t: el.source, fill: C.panelHi, stroke: C.line, color: C.muted});
      ctx.font = font(FM, 600, 40); const ws = items.map(i => ctx.measureText(i.t).width + 52); const tot = ws.reduce((a, b) => a + b, 0) + (items.length - 1) * 16;
      let px = al === 'center' ? r.x + r.w / 2 - tot / 2 : r.x;
      items.forEach((it, i) => { pill(px, y + 20, it.t, {fill: it.fill, stroke: it.stroke, color: it.color, alpha: ca}); px += ws[i] + 16; });
    }
  }
});

comp('bars', {
  in: 'none',
  h(el) { return (el.title ? 72 : 0) + el.items.length * 150; },
  draw(el, r, lt, t) {
    let y = r.y; if (el.title) { txt(el.title.toUpperCase(), r.x, y + 46, font(FM, 600, 40), C.muted, 'left', eo(clamp(lt / .3))); y += 72; }
    const max = el.max || Math.max(...el.items.map(i => i.value)) * 1.08;
    el.items.forEach((it, i) => {
      const ta = el._itemsT?.[i] ?? (el.t0 + .15 + i * .22); const u = P(t, ta, ta + .75); const a = eo(clamp((t - ta + .05) / .25)); if (a <= 0) return;
      const yy = y + i * 150; const col = it.highlight ? (it.color === 'tint' ? (el.tint || tint) : C.accent) : rgba(C.data, .75);
      txt(it.label, r.x, yy + 46, font(FB, 700, fitSize(it.label, FB, 700, 46, r.w - 200, 40, 'bars label')), it.highlight ? C.text : C.muted, 'left', a);
      ctx.save(); ctx.globalAlpha *= a; rrPath(r.x, yy + 66, r.w, 58, 16); ctx.fillStyle = C.panel; ctx.fill(); ctx.strokeStyle = C.line; ctx.lineWidth = 2; ctx.stroke();
      const fw = Math.max(32, (r.w - 0) * (it.value / max) * eo(u)); rrPath(r.x, yy + 66, fw, 58, 16); ctx.fillStyle = col; ctx.fill();
      if (it.highlight) { ctx.shadowColor = rgba(col, .6); ctx.shadowBlur = 24 * S; ctx.fill(); }
      ctx.restore();
      const vs = (it.prefix || '') + (it.value * eo(u)).toFixed(it.decimals || 0) + (it.suffix || el.suffix || '');
      txt(vs, r.x + r.w, yy + 46, font(FM, 700, 44), it.highlight ? C.text : C.muted, 'right', a);
    });
  }
});

comp('versus', {
  in: 'pop', h: () => 400,
  draw(el, r, lt, t) {
    const w2 = (r.w - 70) / 2; [el.a, el.b].forEach((s, i) => {
      const x = r.x + i * (w2 + 70); const ta = el.t0 + i * .18; const u = eo(P(t, ta, ta + .3)); if (u <= 0) return; const win = el.winner === (i ? 'b' : 'a');
      const wu = el._winT != null ? eo(P(t, el._winT, el._winT + .3)) : 1;
      ctx.save(); ctx.globalAlpha *= u; ctx.translate((1 - u) * (i ? 60 : -60), 0);
      panel(x, r.y, w2, r.h, {fill: win && wu > .5 ? C.panelHi : C.panel, stroke: win ? rgba(C.good, wu) : C.line, lw: win ? 4 : 2, glow: win ? rgba(C.good, .28 * wu) : null});
      txt(s.label.toUpperCase(), x + w2 / 2, r.y + 74, font(FM, 600, fitSize(s.label.toUpperCase(), FM, 600, 40, w2 - 40, 40, 'versus label')), C.muted, 'center');
      const vs = fitSize(String(s.value), FD, 800, 120, w2 - 40, 56, 'versus value'); txt(String(s.value), x + w2 / 2, r.y + 210, font(FD, 800, vs), win ? C.good : C.text, 'center');
      if (s.sub) txt(s.sub, x + w2 / 2, r.y + 290, font(FB, 700, fitSize(s.sub, FB, 700, 44, w2 - 40, 40, 'versus sub')), C.muted, 'center');
      if (win && wu > 0) pill(x + w2 / 2, r.y + r.h - 32, el.winLabel || 'WINS', {align: 'center', fill: C.good, stroke: null, color: '#08130E', h: 64, alpha: wu, f: font(FM, 700, 40)});
      ctx.restore();
    });
    const u = eo(P(t, el.t0 + .3, el.t0 + .6)); ctx.save(); ctx.globalAlpha *= u; ctx.beginPath(); ctx.arc(r.x + r.w / 2, r.y + r.h / 2, 46, 0, Math.PI * 2); ctx.fillStyle = C.bg; ctx.fill(); ctx.strokeStyle = C.line; ctx.lineWidth = 3; ctx.stroke(); txt('VS', r.x + r.w / 2, r.y + r.h / 2 + 14, font(FM, 700, 40), C.text, 'center'); ctx.restore();
  }
});

comp('quote', {
  in: 'rise',
  h(el, w) { const ft = fitRich(el.text, FB, 700, el.size || 56, w - 96, 5, 44, null); return 96 + ft.lines.length * ft.size * 1.28 + (el.by ? 86 : 30); },
  draw(el, r, lt) {
    panel(r.x, r.y, r.w, r.h, {shadow: 30}); txt('“', r.x + 34, r.y + 150, font(FD, 800, 180), rgba(C.accent, .9));
    const ft = fitRich(el.text, FB, 700, el.size || 56, r.w - 96, 5, 44, 'quote'); const lh = ft.size * 1.28;
    ft.lines.forEach((ln, i) => { const a = eo(clamp((lt - .1 - i * .12) / .3)); let x = r.x + 48; for (const tk of ln.toks) { txt(tk.t, x, r.y + 96 + lh * i + ft.size * .9, font(FB, 700, ft.size), tk.acc ? C.accent : C.text, 'left', a); x += tk.w + ft.sp; } });
    if (el.by) txt('— ' + el.by, r.x + 48, r.y + r.h - 40, font(FM, 600, 40), C.muted, 'left', eo(clamp((lt - .4) / .3)));
  }
});

comp('chips', {
  in: 'none',
  h(el, w) { return chipRows(el, w).length * 102 - 18; },
  draw(el, r, lt, t) {
    const rows = chipRows(el, r.w); let k = 0;
    rows.forEach((row, ri) => {
      let x = el.align === 'left' ? r.x : r.x + (r.w - row.w) / 2; const y = r.y + ri * 102;
      row.items.forEach((c, ci) => {
        const ta = el._itemsT?.[k] ?? (el.t0 + k * .14); const u = clamp((t - ta) / .3);
        if (u > 0) { ctx.save(); ctx.globalAlpha *= eo(clamp(u * 1.5)); const cx = x + c.w / 2, cy = y + 42; const s = lerp(.8, 1, eback(u)); ctx.translate(cx, cy); ctx.scale(s, s); ctx.translate(-cx, -cy);
          const hl = c.hl; pill(x, y, c.t, {f: font(FB, 700, 46), h: 84, padX: 30, fill: hl ? C.accent : C.panelHi, stroke: hl ? null : C.line, color: hl ? '#fff' : C.text}); ctx.restore(); }
        if (el.arrows && ci < row.items.length - 1) { const nu = P(t, ta + .2, ta + .4); if (nu > 0) { const ax = x + c.w + 6, ay = y + 42; ctx.save(); ctx.globalAlpha *= nu; ctx.strokeStyle = C.muted; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax + 26 * nu, ay); ctx.moveTo(ax + 18, ay - 9); ctx.lineTo(ax + 27, ay); ctx.lineTo(ax + 18, ay + 9); ctx.stroke(); ctx.restore(); } }
        x += c.w + (el.arrows ? 44 : 18); k++;
      });
    });
  }
});
function chipRows(el, maxW) {
  ctx.font = font(FB, 700, 46); const gap = el.arrows ? 44 : 18; const rows = []; let row = {items: [], w: 0};
  el.items.forEach(it => { const t = typeof it === 'string' ? it : it.text; const w = ctx.measureText(t).width + 60; if (row.items.length && row.w + gap + w > maxW) { rows.push(row); row = {items: [], w: 0}; } row.w += (row.items.length ? gap : 0) + w; row.items.push({t, w, hl: typeof it === 'object' && it.highlight}); });
  if (row.items.length) rows.push(row); return rows;
}

comp('terminal', {
  in: 'rise',
  h(el) { return 90 + el.lines.length * 62 + 36; },
  draw(el, r, lt, t) {
    panel(r.x, r.y, r.w, r.h, {fill: '#0C1019', shadow: 40}); ['#FF5F57', '#FEBC2E', '#28C840'].forEach((c, i) => { ctx.beginPath(); ctx.arc(r.x + 40 + i * 32, r.y + 42, 10, 0, Math.PI * 2); ctx.fillStyle = c; ctx.fill(); });
    if (el.title) txt(el.title, r.x + r.w / 2, r.y + 54, font(FM, 600, 40), C.muted, 'center');
    const cps = el.cps || 42; let tt = t - (el._typeT ?? el.t0 + .25);
    el.lines.forEach((ln, i) => {
      const isIn = ln.startsWith('$ '); const body = isIn ? ln.slice(2) : ln; const y = r.y + 90 + i * 62 + 44;
      const n = isIn ? Math.floor(clamp(tt * cps, 0, body.length)) : (tt > 0 ? body.length : 0); if (tt < 0 && i) return;
      const shownBody = body.slice(0, n); const f = font(FM, 600, 40); if (measure(body, f) > r.w - 110) warn(`terminal line too long for the window: "${body}"`);
      if (isIn) txt('$', r.x + 36, y, f, C.accent); if (n > 0 || isIn) txt(shownBody, r.x + (isIn ? 76 : 36), y, f, isIn ? C.text : C.data);
      if (isIn && n < body.length && n >= 0) { const cw = measure(shownBody, f); if (Math.sin(t * 12) > -.2) { ctx.fillStyle = C.text; ctx.fillRect(r.x + 76 + cw + 4, y - 34, 20, 40); } }
      tt -= isIn ? body.length / cps + .25 : .18;
    });
  }
});

comp('chat', {
  in: 'rise',
  h(el, w) { const a = fitRich(el.user, FB, 600, 46, w * .74 - 60, 4, 40, null), b = fitRich(el.reply, FB, 600, 46, w * .82 - 60, 6, 40, null); return a.lines.length * 60 + 60 + 30 + b.lines.length * 60 + 60; },
  draw(el, r, lt, t) {
    const a = fitRich(el.user, FB, 600, 46, r.w * .74 - 60, 4, 40, 'chat user'); const ah = a.lines.length * 60 + 60; const aw = Math.max(...a.lines.map(l => l.w)) + 60;
    const au = eo(P(t, el.t0, el.t0 + .3)); ctx.save(); ctx.globalAlpha *= au; ctx.translate((1 - au) * 60, 0);
    panel(r.x + r.w - aw, r.y, aw, ah, {r: 30, fill: rgba(C.accent, .16), stroke: rgba(C.accent, .6)});
    a.lines.forEach((ln, i) => { let x = r.x + r.w - aw + 30; for (const tk of ln.toks) { txt(tk.t, x, r.y + 30 + 46 + i * 60, font(FB, 600, a.size), C.text); x += tk.w + a.sp; } }); ctx.restore();
    const b = fitRich(el.reply, FB, 600, 46, r.w * .82 - 60, 6, 40, 'chat reply'); const by = r.y + ah + 30; const bh = b.lines.length * 60 + 60; const bw = Math.max(...b.lines.map(l => l.w)) + 60;
    const rt = el._replyT ?? el.t0 + .9; const bu = eo(P(t, rt - .6, rt - .35)); if (bu <= 0) return;
    ctx.save(); ctx.globalAlpha *= bu; panel(r.x, by, t < rt ? 170 : bw, t < rt ? 90 : bh, {r: 30, fill: C.panelHi});
    if (t < rt) { for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(r.x + 50 + i * 36, by + 45, 9, 0, Math.PI * 2); ctx.fillStyle = rgba(C.text, .35 + .65 * Math.max(0, Math.sin(t * 9 - i * .8))); ctx.fill(); } }
    else { let k = 0; const nWords = Math.floor((t - rt) * (el.wps || 9)); b.lines.forEach((ln, i) => { let x = r.x + 30; for (const tk of ln.toks) { if (k++ > nWords) break; txt(tk.t, x, by + 30 + 46 + i * 60, font(FB, 600, b.size), tk.acc ? C.accent : C.text); x += tk.w + b.sp; } }); }
    ctx.restore();
  }
});

comp('image', {
  in: 'pop', h: (el, w) => el.h || Math.round(w * .62),
  draw(el, r, lt, t) {
    const im = images[el.src]; ctx.save(); rrPath(r.x, r.y, r.w, r.h, 30); ctx.clip();
    if (im && im.complete && im.naturalWidth) { const s = Math.max(r.w / im.naturalWidth, r.h / im.naturalHeight) * (1.04 + .05 * P(t, el.t0, el.t0 + 6)); const iw = im.naturalWidth * s, ih = im.naturalHeight * s; ctx.drawImage(im, r.x + (r.w - iw) / 2, r.y + (r.h - ih) / 2, iw, ih); }
    else { ctx.fillStyle = C.panel; ctx.fillRect(r.x, r.y, r.w, r.h); ctx.strokeStyle = C.line; ctx.lineWidth = 2; for (let x = r.x - r.h; x < r.x + r.w; x += 34) { ctx.beginPath(); ctx.moveTo(x, r.y + r.h); ctx.lineTo(x + r.h, r.y); ctx.stroke(); } txt('image: ' + el.src, r.x + r.w / 2, r.y + r.h / 2, font(FM, 600, 40), C.muted, 'center'); warn(`image "${el.src}" is missing; a placeholder is drawn`); }
    ctx.restore(); ctx.save(); rrPath(r.x + 1, r.y + 1, r.w - 2, r.h - 2, 30); ctx.strokeStyle = C.line; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
    if (el.caption) pill(r.x + 24, r.y + r.h - 96, el.caption, {fill: 'rgba(10,13,20,.82)', color: C.text});
  }
});

comp('monogram', {
  in: 'pop', h: (el) => el.label ? 300 : 220,
  draw(el, r, lt, t) { const T = el.tint || tint; const cx = r.x + r.w / 2, cy = r.y + 105; ctx.save(); ctx.shadowColor = rgba(T, .5); ctx.shadowBlur = 50 * S; ctx.beginPath(); ctx.arc(cx, cy, 100, 0, Math.PI * 2); ctx.fillStyle = T; ctx.fill(); ctx.restore(); txt(el.text, cx, cy + 32, font(FD, 800, 88), lum(T) > .45 ? '#0A0D14' : '#fff', 'center'); if (el.label) txt(el.label, cx, r.y + 280, font(FB, 700, 50), C.text, 'center'); }
});

comp('catch', {
  in: 'none',
  h(el, w) { const ft = fitRich(el.text, FB, 700, 56, w - 96, 5, 44, null); return 150 + ft.lines.length * ft.size * 1.3 + (el.source ? 90 : 40); },
  draw(el, r, lt, t) {
    const u = eo(clamp(lt / .3)); ctx.save(); ctx.globalAlpha *= u; ctx.translate(0, (1 - u) * 50);
    panel(r.x, r.y, r.w, r.h, {fill: '#1A0E15', stroke: rgba(C.bad, .75), lw: 3, shadow: 50, glow: rgba(C.bad, .18)});
    const ft = fitRich(el.text, FB, 700, 56, r.w - 96, 5, 44, 'catch'); const lh = ft.size * 1.3;
    ft.lines.forEach((ln, i) => { const a = eo(clamp((lt - .16 - i * .1) / .28)); let x = r.x + 48; for (const tk of ln.toks) { txt(tk.t, x, r.y + 150 + lh * i + ft.size * .9, font(FB, 700, ft.size), tk.acc ? C.bad : C.text, 'left', a); x += tk.w + ft.sp; } });
    if (el.source) txt(el.source, r.x + 48, r.y + r.h - 44, font(FM, 600, 40), C.muted, 'left', eo(clamp((lt - .5) / .3)));
    ctx.restore();
    const su = clamp((lt - .02) / .26); if (su > 0) { ctx.save(); const sx = r.x + 48, sy = r.y + 44; ctx.translate(sx + 170, sy + 40); ctx.rotate(-.06); const s = lerp(1.9, 1, eo(su)); ctx.scale(s, s); ctx.globalAlpha *= clamp(su * 3);
      const label = el.label || 'THE CATCH'; ctx.font = font(FD, 800, 56); const tw = ctx.measureText(label).width; rrPath(-170, -40, tw + 48, 84, 10); ctx.strokeStyle = C.bad; ctx.lineWidth = 6; ctx.stroke(); ctx.fillStyle = C.bad; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillText(label, -146, 4); ctx.restore(); }
  }
});

comp('verdict', {
  in: 'none',
  h(el, w) { return 2 * vRowH(el.use, w) + 30; },
  draw(el, r, lt, t) {
    const rows = [{k: 'USE IT FOR', v: el.use, c: C.good, ic: 'check', at: el._useT ?? el.t0}, {k: 'SKIP IF', v: el.skip, c: C.bad, ic: 'x', at: el._skipT ?? el.t0 + 1.2}];
    let y = r.y; rows.forEach(row => {
      const h = vRowH(row.v, r.w); const u = clamp((t - row.at) / .32); if (u > 0) {
        ctx.save(); ctx.globalAlpha *= eo(clamp(u * 1.5)); ctx.translate((1 - eo(u)) * -70, 0);
        panel(r.x, y, r.w, h, {fill: C.panel, stroke: rgba(row.c, .7), lw: 3});
        ctx.beginPath(); ctx.arc(r.x + 70, y + 74, 38, 0, Math.PI * 2); ctx.fillStyle = rgba(row.c, .16); ctx.fill(); icon(row.ic, r.x + 70, y + 74, 52, row.c, 8);
        txt(row.k, r.x + 132, y + 88, font(FM, 700, 40), row.c);
        const ft = fitRich(row.v, FB, 700, 54, r.w - 80, 3, 44, 'verdict'); ft.lines.forEach((ln, i) => { let x = r.x + 40; for (const tk of ln.toks) { txt(tk.t, x, y + 150 + i * ft.size * 1.28 + ft.size * .8, font(FB, 700, ft.size), tk.acc ? row.c : C.text); x += tk.w + ft.sp; } });
        ctx.restore();
      }
      y += h + 30;
    });
  }
});
function vRowH(v, w) { const ft = fitRich(v, FB, 700, 54, w - 80, 3, 44, null); return 150 + ft.lines.length * ft.size * 1.28 + 20; }

comp('timeline', {
  in: 'none', h: () => 330,
  draw(el, r, lt, t) {
    const n = el.items.length; const y = r.y + 150; const x0 = r.x + 70, x1 = r.x + r.w - 70; const lu = eo(P(lt, 0, .6));
    ctx.save(); ctx.strokeStyle = C.line; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(lerp(x0, x1, lu), y); ctx.stroke(); ctx.restore();
    el.items.forEach((it, i) => {
      const x = n === 1 ? (x0 + x1) / 2 : lerp(x0, x1, i / (n - 1)); const ta = el._itemsT?.[i] ?? (el.t0 + .2 + i * .25); const u = clamp((t - ta) / .3); if (u <= 0) return;
      const T = it.highlight ? (it.tint || el.tint || tint) : C.muted; ctx.save(); ctx.globalAlpha *= eo(clamp(u * 1.6));
      ctx.beginPath(); ctx.arc(x, y, (it.highlight ? 20 : 14) * eback(u), 0, Math.PI * 2); ctx.fillStyle = T; ctx.fill();
      txt(String(it.date).toUpperCase(), x, y - 46, font(FM, 600, 40), it.highlight ? T : C.muted, 'center');
      txt(it.label, x, y + 86, font(FD, 700, fitSize(it.label, FD, 700, 52, (x1 - x0) / Math.max(1, n - 1) + 40, 40, 'timeline label')), it.highlight ? C.text : C.muted, 'center');
      ctx.restore();
    });
    if (el.gap && n >= 2) { const ga = el._gapT ?? el.t0 + .2 + n * .25; const u = P(t, ga, ga + .45); if (u > 0) { const xa = lerp(x0, x1, (n - 2) / (n - 1)), xb = x1; marker([[xa + 10, y + 130], [xa + 10, y + 150], [xb - 10, y + 150], [xb - 10, y + 130]], {p: u, id: 31, w: 6}); txt(el.gap, (xa + xb) / 2, y + 210, font(FB, 800, 46), C.accent, 'center', eo(clamp(u * 2 - 1))); } }
  }
});

comp('list', {
  in: 'none', h: (el) => el.items.length * 104,
  draw(el, r, lt, t) {
    el.items.forEach((it, i) => {
      const o = typeof it === 'string' ? {text: it} : it; const ta = el._itemsT?.[i] ?? (el.t0 + i * .22); const u = clamp((t - ta) / .3); if (u <= 0) return; const y = r.y + i * 104;
      ctx.save(); ctx.globalAlpha *= eo(clamp(u * 1.5)); ctx.translate((1 - eo(u)) * 60, 0);
      const col = o.color === 'bad' ? C.bad : o.color === 'warn' ? C.warn : o.color === 'accent' ? C.accent : C.data;
      ctx.beginPath(); ctx.arc(r.x + 38, y + 46, 36, 0, Math.PI * 2); ctx.fillStyle = rgba(col, .14); ctx.fill(); icon(o.icon || 'check', r.x + 38, y + 46, 46, col, 6);
      const ft = fitRich(o.text, FB, 700, 52, r.w - 100, 1, 40, 'list'); let x = r.x + 100; for (const tk of ft.lines[0].toks) { txt(tk.t, x, y + 64, font(FB, 700, ft.size), tk.acc ? C.accent : C.text); x += tk.w + ft.sp; }
      ctx.restore();
    });
  }
});

comp('stamp', {
  in: 'none', h: (el) => el.sub ? 420 : 340,
  draw(el, r, lt) {
    const u = clamp(lt / .3); if (u <= 0) return; const col = el.color === 'good' ? C.good : el.color === 'data' ? C.data : C.accent; const cx = r.x + r.w / 2, cy = r.y + 170;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(-.08); const s = lerp(2.2, 1, eo(u)); ctx.scale(s, s); ctx.globalAlpha *= clamp(u * 3);
    ctx.beginPath(); ctx.arc(0, 0, 150, 0, Math.PI * 2); ctx.strokeStyle = col; ctx.lineWidth = 10; ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, 128, 0, Math.PI * 2); ctx.lineWidth = 3; ctx.stroke();
    const fs = fitSize(el.text, FD, 800, 140, 230, 60, 'stamp'); ctx.font = font(FD, 800, fs); ctx.fillStyle = col; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(el.text, 0, 8); ctx.restore();
    if (el.sub) txt(el.sub, cx, r.y + 404, font(FB, 700, fitSize(el.sub, FB, 700, 50, r.w, 40, 'stamp sub')), C.text, 'center', eo(clamp((lt - .3) / .3)));
  }
});

comp('wave', {
  in: 'fade', h: () => 220,
  draw(el, r, lt, t) { const n = el.bars || 36; const bw = r.w / n; const col = el.color === 'accent' ? C.accent : C.data; const a = envAt(t);
    for (let i = 0; i < n; i++) { const ph = Math.sin(i * .9 + t * 7) * .5 + .5; const h = (16 + (r.h - 30) * (.15 + .85 * a) * (.35 + .65 * ph) * Math.sin((i + .5) / n * Math.PI)) * eo(clamp(lt / .4)); rrPath(r.x + i * bw + bw * .2, r.y + r.h / 2 - h / 2, bw * .6, h, bw * .3); ctx.fillStyle = rgba(col, .35 + .65 * ph); ctx.fill(); } }
});

comp('endcard', {
  in: 'pop', h: () => 420,
  draw(el, r, lt) { const cx = r.x + r.w / 2; txt(B.name, cx, r.y + 140, font(FD, 800, fitSize(B.name, FD, 800, 120, r.w, 60, 'endcard')), C.text, 'center'); marker([[cx - 220, r.y + 176], [cx + 220, r.y + 168]], {p: P(lt, .2, .6), id: 91, w: 9}); txt(el.tagline || B.tagline, cx, r.y + 262, font(FB, 600, 52), C.muted, 'center'); pill(cx, r.y + 310, el.handle || B.handle, {align: 'center', color: C.accent}); }
});

comp('annotate', {
  overlay: true, in: 'none',
  draw(el, r, lt) {
    const tg = el._target; if (!tg) return; const p = P(lt, 0, .45); const R2 = tg.rect, pad = el.pad ?? 26;
    if (el.kind === 'underline') marker([[R2.x - 6, R2.y + R2.h + 14], [R2.x + R2.w + 6, R2.y + R2.h + 6]], {p, id: 51, w: 9});
    else if (el.kind === 'box') marker([[R2.x - pad, R2.y - pad], [R2.x + R2.w + pad, R2.y - pad + 4], [R2.x + R2.w + pad - 3, R2.y + R2.h + pad], [R2.x - pad + 2, R2.y + R2.h + pad - 2], [R2.x - pad, R2.y - pad - 6]], {p, id: 52, w: 8});
    else if (el.kind === 'arrow') { const fx = el.from?.[0] ?? R2.x + R2.w + 120, fy = el.from?.[1] ?? R2.y - 120; const tx2 = R2.x + R2.w * .8, ty2 = R2.y - 8; marker([[fx, fy], [lerp(fx, tx2, .5) + 30, lerp(fy, ty2, .5) - 20], [tx2, ty2]], {p, id: 53, w: 8}); if (p >= 1) marker([[tx2 + 30, ty2 - 30], [tx2, ty2], [tx2 + 38, ty2 + 4]], {id: 54, w: 8}); if (el.label) txt(el.label, fx, fy - 26, font(FB, 800, 46), C.accent, 'center', P(lt, .3, .6)); }
    else marker(ellipsePts(R2.x + R2.w / 2, R2.y + R2.h / 2, R2.w / 2 + pad, R2.h / 2 + pad), {p, id: 55, w: 9});
    if (el.label && el.kind !== 'arrow') txt(el.label, R2.x + R2.w + pad, R2.y - pad - 14, font(FB, 800, 46), C.accent, 'right', P(lt, .3, .6));
  }
});

/* ---------------- build ---------------- */
function buildCaptions() {
  captions = []; let cur = null; const maxW = 3, maxC = 20;
  words.forEach((w, i) => {
    const txtLen = cur ? cur.words.map(x => x.text).join(' ').length : 0;
    if (!cur || cur.words.length >= maxW || txtLen + w.text.length > maxC || w.line !== cur.line) { cur = {start: w.start, end: w.end, line: w.line, words: []}; captions.push(cur); }
    cur.words.push(w); cur.end = w.end;
    if (/[.?!,:;…—]$/.test(w.text)) cur = null;
  });
  for (let i = 0; i < captions.length - 1; i++) {
    const c = captions[i], nx = captions[i + 1]; const chars = c.words.concat(nx.words).map(x => x.text).join(' ').length;
    if (c.line === nx.line && (nx.start - c.start < .5 || nx.end - nx.start < .35) && c.words.length + nx.words.length <= 4 && chars <= 26) { c.words = c.words.concat(nx.words); c.end = nx.end; captions.splice(i + 1, 1); i--; }
  }
  captions.forEach((c, i) => { const nx = captions[i + 1]; c.end = nx ? Math.min(nx.start, c.end + .9) : c.end + .8; if (nx && nx.start - c.end < .25) c.end = nx.start; });
}
function build() {
  warnings = []; errors = []; sfxEvents = [];
  dur = (words.length ? Math.max(words[words.length - 1].end, lines.length ? lines[lines.length - 1].end : 0) : 10) + (spec.tail ?? .9);
  if (spec.duration) dur = spec.duration;
  scenes = spec.scenes.map(s => ({...s, elements: (s.elements || []).map(e => ({...e}))}));
  scenes.forEach((sc, i) => { const t0 = i === 0 ? 0 : resolve(sc.at, 0, `scene ${sc.id}`); sc.t0 = t0 == null ? (i ? scenes[i - 1].t0 + 2 : 0) : t0; });
  scenes.forEach((sc, i) => { sc.t1 = i < scenes.length - 1 ? scenes[i + 1].t0 : dur; if (sc.t1 - sc.t0 < .9) warn(`scene ${sc.id} lasts only ${(sc.t1 - sc.t0).toFixed(2)}s`); if (i && sc.t0 <= scenes[i - 1].t0) err(`scene ${sc.id} starts before the previous scene`); });
  scenes.forEach(sc => {
    layoutScene(sc);
    sc.elements.forEach((el, k) => {
      const who = `${sc.id}/${el.key || el.type + k}`;
      el.t0 = el.at === undefined ? sc.t0 : resolve(el.at, sc.t0, who); if (el.t0 == null) el.t0 = sc.t0;
      if (el.out !== undefined) el.t1 = resolve(el.out, sc.t0, who);
      const arr = (name, key) => { if (Array.isArray(el[name])) el[key] = el[name].map(a => a == null ? null : resolve(a, sc.t0, who)); };
      arr('statsAt', '_statsT'); arr('itemsAt', '_itemsT');
      if (el.countAt !== undefined) el._countT = resolve(el.countAt, sc.t0, who);
      if (el.insertAt !== undefined) el._insertT = resolve(el.insertAt, sc.t0, who);
      if (el.replyAt !== undefined) el._replyT = resolve(el.replyAt, sc.t0, who);
      if (el.typeAt !== undefined) el._typeT = resolve(el.typeAt, sc.t0, who);
      if (el.useAt !== undefined) el._useT = resolve(el.useAt, sc.t0, who);
      if (el.skipAt !== undefined) el._skipT = resolve(el.skipAt, sc.t0, who);
      if (el.gapAt !== undefined) el._gapT = resolve(el.gapAt, sc.t0, who);
      if (el.winAt !== undefined) el._winT = resolve(el.winAt, sc.t0, who);
      if (el.t0 > sc.t1 + .01) err(`${who} appears at ${el.t0.toFixed(2)}s, after its scene ends at ${sc.t1.toFixed(2)}s`);
      if (el.type === 'annotate') { el._target = sc.elements.find(x => x.key === el.target); if (!el._target) err(`${who}: annotate target "${el.target}" not found`); }
      if (!COMP[el.type]) err(`${who}: unknown component "${el.type}"`);
    });
    const tr = sc.transition; if (tr?.type === 'morph') { const b = sc.elements.find(x => x.key === tr.key); if (b) b._morphIn = true; else err(`scene ${sc.id}: morph key "${tr.key}" not in this scene`); }
    sc._punches = [];
    (sc.camera?.punch || []).forEach(a => { const tt = resolve(a, sc.t0, `scene ${sc.id} punch`); if (tt != null) sc._punches.push(tt); });
    if (sc.camera?.autoPunch !== false) { let last = -9; words.filter(w => w.emph && w.start >= sc.t0 + .3 && w.start < sc.t1 - .2).forEach(w => { if (w.start - last > 1.2) { sc._punches.push(w.start); last = w.start; } }); }
  });
  chapters = []; scenes.forEach(sc => { const key = sc.chapter; if (!key) return; const label = (B.chapters && B.chapters[key]) || String(key).toUpperCase(); if (!chapters.length || chapters[chapters.length - 1].key !== key) chapters.push({key, label, t0: sc.t0}); });
  buildCaptions();
  // sound cues
  scenes.forEach((sc, i) => { if (i) { const {tr, ts} = trWindow(sc); const s = TR[tr.type || 'push']?.whoosh; if (s) sfxEvents.push({t: Math.max(0, ts), type: s}); }
    sc._punches.forEach(p => sfxEvents.push({t: p, type: 'thump'}));
    sc.elements.forEach(el => {
      const ty = el.type; const t0 = el.t0; if (t0 == null) return;
      if (['specCard', 'versus', 'quote', 'image', 'monogram', 'kicker'].includes(ty)) sfxEvents.push({t: t0, type: ty === 'specCard' ? 'card' : 'pop'});
      if (ty === 'specCard') (el.stats || []).forEach((s, k) => sfxEvents.push({t: el._statsT?.[k] ?? t0 + .55 + k * .14, type: 'tick'}));
      if (ty === 'number') { const c0 = el._countT ?? t0 + .1, cd = el.countDur || 1.3; sfxEvents.push({t: t0, type: 'pop'}); for (let k = 0; k < 14; k++) sfxEvents.push({t: c0 + cd * eo(k / 14) * .9, type: 'tick', p: 1 + k * .03}); sfxEvents.push({t: c0 + cd, type: 'ding'}); }
      if (ty === 'catch' || ty === 'stamp') sfxEvents.push({t: t0 + (ty === 'catch' ? .24 : .26), type: 'stamp'});
      if (ty === 'verdict') { sfxEvents.push({t: el._useT ?? t0, type: 'pop'}); sfxEvents.push({t: el._skipT ?? t0 + 1.2, type: 'pop', p: .8}); }
      if (['chips', 'list', 'bars', 'timeline'].includes(ty)) (el.items || []).forEach((x, k) => sfxEvents.push({t: el._itemsT?.[k] ?? t0 + k * .18, type: 'pop', p: 1 + k * .06}));
      if (ty === 'ladder') { (el.items || []).forEach((x, k) => { if (!x.highlight) sfxEvents.push({t: t0 + k * .09, type: 'tick'}); }); if (el._insertT != null) sfxEvents.push({t: el._insertT, type: 'slot'}); }
      if (ty === 'terminal' || ty === 'chat') sfxEvents.push({t: el._typeT ?? t0 + .25, type: 'type', p: 1.2});
      if (ty === 'title') sfxEvents.push({t: t0, type: 'swish'});
    });
  });
  sfxEvents = sfxEvents.filter(e => e.t >= 0 && e.t < dur).sort((a, b) => a.t - b.t);
}

/* ---------------- render ---------------- */
function sceneIndexAt(t) { let i = 0; for (let k = 0; k < scenes.length; k++) if (t >= trWindow(scenes[k]).ts || k === 0) i = k; return i; }
function render(t) {
  ctx.setTransform(S, 0, 0, S, 0, 0); ctx.globalAlpha = 1; ctx.shadowBlur = 0;
  drawBg(t);
  const i = sceneIndexAt(t); const sc = scenes[i];
  if (i > 0 && t < trWindow(sc).te) drawTransition(scenes[i - 1], sc, t);
  else if (sc) drawScene(sc, t, {});
  ctx.setTransform(S, 0, 0, S, 0, 0); ctx.globalAlpha = 1;
  drawChrome(t);
  drawCaptions(t, (t < sc.t0 && i > 0) ? scenes[i - 1] : sc);
  if (global.__SHOW_SAFE) { ctx.save(); ctx.fillStyle = 'rgba(255,60,60,.22)'; ctx.fillRect(0, 0, W, 180); ctx.fillRect(0, 1500, W, 420); ctx.fillRect(946, 880, 134, 700); ctx.strokeStyle = 'rgba(80,255,180,.6)'; ctx.setLineDash([12, 10]); ctx.lineWidth = 3; ctx.strokeRect(SAFE.x0, SAFE.y0, SAFE.x1 - SAFE.x0, SAFE.y1 - SAFE.y0); ctx.restore(); }
}

/* ---------------- QA ---------------- */
function qa() {
  const out = {errors: [...errors], warnings: [...warnings], info: []};
  const inside = r => r.x >= SAFE.x0 - 1 && r.x + r.w <= SAFE.x1 + 1 && r.y >= SAFE.y0 - 1 && r.y + r.h <= SAFE.y1 + 1;
  scenes.forEach(sc => {
    const els = sc.elements.filter(e => e.rect && !COMP[e.type]?.overlay);
    els.forEach(e => { if (!inside(e.rect) && !e.allowOutside) out.errors.push(`${sc.id}/${e.key || e.type}: box ${JSON.stringify(roundRect(e.rect))} leaves the safe stage x ${SAFE.x0}–${SAFE.x1}, y ${SAFE.y0}–${SAFE.y1}`); });
    for (let a = 0; a < els.length; a++) for (let b = a + 1; b < els.length; b++) {
      const A = els[a], Bx = els[b]; const live = (e) => [e.t0, e.t1 ?? sc.t1]; const [a0, a1] = live(A), [b0, b1] = live(Bx); if (a1 <= b0 || b1 <= a0) continue;
      const r1 = A.rect, r2 = Bx.rect; const ix = Math.min(r1.x + r1.w, r2.x + r2.w) - Math.max(r1.x, r2.x), iy = Math.min(r1.y + r1.h, r2.y + r2.h) - Math.max(r1.y, r2.y);
      if (ix > 4 && iy > 4 && !A.allowOverlap && !Bx.allowOverlap) out.errors.push(`${sc.id}: "${A.key || A.type}" overlaps "${Bx.key || Bx.type}" by ${Math.round(ix)}×${Math.round(iy)}px`);
    }
  });
  const first = scenes[0]; const vis0 = first ? first.elements.filter(e => e.t0 != null && e.t0 <= .01 && (e.in === 'none' || e.type === 'title') && e.rect && e.rect.w * e.rect.h > 864 * 400 * .5) : [];
  if (!vis0.length) out.errors.push('frame 0 shows no large subject element: the first scene needs a big element at "0" with "in":"none" (hook rule)');
  const evts = []; scenes.forEach(sc => { evts.push(sc.t0); sc._punches.forEach(p => evts.push(p)); sc.elements.forEach(e => { if (e.t0 != null) evts.push(e.t0); ['_statsT', '_itemsT'].forEach(k => (e[k] || []).forEach(x => x != null && evts.push(x))); ['_countT', '_insertT', '_replyT', '_useT', '_skipT', '_gapT', '_winT'].forEach(k => e[k] != null && evts.push(e[k])); }); });
  evts.sort((a, b) => a - b); for (let i = 1; i < evts.length; i++) if (evts[i] - evts[i - 1] > 2.6) out.warnings.push(`nothing new happens on screen between ${evts[i - 1].toFixed(1)}s and ${evts[i].toFixed(1)}s (${(evts[i] - evts[i - 1]).toFixed(1)}s)`);
  if (evts.length && dur - evts[evts.length - 1] > 3) out.warnings.push(`the last ${(dur - evts[evts.length - 1]).toFixed(1)}s have no new visual event`);
  lines.forEach(L => { const has = evts.some(x => x >= L.start - .3 && x <= L.end + .1); if (!has) out.warnings.push(`line ${L.id} ("${(L.text || '').slice(0, 40)}…") has no visual change while it is spoken`); });
  captions.forEach(c => { if (c.end - c.start < .32) out.info.push(`caption "${c.words.map(w => w.text).join(' ')}" shows for only ${(c.end - c.start).toFixed(2)}s`); });
  out.scenes = scenes.map(s => ({id: s.id, chapter: s.chapter, t0: +s.t0.toFixed(2), t1: +s.t1.toFixed(2), transition: s.transition?.type || 'push'}));
  out.duration = +dur.toFixed(2);
  return out;
}
const roundRect = r => ({x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h)});

/* ---------------- init ---------------- */
async function init(o) {
  cv = o.canvas; ctx = cv.getContext('2d'); spec = o.spec; B = Object.assign({}, o.brand || {}); C = Object.assign({}, B.colors || {}); assetBase = o.assetBase || '';
  if (spec.brand) { Object.assign(B, spec.brand); Object.assign(C, spec.brand.colors || {}); }
  FD = `"${B.fonts?.display || 'Sora'}", "Inter", system-ui, sans-serif`; FB = `"${B.fonts?.body || 'Inter'}", system-ui, sans-serif`; FM = `"${B.fonts?.mono || 'JetBrains Mono'}", ui-monospace, monospace`;
  const wd = o.words || {}; words = wd.words || []; lines = wd.lines || []; env = wd.env || null;
  tint = spec.subject?.tint || C.data;
  S = cv.width / W;
  if (document.fonts) { try { await Promise.all(['800 60px Sora', '700 60px Sora', '600 60px Inter', '700 60px Inter', '800 60px Inter', '600 40px "JetBrains Mono"', '700 40px "JetBrains Mono"'].map(f => document.fonts.load(f))); await document.fonts.ready; } catch (e) {} }
  const srcs = new Set(); (spec.scenes || []).forEach(s => (s.elements || []).forEach(e => { if (e.type === 'image' && e.src) srcs.add(e.src); }));
  await Promise.all([...srcs].map(src => new Promise(res => { const im = new Image(); im.onload = () => res(); im.onerror = () => res(); im.src = /^(data:|blob:|https?:|file:)/.test(src) ? src : assetBase + src; images[src] = im; })));
  build();
  return {duration: dur, warnings, errors};
}
function setSize(w) { cv.width = w; cv.height = Math.round(w * H / W); S = cv.width / W; }
function sheet(times, cols = 4, cellW = 270) {
  const cellH = Math.round(cellW * H / W), rows = Math.ceil(times.length / cols); const oc = document.createElement('canvas'); oc.width = cols * cellW + (cols + 1) * 10; oc.height = rows * (cellH + 46) + 10; const o = oc.getContext('2d'); o.fillStyle = '#1b1f2a'; o.fillRect(0, 0, oc.width, oc.height);
  times.forEach((t, i) => { render(t); const x = 10 + (i % cols) * (cellW + 10), y = 10 + Math.floor(i / cols) * (cellH + 46); o.drawImage(cv, x, y + 36, cellW, cellH); o.fillStyle = '#fff'; o.font = '600 22px "JetBrains Mono", monospace'; o.fillText(`${t.toFixed(2)}s`, x, y + 26); });
  return oc.toDataURL('image/jpeg', .9);
}
global.ShortsEngine = {init, render, setSize, qa, sheet, get duration() { return dur; }, events: () => sfxEvents.slice(), timeline: () => scenes.map(s => ({id: s.id, chapter: s.chapter, t0: s.t0, t1: s.t1})), captions: () => captions, W, H, SAFE};
})(typeof window !== 'undefined' ? window : globalThis);
