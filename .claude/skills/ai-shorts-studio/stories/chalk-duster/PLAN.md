# Chalk vs Duster: production plan

A wordless story Short of about 54 s, from the user's story (Nov 30, 2026). The chalk draws a stickman. A
sleepy board duster wakes up and wants its board clean. The stickman fights back with drawings, and the
oil-can trick sends the duster flying back into the chalk box. Then the proud stickman slips on his own
oil and falls off the board, and the board is clean again. Tom & Jerry pacing, no captions, sound
effects only.

## Look and rules
Updated Nov 30, 2026, after the user's design notes; the beat table below still needs re-timing to match.

- **One 3D scene (three.js r149, WebGL):** wall, floor, blackboard with a wooden frame, chalk tray,
  chalk box, the chalk stick and the duster. Real lights and soft shadows.
- **The duster** (`duster3d.js`, model sheet in `dustersheet.js`, movement test in `dustermove.js`):
  - **Body:** an upright blackboard brush-eraser, 15.5 × 6.6 cm. A varnished wooden back with a gentle
    waist, a black brush plate, and a dense pad of short, even bristles with rounded, chalk-dusty tips
    (the user asked for dense, not spiky).
  - **Face:** on the wooden back. Glossy eyes (iris cap, pupil, catch-lights), eyelids with lash lines,
    arched brows, a painted mouth decal, and 3D lips for the kiss.
  - **Limbs:** chalk-white stick arms and legs like the stickman's.
- **The duster's arc:** it lies brush-down in the tray (an ordinary duster). When the chalk knocks it,
  it tips up onto its end, its chalk limbs draw themselves on, and it stands. It then hops onto the
  chalk ground line and walks on it with its brush against the board, wiping by pressing and wiggling.
- **The chalk ground line:** drawn by the chalk first, before the stickman. Both characters walk on
  it, and the oil is spilled on it.
- **The lady duster:** a 2D chalk drawing of the same upright duster with female features (lashes,
  heart lips, a bow, little heels).
- **Chalk drawings are 2D**, painted every frame into the board's texture. Shadows of the 3D props fall
  on them. Chalk grain, a soft dust bloom, and wiped chalk smeared to a grey haze.
- **2D↔3D rules:**
  - Only the brush erases chalk, where it presses on the board.
  - Every chalk line is drawn by the chalk stick, its tip on the line's growing end.
  - A drawing that leaves the board becomes 3D chalk: the stickman's arm reaching into the tray, and
    the stickman when he falls off the board.
- **Units:** cm. The board is the plane z = 0. Its bottom edge is y = 0, and the ground line is
  y = 12. The tray trough is at y ≈ -2, the room floor at y = -85, the camera at +z.
- **Sizes:**
  - stickman about 46 cm tall
  - duster 15.5 cm body plus about 6.5 cm stick legs
  - chalk stick 9 × 1.4 cm
  - chalk box 9 × 6 × 5.5 cm
- Keep the action out of the Shorts UI (right 13 %, bottom 18 %).

## Beats (seconds)

| t | Beat | Camera | Sound |
|---|---|---|---|
| 0.0 | Clean board, duster asleep in the tray, Zzz | medium-wide | snore |
| 0.6–1.6 | Chalk twitches, hops up, floats to the board | slow push | tik, whoosh |
| 1.6–5.6 | Chalk draws the stickman: head, face, body, arms, legs | push in | chalk strokes, taps |
| 5.9–7.9 | He blinks alive, looks at his hands, joy hop | | pop, xylophone blink, boing |
| 6.0–7.6 | Chalk floats down, lands, rolls and clinks the duster | | tak, roll, clink |
| 7.7–9.1 | Snore cut off, one eye opens, double take | push to duster | snort, blinks |
| 9.2–10.9 | Big yawn and stretch, rubs eyes | | yawn, squeaks |
| 10.9–12.6 | Sees the stickman waving, gets annoyed: "hmph" | | |
| 12.6–16.6 | Marches over, scrubs his feet off; he hangs, gulps, drops onto stumps | medium | steps, scrub, gulp, thud |
| 16.9–19.2 | Stickman shoves it; it skids away left, bonk | | slap, skid, bonk |
| 19.6–20.5 | His arm reaches out of the board into the tray (3D) and grabs the chalk | close | bloop, clink |
| 21.0–22.3 | Hops and draws new legs mid-air, lands | | chalk scribbles, taps |
| 23.0–25.6 | Duster steams and charges back; he draws a lady duster in its path; skid stop | | steam, scurry, chalk, skid |
| 25.7–28.6 | Heart eyes; she blinks alive and flutters; they pucker | close on the pair | boing, heartbeats, harp, twinkle |
| 28.7–29.6 | Smooch, and its felt wipes her away | | smooch, wipe, poof |
| 29.6–31.4 | Realisation (sad trombone); the stickman snickers | | wah-wah |
| 31.4–35.8 | Fury: steam whistle; it backs up, revs like a bulldozer, scrapes its feet | wide | steam whistle, reverse beeps, engine, scrapes |
| 32.8–34.7 | Stickman trembles, draws a bulb that lights up (warm light) | medium on him | teeth chatter, chalk, ding |
| 35.0–38.5 | Draws an oil can, tosses the chalk into the tray, pours oil; drips spill onto the tray | | chalk, clink, glug, drips |
| 38.6–41.4 | The charge; it slips, spins up over him and back into the chalk box | wide, follow | roar, slip, slide whistle up/down, crash, clatter |
| 41.6–43.0 | Legs kicking out of the box, then dazed with stars | | tweets |
| 43.0–46.4 | Phew; he dusts his hands and struts proudly | medium | sigh, steps |
| 46.4–48.0 | Slips on his own oil, pops off the board as 3D chalk, falls to the floor | tilt down | zip, pop, fall whistle, thud |
| 48.2–50.6 | The thud shakes the board, and the drawings crumble into the tray | back up | rumble, dust hiss |
| 50.6–54.0 | The duster sees the clean board, smiles, goes back to sleep: the opening frame again (loop) | opening framing | sigh, snore |

## Files
- `set3d.js`: renderer, camera, lights, room, board, tray, chalk box, chalk stick, helpers
- `duster3d.js`: the duster rig and expressions
- `chalk2d.js`: the board texture: slate, chalk drawing, smudges, the 2D drawings
- `story.js`: timeline, acting, camera, effects and sound cues (`window.ChalkDuster`)
- `sfx.json`: the CC0 sound sources (freesound ids) and cuts; `bin/fetch_sfx.py` rebuilds the library
  into `shorts-work/sfx-lib/`. Audio is never committed.
