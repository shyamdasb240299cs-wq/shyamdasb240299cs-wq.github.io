#!/usr/bin/env node
// Automated motion and layout QA for a stickman Short that exposes debug.REG / debug.pose (see shorts/fable-vs-astra).
//   node bin/qa_short.cjs <dir> --global FableVsAstra --file short.js --data words.json [--step 0.1]
// Checks every step: hands or heads covering labels and props; labels outside the frame; feet below the floor;
// planted feet sliding. Prints a summary (and writes the groups to --out <file.json> if given).
const fs = require('fs'), path = require('path');
const {chromium} = require('playwright');
const SKILL = path.resolve(__dirname, '..');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
(async () => {
  const dir = path.resolve(process.argv[2]), G = arg('--global'), step = +arg('--step', 0.1);
  const lib = fs.readFileSync(path.join(SKILL, 'motion/library.json'), 'utf8'), pen = fs.readFileSync(path.join(SKILL, 'motion/pen-readability.json'), 'utf8');
  const data = fs.readFileSync(path.resolve(arg('--data')), 'utf8');
  const fontDir = path.join(SKILL, 'engine/fonts'), fontCss = fs.readFileSync(path.join(fontDir, 'fonts.css'), 'utf8').replace(/url\('([^']+)'\)/g, (m, f) => `url('file://${path.join(fontDir, f)}')`);
  const host = `<!doctype html><html><head><style>${fontCss}</style></head><body><canvas id=c width=1080 height=1920></canvas>
<script>${fs.readFileSync(path.join(SKILL, 'engine/stickman.js'), 'utf8')}</script><script>${fs.readFileSync(path.join(dir, arg('--file', 'short.js')), 'utf8')}</script>
<script>const S = window['${G}'];
window.ready = (document.fonts ? Promise.all(['800 60px "Shantell Hand"', '800 60px "Bricolage Slam"', '600 40px "JetBrains Mono"'].map(f => document.fonts.load(f))).then(() => document.fonts.ready) : Promise.resolve()).then(() => S.init(${lib}, ${pen}, ${data}));
window.run = (step) => {
  const K = window.Stickman, D = S.debug, x = document.getElementById('c').getContext('2d'), out = [];
  const J = n => K.I[n], lastSole = {};
  for (let t = 0; t < S.duration - 1e-3; t += step) {
    D.REG.on = true; D.REG.items = []; S.frame(x, t); D.REG.on = false;
    const V = D.REG.view, sc = D.REG.scene; if (!V) continue;
    for (const who of ['a', 'f']) {
      const p = D.pose(who, sc, t, K.newPose()), pr = K.project(p, V), pt = n => [pr[J(n) * 3], pr[J(n) * 3 + 1]];
      const hands = ['lWrist', 'lFinger', 'rWrist', 'rFinger'].map(n => [n, pt(n)]), h = D.headCircle(p, V);
      for (const it of D.REG.items) {
        const m = 4;
        for (const [n, q] of hands) if (q[0] > it.x0 - m && q[0] < it.x1 + m && q[1] > it.y0 - m && q[1] < it.y1 + m) out.push({t: +t.toFixed(2), sc, who, what: n + ' over ' + it.kind + ' "' + it.label + '"'});
        const cx = Math.max(it.x0, Math.min(h.x, it.x1)), cy = Math.max(it.y0, Math.min(h.y, it.y1));
        if (Math.hypot(h.x - cx, h.y - cy) < h.r * 1.25) out.push({t: +t.toFixed(2), sc, who, what: 'head near ' + it.kind + ' "' + it.label + '"'});
      }
      if (sc !== 'B') for (const sd of ['l', 'r']) { // feet: on the floor, and still while planted
        const so = K.soleOf(p, sd), low = Math.min(so.heel[1], so.ball[1], so.tip[1]) - 1.65, key = who + sd;
        if (low < -0.6) out.push({t: +t.toFixed(2), sc, who, what: sd + ' foot ' + (-low).toFixed(1) + ' cm below the floor'});
        const prev = lastSole[key];
        const fs = D.footState ? D.footState(who, sc, t, sd) : null, fp = D.footState ? D.footState(who, sc, t - step, sd) : null;
        const planted = fs ? fs.pinned && fp && fp.pinned : low < 0.8;
        if (fs && fs.lift > 0.01 && !(fp && fp.lift > 0.01)) out.push({t: +t.toFixed(2), sc, who, what: sd + ' foot steps (planner)', info: true});
        if (prev && prev.sc === sc && Math.abs(prev.t - (t - step)) < 1e-6 && planted && low < 0.8 && prev.low < 0.8) {
          const d = Math.hypot(so.ball[0] - prev.x, so.ball[2] - prev.z) / step;
          if (d > 6) out.push({t: +t.toFixed(2), sc, who, what: sd + ' planted foot sliding ' + d.toFixed(0) + ' cm/s'});
        }
        lastSole[key] = {t, sc, low, x: so.ball[0], z: so.ball[2]};
      }
    }
    // the two characters must never pass through each other (heads, or limbs crossing the other's body)
    if (sc !== 'B' && !(D.touching && D.touching(t))) {
      const P2 = who => { const p = D.pose(who, sc, t, K.newPose()), pr = K.project(p, V); return {p, pt: n => [pr[J(n) * 3], pr[J(n) * 3 + 1]], h: D.headCircle(p, V)}; };
      const A = P2('a'), F = P2('f');
      if (Math.hypot(A.h.x - F.h.x, A.h.y - F.h.y) < (A.h.r + F.h.r) * 0.98) out.push({t: +t.toFixed(2), sc, who: '-', what: 'heads overlap'});
      const segs = Q => [['root', 'chest'], ['chest', 'neck'], ['lShoulder', 'lElbow'], ['lElbow', 'lWrist'], ['rShoulder', 'rElbow'], ['rElbow', 'rWrist'], ['lHip', 'lKnee'], ['lKnee', 'lAnkle'], ['rHip', 'rKnee'], ['rKnee', 'rAnkle']].map(([a, b]) => [Q.pt(a), Q.pt(b)]);
      const dseg = (p, q, r, s) => { const d = (a, b, c) => { const vx = c[0] - b[0], vy = c[1] - b[1], L = vx * vx + vy * vy || 1, u = Math.max(0, Math.min(1, ((a[0] - b[0]) * vx + (a[1] - b[1]) * vy) / L)); return Math.hypot(a[0] - b[0] - u * vx, a[1] - b[1] - u * vy); };
        const cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (cr(p, q, r) * cr(p, q, s) < 0 && cr(r, s, p) * cr(r, s, q) < 0) return 0;
        return Math.min(d(p, r, s), d(q, r, s), d(r, p, q), d(s, p, q)); };
      let m = 1e9; for (const [p, q] of segs(A)) for (const [r, s] of segs(F)) m = Math.min(m, dseg(p, q, r, s));
      const hd = (H, Q) => Math.min(...segs(Q).map(([p, q]) => dseg([H.x, H.y], [H.x, H.y], p, q))) - H.r;
      m = Math.min(m, hd(A.h, F), hd(F.h, A));
      if (m < 4) out.push({t: +t.toFixed(2), sc, who: '-', what: 'the characters touch or overlap (' + m.toFixed(0) + ' px)'});
    }
    // labels and props must not overlap one another (a label inside its own prop is fine: same owner)
    const its = D.REG.items;
    for (let i = 0; i < its.length; i++) for (let k = i + 1; k < its.length; k++) {
      const A = its[i], B = its[k]; if (A.kind === 'prop' && B.kind === 'prop') continue;
      const ox = Math.min(A.x1, B.x1) - Math.max(A.x0, B.x0), oy = Math.min(A.y1, B.y1) - Math.max(A.y0, B.y0);
      if (ox > 6 && oy > 6) { const inside = (P, Q) => P.x0 >= Q.x0 - 2 && P.x1 <= Q.x1 + 2 && P.y0 >= Q.y0 - 2 && P.y1 <= Q.y1 + 2;
        if ((A.kind === 'prop' && inside(B, A)) || (B.kind === 'prop' && inside(A, B))) continue;
        out.push({t: +t.toFixed(2), sc, who: '-', what: A.kind + ' "' + A.label + '" overlaps ' + B.kind + ' "' + B.label + '"'}); }
    }
    const cam = D.camera(t, sc), still = Math.abs(D.camera(t + 0.2, sc).x - cam.x) < 0.5 && Math.abs(D.camera(t - 0.2, sc).x - cam.x) < 0.5 && Math.abs(cam.zoom - 1) < 1e-3;
    for (const it of D.REG.items) {
      if (it.y0 < 200 || it.y1 > 1330) out.push({t: +t.toFixed(2), sc, who: '-', what: it.kind + ' "' + it.label + '" in an unsafe band [' + [it.x0, it.y0, it.x1, it.y1].map(v => v.toFixed(0)).join(',') + ']'});
      else if (still && ((it.x0 < 20 && it.x1 > 20) || (it.x0 < 1060 && it.x1 > 1060))) out.push({t: +t.toFixed(2), sc, who: '-', what: it.kind + ' "' + it.label + '" cut off at the side [' + [it.x0, it.x1].map(v => v.toFixed(0)).join(',') + ']'});
    }
  }
  return out;
};</script></body></html>`;
  const tmp = path.join(dir, '.qa_host.html'); fs.writeFileSync(tmp, host);
  const b = await chromium.launch(); const pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + tmp); await pg.evaluate(() => window.ready);
  const out = await pg.evaluate(st => window.run(st), step); await b.close(); fs.rmSync(tmp);
  if (errs.length) console.log('PAGE ERRORS:\n' + errs.join('\n'));
  // group consecutive reports of the same problem
  const steps = out.filter(o => o.info); const issues = out.filter(o => !o.info);
  console.log(`planner steps: ${steps.length} (${steps.map(o => o.t.toFixed(2) + o.who + o.what[0]).join(' ')})`);
  const groups = []; for (const o of issues) { const g = groups.find(g => g.what === o.what && g.who === o.who && o.t - g.t1 <= step * 1.5 + 1e-6); if (g) g.t1 = o.t; else groups.push({who: o.who, what: o.what, sc: o.sc, t0: o.t, t1: o.t}); }
  if (arg('--out')) fs.writeFileSync(path.resolve(arg('--out')), JSON.stringify(groups, null, 1));
  console.log(groups.length ? groups.map(g => `${g.t0.toFixed(2)}–${g.t1.toFixed(2)} s  [${g.sc}] ${g.who}: ${g.what}`).join('\n') : 'clean');
  console.log(`${groups.length} issue group(s)`);
})().catch(e => { console.error(e); process.exit(2); });
