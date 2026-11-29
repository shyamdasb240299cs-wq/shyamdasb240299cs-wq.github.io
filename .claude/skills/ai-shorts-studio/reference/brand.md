# House style: "THE DROP" (working name, rename in `brand/brand.json`)

One look for every video, so a viewer recognises the channel in under a second. The only thing
that changes per video is the **subject tint**: the launching company's colour, used inside the
subject's spec card and its highlights. This replaces the reference channel's habit of
redesigning every video in the company's style.

## Identity at a glance

| Element | What it is | Why |
|---|---|---|
| **Spec sheet canvas** | Ink background `#0A0D14`, a 60 px engineering grid, small `+` registration ticks, a soft centre glow, slow drift | Reads as "lab notes", distinct from dot-grid whiteboards |
| **Signal line** | A thin accent line under the chapter rail that **moves with the voiceover's loudness** | Channel signature: "the line that listens" |
| **Chapter rail** | `01 DROP · 02 PLACE · …` at the top, the current chapter lit and a progress tick | Tells the viewer the video has a structure and an end |
| **Spec card** | The subject's "trading card": tint header, monogram, name, maker, date, class badge, 4 stat rows | Recurring signature asset; viewers learn to read it |
| **The Catch** | A red-stamped card with one honest limitation | Credibility, and it gets comments |
| **Verdict** | "✓ USE IT FOR / ✕ SKIP IF" | Payoff that makes the Short useful |
| **Captions** | Word-synced, 2–4 words, Inter 800, current word in accent, CAPS words underlined | Readable muted, and consistent |

## Colour

| Token | Hex | Use |
|---|---|---|
| bg | `#0A0D14` | canvas |
| panel / panelHi | `#121826` / `#18203A` | cards |
| line | `#26304A` | borders, dividers |
| text / muted | `#F3F5FA` / `#8B95AB` | type |
| **accent** | `#FF5A36` | brand signal orange: signal line, current caption word, marker notes, active chapter |
| data | `#38D9E8` | numbers, bars, neutral highlights |
| good / bad / warn | `#3DDC97` / `#FF4D6A` / `#FFB547` | verdict, catch, caveats |
| subject tint | per video | spec card header and subject highlight only |

Rules: accent orange belongs to the *channel*, never to a company. Do not use more than two
saturated colours in one frame (accent + one of data/tint/bad).

## Type

- **Display**: Sora 800 for names, titles and big numbers, letter-spacing −1 %.
- **Body / captions**: Inter 600–800.
- **Labels and data**: JetBrains Mono 500–700, uppercase labels with +8 % tracking.
- Minimum sizes on a 1080×1920 frame: labels **40 px**, body **48 px**, titles **88 px**, hero
  names **110 px+**. QA flags anything smaller.

## Layout grid (1080 × 1920)

```
y    0–180   YouTube top UI: keep empty
y  190–240   chapter rail (engine)
y  250–270   signal line (engine)
y  290–1250  MAIN stage: x 72–936 (stay left of the right-hand button rail)
y 1290–1450  caption band (engine): x 72–900
y 1500–1920  YouTube title and channel UI: keep empty
```

Components auto-stack inside MAIN with 36 px gaps unless a scene gives explicit boxes.

## Motion language

- **Snap-settle entries**: 260–340 ms, spring overshoot about 6 %, 60 ms stagger between
  siblings. Exits: 180 ms fade plus a 24 px drop.
- **Always alive**: the camera drifts from 1.00 to 1.03 scale across each scene; numbers count;
  the signal line moves. Nothing static for more than 2.5 s.
- **Punch-ins** on emphasised (CAPS) words: scale 1.00 → 1.05 in 120 ms, settle in 400 ms.
- **Transitions carry an element** across the cut:
  - `push`: slide with motion blur
  - `whip`: fast push with stronger blur and a slight tilt
  - `dive`: zoom into a keyed element, then the next scene grows out of it
  - `morph`: a keyed element flies from its old box to its new box
  - `wipe`: an accent band sweeps across
  - `cut`: hard cut with a 2-frame flash and a scale punch, for beat drops only
- **Sound**: a whoosh on every camera move, pops on cards, ticks on counters, a stamp on
  Catch and Verdict. A music bed is optional and auto-ducked under the voice.

## What to avoid (looks like the reference channel)

Hand-drawn whiteboard boxes, a dot grid, handwriting fonts for content, a yellow-plus-blue
palette, a "fun fact" segment, and restyling the whole video in a company's brand.
