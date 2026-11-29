# Voiceover script format (ElevenLabs Eleven v4)

Step 1 of every video produces two files in the video folder:

- `script.md`: what the user reads. It has the hook, titles, sources, the **paste-ready
  ElevenLabs block**, and a beat table with what the viewer sees on each line.
- `script.json`: what the tools read. The same lines, with display forms for captions.

## Eleven v4 rules (from ElevenLabs' v4 prompting docs and audio-tag list, read 2026-11-29)

- Tags go in **square brackets before the words they colour**: `[excited] Eleven v4 just dropped.`
  Parentheses or braces may be read aloud.
- A tag carries forward, so add a new one only where the delivery shifts. Use **one tag per
  clause** at most. Stack at most 2 descriptors inside one bracket: `[amazed, quiet]`.
- Custom natural-language tags work: `[like a sports commentator, speeding up]`,
  `[confident, matter-of-fact]`. Describe the *voice*, never actions (`[grinning]`, `[pacing]`).
- **No SSML** (`<break>` is not supported in v4). For pauses use `[short pause]`, `[pause]`,
  `[long pause]`, an ellipsis `...` (hesitant weight) or a dash ` - ` (a quick beat).
- **Emphasis with CAPITALS**, at most 1–2 words per sentence: "it takes DIRECTION".
- **Write numbers, symbols and acronyms the way they are spoken**: "ninety languages",
  "one hundred fifty milliseconds", "number one", "A I" or "AI" (test it), "per million tokens".
  For tricky names, use IPA between slashes or a phonetic respelling.
- Avoid sound-effect tags (`[applause]`, `[explosion]`): v4 may generate the sound. Our sound
  design is added in the edit.
- Match tags to the voice. A calm narrator voice won't shout well; pick a voice whose training
  fits an energetic explainer.
- Generate 2–3 takes and keep the best. Lower Stability gives more expressive and varied
  delivery; higher gives more consistent delivery. Use model **eleven_v4**, not Turbo (Turbo is
  for real-time agents).

### Tag palette for AI-news Shorts

| Moment | Tags that work |
|---|---|
| Drop / headline | `[excited]`, `[confident]`, `[amazed]`, `[like a news anchor breaking a story]` |
| Position / compare | `[matter-of-fact]`, `[curious]`, `[confident]` |
| Big number | `[slowly]` before it, `[amazed]` after, or `[short pause]` before the number |
| Lists / features | `[snappy]`, `[rushed]` (short lists only) |
| Catch | `[serious]`, `[skeptical]`, `[sarcastic]`, `[low, measured]` |
| Verdict | `[warm, confident]`, `[playful]` |
| Loop line | `[quietly, knowing]` or the same tag as the drop |

Use `[laughs]`, `[sighs]` and `[whispers]` at most once per video, and only when the line earns it.

## Pacing

- Target **165–185 words per minute**: 105–135 spoken words for a 40–50 s Short.
- One idea per sentence, 6–14 words each. Front-load the noun ("Eleven v4 ranks…", not "It is
  ranked by Artificial Analysis as…").
- Put a `[short pause]` right before every big number and before the loop line.

## `script.json` schema

```json
{
  "id": "001-eleven-v4",
  "title_options": ["…", "…", "…"],
  "subject": {"name": "Eleven v4", "maker": "ElevenLabs", "date": "SEP 28, 2026", "tint": "#E9E4DA", "mono": "XI"},
  "voice": {"model": "eleven_v4", "notes": "energetic male or female explainer voice; stability middle"},
  "sources": [{"label": "ElevenLabs blog: Introducing Eleven v4", "url": "https://elevenlabs.io/blog/eleven-v4"}],
  "lines": [
    {
      "id": "L1",
      "beat": "drop",
      "text": "[excited] ElevenLabs just taught AI voices to take DIRECTION.",
      "display": {"ElevenLabs": "ElevenLabs"},
      "visual": "Spec card at frame 0; kicker JUST RELEASED · SEP 28"
    }
  ]
}
```

- `text` is exactly what gets pasted into ElevenLabs for that line, tags included.
- `display` maps spoken phrases to caption text, for example
  `{"one hundred fifty milliseconds": "150 ms", "number one": "#1"}`. Keys must match the spoken
  words, ignoring case and punctuation.
- `beat` ∈ `drop | place | proof | new | catch | verdict`. These become the chapter labels.
- `visual` is a short note of what the viewer sees on that line. The scene spec realises it.

## `script.md` layout (what the user receives)

1. **Concept in one line** and the **3 title options**.
2. **Hook breakdown**: the D.P.P.L. table filled in for this video.
3. **Paste into ElevenLabs** in one fenced block: every line's `text`, one line per paragraph,
   with tags. The user pastes this unchanged.
4. **Recording notes**: voice choice, stability, how many takes, any words to listen for
   (names, numbers).
5. **Beat table**: line id, beat, spoken text, what's on screen.
6. **Sources**: every claim mapped to a link.
