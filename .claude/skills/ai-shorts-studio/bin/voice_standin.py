#!/usr/bin/env python3
"""Make a STAND-IN voiceover from script.json so the video can be previewed before the real
ElevenLabs take exists. Uses the free Kokoro model locally (voice am_adam by default).

    python bin/voice_standin.py <video_dir> [--voice am_adam] [--speed 1.08]

Writes <video_dir>/vo.wav and vo.STANDIN.txt. When the user's ElevenLabs file arrives, delete
both, save it as vo.mp3, and run align.py again. Everything re-times automatically.
Kokoro cannot act out [tags]: they are removed, and pause tags become short silences.
"""
import argparse, json, os, re, sys, urllib.request

import numpy as np

CACHE = os.path.expanduser("~/.cache/ai-shorts/kokoro")
HF = "https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/"
PAUSES = {"short pause": 0.22, "pause": 0.42, "long pause": 0.8}


def ensure(voice):
    os.makedirs(CACHE, exist_ok=True)
    for rel in ("onnx/model.onnx", f"voices/{voice}.bin"):
        dst = os.path.join(CACHE, os.path.basename(rel))
        if not os.path.exists(dst):
            print("downloading", rel)
            urllib.request.urlretrieve(HF + rel, dst)
    npz = os.path.join(CACHE, f"voices_{voice}.npz")
    if not os.path.exists(npz):
        np.savez(npz, **{voice: np.fromfile(os.path.join(CACHE, f"{voice}.bin"), dtype=np.float32).reshape(-1, 1, 256)})
    return os.path.join(CACHE, "model.onnx"), npz


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("video_dir")
    ap.add_argument("--voice", default="am_adam")
    ap.add_argument("--speed", type=float, default=1.08)
    a = ap.parse_args()
    script = json.load(open(os.path.join(a.video_dir, "script.json")))
    model, voices = ensure(a.voice)
    from kokoro_onnx import Kokoro
    import soundfile as sf
    k = Kokoro(model, voices)
    sr = 24000
    parts = []
    for line in script["lines"]:
        chunks = re.split(r"(\[[^\]]*\])", line["text"])
        for c in chunks:
            if not c.strip():
                continue
            m = re.fullmatch(r"\[([^\]]*)\]", c.strip())
            if m:
                tag = m.group(1).strip().lower()
                if tag in PAUSES:
                    parts.append(np.zeros(int(PAUSES[tag] * sr), dtype=np.float32))
                continue
            text = re.sub(r"\s+", " ", c).strip()
            text = re.sub(r"\b([A-Z]{2,})\b", lambda mm: mm.group(1) if mm.group(1) in ("AI", "API") else mm.group(1).lower(), text)
            if not re.search(r"[A-Za-z0-9]", text):
                continue
            audio, sr = k.create(text, voice=a.voice, speed=a.speed, lang="en-us")
            parts.append(audio.astype(np.float32))
        parts.append(np.zeros(int(0.14 * sr), dtype=np.float32))
    vo = np.concatenate(parts)
    vo = vo / (np.max(np.abs(vo)) + 1e-9) * 0.9
    out = os.path.join(a.video_dir, "vo.wav")
    sf.write(out, vo, sr)
    open(os.path.join(a.video_dir, "vo.STANDIN.txt"), "w").write(
        f"vo.wav is a stand-in voice (Kokoro {a.voice}). Replace it with the ElevenLabs take as vo.mp3, delete vo.wav and this file, then run align.py.\n")
    print(f"stand-in voice: {len(vo) / sr:.2f}s -> {out}")


if __name__ == "__main__":
    main()
