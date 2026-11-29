# `scene.json`: the visual script (v2: board, cast and transitions)

`scene.json` says **what the viewer sees and what the characters do**. Every time is an
**anchor to the voiceover** (a line or a spoken word), never hard-coded seconds after the first
scene. A new voice take only needs `align.py` again; everything re-times by itself. The full
example is `examples/001-eleven-v4/scene.json`.

```json
{
  "subject": {"name": "Eleven v4", "maker": "ElevenLabs", "tint": "sky"},
  "cast": {
    "kai":  {"look": "messy", "start": {"scene": "drop", "x": 150, "facing": 1}},
    "echo": {"look": "messy", "style": "dashed", "color": "mint"}
  },
  "ending": {"type": "pullback", "at": "L11.end", "hold": 0.5},
  "scenes": [
    {"id": "drop", "at": 0, "cell": [0, 0], "elements": [ … ], "cast": [ … ]},
    {"id": "place", "at": "L2", "cell": [1, 0], "transition": {"type": "follow", "who": "kai"}, "elements": [ … ], "cast": [ … ]}
  ]
}
```

## Time anchors

| Anchor | Means |
|---|---|
| `0`, `3.2` | seconds (first scene only) |
| `"L3"` / `"L3.end"` | start or end of script line L3 |
| `"w:ninety"` | the first time the word is spoken **at or after the scene start**; caption display tokens work too (`"w:75%"`, `"w:10 seconds"`) |
| `"w:tags#2"`, `"w:catch@L9"`, `"w:v4.end"` | 2nd occurrence / inside line L9 / when the word ends (`#` means occurrence, so never put `#` inside a word: use `"w:number"`, not `"w:#1"`) |
| `"+0.4"`, `"w:Turbo-0.2"`, `"L5+0.3"` | offsets |

## The board

- Every scene is one 1080×1920 frame placed on an endless board. `cell: [col, row]` places it
  (one cell is 1320 × 2160 px). Neighbouring cells read best for `pan` and `follow`. Without
  `cell`, scenes are placed automatically: right for pans, down for screen transitions.
- Elements stay on the board after their scene, so the ending pull-back shows the whole story.
- Scene keys:
  - `camera: {"zoom": 1, "drift": 0.025, "punch": ["w:WORD"], "autoPunch": true, "follow": "kai", "offset": [x, y]}`.
    CAPS words in the script punch in automatically.
  - `captions: "low" | "top" | "off"`.
  - `area: [x0, y0, x1, y1]` and `place: "center" | "top" | "bottom"` control auto-stacking.

## Transitions (into a scene)

`{"type": …, "dur"?: s, "dir"?: …, "key"?: …, "who"?: …, "color"?: …}`

| type | Notes |
|---|---|
| `follow` | needs `who`; that character must **walk** across the scene start (use a `walk` with `speed` 500–650 that starts about 0.7 s before). The camera tracks them. |
| `pan` | glide with a slight zoom-out |
| `whip` | fast pan with smear and tilt |
| `dive` | `key` = an element of the **previous** scene to zoom into |
| `scribble` | an accent marker scribble covers, then uncovers (`color` optional) |
| `erase` | eraser wipe, used for the Catch |
| `cut` | hard cut on the scene's start word, with a flash and a punch-in |
| `fade` | crossfade (rarely) |

`ending: {"type": "pullback", "at": "L11.end", "hold": 0.5}` adds the whole-board reveal and the
dive back to frame 0 for the loop. Elements placed at `0` with `"in": "none"` stay visible, so
the last frame matches the first.

## Elements

Common keys:
- `type`, `key`, `at`, `out`
- `box: [x, y, w, h?]`: scene-local, inside the stage x 72–936, y 290–1250
- `rot` (degrees, for a hand-placed tilt)
- `in`: `write | draw | pop | slap | drop | slide | fade | none`, each component has a sensible default
- `allowOverlap`, `allowOutside`.

Rich text: `*word*` marks the accent word, decorated by `deco`: `underline` (default for titles),
`highlight` or `circle`.

| type | Props | Use for |
|---|---|---|
| `title` | `text size(92) lines deco speed` | handwritten headline that writes on |
| `text` | `text size(50) ink` | small handwritten lines |
| `scrawl` | `text color size(62)` | Caveat asides: "ElevenLabs says…", "+20!" |
| `note` | `text color(yellow\|pink\|mint\|orange\|blue\|lilac) size rot tape write` | sticky note that slaps on |
| `box` | `label sub value color hachure flag` | labelled box; stack boxes for line-ups |
| `card` | `name maker date mono tint flag badges[] stats[[label,value,color]] statsAt[] nameSize` | the subject's model card (frame 0 and the loop ending) |
| `label` | `text color fill ink size` | rough pill |
| `number` | `value from prefix suffix decimals label source countAt countDur color size` | handwritten odometer with a burst when it lands. Start it ≤ 1 s before `countAt` (QA warns). |
| `bars` | `title items[{label,value,highlight,color,suffix}] itemsAt[] suffix max` | hatched bar chart (`key.0` targets a bar) |
| `versus` | `a{label,value,sub} b{…} winner winAt winLabel` | head-to-head |
| `timeline` | `items[{date,label,highlight}] itemsAt[] gap gapAt` | release history |
| `podium` | `label` | 1st/2nd/3rd blocks; characters can `hop` onto `podium.1` |
| `terminal` | `title lines["$ typed", "output"] typeAt cps` | API calls, prompts; `[tags]` show in yellow |
| `chat` | `user reply replyAt` | demo exchange with typing dots |
| `chips` | `items["…" or {text,color}] itemsAt[] size emitFrom:"actor"` | tags; with `emitFrom` they fly out of that character's prop or hand |
| `list` | `items[{text,mono,mark,strike}] itemsAt[] markAt[] strikeAt[]` | checklists; characters can `mark` or `strike` them |
| `verdict` | `use skip useAt skipAt useLabel skipLabel` | ✓ use it for / ✕ skip it if; characters tick and cross |
| `catch` | `text source label` | red "the catch…" card with a warning sign |
| `stamp` | `text sub color rot` | slam stamp ("#1") with a burst and a shake |
| `slam` | `text size lines color` | poster type ("THE VERDICT") with a shake |
| `quote` | `text by` | quote card |
| `icon` | `name size color label fill` | mic megaphone stopwatch globe trophy speaker headphones bolt warn star check cross clock robot doc code heart spark wave rocket user lock |
| `image` | `src caption h` | polaroid with tape (user-supplied screenshots) |
| `wave` | `bars color` | waveform that moves with the voiceover |
| `arrow` | `from to ("key.top" or [x,y]) bend label labelAt color` | hand-drawn arrow (overlay) |
| `annotate` | `target part kind(circle\|underline\|box\|strike\|highlight) label color` | marker note on an element (overlay) |
| `doodle` | `kind(sparkle\|burst\|swirl\|exclaim\|question\|sweat\|any icon) size color` | decoration |

## Cast: characters and actions

Declare actors in `cast`:
- `look`: `messy | cap | bun | none`
- `accessory`: `headphones | glasses`
- `scale` (default 1.18, about 380 px tall)
- `color`
- `style: "dashed"` for ghost or clone
- `start: {scene, x, facing}`. Without `start` they wait off-board; with `appear` they fade in.

Each scene's `cast` lists actions in **that scene's coordinates**. Positions are `x` on the
floor (y ≈ 1246), and targets are element keys or `key.part`. `at` is the anchor of the
**important moment**, as shown in the table:

| do | Props | `at` means |
|---|---|---|
| `enter` | `from: left\|right, to, speed` | starts walking in |
| `walk` | `to, speed` (≥ 500 for cross-scene `follow`) | starts walking |
| `exit` | `to: left\|right` | starts walking out |
| `place` | `x, facing` | teleports (hide it behind a cut) |
| `appear` / `vanish` | `x, facing` | fades in or out with a sparkle |
| `hop` | `onto: key.part` or `to`, `height` | **lands** |
| `cheer` / `jump` | `dur, height` | takes off |
| `point` / `look` / `present` | `target, dur` | arm is out |
| `shrug` | `dur, sweat` | starts (good for the catch) |
| `think` / `wave` / `hips` | `dur` | starts |
| `toss` | `target` (the element arrives by being thrown) | element **lands** |
| `bring` | `target, from, hold: over\|front, stepBack` | element is set down |
| `push` | `target, from` | element arrives |
| `move` | `target, fromPos: [x, y], hold` | element is set down at its box |
| `pin` | `target` | the note is slapped onto the board |
| `write` | `target` (title, text, scrawl or box), `standOff` | **writing starts**; the character walks along with a marker |
| `strike` / `mark` | `target: key.N`, `kind: check\|cross` | the stroke starts |
| `megaphone` / `mic` | `target` / `facing`, `dur` | prop up |
| `wear` | `item: blindfold\|headphones\|glasses\|null` | put on or take off |
| `say` | `text, dur, side: left\|right` | speech bubble appears (auto-hides at scene end) |

Rules that keep characters looking right:
- Text a character writes must be **above its head** (y ≤ 850 on the default floor). The
  character stands just to the left and walks along the line.
- Give a character room: no element across its body unless it is holding or marking it.
- One action at a time. Leave about 0.3 s between actions so the poses settle.
- Before a cut or a screen transition, put the character where the next scene needs them, with
  `enter` or `place`.

## Composition rules (QA enforces most)

1. **Frame 0**: a big element at `0` with `"in": "none"` (the card), plus the character doing
   something (`present`).
2. At most 4 elements per scene. One idea per scene, 1.5–6 s.
3. Something changes at least every 2.6 s, and every line gets a visual change.
4. Reveal on the word that names the thing.
5. Mix transitions. Use the `erase` for the Catch and `pullback` for the ending.
6. Everything inside the stage, no overlaps, nothing under the Shorts UI.
7. On-screen numbers and names match the script, and the script matches the sources.
