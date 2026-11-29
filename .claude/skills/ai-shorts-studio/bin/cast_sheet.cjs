#!/usr/bin/env node
// Character sheet for a two-character stickman Short: turnaround, expressions, key poses and a
// floor-contact strip per character, drawn with the real engine (so the sheet matches the video).
//   node bin/cast_sheet.cjs <short.js> <out.png> --cast cast.json
// cast.json: [{"name": "FABLE", "sub": "Claude Fable 5.2", "note": "...", "color": "#E07A4F",
//              "style": {"hair": "fableSpikes", "hairColor": "#E07A4F"}}, ...]
const fs = require('fs'), path = require('path');
const {chromium} = require('playwright');
const SKILL = path.resolve(__dirname, '..');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
(async () => {
  const shortJs = path.resolve(process.argv[2]), out = path.resolve(process.argv[3]), cast = JSON.parse(fs.readFileSync(arg('--cast'), 'utf8'));
  const lib = fs.readFileSync(path.join(SKILL, 'motion/library.json'), 'utf8');
  const fontDir = path.join(SKILL, 'engine/fonts'), fontCss = fs.readFileSync(path.join(fontDir, 'fonts.css'), 'utf8').replace(/url\('([^']+)'\)/g, (m, f) => `url('file://${path.join(fontDir, f)}')`);
  const W = 2160, rowH = 1060, H = 210 + rowH * cast.length + 60;
  const host = `<!doctype html><html><head><style>${fontCss}</style></head><body style="margin:0"><canvas id=c width=${W} height=${H}></canvas>
<script>${fs.readFileSync(path.join(SKILL, 'engine/stickman.js'), 'utf8')}</script><script>${fs.readFileSync(shortJs, 'utf8')}</script>
<script>
window.ready = Promise.all(['800 60px "Bricolage Slam"', '800 60px "Shantell Hand"'].map(f => document.fonts.load(f))).then(() => document.fonts.ready);
window.draw = (cast) => {
  const K = window.Stickman; K.load(${lib}); const c = document.getElementById('c'), x = c.getContext('2d');
  const FS = '"Bricolage Slam", Impact, sans-serif', FH = '"Shantell Hand", cursive';
  x.fillStyle = '#17191E'; x.fillRect(0, 0, ${W}, ${H});
  const T = (s, X, Y, size, col, font = FS, al = 'left', w = 800) => { x.font = w + ' ' + size + 'px ' + font; x.textAlign = al; x.fillStyle = col; x.fillText(s, X, Y); };
  T('THE CAST', 80, 120, 92, '#F3EFE6'); T('mocap-traced stickmen · feet planted by the foot planner · drawn by stickman.js', 80, 172, 34, '#A4A7AF', FH, 'left', 700);
  const floor = (X0, X1, Y) => { x.strokeStyle = '#4A505C'; x.lineWidth = 3; x.beginPath(); x.moveTo(X0, Y + 1); x.lineTo(X1, Y + 1); x.stroke(); };
  const pose = (move, t, turn, mirror) => { const p = K.sample(move, t); K.xform(p, {mirror, turn}); K.place(p, 0, 0); return p; };
  cast.forEach((ch, r) => {
    const y0 = 210 + r * ${rowH};
    x.strokeStyle = '#2E323B'; x.lineWidth = 2; x.strokeRect(40, y0, ${W} - 80, ${rowH} - 30);
    T(ch.name, 80, y0 + 96, 86, ch.color); T(ch.sub, 80, y0 + 146, 36, '#F3EFE6', FH, 'left', 800); T(ch.note, 80, y0 + 192, 30, '#A4A7AF', FH, 'left', 700);
    const st = Object.assign({face: 'happy'}, ch.style);
    // turnaround
    T('TURNAROUND', 80, y0 + 262, 26, '#6E727C'); const gy = y0 + 640;
    [0, 40, 90, 170].forEach((yaw, i) => { const V = {x: 190 + i * 210, y: gy, s: 2.0, yaw}; floor(V.x - 90, V.x + 90, gy); K.draw(x, pose('idle', 0.6, 0), V, Object.assign({}, st, {face: yaw > 120 ? 'neutral' : 'happy'}), 3, null); T(yaw + '°', V.x, gy + 40, 24, '#6E727C', FH, 'center'); });
    // expressions (heads only: draw the figure big, clipped to the head)
    T('EXPRESSIONS', 1000, y0 + 262, 26, '#6E727C');
    (ch.faces || ['happy', 'proud', 'smug', 'surprised', 'shocked', 'nervous', 'cry', 'joy']).forEach((f, i) => {
      const cx = 1080 + (i % 4) * 240, cy = y0 + 370 + Math.floor(i / 4) * 214, V = {x: cx, y: cy + 165 * 4.3, s: 4.3, yaw: 25};
      x.save(); x.beginPath(); x.arc(cx, cy - 4, 92, 0, 7); x.clip(); x.fillStyle = '#1D2027'; x.fillRect(cx - 100, cy - 100, 200, 200);
      const p = pose('idle', 0.6, 0); K.lookAt(p, [-60, 160, 400], 1); K.draw(x, p, V, Object.assign({}, st, {face: f, shadow: false}), 5, null); x.restore();
      T(f, cx, cy + 116, 24, '#A4A7AF', FH, 'center');
    });
    // key poses
    T('KEY POSES', 80, y0 + 750, 26, '#6E727C'); const py = y0 + 990;
    (ch.poses || [['point', 1.0], ['cheer', 0.6], ['shrug', 0.8], ['point_up', 0.9], ['explain', 1.5], ['sad', 2.5], ['wave', 1.4]]).forEach(([mv, t], i) => {
      const V = {x: 170 + i * 190, y: py, s: 1.25, yaw: 0}; floor(V.x - 80, V.x + 80, py);
      K.draw(x, pose(mv, t, ch.turn || 0, !!ch.mirror), V, Object.assign({}, st, {face: mv === 'sad' ? 'sad' : mv === 'shrug' ? 'skeptical' : 'happy'}), 7, null); T(mv.replace('_', ' '), V.x, py + 34, 22, '#6E727C', FH, 'center');
    });
    // floor contact: a walk cycle, each sole on the line
    T('FLOOR CONTACT (walk, every 1/6 cycle)', 1440, y0 + 750, 26, '#6E727C'); const wy = y0 + 990, m = K.info('walk'), n = m.n;
    for (let k = 0; k < 6; k++) { const p = K.sample('walk', (k / 6) * n / 30); K.xform(p, {turn: 90}); K.place(p, 0, 0); const V = {x: 1500 + k * 100, y: wy, s: 1.25, yaw: 0};
      if (k === 0) floor(1430, 2080, wy); K.draw(x, p, V, Object.assign({}, st, {face: 'happy'}), 9 + k, null); }
  });
  return c.toDataURL('image/png');
};</script></body></html>`;
  const tmp = out + '.host.html'; fs.writeFileSync(tmp, host);
  const b = await chromium.launch(); const pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + tmp); await pg.evaluate(() => window.ready);
  const url = await pg.evaluate(c => window.draw(c), cast); await b.close(); fs.rmSync(tmp);
  fs.writeFileSync(out, Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'ok ' + out);
})().catch(e => { console.error(e); process.exit(2); });
