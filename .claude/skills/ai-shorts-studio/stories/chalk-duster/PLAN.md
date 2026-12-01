# Chalk vs Duster: production plan

A wordless story Short of 50 s, from the user's story (Nov 30, 2026). The chalk draws a ground line and a
stickman. Flying home, it knocks a sleeping board duster awake. The duster wipes the stickman's feet off; he
fights back with drawings; the oil-can trick sends the duster flying back into the tray; then the proud
stickman slips on his own oil and falls off the board, and the board is clean again. Tom & Jerry pacing, no
captions, a few quiet, realistic sound effects. It loops: the last frame is the first.

## Look and rules (Dec 1, 2026, after the user's notes)

- **Quality:** the same bar as the Fable vs Astra master: 1440 × 2560, 60 fps, rendered in three.js r149
  (WebGL, SwiftShader in headless Chromium).
- **One locked-off camera:** straight on, one framing for the whole video, no moves and no close-ups.
  `SHOT = {x: -6, y: 23.5, h: 92, tilt: 2.5}`: the board, the tray, the chalk box at the left and the wall
  below. The action keeps clear of the Shorts UI (the right-hand buttons, the bottom caption band).
- **Set (`set3d.js`):** varnished oak frame and tray (procedural colour, normal and roughness maps: growth
  rings, fibres, pores, ray flecks, a clear coat), chalk dust in the trough and on the lip, chalk crumbs.
  A printed cardboard chalk box (no brand) with its lid folded back against the board and sticks of
  different lengths. Slate with a fine tooth. Light: a large warm spot from the upper left, so the light
  pools on the board and falls off towards the edges, a dim cool fill and a soft rim; soft shadows;
  ACES tone mapping; a light vignette in the final composite.
- **The duster (`duster3d.js`):** an upright beech brush-eraser with chamfered edges and finger grooves, a
  dense fibre pad with chalk-dusty tips, a chalk face drawn on the wood (like the stickman's) and chalk
  stick limbs. Collisions keep it out of the board, the rail, the tray floor and the lip.
- **Chalk drawings are 2D**, painted every frame into the board texture (`chalk2d.js`): grain, a soft
  bloom, wiped chalk smeared to a faint haze. Every line is drawn by the chalk stick with its tip on the
  line's growing end, slowing into and out of each stroke and lifting between strokes. When the stickman
  draws, the 3D stick runs from the pen point back through his 2D hand and out of the board.
- **2D and 3D:** only the brush erases, where it presses on the board. A drawing that leaves the board
  becomes 3D chalk: his arm reaching out of the board into the tray, and his whole figure when he falls.
- **Motion:** mocap clips (`engine/stickman.js`), feet kept planted with `K.footLock`; he changes place and
  turns only in the air, so his feet never slide or cross.
- **Units:** cm. The board face is z = 0, its bottom edge y = 0; the ground line y = 4.5; the tray floor
  y = -2; the camera looks from +z. Stickman 44 cm tall (scale 0.26), duster 15.2 cm plus 6.8 cm legs,
  chalk stick 9 × 1.3 cm, chalk box 9 × 5.6 × 5.5 cm.

## Beats (seconds, `T` in story.js)

| t | Beat | Sound |
|---|---|---|
| 0.0–0.6 | Clean board, the duster asleep brush-down in the tray, the chalk beside it | (room) |
| 0.6–3.0 | The chalk lifts out of the tray and draws the ground line | tap, one long stroke |
| 3.3–6.6 | It draws the stickman: head, face, body, arms, legs | strokes |
| 6.75–9.7 | He comes alive, looks at his hands, hops for joy | |
| 6.75–8.6 | The chalk flies home and knocks the duster's end, rattles to rest | knock, taps |
| 8.1–11.2 | The duster shivers, tips up on its end, chalk legs grow, it turns, its face and arms draw on | thud, soft strokes |
| 11.35–13.9 | Yawn and stretch; it sees him waving, folds its arms | |
| 14.0–16.4 | Hops out of the tray onto the line, marches over | thump, light steps |
| 16.5–18.35 | Lies on its side and scrubs his feet off | eraser scrub |
| 18.5–20.1 | Gets up and steps back, smug; he hangs in the air, looks down, drops onto his stumps | tap, thud |
| 20.85–22.1 | He shoves it; it skids away and stands there dizzy (spiral eyes) | knock, skid |
| 21.9–23.4 | He crouches; his arm comes out of the board as 3D chalk, takes the stick from the tray | clink |
| 23.5–24.56 | Leaps, draws new legs in mid-air, lands at his second spot facing left | two strokes, tap |
| 24.9–27.2 | The duster comes for him; he draws a lady duster; it stops dead | steps, chalk scribble |
| 27.35–30.4 | Heart eyes; she comes alive and flirts; it creeps closer, they lean in | |
| 30.55–31.35 | It slips, topples over her and wipes her off | eraser swish, thud |
| 31.4–35.3 | He laughs; it gets up, looks for her, realises, backs up like a bulldozer | steps |
| 35.4–39.9 | It scrapes a foot like a bull | three scrapes |
| 33.9–35.9 | He trembles, draws a bulb above his head, it lights (warm glow and light) | strokes, tink |
| 35.9–36.6 | 'Idea!' hop | |
| 36.7–39.85 | Draws an oil can, tosses the chalk home, picks the can up and pours oil on the line | strokes, clatter, pour |
| 39.9–42.1 | The charge; it slips on the oil, flips into the air and lands back in the tray as it began | steps, swish, clatter |
| 42.45–43.45 | He cheers and puts the can down | tap |
| 43.55–44.9 | A proud step onto the oil: he slips, peels off the board as 3D chalk and falls out of frame | swish, clatter |
| 45.7–48.1 | The drawings fade into falling chalk dust | quiet dust |
| 48.1–49.3 | The duster's chalk limbs fade | |
| 49.3–50.1 | The opening frame again (checked pixel-identical) | |

## Files
- `set3d.js`: renderer, camera, lights, room, board, tray, chalk box, chalk sticks, the final composite
- `duster3d.js`: the duster: model, fibres, chalk face, limbs, collisions, pose
- `chalk2d.js`: the board texture: slate, chalk drawing (eased strokes, `penAt`, `strokeTimes`), erasing,
  the 2D drawings (lady, bulb, oil can, puddle)
- `anim.js`: small timing helpers
- `story.js`: the timeline, acting, chalk handling and sound cues (`window.ChalkDuster`)
- `dustersheet.js`: the duster's model sheet; `looktest.js`: a look test of the set at the locked camera

## Render

```
node bin/render_story.cjs stories/chalk-duster <out.mp4> --global ChalkDuster \
  --scripts engine/vendor/three-r149.min.js --file set3d.js,duster3d.js,chalk2d.js,anim.js,story.js \
  --fps 60 --scale 1.3333 --workers 2 --jpeg --crf 14
```

About 1.6 s per frame (SwiftShader already uses every core, so more workers do not help); about 85 min
for the master. Check frames first with `bin/story_frames.cjs` (`--rs 1.3333` for full-resolution crops).

## Sound sources
All CC0 from freesound.org, cut to 48 kHz mono WAV in `shorts-work/sfx-lib/` (audio is never committed):
chalk_a 178433, chalk_b 210319, chalk_c 378400, chalk_tap 447925, eraser 334979, clatter_a 349273,
clatter_b 204363, pour 207781, drip 273870, sand 326304, steps 748476.
