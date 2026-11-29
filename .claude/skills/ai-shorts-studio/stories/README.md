# Stickman stories

Wordless story Shorts with the stickman cast. They complement the AI-news Shorts.

- `pencil-love/`: the first story (about 68 s). A pencil draws Kai. He draws a cake, a bird, a
  wheelchair for an old man and a rose for a girl, and they glide away on a line he draws.
  - `story.js`: the whole story: timeline, cast, props, backgrounds, camera and sound cues.
    Everything lives in one world in cm, and every frame is a pure function of time, so render
    workers can draw any frame in any order.
  - `index.html`: the preview page: player, scrubber and the list of beats.

Build and render:
- Preview page: copy `index.html` and `story.js` with `engine/stickman.js`,
  `motion/library.json` and `motion/pen-readability.json` (renamed `pen.json`) into one
  folder, then publish `index.html` with the other files beside it.
- MP4: `node bin/render_story.cjs stories/pencil-love <out.mp4> [--music bed.mp3]`
  renders 1080×1920 at 30 fps, with the sound cues synthesised by `bin/sfx.py`.
  Add `--preview` for a fast 540×960 draft.

Making a new story: copy `pencil-love/story.js` and keep its parts:
- tracks of moves per character (`K.track`), with poses refined by IK (`reach`, `grip`,
  `writeAt`, `lookAt`)
- sketches the held pencil draws (`sketch`, then `penIK` and `drawSketch`)
- props that come real
- backgrounds that sketch themselves in ahead of the hero
- a camera from keyframes
- face cues per character.

Follow `reference/stickman.md` for contact: nothing passes through a prop, palms sit on the
faces they grip, the pencil tip stays on its line, and feet stay on the ground.
