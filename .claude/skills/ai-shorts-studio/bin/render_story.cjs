#!/usr/bin/env node
// Render a stickman story (stories/<name>/story.js) to MP4: 1080×1920, 30 fps, H.264 + AAC.
//   node bin/render_story.cjs <story_dir> <out.mp4> [--global PencilLove] [--file story.js] [--data words.json] [--vo vo.mp3]
//        [--workers 3] [--music bed.mp3 --music-db -20] [--from 0 --to 10] [--preview] [--scale 1.3333 --fps 60 --crf 14]
//        [--scripts engine/vendor/three-r149.min.js]  (extra libraries, loaded before the engine; --file takes a comma list) [--jpeg]
// --scale renders the 1080×1920 design at a higher resolution (1.3333 = 1440×2560); --fps 60 for smoother motion.
// The story registers window.<global> = {init(lib, penFont, data), frame(ctx, t), duration, events}.
// Sound: the story's events are synthesised by bin/sfx.py and ducked under the voiceover (--vo);
// add music with --music. The house fonts (engine/fonts) are loaded before the first frame.
const fs = require('fs'), path = require('path'), {spawn, spawnSync} = require('child_process');
const {chromium} = require('playwright');
const SKILL = path.resolve(__dirname, '..');
// <script> tags for: extra libraries (--scripts, paths from the skill folder), the engine, then the story's files (--file a.js,b.js)
const scriptTags = dir => [...(arg('--scripts') ? arg('--scripts').split(',').map(f => path.join(SKILL, f)) : []), path.join(SKILL, 'engine/stickman.js'),
  ...arg('--file', 'story.js').split(',').map(f => path.join(dir, f))].map(f => `<script>${fs.readFileSync(f, 'utf8').replace(/<\/script/gi, '<\\/script')}</script>`).join('\n');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const flag = k => process.argv.includes(k);
const ffmpeg = (args, feed) => new Promise((res, rej) => { const p = spawn('ffmpeg', ['-v', 'error', '-y', ...args], {stdio: [feed ? 'pipe' : 'ignore', 'inherit', 'inherit']}); p.on('exit', c => c ? rej(new Error('ffmpeg ' + c)) : res()); if (feed) feed(p.stdin); });
(async () => {
  const dir = path.resolve(process.argv[2]), out = path.resolve(process.argv[3]);
  if (!process.argv[3]) { console.error('usage: node bin/render_story.cjs <story_dir> <out.mp4>'); process.exit(2); }
  const G = arg('--global', 'PencilLove'), workers = +arg('--workers', 3), preview = flag('--preview'), fps = +arg('--fps', 30), SC = +arg('--scale', 1), crf = arg('--crf', '18');
  const CW = Math.round(1080 * SC / 2) * 2, CH = Math.round(1920 * SC / 2) * 2;
  const tmp = out + '.tmp'; fs.mkdirSync(tmp, {recursive: true});
  const lib = fs.readFileSync(path.join(SKILL, 'motion/library.json'), 'utf8'), pen = fs.readFileSync(path.join(SKILL, 'motion/pen-readability.json'), 'utf8');
  const data = arg('--data') ? fs.readFileSync(path.resolve(arg('--data')), 'utf8') : 'null';
  const fontDir = path.join(SKILL, 'engine/fonts'), fontCss = fs.readFileSync(path.join(fontDir, 'fonts.css'), 'utf8').replace(/url\('([^']+)'\)/g, (m, f) => `url('file://${path.join(fontDir, f)}')`);
  const host = `<!doctype html><html><head><style>${fontCss}</style></head><body style="margin:0;background:#17191E"><canvas id=c width=${CW} height=${CH}></canvas>
${scriptTags(dir)}
<script>const S = window['${G}']; const cv = document.getElementById('c'), x = cv.getContext('2d');
const fontsReady = document.fonts ? Promise.all(['800 60px "Shantell Hand"', '700 60px "Shantell Hand"', '800 60px "Bricolage Slam"', '700 60px "Caveat"', '600 40px "JetBrains Mono"'].map(f => document.fonts.load(f))).then(() => document.fonts.ready) : Promise.resolve();
window.ready = fontsReady.then(() => { const info = S.init(${lib}, ${pen}, ${data}); window.info = {duration: info.duration, events: info.events}; return window.info; });
window.frameAt = (t, type) => { x.setTransform(${SC}, 0, 0, ${SC}, 0, 0); S.frame(x, t); return cv.toDataURL(type, 0.96); };</script></body></html>`;
  const hostFile = path.join(tmp, 'host.html'); fs.writeFileSync(hostFile, host);
  const browser = await chromium.launch(); const t0 = Date.now();
  try {
    const p0 = await browser.newPage(); p0.on('pageerror', e => console.error('page error:', e.message));
    await p0.goto('file://' + hostFile); const info = await p0.evaluate(() => window.ready); await p0.close();
    const from = +arg('--from', 0), to = Math.min(+arg('--to', info.duration), info.duration), f0 = Math.floor(from * fps), f1 = Math.floor(to * fps), total = f1 - f0;
    const per = Math.ceil(total / workers), segs = []; let done = 0; const timer = setInterval(() => process.stdout.write(`\rframes ${done}/${total}`), 1000);
    await Promise.all(Array.from({length: workers}, async (_, w) => {
      const a = f0 + w * per, b = Math.min(f1, a + per); if (a >= b) return;
      const seg = path.join(tmp, `seg${w}.mp4`); segs[w] = seg;
      const page = await browser.newPage(); page.on('pageerror', e => console.error('page error:', e.message)); await page.goto('file://' + hostFile); await page.evaluate(() => window.ready);
      const jpeg = preview || flag('--jpeg'), type = jpeg ? 'image/jpeg' : 'image/png'; // --jpeg: much faster frame encoding for heavy WebGL scenes
      await ffmpeg(['-f', 'image2pipe', '-framerate', String(fps), '-c:v', jpeg ? 'mjpeg' : 'png', '-i', '-', ...(preview ? ['-vf', 'scale=540:960'] : []),
        '-c:v', 'libx264', '-preset', preview ? 'veryfast' : 'slow', '-crf', preview ? '24' : crf, '-tune', 'animation', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
        '-g', String(Math.round(fps / 2)), '-bf', '2', '-flags', '+cgop', '-r', String(fps), seg], async stdin => {
        for (let f = a; f < b; f++) {
          const url = await page.evaluate(([t, ty]) => window.frameAt(t, ty), [f / fps, type]);
          const buf = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'); if (!stdin.write(buf)) await new Promise(r => stdin.once('drain', r)); done++;
        }
        stdin.end();
      });
      await page.close();
    }));
    clearInterval(timer); process.stdout.write(`\rframes ${total}/${total}\n`);
    const list = path.join(tmp, 'list.txt'); fs.writeFileSync(list, segs.filter(Boolean).map(s => `file '${s}'`).join('\n'));
    const video = path.join(tmp, 'video.mp4'); await ffmpeg(['-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', video]);
    const evFile = path.join(tmp, 'events.json'); fs.writeFileSync(evFile, JSON.stringify(info.events.filter(e => e.t >= from && e.t < to).map(e => ({...e, t: e.t - from}))));
    const sfx = path.join(tmp, 'sfx.wav'); const r = spawnSync('python3', ['-I', path.join(SKILL, 'bin', 'sfx.py'), evFile, String(to - from), sfx], {stdio: 'inherit'}); if (r.status) throw new Error('sfx.py failed');
    const music = arg('--music'), mdb = +arg('--music-db', -20), vo = arg('--vo');
    const inputs = ['-i', sfx]; let fc, mix, n = 1, k = 1;
    if (vo) { // the voice leads; effects sit under it and duck while it speaks
      inputs.push('-ss', String(from), '-t', String(to - from), '-i', path.resolve(vo)); k++;
      fc = '[0:a]aresample=48000,aformat=channel_layouts=stereo,volume=0.5[sx0];[1:a]aresample=48000,aformat=channel_layouts=stereo,apad,asplit=2[vo][vsc]' +
        ';[sx0][vsc]sidechaincompress=threshold=0.025:ratio=9:attack=5:release=320[sx]'; mix = '[vo][sx]'; n = 2;
    } else { fc = '[0:a]aresample=48000,aformat=channel_layouts=stereo,volume=0.9[sx]'; mix = '[sx]'; }
    if (music) { inputs.push('-stream_loop', '-1', '-i', music); fc += `;[${k}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${Math.pow(10, mdb / 20).toFixed(3)},afade=t=out:st=${Math.max(0, to - from - 2)}:d=2[mu]`; mix += '[mu]'; n++; }
    fc += `;${mix}amix=inputs=${n}:normalize=0:duration=first,loudnorm=I=${vo ? -14 : -15}:TP=-1.5:LRA=11,aresample=48000[a]`; // loudnorm runs at 192 kHz: back to 48 kHz for players
    const audio = path.join(tmp, 'audio.m4a'); await ffmpeg([...inputs, '-filter_complex', fc, '-map', '[a]', '-t', String(to - from), '-c:a', 'aac', '-b:a', '320k', '-ar', '48000', audio]);
    await ffmpeg(['-i', video, '-i', audio, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'copy', '-shortest', '-movflags', '+faststart', out]);
    fs.rmSync(tmp, {recursive: true, force: true});
    console.log(`${out}  (${preview ? '540×960' : CW + '×' + CH}, ${fps} fps, ${(to - from).toFixed(1)} s, ${((Date.now() - t0) / 1000).toFixed(0)} s to render)`);
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(2); });
