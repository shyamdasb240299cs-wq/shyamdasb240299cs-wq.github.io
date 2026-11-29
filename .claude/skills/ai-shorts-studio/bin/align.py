#!/usr/bin/env python3
"""Align a voiceover to its script and write words.json for the engine.

    python bin/align.py <video_dir> [--audio vo.mp3] [--model base.en]

Reads <video_dir>/script.json (lines with ElevenLabs tags) and the audio file (default: the first
vo.* in the folder). Runs faster-whisper locally for word timestamps, then maps every *script*
word onto the audio with a character-level alignment. Captions therefore use the script's
spelling ("ElevenLabs", not "11 labs") and the `display` forms ("150 ms").
Output: words.json = {duration, words:[...], lines:[...], env:{fps, data}}, plus a report of
script words the voice dropped or changed.
"""
import argparse, difflib, json, os, re, subprocess, sys

import numpy as np

TAG = re.compile(r"\[[^\]]*\]")
ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split()
TENS = "_ _ twenty thirty forty fifty sixty seventy eighty ninety".split()


def num_words(n):
    n = int(n)
    if n < 20:
        return ONES[n]
    if n < 100:
        return TENS[n // 10] + ("" if n % 10 == 0 else " " + ONES[n % 10])
    if n < 1000:
        return ONES[n // 100] + " hundred" + ("" if n % 100 == 0 else " " + num_words(n % 100))
    for div, name in ((10**9, "billion"), (10**6, "million"), (1000, "thousand")):
        if n >= div:
            return num_words(n // div) + " " + name + ("" if n % div == 0 else " " + num_words(n % div))
    return str(n)


def spoken_norm(text):
    """Lower-case letters only, with digits and symbols expanded the way a voice says them."""
    t = text.lower().replace("%", " percent").replace("$", " dollars ").replace("&", " and ").replace("+", " plus ")
    t = re.sub(r"(\d),(\d)", r"\1\2", t)
    t = re.sub(r"(\d+)\.(\d+)", lambda m: num_words(m.group(1)) + " point " + " ".join(ONES[int(c)] for c in m.group(2)), t)
    t = re.sub(r"\d+", lambda m: " " + num_words(m.group(0)) + " ", t)
    return re.sub(r"[^a-z]", "", t)


def decode(path, sr=16000):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-f", "f32le", "-ac", "1", "-ar", str(sr), "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32)


def envelope(audio, sr=16000, fps=30):
    hop = sr // fps
    n = len(audio) // hop
    rms = np.sqrt(np.mean(audio[: n * hop].reshape(n, hop) ** 2, axis=1) + 1e-12)
    ref = np.percentile(rms, 95) or 1.0
    e = np.clip(rms / ref, 0, 1)
    out, a = [], 0.0
    for v in e:  # fast attack, slower release, so the signal line breathes with the voice
        a = v if v > a else a * 0.82 + v * 0.18
        out.append(round(float(a), 3))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("video_dir")
    ap.add_argument("--audio")
    ap.add_argument("--model", default="base.en")
    a = ap.parse_args()
    vd = a.video_dir
    script = json.load(open(os.path.join(vd, "script.json")))
    audio_path = a.audio or next((os.path.join(vd, f) for f in sorted(os.listdir(vd)) if re.match(r"vo\.(mp3|wav|m4a|aac|ogg|flac)$", f)), None)
    if not audio_path:
        sys.exit("no audio: put the voiceover in the video folder as vo.mp3 (or pass --audio)")

    audio = decode(audio_path)
    duration = len(audio) / 16000.0
    from faster_whisper import WhisperModel
    cache = os.path.expanduser("~/.cache/ai-shorts/whisper")
    model = WhisperModel(a.model, device="cpu", compute_type="int8", download_root=cache)
    # Only a vocabulary hint: passing the whole script makes whisper skip speech it thinks it already "heard".
    vocab = []
    for l in script["lines"]:
        for w in re.findall(r"[A-Za-z][\w'\-]*", TAG.sub(" ", l["text"])):
            if re.search(r"[A-Z].*[a-z]|[a-z].*[A-Z]|\d", w[1:] or "") or (w[0].isupper() and w.lower() not in ("it", "and", "but", "the", "in", "what's", "you", "use", "skip", "remember", "pauses", "a")):
                if w not in vocab and not w.isupper():
                    vocab.append(w)
    prompt = ("Names: " + ", ".join(vocab[:40]) + ".") if vocab else None
    segs, _ = model.transcribe(audio, word_timestamps=True, language="en", initial_prompt=prompt, vad_filter=False)
    heard = [(w.word.strip(), float(w.start), float(w.end)) for s in segs for w in s.words if w.word.strip()]
    if not heard:
        sys.exit("whisper heard no words in the audio")

    # character streams: script (what we wrote) vs heard (what whisper transcribed)
    hb, hmap = [], []
    for k, (w, s, e) in enumerate(heard):
        n = spoken_norm(w)
        hb.append(n); hmap.extend([k] * len(n))
    hstream = "".join(hb)

    toks = []  # script tokens
    for li, line in enumerate(script["lines"]):
        clean = re.sub(r"\s+", " ", TAG.sub(" ", line["text"])).strip()
        for raw in clean.split(" "):
            if not raw or re.fullmatch(r"[.…\-–—]+", raw):
                continue
            core = raw.strip("\"'“”‘’()")
            toks.append({"raw": raw, "text": core, "line": line["id"], "li": li,
                         "emph": bool(re.search(r"[A-Z]{2,}", core)) and core.upper() == core and len(re.sub(r"[^A-Za-z]", "", core)) >= 2 and core not in ("AI", "API", "GPU", "CPU", "TTS", "IPA", "SSML", "XI"),
                         "n": spoken_norm(core)})
    sstream, smap = "", []
    for i, t in enumerate(toks):
        sstream += t["n"]; smap.extend([i] * len(t["n"]))

    sm = difflib.SequenceMatcher(None, sstream, hstream, autojunk=False)
    hit = {}
    for blk in sm.get_matching_blocks():
        for j in range(blk.size):
            hit.setdefault(smap[blk.a + j], set()).add(hmap[blk.b + j])
    missing = []
    for i, t in enumerate(toks):
        ks = sorted(hit.get(i, []))
        if ks:
            t["start"], t["end"] = heard[ks[0]][1], heard[ks[-1]][2]
        else:
            t["start"] = t["end"] = None
            missing.append(t["text"])
    # interpolate gaps
    known = [i for i, t in enumerate(toks) if t["start"] is not None]
    if not known:
        sys.exit("could not align any script word to the audio; is this the right voiceover?")
    for i, t in enumerate(toks):
        if t["start"] is not None:
            continue
        prev = max([k for k in known if k < i], default=None)
        nxt = min([k for k in known if k > i], default=None)
        a0 = toks[prev]["end"] if prev is not None else 0.0
        b0 = toks[nxt]["start"] if nxt is not None else duration
        lo = prev if prev is not None else -1
        hi = nxt if nxt is not None else len(toks)
        frac0 = (i - lo) / (hi - lo)
        t["start"] = a0 + (b0 - a0) * (frac0 - 0.5 / (hi - lo))
        t["end"] = a0 + (b0 - a0) * frac0
        t["interpolated"] = True
    # keep monotonic, no zero-length words
    for i, t in enumerate(toks):
        if i and t["start"] < toks[i - 1]["start"]:
            t["start"] = toks[i - 1]["start"]
        t["end"] = max(t["end"], t["start"] + 0.06)

    # display merges: {"one hundred fifty milliseconds": "150 ms"}
    out_words = []
    for li, line in enumerate(script["lines"]):
        lt = [t for t in toks if t["li"] == li]
        disp = {spoken_norm(k): v for k, v in (line.get("display") or {}).items()}
        i = 0
        while i < len(lt):
            merged = False
            for L in range(min(8, len(lt) - i), 0, -1):
                key = "".join(x["n"] for x in lt[i:i + L])
                if key in disp and (L > 1 or disp[key] != lt[i]["text"]):
                    seg = lt[i:i + L]
                    trail = re.search(r"[.,!?;:…]+$", seg[-1]["raw"])
                    out_words.append({"text": disp[key] + (trail.group(0) if trail and not disp[key].endswith(trail.group(0)) else ""),
                                      "spoken": " ".join(x["text"] for x in seg), "parts": [x["text"] for x in seg],
                                      "start": seg[0]["start"], "end": seg[-1]["end"], "line": line["id"],
                                      "emph": any(x["emph"] for x in seg)})
                    i += L; merged = True
                    break
            if not merged:
                x = lt[i]
                shown = x["raw"].strip("\"“”()")
                if x["emph"]:  # CAPS are a voice cue; captions show normal case and the engine underlines it
                    shown = shown.lower().capitalize() if i == 0 else shown.lower()
                out_words.append({"text": shown,
                                  "spoken": x["text"], "start": x["start"], "end": x["end"], "line": line["id"], "emph": x["emph"]})
                i += 1
    for w in out_words:
        w["start"], w["end"] = round(w["start"], 3), round(w["end"], 3)

    out_lines = []
    for line in script["lines"]:
        ws = [w for w in out_words if w["line"] == line["id"]]
        if ws:
            out_lines.append({"id": line["id"], "beat": line.get("beat"), "start": ws[0]["start"], "end": ws[-1]["end"],
                              "text": re.sub(r"\s+", " ", TAG.sub(" ", line["text"])).strip()})
    res = {"duration": round(duration, 3), "audio": os.path.basename(audio_path), "model": a.model,
           "words": out_words, "lines": out_lines, "env": {"fps": 30, "data": envelope(audio)},
           "heard": " ".join(w for w, _, _ in heard)}
    json.dump(res, open(os.path.join(vd, "words.json"), "w"), indent=1)
    ratio = sm.ratio()
    print(f"aligned {len(toks)} script words to {len(heard)} heard words; match {ratio:.0%}; audio {duration:.2f}s")
    for L in out_lines:
        print(f"  {L['id']:>4} {L['start']:6.2f}–{L['end']:6.2f}  {L['text'][:70]}")
    if missing:
        print(f"words not clearly heard (timed by interpolation): {', '.join(missing[:20])}")
    if ratio < 0.8:
        print("WARNING: the voiceover differs a lot from script.json. If you changed wording while recording, update script.json first.")


if __name__ == "__main__":
    main()
