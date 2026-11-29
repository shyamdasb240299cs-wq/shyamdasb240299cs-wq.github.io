# House style: hand-drawn board + outline characters

The working name is "THE DROP"; rename it in `brand/brand.json`.

Every video happens on **one big hand-drawn board**. The camera travels across it, and outline
characters walk around **building the board**: they carry boxes in, toss notes, write the
headline, cross things out and tick boxes. At the end the camera pulls back to show the whole
board, then dives into the first shot so the Short loops.

How this differs from the reference channel (see `channel-patterns.md`):

| Reference channel | Ours |
|---|---|
| Clean vector strokes, no texture | Grainy ink strokes, paper-grain board, lines that wobble 8 times a second like hand animation |
| Static robot-icon mascot | Outline **people** with real body language who interact with every element |
| One handwriting font everywhere | Shantell Hand (legible, bouncy) + Caveat scrawls + Bricolage Slam poster type + JetBrains Mono for code |
| Yellow + blue on black, dot grid | Warm chalk-white on slate, orange brand accent + pastel markers, no dot grid |
| Cuts and scrolls (inferred) | A mixed set of transitions on one board (below) |
| "Fun fact" closer | **The Catch** + **Verdict**, then a pull-back loop |

## Palette (`brand.json` → colors)

| Token | Hex | Use |
|---|---|---|
| board / panel | `#17191E` / `#1D2026` | board and card fill |
| ink / muted / dim | `#F3EFE6` / `#A4A7AF` / `#5F636C` | lines and text |
| **accent** | `#FF7847` | channel orange: current caption word, highlights, scribble wipe |
| yellow, mint, sky, pink, lilac | `#FFD84D` `#4FE3B0` `#6EC1FF` `#FF7EB9` `#B49CFF` | marker colours for chips, tints, bars |
| red / green | `#FF5A5F` / `#5EE08A` | catch, cross, tick |
| note colours | yellow, pink, mint, orange, blue, lilac | sticky notes (dark ink text) |

Keep to at most 2–3 marker colours per scene.

## Type

| Face | Use | Minimum |
|---|---|---|
| Shantell Hand 600–800 | titles, labels, numbers, captions | 44 px |
| Caveat 700 | scrawled asides ("ElevenLabs says…", "the catch…") | 44 px |
| Bricolage Slam 800 | poster moments (`slam`, `stamp`) | 120 px |
| JetBrains Mono 600 | code and tags in `terminal` / list items | 38 px |

## Characters

- Outline-only figures: a bean body, round head, simple face (dot eyes, eyebrows, mouth that
  changes with the action), messy-hair scribble. The default size is about 380 px tall.
- They **act**, never just stand:
  - get around: `enter`, `walk`, `exit`, `hop` onto things
  - handle elements: `toss` them in, `bring` them carried over the head, `push` them,
    `write` text, `strike` or `mark` items
  - gesture: `point`, `present`, `cheer`, `shrug`, `think`, `wave`, `hips`
  - use props: a `megaphone`, a `mic`, a blindfold or headphones (`wear`)
  - talk: `say` puts up a speech bubble.
- They write with a marker. When the target is out of reach they switch to a giant pencil
  (a gag, not a bug).
- A second character can `appear` (`"style": "dashed"`, its own colour), for example as a voice
  clone.
- Feet stay planted while walking, the body bobs and the arms swing, and every jump has an
  anticipation crouch, an arc, a landing squash and a dust puff.

## Layout (1080 × 1920, scene-local)

```
y    0–180   YouTube top UI: keep empty
y  290–1250  stage: elements live here, x 72–936
y ≈1246      floor line: characters stand on it, about 380 px tall (head top ≈ 865)
y 1300–1460  caption band (engine)
y 1500–1920  YouTube title and channel UI: keep empty
```

With a character on the floor, keep elements **above y ≈ 850**, or beside the character. Text a
character writes must sit above its head height.

## Transitions (mix them, never the same one twice in a row)

| Type | Feel | Use for |
|---|---|---|
| `follow` | tracking shot: the camera travels with a walking character to the next part of the board | continuity, "let's go see" |
| `pan` | the camera glides across the board, breathing out a little | default move |
| `whip` | fast pan with smear and tilt | energy, punchlines |
| `dive` | zoom into an element until the next scene takes over | going deeper into a number or card |
| `scribble` | an orange marker scribble covers the screen, then uncovers the next scene | big beat changes |
| `erase` | a board eraser wipes the old scene away | THE CATCH ("wipe that smile off") |
| `cut` | hard cut with a flash and a punch-in | drops on a word |
| ending `pullback` | whole-board reveal, then a dive back into frame 0 | always the last beat; makes the loop |

## Sound

Every action sounds:
- writing: marker scribbles
- walking: footsteps
- notes landing: paper slaps
- hops: boings
- boxes landing: thuds
- the eraser: rubbing
- camera moves: whooshes
- counters: ticks
- stamps: stamp hits.

All of it is synthesised, so there is nothing to license. A music bed is optional and ducks
under the voice.
