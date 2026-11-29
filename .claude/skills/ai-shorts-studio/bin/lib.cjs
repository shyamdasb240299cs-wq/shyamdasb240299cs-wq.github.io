// Shared helpers for render.cjs and qa.cjs: load a video folder and boot the engine in Chromium.
const fs = require('fs');
const path = require('path');

const SKILL = path.resolve(__dirname, '..');

function loadVideo(dir) {
  const vd = path.resolve(dir);
  const need = f => { const p = path.join(vd, f); if (!fs.existsSync(p)) throw new Error(`missing ${f} in ${vd}`); return JSON.parse(fs.readFileSync(p, 'utf8')); };
  const spec = need('scene.json');
  const words = need('words.json');
  const brand = JSON.parse(fs.readFileSync(path.join(SKILL, 'brand', 'brand.json'), 'utf8'));
  const over = path.join(vd, 'brand.json');
  if (fs.existsSync(over)) Object.assign(brand, JSON.parse(fs.readFileSync(over, 'utf8')));
  return {vd, spec, words, brand};
}

function launchOptions() {
  const o = {};
  if (process.env.SHORTS_CHROMIUM) o.executablePath = process.env.SHORTS_CHROMIUM;
  return o;
}

async function bootPage(browser, v, width) {
  const page = await browser.newPage({viewport: {width: Math.max(width, 540), height: Math.round(width * 16 / 9)}});
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('file://' + path.join(SKILL, 'engine', 'player.html'));
  const res = await page.evaluate(o => window.boot(o), {spec: v.spec, words: v.words, brand: v.brand, assetBase: 'file://' + v.vd + '/', width});
  if (errs.length) throw new Error('engine error: ' + errs.join(' | '));
  return {page, res, errs};
}

module.exports = {SKILL, loadVideo, launchOptions, bootPage};
