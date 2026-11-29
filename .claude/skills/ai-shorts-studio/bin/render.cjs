#!/usr/bin/env node
// Render a video folder to MP4 (1080×1920, 30 fps, H.264 + AAC, loudness -14 LUFS).
//   node bin/render.cjs <video_dir> [--quality preview|final] [--workers 3]
//                       [--music bed.mp3 --music-db -22] [--no-sfx] [--force] [--from 0 --to 5]
// preview = 540×960 fast draft; final = 1080×1920 high quality. Output: <video_dir>/out/<quality>.mp4
const fs = require('fs');
const path = require('path');
const {spawn, spawnSync} = require('child_process');
const {chromium} = require('playwright');
const {SKILL, loadVideo, launchOptions, bootPage} = require('./lib.cjs');

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const flag = k => process.argv.includes(k);

function ffmpeg(args, input) {
  return new Promise((res, rej) => {
    const p = spawn('ffmpeg', ['-v', 'error', '-y', ...args], {stdio: [input ? 'pipe' : 'ignore', 'inherit', 'inherit']});
    p.on('exit', c => c === 0 ? res() : rej(new Error('ffmpeg exited ' + c)));
    if (input) input(p.stdin);
  });
}

(async () => {
  const dir = process.argv[2]; if (!dir) { console.error('usage: node bin/render.cjs <video_dir> [--quality preview|final]'); process.exit(2); }
  const quality = arg('--quality', 'preview'); const final = quality === 'final';
  const width = final ? 1080 : 540; const fps = 30; const workers = +arg('--workers', final ? 3 : 2);
  const v = loadVideo(dir); const out = path.join(v.vd, 'out'); const tmp = path.join(out, 'tmp-' + quality);
  fs.mkdirSync(tmp, {recursive: true});
  const browser = await chromium.launch(launchOptions());
  const t0 = Date.now();
  try {
    const {page: p0} = await bootPage(browser, v, width);
    const rep = await p0.evaluate(() => ShortsEngine.qa());
    if (rep.errors.length && !flag('--force')) { console.error('QA errors, fix them or pass --force:'); rep.errors.forEach(e => console.error('  ✗ ' + e)); process.exit(1); }
    const duration = rep.duration; const events = await p0.evaluate(() => ShortsEngine.events());
    await p0.close();
    const from = +arg('--from', 0), to = Math.min(+arg('--to', duration), duration);
    const f0 = Math.floor(from * fps), f1 = Math.ceil(to * fps); const total = f1 - f0;
    const per = Math.ceil(total / workers); const segs = [];
    let done = 0; const tick = setInterval(() => process.stdout.write(`\rframes ${done}/${total}`), 1000);
    await Promise.all(Array.from({length: workers}, async (_, w) => {
      const a = f0 + w * per, b = Math.min(f1, a + per); if (a >= b) return;
      const seg = path.join(tmp, `seg${w}.mp4`); segs[w] = seg;
      const {page} = await bootPage(browser, v, width);
      const codecIn = final ? 'png' : 'mjpeg';
      await ffmpeg(['-f', 'image2pipe', '-framerate', String(fps), '-c:v', codecIn, '-i', '-', '-c:v', 'libx264', '-preset', final ? 'medium' : 'veryfast', '-crf', final ? '19' : '23', ...(final ? ['-tune', 'animation'] : []), '-pix_fmt', 'yuv420p', '-r', String(fps), seg], async stdin => {
        for (let f = a; f < b; f++) {
          const url = await page.evaluate(([t, ty]) => window.frame(t, ty, .93), [f / fps, final ? 'image/png' : 'image/jpeg']);
          const buf = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
          if (!stdin.write(buf)) await new Promise(r => stdin.once('drain', r));
          done++;
        }
        stdin.end();
      });
      await page.close();
    }));
    clearInterval(tick); process.stdout.write(`\rframes ${total}/${total}\n`);
    const list = path.join(tmp, 'list.txt'); fs.writeFileSync(list, segs.filter(Boolean).map(s => `file '${s}'`).join('\n'));
    const video = path.join(tmp, 'video.mp4'); await ffmpeg(['-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', video]);

    // audio: voice + synthesised sound design (+ optional ducked music), loudness-normalised
    const voice = path.join(v.vd, v.words.audio || 'vo.mp3');
    const evFile = path.join(tmp, 'events.json'); fs.writeFileSync(evFile, JSON.stringify(events.filter(e => e.t >= from && e.t < to).map(e => ({...e, t: e.t - from}))));
    const sfx = path.join(tmp, 'sfx.wav');
    if (!flag('--no-sfx')) { const r = spawnSync('python3', ['-I', path.join(SKILL, 'bin', 'sfx.py'), evFile, String(to - from), sfx], {stdio: 'inherit'}); if (r.status) throw new Error('sfx.py failed'); }
    const music = arg('--music'); const mdb = +arg('--music-db', -22);
    const inputs = ['-ss', String(from), '-t', String(to - from), '-i', voice];
    let fc = '[0:a]aresample=48000,aformat=channel_layouts=stereo,apad[vo]'; let mixIn = '[vo]'; let n = 1;
    if (!flag('--no-sfx')) { inputs.push('-i', sfx); fc += `;[${n}:a]aresample=48000,aformat=channel_layouts=stereo,volume=0.5[sx]`; mixIn += '[sx]'; n++; }
    if (music) { inputs.push('-stream_loop', '-1', '-i', music); fc += `;[${n}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${Math.pow(10, mdb / 20).toFixed(3)}[mu];[vo]asplit=2[vo][vk];[mu][vk]sidechaincompress=threshold=0.03:ratio=8:attack=20:release=300[md]`; mixIn += '[md]'; n++; }
    fc += `;${mixIn}amix=inputs=${n}:normalize=0:duration=first,loudnorm=I=-14:TP=-1.5:LRA=11[a]`;
    const audio = path.join(tmp, 'audio.m4a');
    await ffmpeg([...inputs, '-filter_complex', fc, '-map', '[a]', '-t', String(to - from), '-c:a', 'aac', '-b:a', '192k', audio]);
    const dst = path.join(out, `${quality}.mp4`);
    await ffmpeg(['-i', video, '-i', audio, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'copy', '-shortest', '-movflags', '+faststart', dst]);
    fs.rmSync(tmp, {recursive: true, force: true});
    console.log(`${dst}  (${width}×${Math.round(width * 16 / 9)}, ${(to - from).toFixed(2)}s, rendered in ${((Date.now() - t0) / 1000).toFixed(0)}s)`);
    if (rep.warnings.length) console.log(`${rep.warnings.length} QA warning(s): run bin/qa.cjs to see them`);
  } finally { await browser.close(); }
})().catch(e => { console.error('\n' + (e.stack || e)); process.exit(2); });
