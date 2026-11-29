#!/usr/bin/env node
// Render a Short's cover (thumbnail) from its module's thumbnail(ctx), drawn in the 1080×1920 design space.
//   node bin/thumbnail.cjs <dir> <out_prefix> --global FableVsAstra [--file short.js] [--data words.json] [--width 1080]
// Writes <out_prefix>.png and <out_prefix>.jpg (quality 0.95; YouTube takes up to 2 MB).
const fs = require('fs'), path = require('path');
const {chromium} = require('playwright');
const SKILL = path.resolve(__dirname, '..');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
(async () => {
  const dir = path.resolve(process.argv[2]), out = path.resolve(process.argv[3]), G = arg('--global'), Wd = +arg('--width', 1080), Hd = Math.round(Wd * 16 / 9);
  const lib = fs.readFileSync(path.join(SKILL, 'motion/library.json'), 'utf8'), pen = fs.readFileSync(path.join(SKILL, 'motion/pen-readability.json'), 'utf8');
  const data = arg('--data') ? fs.readFileSync(path.resolve(arg('--data')), 'utf8') : 'null';
  const fontDir = path.join(SKILL, 'engine/fonts'), fontCss = fs.readFileSync(path.join(fontDir, 'fonts.css'), 'utf8').replace(/url\('([^']+)'\)/g, (m, f) => `url('file://${path.join(fontDir, f)}')`);
  const host = `<!doctype html><html><head><style>${fontCss}</style></head><body style="margin:0"><canvas id=c width=${Wd} height=${Hd}></canvas>
<script>${fs.readFileSync(path.join(SKILL, 'engine/stickman.js'), 'utf8')}</script><script>${fs.readFileSync(path.join(dir, arg('--file', 'short.js')), 'utf8')}</script>
<script>const S = window['${G}'];
window.ready = Promise.all(['800 60px "Shantell Hand"', '700 60px "Shantell Hand"', '800 60px "Bricolage Slam"'].map(f => document.fonts.load(f))).then(() => document.fonts.ready).then(() => { S.init(${lib}, ${pen}, ${data}); });
window.shot = (type) => { const c = document.getElementById('c'), x = c.getContext('2d'); x.setTransform(${Wd} / 1080, 0, 0, ${Wd} / 1080, 0, 0); S.thumbnail(x); return type === 'png' ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.95); };</script></body></html>`;
  const tmp = out + '.host.html'; fs.writeFileSync(tmp, host);
  const b = await chromium.launch(); const pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + tmp); await pg.evaluate(() => window.ready);
  for (const ty of ['png', 'jpg']) { const u = await pg.evaluate(t => window.shot(t), ty); fs.writeFileSync(out + '.' + ty, Buffer.from(u.slice(u.indexOf(',') + 1), 'base64')); }
  await b.close(); fs.rmSync(tmp);
  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : `ok ${out}.png/.jpg (${Wd}×${Hd})`);
})().catch(e => { console.error(e); process.exit(2); });
