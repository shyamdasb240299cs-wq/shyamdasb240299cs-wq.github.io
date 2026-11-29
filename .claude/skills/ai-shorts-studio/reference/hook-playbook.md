# Hook playbook and beat structure

Built from `channel-patterns.md`: the viral launches put NAME + NEW + POSITION on screen in the
first seconds, then one PROOF number, then a PAYOFF. We keep that order and fix its weak spots:
the subject shows at frame 0, the spoken claim lands in the first 1.5 s, and an open loop is
paid off later by **The Catch**.

## The first 8 seconds: the D.P.P.L. hook

| Time | Beat | Spoken (≈ words) | On screen at that moment |
|---|---|---|---|
| 0.0–1.6 s | **D**rop | Name + newness verb + headline claim (8–12) | Spec card already fully visible at frame 0. The newness kicker ("JUST RELEASED · SEP 28") is on the card. |
| 1.6–4.5 s | **P**osition | One comparison the viewer already knows (8–12) | A ladder, versus or timeline slides in; the new model locks into its slot. |
| 4.5–7.0 s | **P**roof teaser | The single most surprising number (5–8) | Odometer number counting, with source chip ("ElevenLabs says"). |
| 7.0–8.5 s | **L**oop | An open loop paid off at The Catch (4–8) | Catch chip blinks once in the chapter rail. |

Rules:
- **The first word is the subject's name** (or "This is…" + name). No "Hey guys", no intro, no
  logo sting before the claim.
- **Frame 0 must be readable as a thumbnail**: the subject's name is at least 90 px, plus the
  newness kicker. The engine's QA fails a video whose first frame is empty.
- **The position compares against something famous** (the previous version, the market leader,
  a price the viewer knows). Never compare two things the viewer has never heard of.
- **Only one number in the hook.** Pick the one with the biggest gap or surprise.
- **The loop line is short and specific**: "But there's one catch." / "And the weird part is
  the price." / "One thing they didn't tell you."

### Hook templates (fill the brackets; keep ElevenLabs tags)

1. **Leader**: `[excited] {Model} just dropped, [short pause] and it's {beats/matches} {famous rival} at {fraction} of the price. [curious] But there's a catch.`
2. **Ladder**: `[confident] {Company} just slotted {Model} {between/above} {sibling A} and {sibling B}. [amazed] On {metric}, it's already {number}. [curious] Here's the part nobody's talking about.`
3. **Speed run**: `[excited] {Model} is out, [short pause] and it {verb} in {tiny number} — {comparison}. [serious] There's a catch though.`
4. **Mystery**: `[curious] Why is {Model} {surprising behaviour}? [short pause] {Company} just shipped it, and {position}. [whispers] The answer is the catch.`
5. **Minor update?**: `[skeptical] {Company} calls {Model} a "minor" update. [short pause] [amazed] It {jumps/doubles} {metric} to {number}. [curious] So what's the catch?`

## Beat structure for the whole Short (40–50 s, 105–135 spoken words)

| # | Chapter | Seconds | Job | Typical components |
|---|---|---|---|---|
| 1 | DROP | 0–3 | Name, newness, claim | `specCard` (front), kicker |
| 2 | PLACE | 3–10 | Position against the known | `ladder`, `versus`, `timeline` |
| 3 | PROOF | 10–22 | 1–2 hard numbers with a source | `number`, `bars`, `quote` |
| 4 | NEW | 22–32 | What it actually does, shown concretely | `chips`, `terminal`, `chat`, `image`, `list` |
| 5 | CATCH | 32–40 | One honest limitation (our signature) | `catch` |
| 6 | VERDICT | 40–48 | Use it for / skip if, plus the loop line | `verdict`, then `specCard` flip with stats |

- Every beat change gets a **transition that carries an element** (push, dive, morph, whip,
  wipe). No empty cuts.
- **Nothing sits still for more than 2.5 s.** Either a new element lands, a number moves, or the
  camera punches in on an emphasised word.
- The **last line loops**: its final phrase should lead naturally back into the first line
  ("…and that's why {Model} matters." → "{Model} just dropped…").

## Titles (give 3 options per video)

- `{Model}: {positioning phrase}` (proven), e.g. "Eleven v4: AI Voices That Take Direction".
- `{Model} Just {verb}…` (tension), e.g. "Eleven v4 Just Made AI Voices Act".
- `{Model} vs {famous rival}: {verdict word}`.

## Checklist before writing the full script

- [ ] Is the subject a fresh, named launch or a hot named product? If it is a generic concept,
      attach it to a named product or expect much lower reach.
- [ ] Do I have one verified number that surprises?
- [ ] Do I have a real comparison the viewer knows?
- [ ] Do I have one honest catch, with a source?
- [ ] Is every claim sourced (company page, docs, benchmark page, reputable press)? Vendor
      claims are spoken as "{Company} says…".
