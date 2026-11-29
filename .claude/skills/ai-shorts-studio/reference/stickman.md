# Stickman cast: motion library, faces, hair, interactions

The character system that replaces the v2 outline rig (the user rejected v2's "hinged" limbs and
pencil interaction). Code: `engine/stickman.js` (no dependencies; runs in the page and the render
host). Preview page: `python3 -I bin/motion_preview.py <out>`, then publish `<out>/index.html`
with `stickman.js`, `library.json` and `pen.json` as supporting files.

## What the user asked for (Nov 29, 2026)
- A **stickman** with a proper structure: round head, one spine line, smooth curved limbs (no hinges).
- Motion **traced from real people, frame by frame**, "like old films" (rotoscoping). Prebuilt
  motion was preferred over hand-made rigs.
- An **expressive face**, small tidy **hair** ("tiny, better ones"), lively **body dynamics**.
- **Perfect interactions**: pencil tip on the ink, hands on the box, the finger on its target.
- **Intro:** a pencil comes in and draws the stickman, then he comes to life.

## Motion library (`motion/`)
- `library.json`: 31 moves retargeted onto one 175 cm skeleton, 30 fps, int16 mm, base64.
  Built from `moves.json` (clip, in/out, loop, default view) by `bin/mocap.py build`.
- Source: the CMU Graphics Lab Motion Capture Database (free for commercial use; see
  `motion/LICENSES.md`). Fetch clips by id from the public mirror with `bin/mocap.py fetch`.
- To add a move:
  1. `fetch` the clip by id, then `import` the BVH into tracks (`.npz`).
  2. `sheet` the tracks to pick the in/out points.
  3. For loops, `loops` finds the best loop points.
  4. Add the move to `moves.json` and run `build`.
- Custom moves: ask the user for a phone video of the action. MediaPipe Pose landmarks can be
  retargeted the same way (not built yet).

Moves, with their CMU source clips (`moves.json` has the exact cuts):

| Group | Moves (CMU clip) |
|---|---|
| Stand & move | idle 77_02, walk 136_20, walk_happy 142_08, run 09_01, sneak 120_08, mope 141_27, hop 83_48 |
| Gestures | wave / wave_big 143_25, point / point_up / point_lean 80_14, shrug 141_21, explain 18_08, explain_big 138_11, high_five 141_22 |
| Big moments | jump_joy / leap 142_20, clap 80_43, cheer 79_69, surprised 120_15, sad 79_71, bow 111_02, peekaboo 141_18 |
| Hands on | carry 113_26, push 81_06, write 79_32 (chalkboard), pick_up 115_07, toss 124_12 |
| Dance | charleston 93_03, macarena 143_35 |

Loops carry `travel` and `speed` (cm/s): walk 105, happy walk 150, run 356, sneak 66.

## API essentials (`window.Stickman`)
- `load(lib)`, then `sample(move, t)`, which returns a pose: joint positions in cm, +Y up, facing +Z.
- `track([{move, dur, from, rate, fade, turn, mirror, reverse}, ...])`: a time to pose function.
  Moves cross-fade and the root carries on, so the figure never pops. Use `rate: 0` to hold a
  frame and `reverse: true` to set something down.
- `draw(ctx, pose, {x, y, s, yaw}, style, drawingNo, dyn)`: `yaw` 0 is front, 90 faces
  screen-right, 180 is the back.
  - Style keys: `face`, `talk` (0..1), `hair`, `handShape: {l|r: 'point'}`, `props`,
    `extras`, `reveal`, `dashed`.
  - `props`: `[{type: 'pencil'|'marker', hand, tip: [x, y]}]`.
  - `extras`: `[{z, draw}]`, drawn depth-sorted with the limbs.
  - Returns hand, finger, pen and marker-tip screen points.
- `dynamics(poseFn, t)`: hair springs, squash and stretch, and speed-line trails. It is
  stateless, so parallel render workers stay deterministic.
- Faces: there are 17 presets in `EXPR`:
  - neutral, happy, joy, excited, surprised, shocked, sad, cry, angry, thinking, skeptical,
    smug, wink, nervous, focused (tongue out), sleepy, proud.
  - `faceAt([[t, name, blendSec], ...], t)` returns the face at time t, with automatic blinks.
  - `faceMix(a, b, w)` blends two faces.
- Hair (`HAIR`): strands (sprout, spikes, swoop, curl, cowlick, pony, none) and natural hair caps.
  - Caps are what the user approved for the cast (like the stickman soccer games): a solid shape over
    the skull, cut along a 3D hairline (above the brows, over the ears, down to the nape), so it is right
    from every angle. `spiky` (short spiky tufts), `sweep` (side-swept bangs in pointed locks, strand
    lines flowing from the parting), `crop`, `sidepart` (quiff).
  - Colour with `hairColor`, `hairShade`, `hairShine`. `hairSquash` (0..1) flattens the hair after a
    bonk; `hairFlick` swings it.
  - A cap shows the crown when the head droops, and mocap heads droop. Stand the head up and pitch it
    with the gaze, and keep looks angled towards the camera (see `straightenHead`, `pitchHead` and
    `steadyLook` in `shorts/fable-vs-astra/short.js`).
- Arms start on the torso line (`shoulder: 0`), so the shoulders read as connected.
- Interaction helpers:
  - `writeAt(pose, 'r', target3D, w, 19, pole)` puts the pencil tip on the target.
  - `reach(pose, side, target3D, {weight, pole})` is two-bone arm IK that keeps the recorded
    elbow side.
  - `chin(pose, side, w)` is the thinking pose.
  - `lookAt(pose, target3D, w)`.
  - `unproject(view, sx, sy, depth)` turns a screen point into a 3D target.
- Pen writing: `penText(font, text, {x, y, size, speed, t0})`, `penAt(layout, t)` and
  `penInk(ctx, layout, t)`. Use the single-line font `motion/pen-readability.json`
  (EMS Readability, OFL).
- Intro:
  - `intro(t)` gives the phases: pencil in 0.45 s, draws 2.0 s, out 0.45 s.
  - `draw(..., {reveal})` returns `out.pen`.
  - `introPencil(ctx, I, out.pen, {s, penUp})` draws the pencil at the pen point.
  - Wake him with a squash pop, then surprised → joy.

## Solid contact (no passing through things)
The user rejected a lift where Kai's legs seemed to go into the box (Nov 29, 2026). Props are
solids, and these rules keep him out of them:
- `capsules(pose)` gives each body part a thickness: torso 4.5 cm, legs 3.2 cm, arms 2.6 cm,
  head = the drawn head.
- `clearBox(pose, {C, h}, {view, contact})` pushes a box forward until no part except the
  contact parts is inside it. With `view`, it also clears the legs, torso and head on screen,
  because a thin line that disappears behind a box reads as going into it.
- `grip(pose, side, box, w, {face})` puts the palm on a side face, or on the back face when
  pushing, at the point nearest the recording.
- `groundFeet` keeps the feet on the floor in every sampled pose.
- `chin()` rests the hand against the drawn head.
- Draw boxes as extras with `solid: {C, h}`. Any stroke that overlaps a solid on screen is
  drawn in front of it or behind it by its real depth there.
- Shoot box handling near profile (yaw 70–80). Rest the box in front of the shins. Anchor it to
  the hands at the grab, keep the same offset while it is held, and run `clearBox` on every frame.

## Floor contact (feet planted, never floating or sliding)

- **Import** (`mocap.py retarget`) places each ankle where the recording had it relative to its own
  hip. The scale comes from the longer recorded leg. Recorded skeletons often have uneven legs
  (in CMU 80_14 the right thigh is 10% longer), which used to leave one foot floating 3–7 cm.
- **Build** (`plant_feet`) handles each foot separately:
  - A foot is in contact while its ankle or ball is low and nearly still. The recorded toes are
    not trusted: in some clips they point up.
  - In contact, the foot becomes a canonical foot with the ball and toes on the floor, pinned
    where it landed (no skating). It keeps the recorded heel lift; if the leg can't reach, the
    heel rises further onto the toes.
  - Contact fades in and out over a few frames. The legs follow by two-bone IK.
  - The higher standing foot defines the floor, so the other knee bends a little rather than
    the body sinking.
  - Result: in every move the lowest sole sits within ±0.05 cm of y = 0, and no foot goes below
    the floor.
- **Drawing:** `soleOf(pose, side)` gives the drawn heel, ball and tip; the leg line runs down to
  the heel. Python's `sole_low` uses the same model. Each foot casts a small contact shadow that
  fades as the foot lifts.
- **Runtime:** `groundFeet` (inside `sample`) lifts anything below the floor. After blending,
  turning or speed-changing moves, call `footLock(f, t, pose)` with the pose function so planted
  feet stay where they landed.
- Check the feet with a close-up grid before rendering. Feet on the floor line are the
  acceptance test.

## Rules for using the cast in a Short
- Always draw Kai with this module; don't hand-animate limbs.
- Pick the move that matches the beat. Cross-fade with `track`.
- Correct contacts with IK: the box sides, the pencil tip, the pointing target.
- Faces follow the voiceover's tags:
  - [excited] → excited or joy
  - [serious] → focused or flat
  - [curious] → thinking
  - "the catch" → skeptical or nervous
- Talking lines drive `talk` from the voice envelope.
- The pencil intro plays over the opening card, so frame 0 still shows the subject
  (the hook rule).
- Hand writing uses the pen font and a pencil prop pinned to the ink. Keep written words to
  4–5 characters at arm's reach, or move Kai along.
