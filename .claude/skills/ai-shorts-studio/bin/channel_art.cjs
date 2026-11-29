#!/usr/bin/env node
// Channel art for "Sketchy Stickman", drawn with the same engine as the videos (stickman.js, house fonts).
//   node bin/channel_art.cjs <out_dir> [--size 2048]
// Writes the icon options icon-1-head, icon-2-sketch, icon-3-peek, icon-4-head-hair as PNG and JPG at --size
// (default 800; the drawing is resolution-independent, circle-safe), icons-preview.jpg, and banner.png/.jpg
// (2560×1440, YouTube's banner size; the name sits inside its 1546×423 safe area).
const fs = require('fs'), path = require('path');
const {chromium} = require('playwright');
const SKILL = path.resolve(__dirname, '..');
(async () => {
  const out = path.resolve(process.argv[2] || 'channel-art'); fs.mkdirSync(out, {recursive: true});
  const ai = process.argv.indexOf('--size'), SIZE = ai > 0 ? +process.argv[ai + 1] : 800;
  const lib = fs.readFileSync(path.join(SKILL, 'motion/library.json'), 'utf8');
  const fontDir = path.join(SKILL, 'engine/fonts'), fontCss = fs.readFileSync(path.join(fontDir, 'fonts.css'), 'utf8').replace(/url\('([^']+)'\)/g, (m, f) => `url('file://${path.join(fontDir, f)}')`);
  const host = `<!doctype html><html><head><style>${fontCss}</style></head><body style="margin:0"><canvas id=c></canvas>
<script>${fs.readFileSync(path.join(SKILL, 'engine/stickman.js'), 'utf8')}</script>
<script>
const K = window.Stickman; K.load(${lib});
const C = {bg: '#17191E', ink: '#F3EFE6', muted: '#A4A7AF', dim: '#5F636C', accent: '#FF7847', yellow: '#FFD84D'};
const FS = '"Bricolage Slam", Impact, sans-serif', FH = '"Shantell Hand", cursive';
const MASCOT = {hair: 'none', blushColor: '#FF7847'};
const HAIRY = {hair: 'spiky', hairColor: '#FF7847', hairShade: '#B9461C', hairShine: '#FFD0AE'};
window.ready = Promise.all(['800 60px "Bricolage Slam"', '800 60px "Shantell Hand"', '700 60px "Shantell Hand"'].map(f => document.fonts.load(f))).then(() => document.fonts.ready);
function rnd(a, b) { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; h ^= h >>> 16; return ((h >>> 0) % 100000) / 100000; }
function board(x, W, H, seed) {
  x.fillStyle = C.bg; x.fillRect(0, 0, W, H);
  const img = x.getImageData(0, 0, W, H), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const r = rnd(i + seed, 17), v = (r - 0.5) * 16; d[i] += v; d[i + 1] += v; d[i + 2] += v; }
  x.putImageData(img, 0, 0);
  const g = x.createRadialGradient(W / 2, H * 0.48, Math.min(W, H) * 0.2, W / 2, H / 2, Math.max(W, H) * 0.7); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.45)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
}
function sketchCircle(x, cx, cy, R, col, lw, seed, passes = 2) {
  x.strokeStyle = col; x.lineCap = 'round'; x.lineWidth = lw;
  for (let p = 0; p < passes; p++) { x.beginPath(); const a0 = rnd(seed, p) * 6.28, n = 90;
    for (let i = 0; i <= n; i++) { const a = a0 + i / n * Math.PI * 2.04, r = R * (1 + (rnd(seed + p, i) - 0.5) * 0.012 + 0.008 * Math.sin(a * 3 + p)); const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r; i ? x.lineTo(px, py) : x.moveTo(px, py); } x.stroke(); }
}
// a figure whose head (centre of the drawn head circle) lands at (hx, hy), at scale s px/cm
function figureAt(x, move, t, hx, hy, s, style, o = {}) {
  const p = K.sample(move, t); if (o.turn) K.xform(p, {turn: o.turn}); K.place(p, 0, 0);
  if (o.look) K.lookAt(p, o.look, 1);
  const hd = K.get(p, K.I.head), ht = K.get(p, K.I.headTop), c3 = [hd[0] + (ht[0] - hd[0]) * 0.52, hd[1] + (ht[1] - hd[1]) * 0.52, hd[2] + (ht[2] - hd[2]) * 0.52];
  const V = {x: hx - c3[0] * s, y: hy + c3[1] * s, s, yaw: o.yaw || 0};
  return K.draw(x, p, V, Object.assign({}, MASCOT, {shadow: false}, style), o.n || 3, null);
}
function pencil(x, tx, ty, ang, L, s) { K.pencil(x, tx, ty, ang, L, {s, ink: C.ink, bg: C.bg, color: '#FFD84D', thick: 1.3}); }
window.icon = (kind, size, type) => { // drawn in an 800×800 design space, rendered at size×size
  const c = document.getElementById('c'); c.width = c.height = size; const x = c.getContext('2d'); board(x, size, size, kind * 7);
  x.setTransform(size / 800, 0, 0, size / 800, 0, 0);
  x.save(); x.beginPath(); x.arc(400, 400, 400, 0, 7); x.clip();
  if (kind === 1 || kind === 4) { // the mascot's head and shoulders, winking (4: with orange hair)
    sketchCircle(x, 400, 400, 352, 'rgba(255,120,71,0.35)', 6, 11);
    figureAt(x, 'idle', 0.6, 400, 390, 10.5, Object.assign({width: 3.8, face: 'wink', gap: 0.6}, kind === 4 ? HAIRY : {}), {look: [-20, 160, 600]});
  } else if (kind === 2) { // being sketched: construction lines and the pencil still on the line
    x.strokeStyle = 'rgba(164,167,175,0.35)'; x.lineWidth = 3; x.setLineDash([14, 12]);
    x.beginPath(); x.arc(400, 400, 200, 0, 7); x.stroke(); x.beginPath(); x.moveTo(400, 160); x.lineTo(400, 640); x.moveTo(170, 412); x.lineTo(630, 412); x.stroke(); x.setLineDash([]);
    figureAt(x, 'idle', 0.6, 400, 400, 10.5, {width: 3.8, face: 'happy', gap: 0.6}, {look: [0, 160, 600]});
    pencil(x, 586, 520, -0.95, 330, 7.2);
    x.strokeStyle = 'rgba(243,239,230,0.55)'; x.lineWidth = 4; x.lineCap = 'round'; for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(614 + i * 14, 572 + i * 10); x.lineTo(646 + i * 14, 584 + i * 10); x.stroke(); }
  } else { // peeking over the edge, one eye winking, fingers on the ledge
    const ledge = 560;
    x.save(); x.beginPath(); x.rect(0, 0, 800, ledge); x.clip();
    figureAt(x, 'idle', 0.6, 400, 455, 11.5, {width: 3.8, face: {open: 1.15, curve: 0.85, wink: 1, browY: 0.5, wide: 1.1, gaze: [0.2, 0.25], blush: 0.6}, gap: 0.6}, {look: [40, 200, 600]});
    x.restore();
    x.fillStyle = '#20232A'; x.fillRect(0, ledge, 800, 240); x.strokeStyle = C.ink; x.lineWidth = 10; x.lineCap = 'round';
    x.beginPath(); for (let i = 0; i <= 16; i++) { const px = i * 50, py = ledge + (rnd(i, 3) - 0.5) * 3; i ? x.lineTo(px, py) : x.moveTo(px, py); } x.stroke();
    for (const hx of [262, 538]) { x.lineWidth = 9; x.fillStyle = C.bg; x.beginPath(); x.arc(hx, ledge - 4, 26, Math.PI, 0); x.fill(); x.stroke();
      for (let f = -1; f <= 1; f++) { x.beginPath(); x.moveTo(hx + f * 14, ledge - 14); x.lineTo(hx + f * 15, ledge + 16); x.stroke(); } }
  }
  x.restore();
  return type === 'png' ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.97);
};
window.preview = (urls) => new Promise(res => { const c = document.getElementById('c'); c.width = 2080; c.height = 620; const x = c.getContext('2d'); x.fillStyle = '#0E0F12'; x.fillRect(0, 0, 2080, 620);
  let n = 0; urls.forEach((u, i) => { const im = new Image(); im.onload = () => { x.save(); x.beginPath(); x.arc(260 + i * 520, 280, 220, 0, 7); x.clip(); x.drawImage(im, 40 + i * 520, 60, 440, 440); x.restore();
    x.fillStyle = '#A4A7AF'; x.font = '700 34px ' + FH; x.textAlign = 'center'; x.fillText(['1 · head', '2 · sketch', '3 · peek', '4 · head + hair'][i], 260 + i * 520, 560);
    x.save(); x.beginPath(); x.arc(470 + i * 520, 470, 40, 0, 7); x.clip(); x.drawImage(im, 430 + i * 520, 430, 80, 80); x.restore(); if (++n === urls.length) res(c.toDataURL('image/jpeg', 0.92)); }; im.src = u; }); });
window.banner = (type) => {
  const W = 2560, H = 1440, c = document.getElementById('c'); c.width = W; c.height = H; const x = c.getContext('2d'); board(x, W, H, 99);
  // faint doodles outside the safe area (seen on desktop and TV)
  x.save(); x.globalAlpha = 0.16;
  const doodles = [['wave', 1.4, 330, 300], ['point', 1.0, 2230, 330], ['cheer', 0.6, 520, 1180], ['shrug', 0.8, 2050, 1170], ['explain', 1.5, 260, 760], ['clap', 1.6, 2320, 760], ['walk', 0.3, 1000, 1240], ['write', 3.2, 1560, 230]];
  for (const [mv, t, hx, hy] of doodles) figureAt(x, mv, t, hx, hy, 1.15, {width: 3.3, face: 'happy'}, {turn: rnd(hx, 1) * 60 - 30});
  x.restore();
  x.save(); x.globalAlpha = 0.12; x.strokeStyle = C.ink; x.lineWidth = 3; x.lineCap = 'round';
  for (let k = 0; k < 7; k++) { const bx = 160 + k * 340 + rnd(k, 5) * 80, by = k % 2 ? 140 : 1310; x.beginPath(); for (let i = 0; i < 6; i++) { const px = bx + i * 18, py = by + (i % 2 ? 14 : -14); i ? x.lineTo(px, py) : x.moveTo(px, py); } x.stroke(); }
  x.restore();
  // the name: SKETCHY ST(stickman)CKMAN, the stickman standing in for the I
  const cap = 172; x.font = '800 ' + (cap / 0.72) + 'px ' + FS; x.textBaseline = 'alphabetic';
  const parts = ['SKETCHY', ' ', 'ST', 'I', 'CKMAN'], wI = 92, widths = parts.map(p => p === 'I' ? wI : x.measureText(p).width);
  const total = widths.reduce((a, b) => a + b, 0), x0 = W / 2 - total / 2, base = H / 2 + cap / 2;
  let cx = x0; const pos = [];
  parts.forEach((p, i) => { pos.push(cx); cx += widths[i]; });
  const word = (s, X, col) => { x.lineJoin = 'round'; x.lineWidth = 18; x.strokeStyle = '#0B0C0F'; x.strokeText(s, X, base); x.fillStyle = col; x.fillText(s, X, base); };
  word('SKETCHY', pos[0], C.accent); word('ST', pos[2], C.ink); word('CKMAN', pos[4], C.ink);
  // a rough marker underline under SKETCHY
  x.strokeStyle = C.accent; x.lineCap = 'round'; x.lineWidth = 12; x.beginPath(); const u0 = pos[0] + 6, u1 = pos[0] + widths[0] - 10;
  for (let i = 0; i <= 20; i++) { const px = u0 + (u1 - u0) * i / 20, py = base + 30 + Math.sin(i * 0.9) * 4 + (i / 20) * 6; i ? x.lineTo(px, py) : x.moveTo(px, py); } x.stroke();
  // the stickman as the I: standing on the baseline, a little taller than the caps, pencil in hand
  const s = (cap + 52) / 175, ix = pos[3] + wI / 2;
  const p = K.sample('idle', 0.6); K.place(p, 0, 0); K.lookAt(p, [10, 150, 500], 1);
  const V = {x: ix, y: base + 2, s, yaw: 0};
  K.draw(x, p, V, Object.assign({}, MASCOT, {width: 9, head: 18, face: 'happy', gap: 0.9, far: 0.9, shadow: false, props: [{type: 'pencil', hand: 'r', len: 26}]}), 2, null);
  return type === 'png' ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.97);
};
</script></body></html>`;
  const tmp = path.join(out, '.host.html'); fs.writeFileSync(tmp, host);
  const b = await chromium.launch(); const pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + tmp); await pg.evaluate(() => window.ready);
  const save = (name, url) => fs.writeFileSync(path.join(out, name), Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
  const icons = [];
  for (const [k, name] of [[1, 'icon-1-head'], [2, 'icon-2-sketch'], [3, 'icon-3-peek'], [4, 'icon-4-head-hair']]) {
    save(name + '.png', await pg.evaluate(([k, n]) => window.icon(k, n, 'png'), [k, SIZE]));
    const u = await pg.evaluate(([k, n]) => window.icon(k, n, 'jpg'), [k, SIZE]); save(name + '.jpg', u); icons.push(u); }
  save('icons-preview.jpg', await pg.evaluate(u => window.preview(u), icons));
  save('banner.png', await pg.evaluate(() => window.banner('png'))); save('banner.jpg', await pg.evaluate(() => window.banner('jpg')));
  await b.close(); fs.rmSync(tmp);
  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'ok ' + out);
})().catch(e => { console.error(e); process.exit(2); });
