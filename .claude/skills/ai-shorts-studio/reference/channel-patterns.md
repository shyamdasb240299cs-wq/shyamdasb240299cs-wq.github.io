# Reference channel study: what makes AI-launch Shorts work

Source: the last 15 Shorts of an AI-news channel, plus its 3 most-viewed older Shorts
(studied 2026-11-29). View counts come from the channel's Shorts tab. The visuals were read from
the 5 public frames YouTube serves for each Short: the first frame, frames at about 25 %, 50 % and
75 %, and the cover. YouTube blocked audio and transcripts from the cloud session, so the
**spoken** wording of their hooks is unknown. The hook pattern below is inferred from titles,
on-screen text and timing. If the user later pastes transcripts, refine `hook-playbook.md`.

**This is a study, not a template to copy.** Use it to understand why things work; build with our
own brand (`brand.md`) and our own beats (`hook-playbook.md`).

## The data

| # | Title | Views | Format |
|---|---|---|---|
| 1 | Gemini 4 Neon: Between Hydrogen and Carbon | 125K | launch |
| 2 | 3 Ways to Run an AI Agent on Cloud Run | 3.1K | tutorial |
| 3 | Gemini 4 Hydrogen: Google's New Everyday Model | 352K | launch |
| 4 | Gemini 4 Carbon : The New Frontier (re-cut) | 52K | launch |
| 5 | Claude Fable 5.2: The New Frontier from Anthropic! | 167K | launch |
| 6 | Gemini 4 Carbon: The New Frontier | 570K | launch |
| 7 | Qwen Calling Home? | 133K | investigation |
| 8 | Harness² Explained in 60 Seconds | 18K | concept |
| 9 | Kimi K3.1 Pro: Open Weights, Almost Opus | 58K | launch |
| 10 | The Internet Is on Fire (Patch These Now) | 5.2K | alert |
| 11 | Claude Duet: Anthropic's Proactive Agent | 180K | product launch |
| 12 | DeepSeek V4.1 Flash 1017: A "Minor" Update? | 69K | launch |
| 13 | Gemini 4 Argon Built All of This | 29K | demo reel |
| 14 | Meta's Muse Wonder - Fable Class Model | 16K | launch |
| 15 | What Is a Software Factory? | 14K | concept |
| 17 | Claude Haiku 5.5: Anthropic's New Workhorse. | 238K | launch |
| 20 | What Are Claude Code Mods? | 131K | concept on a hot product |
| 21 | Gemini 4 Argon: The New Frontier | 641K | launch |

- Launch Shorts (11): median **167K** views. Everything else (7): median **18K**. About 9×.
- The two non-launch hits both **name a hot product and ask a question** ("Qwen Calling Home?",
  "What Are Claude Code Mods?"). Generic topics flop ("3 Ways to Run an AI Agent…" 3.1K,
  "The Internet Is on Fire" 5.2K).
- Title shape of every top-7 Short: **`[Exact model name]: [one positioning phrase]`**
  ("The New Frontier", "Google's New Everyday Model", "Anthropic's New Workhorse",
  "Between Hydrogen and Carbon", "Open Weights, Almost Opus").

## The hook pattern of the viral ones (first ~20 s, inferred)

By the ~25 % frame (about the first 10–15 s) every top launch has put four things on screen:

1. **The name, big**: the official hero visual or logo plus the exact model name.
2. **A newness marker**: "just released", "just announced", a date, or a version stamp ("1017").
3. **A position against something the viewer already knows**:
   - sibling timelines ("Argon Oct 13 → Carbon Oct 28, ≈ 2 weeks")
   - "between Hydrogen and Carbon"
   - index scores against the previous model ("51 vs 50")
   - "CHEAPEST / FASTEST"
   - an "at max effort" comparison list against rival models.
4. **A credibility source**: "Google says", "Anthropic says", a quoted line from the company.

Then:

- **Middle (~50 %):** one hard number, shown big (a price per 1M tokens, a benchmark trio,
  context length, a token count, "1,000+ agents").
- **Late (~75 %):** a payoff segment. In the three biggest Gemini Shorts it is a "fun fact" about
  the codename: Argon is the #3 gas in air, Carbon becomes diamond under pressure, Neon comes from
  the Greek "neos", new.
- **End:** availability or price, or a pointer to a long video.

Summary formula: **NAME + NEW + POSITION in the first seconds → one PROOF number → a PAYOFF.**

## Recurring craft devices

- **Section tags** top-left: "just announced", "the problem", "what if", "00 LAUNCH / 03 ROLE / 04 RACE".
- **Attribution chips**: "Google says", "DeepSeek says".
- **Keyword caption pills** at about 60 % height; some videos use bold white captions with one
  yellow word.
- **Release-date timelines** and sibling line-ups.
- **Art style follows the launching company.** Twelve of 18 use a dark hand-drawn whiteboard look.
  The others borrow the company's look: light Google gradient, Anthropic cream serif, a purple
  brutalist poster, a cinematic mountain photo.

## Second look: texture, motion and UI mix (full-resolution close-ups)

- **Line work.** Clean vector strokes about 4 px wide on a 1080 frame, with a light wobble and
  the occasional doubled stroke end (rough.js / Excalidraw look). There is no paper or ink
  texture, and lines don't visibly re-draw ("boil").
- **Fills.** Mostly outlines. Some hatched fills (the purple "v3" frame), soft coloured glows
  under icons.
- **Lettering.** One Excalidraw-style handwriting face for labels and titles, monospace for
  code and numbers, and plain sans for small captions. Coloured headings ("mods" in cyan,
  "what if?" in yellow).
- **Mixed UI.**
  - Nested diagram boxes with arrows and dashed connectors.
  - Code tokens with hand strike-throughs (`git push --force`).
  - Frames with their title set into the border ("the factory").
  - Pills and labels, real screenshots and generated images in cards.
  - Occasionally a whole different look: editorial serif, poster, photo.
- **Characters.** No people. A cute pink robot icon (TV head, antenna) is reused as the
  "agent", and it doesn't act.
- **Motion.** Unknown from stills. A half-visible element at a frame edge suggests camera moves
  across one canvas.

What we take from this: the hand-drawn genre works. We make it richer:
- real texture on the ink and the board
- lines that boil like hand animation
- people who act on every element
- a deliberate mix of transitions instead of plain scrolls.

## Weaknesses we beat

1. **Empty first frame**: 6 of 18 open on a blank screen, including the two most-viewed. The
   first frame is what a scrolling viewer judges. Ours always shows the subject at frame 0.
2. **No stable identity**: the look changes every video, so nothing says "this channel". Ours
   keeps one hand-drawn board, the same characters, the same model card and caption style, and
   only *tints* them with the company colour.
3. **Tiny text**: credits, mono labels and dates are often 20–28 px on a 1080-wide frame,
   unreadable on a phone. Our minimum is 40 px; QA enforces it.
4. **Top-heavy layouts**: the lower 35–55 % of the screen is often empty, and some key visuals
   sit under the Shorts title bar. Ours uses a fixed safe grid.
5. **Captions are optional or tiny.** Ours has word-synced captions in a fixed band every time.
6. **Borrowed credibility.** Their footer "I work at Google" is a personal claim. We earn trust
   with sources on screen plus an honest **Catch** segment.

## What we keep (it is the genre, not their style)

- Model launches are the format that travels. Cover launches fast and name the model exactly.
- Name + newness + position in the first seconds.
- One big proof number per video.
- A memorable payoff late in the video to hold the viewer. Our payoff is **The Catch** and the
  **Verdict**, not a codename fun fact.
