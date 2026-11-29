# 001 · Eleven v4: voiceover script

**Concept:** ElevenLabs launched Eleven v4: AI voices you can direct like an actor. What
changed, the proof, and the one catch.

**Title options**
1. Eleven v4: AI Voices That Take Direction
2. Eleven v4 Just Made AI Voices Act
3. Eleven v4 vs v3: 90 Languages and One Catch

## Hook (first ~14 s)

| Beat | Time | Spoken | On screen |
|---|---|---|---|
| Drop | 0–4 s | "Eleven V-four just dropped, and AI voices finally take DIRECTION." | Model card + Kai presenting it at frame 0; he cheers on "dropped"; the headline writes on |
| Position | 4–9 s | "It follows Eleven V-three, and jumps from seventy to more than ninety languages." | Camera follows Kai to the v3 box; he tosses the v4 box on top; 70 → 90+ |
| Proof | 9–13 s | "ElevenLabs says it ranks number one on Artificial Analysis' voice arena." | Kai hops onto the #1 podium; "#1" stamp slams; the source note slaps on |
| Loop | 13–14 s | "But there's one catch." | Kai shrugs, sweating: "…but there's one catch" bubble (paid off at 31 s) |

## Paste into ElevenLabs (model: eleven_v4)

```
[excited] Eleven V-four just dropped, [short pause] and AI voices finally take DIRECTION.

[confident] It follows Eleven V-three, and jumps from seventy to more than ninety languages.

[amazed] ElevenLabs says it ranks number one on Artificial Analysis' voice arena.

[curious] But there's one catch.

[confident] In ElevenLabs' own blind tests, listeners preferred it about seventy-five percent of the time.

[snappy] What's new? You direct it with tags, like excited, [short pause] or whispers.

[amazed] It clones a voice from just TEN seconds of audio.

[confident] And ElevenLabs measured Turbo starting to talk in about one hundred fifty milliseconds.

[serious] The catch? [short pause] SSML break tags don't work in V-four. Pauses come from tags and punctuation.

[warm, confident] Use it for narration that needs real acting. [short pause] Skip it if your pipeline depends on SSML timing.

[playful] Remember the name... Eleven V-four.
```

**Recording notes**
- Model **eleven_v4** (not Turbo). Pick an energetic explainer voice. Start Stability around
  the middle; lower it if the tags feel flat.
- Generate 2–3 takes. Listen for "Eleven V-four" (should sound like "eleven vee four"),
  "SSML" (spelled out) and "Artificial Analysis".
- Download as MP3 and send it as is. If you change any words while recording, that's fine:
  tell me, and the visuals will follow.
- 129 spoken words, about 43–47 s.

## Beat table

| Line | Beat | What the viewer sees |
|---|---|---|
| L1 | DROP | Frame 0: hand-drawn model card + Kai presenting it. He cheers on 'dropped'; the headline writes itself and 'direction' gets a marker highlight. |
| L2 | PLACE | Follow shot: the camera walks with Kai across the board to the v3 box. He tosses the v4 box on top and writes '+20!'; 70 → 90+ counter. |
| L3 | PROOF | Whip → Kai hops onto the #1 podium, a '#1' stamp slams in, the 'voice arena' sticky note slaps on. |
| L4 | PROOF | Stamp steps aside; Kai shrugs, sweating: '…but there's one catch' bubble (the open loop). |
| L5 | PROOF | Scribble wipe → Kai walks in blindfolded for the blind test; rival chips pop; 75% counter, blindfold off, cheer. |
| L6 | NEW | Dive into the 75% → 'Direct it like an actor'; tagged script types in a terminal; Kai's megaphone fires tag chips. |
| L7 | NEW | Cut → Kai talks into a mic, a waveform follows the voice, and a dashed clone of Kai appears and waves; 10 s counter. |
| L8 | NEW | Pan → hand-drawn race bars: 150 ms vs 262–814 ms; Kai points at Turbo and cheers. |
| L9 | CATCH | Eraser wipe → 'the catch…' card; Kai crosses out <break/> and ticks [pause] … —, then shrugs. |
| L10 | VERDICT | Pan → 'THE VERDICT' slams in; Kai ticks 'use it for' and crosses 'skip it if' with a giant pencil. |
| L11 | VERDICT | Whip → the model card returns with its stats; Kai waves; the camera pulls back to the whole board and dives into frame 0 (loop). |

## Sources
- ElevenLabs blog, "Introducing Eleven v4" (Sep 28, 2026): launch date, v4 + v4 Turbo, 90+
  languages, tags followed more accurately, 10-second instant clones, "Ranked #1 by Artificial
  Analysis (Provider Voice Arena Leaderboard, Sept 2026)", "~75%" blind-test preference,
  Turbo "~150ms" median time to first speech vs 262–814 ms for the rivals tested.
  https://elevenlabs.io/blog/eleven-v4
- TechCrunch (Sep 28, 2026): v3 supported 70 languages; v4 lets you stack tags.
  https://techcrunch.com/2026/09/28/elevenlabs-new-v4-speech-model-supports-more-expression-control-and-90-languages/
- ElevenLabs docs, Eleven v4 prompting: SSML break tags are not supported in v3 or v4.
  https://elevenlabs.io/docs/best-practices/prompting/eleven-v4
