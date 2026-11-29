#!/usr/bin/env node
// QA a video before rendering: layout, safe zones, overlaps, text fit, dead air, frame-0 hook,
// plus a contact sheet (one image) of the key moments.
//   node bin/qa.cjs <video_dir> [--times 0,2.5,7]
// Writes <video_dir>/out/qa.json and <video_dir>/out/sheet.jpg. Exit code 1 if there are errors.
const fs = require('fs');
const path = require('path');
const {chromium} = require('playwright');
const {loadVideo, launchOptions, bootPage} = require('./lib.cjs');

(async () => {
  const dir = process.argv[2]; if (!dir) { console.error('usage: node bin/qa.cjs <video_dir>'); process.exit(2); }
  const ti = process.argv.indexOf('--times');
  const v = loadVideo(dir); const out = path.join(v.vd, 'out'); fs.mkdirSync(out, {recursive: true});
  const browser = await chromium.launch(launchOptions());
  try {
    const {page} = await bootPage(browser, v, 540);
    const rep = await page.evaluate(() => ShortsEngine.qa());
    let times;
    if (ti > 0) times = process.argv[ti + 1].split(',').map(Number);
    else {
      times = [0];
      rep.scenes.forEach(s => { const d = s.t1 - s.t0; times.push(+(s.t0 + Math.min(1.5, d * .55)).toFixed(2)); if (d > 3.2) times.push(+(s.t1 - .25).toFixed(2)); });
      times = [...new Set(times)].filter(t => t < rep.duration);
    }
    const sheet = await page.evaluate(([ts]) => ShortsEngine.sheet(ts, 4, 270), [times]);
    fs.writeFileSync(path.join(out, 'sheet.jpg'), Buffer.from(sheet.split(',')[1], 'base64'));
    fs.writeFileSync(path.join(out, 'qa.json'), JSON.stringify(rep, null, 1));
    console.log(`duration ${rep.duration}s · ${rep.scenes.length} scenes`);
    rep.scenes.forEach(s => console.log(`  ${s.id.padEnd(12)} ${String(s.chapter || '').padEnd(8)} ${s.t0.toFixed(2)}–${s.t1.toFixed(2)}  ${s.transition}`));
    if (rep.errors.length) { console.log(`\nERRORS (${rep.errors.length}):`); rep.errors.forEach(e => console.log('  ✗ ' + e)); }
    if (rep.warnings.length) { console.log(`\nwarnings (${rep.warnings.length}):`); rep.warnings.forEach(e => console.log('  ! ' + e)); }
    if (rep.info.length) { console.log(`\nnotes:`); rep.info.forEach(e => console.log('  · ' + e)); }
    console.log(`\nsheet: ${path.join(out, 'sheet.jpg')}`);
    process.exitCode = rep.errors.length ? 1 : 0;
  } finally { await browser.close(); }
})().catch(e => { console.error(e.message || e); process.exit(2); });
