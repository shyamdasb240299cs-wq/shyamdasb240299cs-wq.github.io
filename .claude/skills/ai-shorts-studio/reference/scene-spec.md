# `scene.json`: the visual script

`scene.json` describes **what the viewer sees**. Every time in it is an **anchor to the
voiceover** (a line or a spoken word), never a hard-coded second. When a new voice take
arrives, re-run `align.py` and everything re-times by itself. See
`examples/001-eleven-v4/scene.json` for a complete video.

```json
{
  "subject": {"name": "Eleven v4", "maker": "ElevenLabs", "tint": "#EDE9E1"},
  "scenes": [
    {"id": "drop", "chapter": "drop", "at": 0, "elements": [ … ]},
    {"id": "place", "chapter": "place", "at": "L2", "transition": {"type": "push"},
     "camera": {"punch": ["w:ninety"]}, "captions": "low", "elements": [ … ]}
  ]
}
```

## Time anchors (`at`, `out`, `countAt`, `itemsAt`, …)

| Anchor | Means |
|---|---|
| `0`, `3.2` | seconds (only for the first scene) |
| `"L3"` / `"L3.end"` | start or end of script line L3 |
| `"w:ninety"` | the first time the word is spoken **at or after the scene start** |
| `"w:Eleven v3"` | a caption display token (from `display`) also works |
| `"w:tags#2"` | the second occurrence after the scene start (`#` means occurrence, so never put `#` inside a word) |
| `"w:catch@L9"` | the word inside line L9 |
| `"w:v4.end"` | when that word ends |
| `"+0.4"`, `"w:Turbo-0.2"`, `"L5+0.3"` | offsets |

Words are matched case- and punctuation-insensitively, against what the voice says or the
caption display text. QA fails on any anchor it cannot find.

## Scenes

- `id`: unique name. `chapter`: `drop | place | proof | new | catch | verdict`. Consecutive
  scenes can share one chapter.
- `at`: scene start, normally the line that starts the beat (`"L5"`). The scene ends where the
  next one starts.
- `transition` (into this scene): `{"type": "push|whip|dive|morph|wipe|cut|fade", "dir": "left|right|up|down", "key": "…", "dur": 0.42}`
  - `push`/`whip`: slide (whip is faster and tilts).
  - `dive`: zoom into the previous scene's element `key`.
  - `morph`: the element with the same `key` in both scenes flies from its old box to its new one.
  - `wipe`: accent band sweep, used for The Catch.
  - `cut`: hard cut with a flash, for beat drops only.
- `camera`: `{"drift": 0.03, "punch": ["w:FLOODGATES"], "autoPunch": true}`. Words written in
  CAPS in the script punch in automatically, at least 1.2 s apart.
- `captions`: `low` (default) | `top` | `off`.
- `place`: `center` (default) | `top` | `bottom` sets the vertical alignment of auto-stacked
  elements. `gap` defaults to 36.

## Elements

Common keys: `type`, `key` (needed for morph, dive and annotate), `at`, `out` (fade out),
`in` (`pop|rise|slide|slideR|fade|flip|drop|none`), `box: [x, y, w, h]` (otherwise
auto-stacked in the stage x 72–936, y 290–1250), `width` (auto-stack width),
`align` (`left|center|right`), `allowOverlap`, `allowOutside`.
Rich text: `*word*` paints a word in the accent and adds a marker underline.

| type | Props | Use for |
|---|---|---|
| `specCard` | `name maker date mono tint flag badges[] stats[[label,value,"accent"\|"good"]] statsAt[]` | The subject's trading card. **Frame 0** (with `"in":"none"`) and the loop ending |
| `title` | `text size(104) lines(3) align` | Headline or claim; words rise in one by one |
| `kicker` | `text color align` | Small label with a live dot ("ElevenLabs says", "JUST RELEASED") |
| `text` | `text size(52) align color` | Source lines and small print (min 44 px) |
| `ladder` | `title items[{tag,label,value,highlight,tint}] mode:"timeline" insertAt newLabel` | Position against siblings or rivals; the highlighted row slots in at `insertAt` |
| `number` | `value from prefix suffix decimals label kicker countAt countDur delta source color(data\|accent\|good\|tint) size` | The big proof number (odometer count) |
| `bars` | `title items[{label,value,highlight,suffix,prefix,decimals}] max suffix itemsAt[]` | Benchmarks, latency, prices |
| `versus` | `a{label,value,sub} b{…} winner:"a"\|"b" winAt winLabel` | Head-to-head |
| `quote` | `text by size` | Company quotes ("Google says …") |
| `chips` | `items["…" or {text,highlight}] arrows itemsAt[] align` | Tags, features, flows (`arrows:true` gives find → exploit → patch) |
| `terminal` | `title lines["$ typed command", "output"] typeAt cps` | Prompts, API calls, CLI demos |
| `chat` | `user reply replyAt wps` | Model demos as chat bubbles |
| `image` | `src(relative to the video folder) h caption` | User-supplied screenshots or hero images (Ken Burns) |
| `monogram` | `text tint label` | Company badge without using a logo |
| `catch` | `text label("THE CATCH") source` | Signature limitation card (red stamp) |
| `verdict` | `use skip useAt skipAt` | Signature ending: ✓ use it for / ✕ skip if |
| `timeline` | `items[{date,label,highlight}] gap gapAt itemsAt[]` | Release history ("≈ 2 weeks") |
| `list` | `items[{text,icon,color}] itemsAt[]` | Checklists. Icons: `check x bolt globe clock mic wave user code coin warn spark layers lock` |
| `stamp` | `text sub color` | "#1", "NEW", "FREE": a slam stamp |
| `wave` | `bars color` | A waveform that moves with the voiceover (voice and audio topics) |
| `endcard` | `tagline handle` | Optional channel end card (rarely: the loop matters more) |
| `annotate` | `target(key) kind:"circle\|underline\|box\|arrow" label from[x,y] pad` | Marker notes on another element (overlay, no layout) |

## Composition rules (QA enforces most of them)

1. **Frame 0**: the first scene has a big element at `0` with `"in":"none"` (usually the spec
   card). QA fails otherwise.
2. **At most 3 elements per scene.** One idea per scene, 1.5–6 s long.
3. **Every line gets a visual change** while it is spoken: a new element, a reveal (`itemsAt`,
   `statsAt`, `countAt`), a transition or a punch-in. QA warns on any gap over 2.6 s.
4. **Reveal on the word**: anchor reveals to the word that names the thing (`"countAt": "w:ninety"`).
5. Keep everything in the stage: no overlaps, no text under 40 px, nothing under the Shorts UI.
6. Use **The Catch** with `wipe`, and **Verdict** then the **spec card loop** at the end.
7. Numbers and names on screen must match the script exactly, and the script must match the
   sources.
