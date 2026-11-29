---
name: ai-shorts-studio
description: Make AI-news YouTube Shorts (model launches, AI products, AI explainers) in the channel's hand-drawn house style. Outline characters build a textured whiteboard as the camera travels across it, with mixed transitions. From a one-line concept it researches the facts and writes a hook-first voiceover script with ElevenLabs Eleven v4 audio tags. After the user supplies their ElevenLabs voiceover, it aligns every animation and character action to the spoken words and renders a 1080×1920 MP4 with captions and sound design. Light render, CPU only. Use whenever the user gives a Shorts concept, asks for a voiceover script with ElevenLabs tags, uploads a voiceover for a Short, or wants a Short re-cut, previewed, fixed or re-timed.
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
| Writing scene.json (board, cast actions, transitions) | `reference/scene-spec.md` and `examples/001-eleven-v4/scene.json` |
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
   - Storyboard every line as **a character doing something to the board**: toss, bring, write,
     strike, tick, hop, point, wear, say.
   - Pick mixed transitions: follow, pan, whip, dive, scribble, erase for the Catch, cut, then
     the pullback ending.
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
   - Look at `out/sheet.jpg` **once**. Check for text collisions, a character covering text,
     empty frames and anything unreadable. Fix, then rerun QA (no image needed if QA is clean).
   - For character motion, look at a few frames around each action: `--times a,b,c` renders
     exactly those moments.
5. `node S/bin/render.cjs <video> --quality preview` (seconds), then
   `node S/bin/render.cjs <video> --quality final` → `out/final.mp4`.
   - Optional `--music bed.mp3 --music-db -22` adds music that ducks under the voice.
   - The output is loudness-normalised to -14 LUFS.
6. `preview.py` again, and republish the same artifact so the page carries the real voice.
   Send `out/final.mp4` with SendUserFile.
7. Give the upload kit: the best title, a 2-line description with the sources, and 3–5 hashtags.

## Rules

- **House style only** (brand.md): textured hand-drawn board, outline characters who act, and
  mixed transitions.
- Don't copy the reference channel: no dot grid, no yellow-plus-blue palette, no robot mascot,
  no "fun fact" segment.
- Don't copy its lines either, including personal claims like "I work at Google".
- **No chapter numbers or progress rail.** The Short should flow as one continuous board, not
  "part 1, part 2".
- No company logos unless the user supplies them (`image`). Use `specCard` + `mono` or
  `monogram` with the company's tint.
- Frame 0 shows the subject (QA enforces this) with the character already acting
  (`present`). The first spoken word is the name.
- At most 4 elements per scene, and something new on screen at least every 2.6 s.
- Characters never stand idle for a whole line. Text they write sits above their head.
- Keep everything inside the safe stage. Captions are word-synced and always on.
- Facts: if a source disagrees with another, use the more conservative claim and say who
  claims it.
- Keep chat replies short. Put the deliverables in files and the page.
- When the user states a preference (voice, pacing, colours, a recurring segment), add it to
  `brand/brand.json` or this file's Rules so the next video follows it.
- **The cast is the stickman Kai** (`reference/stickman.md`, `engine/stickman.js`):
  - Moves are traced from real motion capture (`motion/library.json`).
  - Limbs are smooth curves, with 17 facial expressions and springy hair.
  - Contacts are exact through IK.
  - A pencil draws him on in the intro.
  - Preview the moves with `bin/motion_preview.py`.
  - Wiring it into `engine.js` (replacing the v2 rig) is the next step, once the user
    approves the preview.
- **Stickman news Shorts** (`shorts/<name>/short.js`, first: `shorts/fable-vs-astra`): a timeline module
  keyed to the words of the user's voiceover (`words.json`), acted by stickmen, with board labels,
  props, word-synced captions and sound cues.
  - Comparison videos: one character per model, coloured by team (Claude = orange spiky hair, GPT =
    white side-swept bangs). The intro ties to the voiceover's first line: the team pencils clash like
    swords, then each draws its character.
  - Acting (the user found idle characters and simple gestures odd): a facing-locked mocap stance,
    mocap gestures on the upper body only (`MASK.upper`), IK poses (arms crossed, hands on hips,
    facepalm, fist pump, flex, head rub, pointing with a drawn finger, holding props), head acting
    (looks to camera, double-takes, bonk dips, dazed wobble) and root moves (jumps, pedestals).
  - Every comparison gets a physical gag for the loser (the user asked for literally funny moments):
    falling pieces are simulated once at init, bounce off the heads they hit, dip the head and squash
    the hair.
  - Sound: no pencil scribbles (they masked the voice). Busy sounds (typing, steps, paper) go only
    between words.
  - Standing scenes use the foot planner in `short.js` (feet pinned where they land, quick lifted
    steps instead of skating). Front-facing scenes straighten the head so the face shows.
  - **Check before rendering, three ways** (the user asked for double and triple checks):
    1. `node bin/qa_short.cjs <dir> --global G --file short.js --data words.json --step 0.05` must
       print `clean`. It flags hands or heads over labels, labels overlapping, labels in the
       unsafe bands, feet below the floor, planted feet sliding, and the two characters touching
       or passing through each other (except where `debug.touching(t)` says contact is meant).
    2. Look at frame sheets with `node bin/story_frames.cjs ... --times ...` at 2 per second, plus
       close-ups (`--crop`) of faces, hands and feet around every action.
    3. After rendering, look at frames pulled from the MP4 itself and check its duration and audio.
  - Render: `node bin/render_story.cjs <dir> <out.mp4> --global G --file short.js --data words.json
    --vo vo.mp3` (the effects duck under the voice; loudness -14 LUFS). For the upload master add
    `--scale 1.3333333333 --fps 60 --crf 14 --workers 4` (1440×2560, 60 fps, x264 high profile).
  - Character sheet: `node bin/cast_sheet.cjs short.js out.png --cast cast.json`.
  - Cover (thumbnail): the short's module exports `thumbnail(ctx)` (1080×1920 design space);
    `node bin/thumbnail.cjs <dir> <out_prefix> --global G --data words.json --width 1080` writes PNG and JPG
    (`--width 2160` for a sharper copy, still under YouTube's 2 MB). The user's reference covers (the
    channel they study) are a glowing brand-colour gradient, a small logo, the model name huge and
    centred, and a handwritten yellow kicker with a scribbled underline. Ours keep that formula, use our
    crossed team pencils in the logo slot (never company logos), and add the two characters acting the joke.
  - The user rewrites lines while recording: always run `align.py`, copy what was heard into
    `script.json`, and re-align before timing anything.
- **Story Shorts** (`stories/README.md`): wordless stickman stories with the same cast.
  - First story: `stories/pencil-love/story.js`.
  - Render with `bin/render_story.cjs`.
  - Use them for evergreen, character-led Shorts beside the news ones.

## Setup (first run on a new machine)

- `pip install faster-whisper kokoro-onnx soundfile numpy`
- ffmpeg on PATH; Node 18+.
- Playwright with Chromium: `npm i -g playwright && npx playwright install chromium`, or set
  `SHORTS_CHROMIUM` to a Chromium binary.
- Models download on first use to `~/.cache/ai-shorts/`: whisper base.en from HuggingFace;
  Kokoro, used only for the stand-in voice.
- `align.py` decodes with ffmpeg itself, so it avoids the PyAV version clash with faster-whisper.
