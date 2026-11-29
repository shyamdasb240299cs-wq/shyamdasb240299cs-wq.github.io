#!/usr/bin/env python3
"""Build a self-contained review page for a video: the live engine with the voiceover, the
paste-ready ElevenLabs script, the beat table and sources. Publish it as an Artifact (the
folder holds index.html + vo.mp3).

    python bin/preview.py <video_dir> [--append extra.html] [--no-audio]

Output: <video_dir>/out/page/index.html and <video_dir>/out/page/vo.mp3
"""
import argparse, html, json, os, re, shutil, subprocess

SKILL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TAG = re.compile(r"\[[^\]]*\]")

PAGE = r"""<title>__TITLE__</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap">
<style>__FONTFACES__</style>
<style>
/* Layout: review desk. Monitor + transport on the left, script and beats on the right, notes below. */
:root{--bg:#F2F3F6;--surface:#FFFFFF;--ink:#12151D;--muted:#5B6274;--line:#D9DCE4;--accent:#E2471F;--on-accent:#fff;--soft:#FFF0EA;
 --f-d:"Shantell Hand","Inter",system-ui,sans-serif;--f-b:"Inter",system-ui,-apple-system,"Segoe UI",sans-serif;--f-m:"JetBrains Mono",ui-monospace,Menlo,monospace}
@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){--bg:#0B0E15;--surface:#141925;--ink:#EEF1F7;--muted:#9AA2B6;--line:#262E42;--accent:#FF6A45;--on-accent:#0B0E15;--soft:#2A1610;color-scheme:dark}}
:root[data-theme="dark"]{--bg:#0B0E15;--surface:#141925;--ink:#EEF1F7;--muted:#9AA2B6;--line:#262E42;--accent:#FF6A45;--on-accent:#0B0E15;--soft:#2A1610;color-scheme:dark}
*{box-sizing:border-box}
body{background:var(--bg);color:var(--ink);font-family:var(--f-b);font-size:15px;line-height:1.55;padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px));padding-block:0 64px}
.wrap{max-width:1180px;margin:0 auto}
a{color:var(--accent)}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
header{padding-block:36px 18px;max-width:820px}
.eyebrow{font-family:var(--f-m);font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin:0 0 8px}
h1{font-family:var(--f-d);font-weight:800;font-size:clamp(28px,4.4vw,46px);line-height:1.05;letter-spacing:-.02em;margin:0 0 12px;text-wrap:balance}
h2{font-family:var(--f-d);font-weight:700;font-size:24px;margin:0 0 6px;letter-spacing:-.01em;text-wrap:balance}
h3{font-family:var(--f-d);font-weight:700;font-size:17px;margin:0 0 6px}
.lead{font-size:16.5px;margin:0;max-width:70ch}
.note{color:var(--muted);font-size:14px;margin:8px 0 0;max-width:72ch}
section{padding-block:28px 4px}
.sub{color:var(--muted);margin:0 0 16px;max-width:72ch}
.desk{display:grid;grid-template-columns:minmax(0,360px) minmax(0,1fr);gap:26px;align-items:start}
@media (max-width:880px){.desk{grid-template-columns:minmax(0,1fr)}}
.monitor{background:#05070B;border-radius:18px;padding:18px 14px;display:flex;flex-direction:column;align-items:center;gap:12px}
.phone{width:min(100%,330px);padding:8px;border-radius:36px;background:#000;box-shadow:0 18px 40px -16px rgba(0,0,0,.6)}
.screen{aspect-ratio:9/16;max-width:100%;border-radius:28px;overflow:hidden;background:#0A0D14}
#cv{display:block;width:100%;height:100%}
.transport{display:flex;flex-wrap:wrap;gap:10px;align-items:center;width:min(100%,330px)}
.transport button{font:700 14px/1 var(--f-b);background:var(--accent);color:var(--on-accent);border:0;border-radius:9px;padding:10px 14px;min-width:76px;cursor:pointer}
.transport input[type=range]{flex:1 1 140px;min-width:0;accent-color:var(--accent)}
.tc{font-family:var(--f-m);font-size:13px;color:#C9CFDC;font-variant-numeric:tabular-nums}
.toggles{display:flex;flex-wrap:wrap;gap:6px 14px;width:min(100%,330px);color:#C9CFDC;font-size:13px}
.toggles label{display:inline-flex;gap:6px;align-items:center;cursor:pointer}
.toggles input{accent-color:var(--accent)}
.panel{background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:16px;min-width:0}
.side{display:flex;flex-direction:column;gap:16px;min-width:0}
.lines{list-style:none;margin:0;padding:0;display:grid;gap:6px;max-height:520px;overflow:auto}
.lines button{width:100%;text-align:left;display:grid;grid-template-columns:64px 72px minmax(0,1fr);gap:10px;align-items:baseline;background:transparent;border:1px solid transparent;border-radius:10px;padding:8px 10px;color:var(--ink);font:500 14.5px/1.45 var(--f-b);cursor:pointer}
.lines button:hover{border-color:var(--line)}
.lines button[aria-current="true"]{background:var(--soft);border-color:var(--accent)}
.lines .t{font-family:var(--f-m);font-size:12px;color:var(--muted);font-variant-numeric:tabular-nums}
.lines .b{font-family:var(--f-m);font-size:11.5px;text-transform:uppercase;letter-spacing:.06em;color:var(--accent)}
.lines .v{display:block;color:var(--muted);font-size:13px;margin-top:2px}
.paste{position:relative}
.paste pre{margin:0;white-space:pre-wrap;word-break:break-word;font:500 14px/1.6 var(--f-m);background:var(--bg);border:1px solid var(--line);border-radius:12px;padding:14px 16px;max-height:420px;overflow:auto}
.paste pre .tag{color:var(--accent);font-weight:700}
.copy{position:absolute;top:10px;right:10px;font:700 13px var(--f-b);background:var(--surface);color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:7px 10px;cursor:pointer}
.grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:16px}
.tbl{overflow-x:auto;border:1px solid var(--line);border-radius:12px;background:var(--surface)}
table{border-collapse:collapse;width:100%;min-width:640px;font-size:14px}
th,td{text-align:left;padding:9px 12px;border-bottom:1px solid var(--line);vertical-align:top}
th{font-size:11.5px;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);font-weight:600}
tr:last-child td{border-bottom:0}
td.num{font-family:var(--f-m);font-variant-numeric:tabular-nums;white-space:nowrap}
.src{margin:0;padding-left:18px;display:grid;gap:4px}
.titles{margin:0;padding-left:20px;display:grid;gap:4px;font-weight:600}
</style>

<div class="wrap">
<header>
  <p class="eyebrow">__EYEBROW__</p>
  <h1>__H1__</h1>
  <p class="lead">__LEAD__</p>
  __NOTE__
</header>

<section aria-labelledby="h-play">
  <h2 id="h-play">The Short</h2>
  <p class="sub">Drawn live by the same engine that renders the MP4. Press Play for the voiceover; sound effects are optional.</p>
  <div class="desk">
    <div class="monitor">
      <div class="phone"><div class="screen"><canvas id="cv" width="720" height="1280" role="img" aria-label="Live preview of the Short"></canvas></div></div>
      <div class="transport" role="group" aria-label="Playback">
        <button id="play" type="button" aria-pressed="false">Play</button>
        <input id="scrub" type="range" min="0" max="10" step="0.01" value="0" aria-label="Scrub">
        <output id="tc" class="tc">0:00.0</output>
      </div>
      <div class="toggles">
        <label><input type="checkbox" id="t-sfx" checked> Sound effects</label>
        <label><input type="checkbox" id="t-safe"> Shorts UI zones</label>
        <label for="speed">Speed <select id="speed"><option value="1">1×</option><option value="0.5">0.5×</option></select></label>
      </div>
    </div>
    <div class="side">
      <div class="panel">
        <h3>Script, synced</h3>
        <ul class="lines" id="lines"></ul>
      </div>
    </div>
  </div>
</section>

<section aria-labelledby="h-paste">
  <h2 id="h-paste">Paste into ElevenLabs (Eleven v4)</h2>
  <p class="sub">__PASTE_NOTE__</p>
  <div class="grid2">
    <div class="paste"><button class="copy" id="copy" type="button">Copy</button><pre id="paste">__PASTE__</pre></div>
    <div class="panel"><h3>Recording notes</h3><p style="margin:0 0 10px">__VOICE__</p><h3>Title options</h3><ol class="titles">__TITLES__</ol></div>
  </div>
</section>

__APPEND__

<section aria-labelledby="h-src">
  <h2 id="h-src">Sources</h2>
  <ul class="src">__SOURCES__</ul>
</section>
</div>

<script>__ENGINE__</script>
<script>
(() => {
const DATA = __DATA__;
const cv = document.getElementById('cv'); const playBtn = document.getElementById('play'), scrub = document.getElementById('scrub'), tc = document.getElementById('tc');
let t = 0, playing = false, last = performance.now(), speed = 1, audio = null, sfxOn = true, prevT = 0, dirty = true;
const fmt = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
ShortsEngine.init({canvas: cv, spec: DATA.spec, words: DATA.words, brand: DATA.brand}).then(r => {
  scrub.max = (ShortsEngine.duration - .01).toFixed(2); dirty = true;
  const ul = document.getElementById('lines');
  DATA.words.lines.forEach(L => { const li = document.createElement('li'); const meta = DATA.lines[L.id] || {}; li.innerHTML = `<button type="button" data-t="${L.start}" data-id="${L.id}"><span class="t">${fmt(L.start)}</span><span class="b">${L.beat || ''}</span><span>${esc(L.text)}<span class="v">${esc(meta.visual || '')}</span></span></button>`; ul.appendChild(li); });
  ul.addEventListener('click', e => { const b = e.target.closest('button'); if (b) seek(+b.dataset.t); });
  requestAnimationFrame(frame);
});
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
if (DATA.audio) fetch(DATA.audio).then(r => r.ok ? r.blob() : null).then(b => { if (!b) return; audio = new Audio(URL.createObjectURL(b)); audio.preload = 'auto'; audio.addEventListener('ended', () => setPlaying(false)); }).catch(() => {});
function seek(v) { t = Math.max(0, Math.min(v, ShortsEngine.duration - .01)); prevT = t; if (audio) { try { audio.currentTime = t; } catch (e) {} } dirty = true; }
function setPlaying(on) { playing = on; playBtn.textContent = on ? 'Pause' : 'Play'; playBtn.setAttribute('aria-pressed', String(on)); last = performance.now(); prevT = t;
  if (audio) { if (on) { try { audio.currentTime = t; audio.playbackRate = speed; } catch (e) {} audio.play().catch(() => {}); } else audio.pause(); }
  if (on && sfxOn) ensureAC(); }
playBtn.addEventListener('click', () => { if (!playing && t >= ShortsEngine.duration - .05) seek(0); setPlaying(!playing); });
scrub.addEventListener('input', () => { if (playing) setPlaying(false); seek(+scrub.value); });
document.getElementById('speed').addEventListener('change', e => { speed = +e.target.value; if (audio) audio.playbackRate = speed; });
document.getElementById('t-sfx').addEventListener('change', e => { sfxOn = e.target.checked; if (sfxOn) ensureAC(); });
document.getElementById('t-safe').addEventListener('change', e => { window.__SHOW_SAFE = e.target.checked; dirty = true; });
document.getElementById('copy').addEventListener('click', () => { const txt = document.getElementById('paste').innerText; const b = document.getElementById('copy');
  const done = () => { b.textContent = 'Copied'; setTimeout(() => b.textContent = 'Copy', 1500); };
  if (navigator.clipboard) navigator.clipboard.writeText(txt).then(done).catch(sel); else sel();
  function sel() { const r = document.createRange(); r.selectNodeContents(document.getElementById('paste')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); b.textContent = 'Selected: press Ctrl+C'; } });
let curLine = null;
function frame(now) {
  const dt = Math.min(.1, (now - last) / 1000); last = now;
  if (playing) { if (audio && !audio.paused && isFinite(audio.currentTime)) t = audio.currentTime; else t += dt * speed;
    if (t >= ShortsEngine.duration) { t = ShortsEngine.duration - .01; setPlaying(false); }
    fireSfx(prevT, t); prevT = t; dirty = true; scrub.value = t.toFixed(2); }
  if (dirty) { ShortsEngine.render(t); dirty = false; tc.textContent = fmt(t);
    const L = DATA.words.lines.filter(l => l.start <= t + .05).pop(); const id = L ? L.id : null;
    if (id !== curLine) { curLine = id; document.querySelectorAll('#lines button').forEach(b => b.setAttribute('aria-current', String(b.dataset.id === id))); } }
  requestAnimationFrame(frame);
}
/* sound design, synthesised in the browser (same cue list the MP4 uses) */
let AC = null, NB = null, MG = null; const EV = () => ShortsEngine.events();
function ensureAC() { try { if (!AC) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; AC = new A(); MG = AC.createGain(); MG.gain.value = .45; MG.connect(AC.destination); NB = AC.createBuffer(1, AC.sampleRate, AC.sampleRate); const d = NB.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } if (AC.state === 'suspended') AC.resume(); } catch (e) {} }
function env(g, t0, a, p, d) { g.gain.setValueAtTime(.0001, t0); g.gain.exponentialRampToValueAtTime(p, t0 + a); g.gain.exponentialRampToValueAtTime(.0001, t0 + a + d); }
function tone(type, f0, f1, d, p) { const t0 = AC.currentTime, o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(f1, t0 + d); env(g, t0, .004, p, d); o.connect(g).connect(MG); o.start(t0); o.stop(t0 + d + .05); }
function noise(d, f0, f1, q, p, a) { const t0 = AC.currentTime, s = AC.createBufferSource(), bp = AC.createBiquadFilter(), g = AC.createGain(); s.buffer = NB; s.loop = true; bp.type = 'bandpass'; bp.Q.value = q; bp.frequency.setValueAtTime(f0, t0); bp.frequency.exponentialRampToValueAtTime(f1, t0 + a + d); env(g, t0, a, p, d); s.connect(bp).connect(g).connect(MG); s.start(t0); s.stop(t0 + a + d + .05); }
function sfx(k, p = 1) { if (!AC || AC.state !== 'running') return; switch (k) {
  case 'pop': tone('sine', 640 * p, 230 * p, .13, .22); break; case 'tick': tone('square', 1900 * p, 1750 * p, .03, .025); break;
  case 'whoosh': noise(.34, 280, 2600, 1.2, .3, .14); break; case 'whip': noise(.24, 600, 5200, 1.3, .3, .06); break; case 'rise': noise(.3, 180, 6000, 1.4, .26, .4); break;
  case 'wipe': noise(.4, 2600, 420, 1.2, .28, .1); break; case 'swish': noise(.16, 1600, 4200, 1.2, .1, .03); break; case 'hit': tone('sine', 90, 45, .3, .4); break;
  case 'thump': tone('sine', 85, 55, .18, .22); break; case 'card': tone('sine', 580, 230, .13, .2); tone('sine', 2900, 3300, .45, .04); break;
  case 'ding': tone('sine', 1320, 1316, .8, .09); tone('sine', 1980, 1975, .6, .045); break; case 'stamp': tone('sine', 110, 48, .3, .45); noise(.08, 700, 250, .8, .2, .002); break;
  case 'slot': tone('square', 2400, 2200, .03, .03); tone('sine', 500, 230, .12, .18); break; case 'type': for (let i = 0; i < 10; i++) setTimeout(() => noise(.012, 3200, 2600, 1, .05, .001), i * 70); break;
  case 'scribble': { const d = Math.min(2.5, Math.max(.15, p || .6)); for (let i = 0; i < d * 14; i++) setTimeout(() => noise(.06, 3800, 2900, 1.1, .05, .01), i * 70); break; }
  case 'step': noise(.07, 420, 260, .8, .09 * (p || 1), .002); tone('sine', 95, 60, .08, .08); break; case 'slap': noise(.08, 1600, 900, .9, .28, .001); tone('sine', 140, 70, .15, .16); break;
  case 'boing': { const t0 = AC.currentTime, o = AC.createOscillator(), g = AC.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(210 * (p || 1), t0); o.frequency.exponentialRampToValueAtTime(520 * (p || 1), t0 + .16); o.frequency.exponentialRampToValueAtTime(300 * (p || 1), t0 + .36); env(g, t0, .005, .12, .36); o.connect(g).connect(MG); o.start(t0); o.stop(t0 + .42); break; }
  case 'thud': tone('sine', 75, 42, .26, .3); noise(.08, 500, 180, .7, .12, .001); break; case 'erase': { const d = Math.min(2.5, Math.max(.2, p || .8)); for (let i = 0; i < d * 9; i++) setTimeout(() => noise(.1, 900, 1300, 1, .12, .01), i * 110); break; } } }
function fireSfx(a, b) { if (!sfxOn || speed !== 1 || b < a || b - a > .3) return; for (const e of EV()) if (e.t > a && e.t <= b) sfx(e.type, e.p); }
})();
</script>
"""


def fontfaces():
    """Embed the engine's fonts so the page renders exactly like the MP4 (they are not all on Google Fonts)."""
    import base64
    faces = [("Shantell Hand", "ShantellHand.woff2", "300 800"), ("Bricolage Slam", "BricolageSlam.woff2", "200 800"),
             ("Caveat", "Caveat.woff2", "400 700"), ("JetBrains Mono", "JetBrainsMono.woff2", "100 800")]
    out = []
    for fam, fn, wt in faces:
        b = base64.b64encode(open(os.path.join(SKILL, "engine", "fonts", fn), "rb").read()).decode()
        out.append(f"@font-face{{font-family:'{fam}';font-weight:{wt};font-display:block;src:url(data:font/woff2;base64,{b}) format('woff2');}}")
    return "\n".join(out)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("video_dir")
    ap.add_argument("--append", help="extra HTML sections to insert before Sources")
    ap.add_argument("--no-audio", action="store_true")
    ap.add_argument("--note", default="")
    a = ap.parse_args()
    vd = os.path.abspath(a.video_dir)
    script = json.load(open(os.path.join(vd, "script.json")))
    words = json.load(open(os.path.join(vd, "words.json")))
    spec = json.load(open(os.path.join(vd, "scene.json")))
    brand = json.load(open(os.path.join(SKILL, "brand", "brand.json")))
    if os.path.exists(os.path.join(vd, "brand.json")):
        brand.update(json.load(open(os.path.join(vd, "brand.json"))))
    out = os.path.join(vd, "out", "page")
    os.makedirs(out, exist_ok=True)
    audio_name = None
    if not a.no_audio:
        src = os.path.join(vd, words.get("audio", "vo.mp3"))
        if os.path.exists(src):
            audio_name = "vo.mp3"
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", src, "-ac", "1", "-b:a", "96k", os.path.join(out, audio_name)], check=True)
    for s in spec.get("scenes", []):
        for e in s.get("elements", []):
            if e.get("type") == "image" and e.get("src") and os.path.exists(os.path.join(vd, e["src"])):
                dst = os.path.join(out, e["src"]); os.makedirs(os.path.dirname(dst), exist_ok=True); shutil.copy(os.path.join(vd, e["src"]), dst)

    def paste_line(t):
        return re.sub(r"(\[[^\]]*\])", r'<span class="tag">\1</span>', html.escape(t))
    paste = "\n\n".join(paste_line(l["text"]) for l in script["lines"])
    lines_meta = {l["id"]: {"visual": l.get("visual", "")} for l in script["lines"]}
    slim_words = dict(words); slim_words.pop("heard", None)
    data = {"spec": spec, "words": slim_words, "brand": brand, "lines": lines_meta, "audio": audio_name}
    subj = script.get("subject", {})
    standin = os.path.exists(os.path.join(vd, "vo.STANDIN.txt"))
    note = a.note or ("<p class=\"note\">The voice in this preview is a <b>stand-in</b> (a free local model). Your ElevenLabs take replaces it, and every animation re-times to it automatically.</p>" if standin else "")
    rep = {
        "__TITLE__": html.escape((subj.get("name") or script.get("id", "Short")) + " Short"),
        "__EYEBROW__": html.escape(f"{brand.get('name', '')} · {script.get('id', '')} · 1080×1920"),
        "__H1__": html.escape(script.get("title_options", [subj.get("name", "")])[0]),
        "__LEAD__": html.escape(script.get("concept", "")),
        "__NOTE__": note,
        "__PASTE_NOTE__": "Model eleven_v4. Paste the block as is: the square-bracket tags direct the delivery and are not spoken.",
        "__PASTE__": paste,
        "__VOICE__": html.escape(script.get("voice", {}).get("notes", "")),
        "__TITLES__": "".join(f"<li>{html.escape(t)}</li>" for t in script.get("title_options", [])),
        "__SOURCES__": "".join(f'<li><a href="{html.escape(s["url"])}" target="_blank" rel="noopener">{html.escape(s["label"])}</a></li>' for s in script.get("sources", [])),
        "__APPEND__": open(a.append).read() if a.append else "",
        "__ENGINE__": open(os.path.join(SKILL, "engine", "engine.js")).read(),
        "__FONTFACES__": fontfaces(),
        "__DATA__": json.dumps(data, separators=(",", ":")).replace("</", "<\\/"),
    }
    page = PAGE
    for k, v in rep.items():
        page = page.replace(k, v)
    open(os.path.join(out, "index.html"), "w").write(page)
    print(os.path.join(out, "index.html"), f"({len(page) // 1024} KB)", "+ vo.mp3" if audio_name else "")


if __name__ == "__main__":
    main()
