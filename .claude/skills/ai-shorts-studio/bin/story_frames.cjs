#!/usr/bin/env node
// Render chosen moments of a stickman story or Short into one contact sheet, for checking motion.
//   node bin/story_frames.cjs <dir> <out.jpg> --times 1.2,3.4,5 [--global FableVsAstra] [--file short.js]
//        [--data words.json] [--cols 5] [--scale 0.3] [--crop x,y,w,h]   (crop in full-frame px)
//        [--scripts engine/vendor/three-r149.min.js]  (extra libraries; --file takes a comma list)
//        [--rs 1.3333]  (render each frame at this scale, e.g. 1440×2560, before cropping/scaling into the sheet)
// Prints any page errors. With --crop the sheet shows that region of each frame at --scale.
const fs = require('fs'), path = require('path');
const {chromium} = require('playwright');
const SKILL = path.resolve(__dirname, '..');
// <script> tags for: extra libraries (--scripts, paths from the skill folder), the engine, then the story's files (--file a.js,b.js)
const scriptTags = dir => [...(arg('--scripts') ? arg('--scripts').split(',').map(f => path.join(SKILL, f)) : []), path.join(SKILL, 'engine/stickman.js'),
  ...arg('--file', 'story.js').split(',').map(f => path.join(dir, f))].map(f => `<script>${fs.readFileSync(f, 'utf8').replace(/<\/script/gi, '<\\/script')}</script>`).join('\n');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
(async () => {
  const dir = path.resolve(process.argv[2]), out = path.resolve(process.argv[3]);
  const G = arg('--global', 'PencilLove'), times = arg('--times', '0').split(',').map(Number), cols = +arg('--cols', 5), scale = +arg('--scale', 0.3);
  const crop = arg('--crop') ? arg('--crop').split(',').map(Number) : [0, 0, 1080, 1920], RS = +arg('--rs', 1);
  const lib = fs.readFileSync(path.join(SKILL, 'motion/library.json'), 'utf8'), pen = fs.readFileSync(path.join(SKILL, 'motion/pen-readability.json'), 'utf8');
  const data = arg('--data') ? fs.readFileSync(path.resolve(arg('--data')), 'utf8') : 'null';
  const fontDir = path.join(SKILL, 'engine/fonts'), fontCss = fs.readFileSync(path.join(fontDir, 'fonts.css'), 'utf8').replace(/url\('([^']+)'\)/g, (m, f) => `url('file://${path.join(fontDir, f)}')`);
  const cw = Math.round(crop[2] * scale), ch = Math.round(crop[3] * scale), rows = Math.ceil(times.length / cols);
  const host = `<!doctype html><html><head><style>${fontCss}</style></head><body style="margin:0;background:#000"><canvas id=c width=${Math.round(1080 * RS)} height=${Math.round(1920 * RS)} style="display:none"></canvas><canvas id=s width=${cw * cols} height=${(ch + 22) * rows}></canvas>
${scriptTags(dir)}
<script>const S = window['${G}'];
window.ready = (document.fonts ? Promise.all(['800 60px "Shantell Hand"', '700 60px "Shantell Hand"', '800 60px "Bricolage Slam"', '600 40px "JetBrains Mono"'].map(f => document.fonts.load(f))).then(() => document.fonts.ready) : Promise.resolve())
  .then(() => { S.init(${lib}, ${pen}, ${data}); });
window.sheet = (times) => { const c = document.getElementById('c'), x = c.getContext('2d'), s = document.getElementById('s'), y = s.getContext('2d');
  y.fillStyle = '#000'; y.fillRect(0, 0, s.width, s.height);
  times.forEach((t, i) => { x.setTransform(${RS}, 0, 0, ${RS}, 0, 0); S.frame(x, t); x.setTransform(1, 0, 0, 1, 0, 0); const cx = (i % ${cols}) * ${cw}, cy = Math.floor(i / ${cols}) * (${ch} + 22);
    y.drawImage(c, ${crop[0] * RS}, ${crop[1] * RS}, ${crop[2] * RS}, ${crop[3] * RS}, cx, cy + 22, ${cw}, ${ch}); y.fillStyle = '#FFD84D'; y.font = '600 15px monospace'; y.fillText(t.toFixed(2) + ' s', cx + 6, cy + 16);
    y.strokeStyle = '#333'; y.strokeRect(cx + 0.5, cy + 22.5, ${cw} - 1, ${ch} - 1); });
  return s.toDataURL('image/jpeg', 0.88); };</script></body></html>`;
  const tmp = out + '.host.html'; fs.writeFileSync(tmp, host);
  const browser = await chromium.launch(); const page = await browser.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('file://' + tmp); await page.evaluate(() => window.ready);
  const url = await page.evaluate(ts => window.sheet(ts), times);
  fs.writeFileSync(out, Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')); await browser.close(); fs.rmSync(tmp);
  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'ok ' + out);
})().catch(e => { console.error(e); process.exit(2); });
