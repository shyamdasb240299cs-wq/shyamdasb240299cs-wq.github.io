---
name: ai-shorts-studio
description: Make AI-news YouTube Shorts (model launches, AI products, AI explainers) in the channel's own house style. From a one-line concept it researches the facts, writes a hook-first voiceover script with ElevenLabs Eleven v4 audio tags, and after the user supplies their ElevenLabs voiceover it aligns every visual to the spoken words and renders a 1080×1920 MP4 with motion graphics, captions and sound design. Light render, CPU only. Use whenever the user gives a Shorts concept, asks for a voiceover script with ElevenLabs tags, uploads a voiceover for a Short, or wants a Short re-cut, previewed, fixed or re-timed.
---

# ai-shorts-studio

Two-phase workflow. **Phase 1**: concept → researched, tagged voiceover script (+ optional
animatic). **Phase 2**: the user's ElevenLabs voiceover → aligned visuals → QA → MP4.

`S` = this skill's folder. Workspace = `shorts-work/` in the current repo (git-ignored; it holds
audio and renders). Tools: `python3 S/bin/*.py`, `node S/bin/*.cjs`.

Read on demand, not up front:

| When | Read |
|---|---|
| Writing any script | `reference/hook-playbook.md`, `reference/script-format.md` |
| Writing scene.json | `reference/scene-spec.md` (and `examples/001-eleven-v4/scene.json`) |
| Questions about the look, or changing the brand | `reference/brand.md`, `brand/brand.json` |
| Why the format works | `reference/channel-patterns.md` |

## Phase 1: concept → script

1. `python3 S/bin/new.py <slug>` creates `shorts-work/NNN-slug/`. Put the user's concept in
   `concept.md`.
2. **Research before writing.** Find the primary sources: the company's announcement, docs,
   model card or pricing page, and a benchmark page. Use reputable press only to fill gaps.
   - Every number and claim needs a source. Speak vendor claims as "{Company} says…".
   - Read the pages; don't trust snippets. Never invent numbers, dates or quotes.
   - If the concept isn't a named launch or product, attach it to one (see the playbook
     checklist), or tell the user it will likely reach fewer people.
3. **Pick the hook** from `hook-playbook.md` (D.P.P.L.): the name and newness in the first line,
   a position against something famous, one proof number, an open loop by about 10 s. Then
   PROOF → NEW → **CATCH** → **VERDICT** → a loop line back to the name.
4. Write `script.json` and `script.md` exactly as in `script-format.md`:
   - 105–135 spoken words.
   - Eleven v4 tags in square brackets, one per clause where the delivery shifts.
   - Numbers and symbols written as spoken, with `display` maps for captions.
   - CAPS on 1–2 words that should punch.
5. Write `scene.json` (see `scene-spec.md`), anchored to line ids and words, never to seconds.
6. **Animatic** (default, about 1 minute):
   1. `voice_standin.py` → `align.py` → `qa.cjs` (fix everything) → `preview.py`.
   2. Publish `out/page/` as an Artifact (`file_path` index.html, `files` {"vo.mp3"}). Say
      clearly that the voice is a stand-in.
7. Reply with the paste-ready ElevenLabs block, the recording notes, the 3 titles, the page
   link, and one line asking for the voiceover file.

## Phase 2: voiceover → video

1. Save the user's file as `<video>/vo.mp3`. Remove `vo.wav` and `vo.STANDIN.txt` if present.
2. `python3 S/bin/align.py <video>`. Read the match % and the per-line times.
   - If the user changed wording, update the line `text` in `script.json` to what was actually
     said (see `heard` in words.json) and run it again. Never leave captions that differ from
     the audio.
3. Re-check `scene.json` against the new timing:
   - Scenes shorter than 1.5 s: merge them, or move the `at`.
   - Reveals should still land on their words.
   - Add `camera.punch` where QA reports dead air.
4. `node S/bin/qa.cjs <video>`:
   - **Zero errors is required.** Fix warnings unless there's a reason not to.
   - Look at `out/sheet.jpg` **once**. Check for text collisions, empty frames and anything
     unreadable. Fix, then rerun QA (no image needed if QA is clean).
5. `node S/bin/render.cjs <video> --quality preview` (seconds), then
   `node S/bin/render.cjs <video> --quality final` → `out/final.mp4`.
   - Optional `--music bed.mp3 --music-db -22` adds music that ducks under the voice.
   - The output is loudness-normalised to -14 LUFS.
6. `preview.py` again, and republish the same artifact so the page carries the real voice.
   Send `out/final.mp4` with SendUserFile.
7. Give the upload kit: the best title, a 2-line description with the sources, and 3–5 hashtags.

## Rules

- **House style only** (brand.md). Don't recreate the reference channel's look: no hand-drawn
  whiteboards, dot grids, yellow-plus-blue palette or "fun fact" segment.
- Don't copy its lines either, including personal claims like "I work at Google".
- No company logos unless the user supplies them (`image`). Use `specCard` + `mono` or
  `monogram` with the company's tint.
- Frame 0 shows the subject (QA enforces this). The first spoken word is the name.
- Max 3 elements per scene, and something new on screen at least every 2.6 s.
- Keep everything inside the safe stage. Captions are word-synced and always on.
- Facts: if a source disagrees with another, use the more conservative claim and say who
  claims it.
- Keep chat replies short. Put the deliverables in files and the page.
- When the user states a preference (voice, pacing, colours, a recurring segment), add it to
  `brand/brand.json` or this file's Rules so the next video follows it.

## Setup (first run on a new machine)

- `pip install faster-whisper kokoro-onnx soundfile numpy`
- ffmpeg on PATH; Node 18+.
- Playwright with Chromium: `npm i -g playwright && npx playwright install chromium`, or set
  `SHORTS_CHROMIUM` to a Chromium binary.
- Models download on first use to `~/.cache/ai-shorts/`: whisper base.en from HuggingFace;
  Kokoro, used only for the stand-in voice.
- `align.py` decodes with ffmpeg itself, so it avoids the PyAV version clash with faster-whisper.
