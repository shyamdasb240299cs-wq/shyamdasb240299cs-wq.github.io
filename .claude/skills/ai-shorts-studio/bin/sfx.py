#!/usr/bin/env python3
"""Synthesise the sound-design track from the engine's cue list (no sample files needed).

    python bin/sfx.py events.json duration out.wav

events.json: [{"t": seconds, "type": "pop|tick|whoosh|whip|rise|wipe|hit|card|ding|stamp|slot|type|swish|thump|scribble|step|slap|boing|thud|erase", "p": pitch or duration}]
Synthesised kinds are generated from noise and sine waves (no licensing to track).
Recorded samples: {"t", "src": name in the sound library (shorts-work/sfx-lib/<name>.wav, or $SFX_LIB), "ss": start s,
"d": duration s, "g": gain dB, "rate": playback speed (pitch), "fi"/"fo": fade in/out s, "pan": -1..1, "loop": true}.
The library's sources and licences are listed in its SOURCES.md. Output is stereo.
"""
import json, math, os, sys, wave

import numpy as np

SR = 48000


def env(n, a, d, curve=4.0):
    t = np.arange(n) / SR
    att = np.clip(t / max(a, 1e-4), 0, 1)
    dec = np.exp(-np.clip(t - a, 0, None) * curve / max(d, 1e-4))
    return att * dec


def sine_sweep(f0, f1, dur, amp=1.0):
    n = int(dur * SR)
    f = f0 * (f1 / f0) ** (np.arange(n) / max(n - 1, 1))
    ph = 2 * math.pi * np.cumsum(f) / SR
    return amp * np.sin(ph)


def svf_bandpass(x, f0, f1, q=1.2):
    """State-variable band-pass with an exponential centre-frequency sweep."""
    n = len(x)
    out = np.zeros(n)
    low = band = 0.0
    fr = f0 * (f1 / f0) ** (np.arange(n) / max(n - 1, 1))
    damp = 1.0 / q
    for i in range(n):
        f = 2 * math.sin(math.pi * min(fr[i], SR / 6) / SR)
        high = x[i] - low - damp * band
        band += f * high
        low += f * band
        out[i] = band
    return out


def noise(dur, seed):
    return np.random.default_rng(seed).standard_normal(int(dur * SR))


def make(kind, p, seed):
    p = p or 1.0
    if kind == "pop":
        d = 0.13; s = sine_sweep(640 * p, 230 * p, d) * env(int(d * SR), 0.003, d, 5)
        return 0.5 * s
    if kind == "tick":
        d = 0.035; s = (np.sign(sine_sweep(1900 * p, 1750 * p, d)) * 0.35 + sine_sweep(3800 * p, 3500 * p, d) * 0.3) * env(int(d * SR), 0.001, d, 6)
        return 0.22 * s
    if kind in ("whoosh", "whip", "rise", "wipe", "swish"):
        cfg = {"whoosh": (0.46, 280, 2600, 0.16, 0.5), "whip": (0.3, 600, 5200, 0.07, 0.55), "rise": (0.7, 180, 6000, 0.45, 0.45),
               "wipe": (0.5, 2600, 420, 0.12, 0.45), "swish": (0.2, 1600, 4200, 0.04, 0.22)}[kind]
        d, f0, f1, a, g = cfg
        x = svf_bandpass(noise(d, seed), f0, f1, 1.4)
        e = env(len(x), a, d - a, 3.2)
        x = x * e
        return g * x / (np.max(np.abs(x)) + 1e-9)
    if kind == "hit":
        d = 0.35; s = sine_sweep(90, 45, d) * env(int(d * SR), 0.002, d, 4) + 0.4 * svf_bandpass(noise(d, seed), 900, 300, 0.8) * env(int(d * SR), 0.001, 0.12, 8)
        return 0.6 * s / (np.max(np.abs(s)) + 1e-9)
    if kind == "thump":
        d = 0.2; s = sine_sweep(85, 55, d) * env(int(d * SR), 0.004, d, 5)
        return 0.35 * s
    if kind == "card":
        a = make("pop", 0.9, seed)
        d = 0.5; sh = sine_sweep(2900, 3300, d) * (0.5 + 0.5 * np.sin(np.arange(int(d * SR)) / SR * 2 * math.pi * 18)) * env(int(d * SR), 0.05, d, 4) * 0.12
        out = np.zeros(max(len(a), len(sh))); out[:len(a)] += a; out[:len(sh)] += sh
        return out
    if kind == "ding":
        d = 0.9; s = (sine_sweep(1320, 1316, d) + 0.5 * sine_sweep(1980, 1975, d) + 0.25 * sine_sweep(2640, 2630, d)) * env(int(d * SR), 0.004, d, 4)
        return 0.16 * s
    if kind == "stamp":
        d = 0.32; s = sine_sweep(110, 48, d) * env(int(d * SR), 0.002, d, 5) + 0.5 * svf_bandpass(noise(d, seed), 700, 250, 0.7) * env(int(d * SR), 0.001, 0.09, 9)
        return 0.7 * s / (np.max(np.abs(s)) + 1e-9)
    if kind == "slot":
        out = np.zeros(int(0.3 * SR)); t1 = make("tick", 1.3, seed); t2 = make("pop", 0.8, seed)
        out[:len(t1)] += t1; o = int(0.09 * SR); out[o:o + len(t2)] += t2[: len(out) - o]
        return out
    if kind == "type":
        d = 0.9 / (p or 1); out = np.zeros(int(d * SR)); rng = np.random.default_rng(seed)
        k = 0.0
        while k < d - 0.02:
            c = svf_bandpass(noise(0.012, seed + int(k * 1000)), 3200, 2600, 0.9) * env(int(0.012 * SR), 0.0005, 0.01, 7)
            i = int(k * SR); out[i:i + len(c)] += 0.12 * c / (np.max(np.abs(c)) + 1e-9)
            k += 0.05 + rng.random() * 0.05
        return out
    if kind == "scribble":
        d = max(0.15, min(float(p or 0.6), 3.0)); n = int(d * SR); t = np.arange(n) / SR
        x = svf_bandpass(noise(d, seed), 3600, 2800, 1.1)
        am = 0.55 + 0.45 * np.abs(np.sin(2 * math.pi * (13 + (seed % 5)) * t + np.sin(2 * math.pi * 3.1 * t)))
        e = np.clip(t / 0.03, 0, 1) * np.clip((d - t) / 0.06, 0, 1)
        x = x * am * e
        return 0.16 * x / (np.max(np.abs(x)) + 1e-9)
    if kind == "step":
        d = 0.09; x = svf_bandpass(noise(d, seed), 420, 260, 0.8) * env(int(d * SR), 0.002, d, 7) + 0.6 * sine_sweep(95, 60, d) * env(int(d * SR), 0.002, d, 6)
        return 0.16 * (p or 1) * x / (np.max(np.abs(x)) + 1e-9)
    if kind == "slap":
        d = 0.22; x = svf_bandpass(noise(d, seed), 1600, 900, 0.9) * env(int(d * SR), 0.001, 0.07, 9) + 0.5 * sine_sweep(140, 70, d) * env(int(d * SR), 0.002, d, 7)
        return 0.42 * x / (np.max(np.abs(x)) + 1e-9)
    if kind == "boing":
        d = 0.38; n = int(d * SR); t = np.arange(n) / SR
        f = 210 * (p or 1) * (1 + 1.4 * np.sin(np.pi * t / d)) * (1 + 0.06 * np.sin(2 * math.pi * 28 * t))
        x = np.sin(2 * math.pi * np.cumsum(f) / SR) * env(n, 0.005, d, 3)
        return 0.17 * x
    if kind == "thud":
        d = 0.28; x = sine_sweep(75, 42, d) * env(int(d * SR), 0.002, d, 5) + 0.35 * svf_bandpass(noise(d, seed), 500, 180, 0.7) * env(int(d * SR), 0.001, 0.08, 8)
        return 0.45 * x / (np.max(np.abs(x)) + 1e-9)
    if kind == "erase":
        d = max(0.2, min(float(p or 0.8), 3.0)); n = int(d * SR); t = np.arange(n) / SR
        x = svf_bandpass(noise(d, seed), 900, 1300, 1.0) * (0.5 + 0.5 * np.abs(np.sin(2 * math.pi * 9 * t)))
        e = np.clip(t / 0.05, 0, 1) * np.clip((d - t) / 0.1, 0, 1)
        return 0.3 * x * e / (np.max(np.abs(x)) + 1e-9)
    # comedy kit: a wooden bonk on the head, a sharp crack, coins, a slide whistle, a soft poof, a metal clink
    if kind == "bonk":
        d = 0.16; x = sine_sweep(560 * p, 250 * p, d) * env(int(d * SR), 0.001, d, 6)
        c = svf_bandpass(noise(0.02, seed), 2600, 1800, 1.0) * env(int(0.02 * SR), 0.0005, 0.02, 8); x[:len(c)] += 0.5 * c / (np.max(np.abs(c)) + 1e-9)
        return 0.42 * x / (np.max(np.abs(x)) + 1e-9)
    if kind == "crack":
        d = 0.14; x = svf_bandpass(noise(d, seed), 4200, 1500, 0.7) * env(int(d * SR), 0.0005, 0.06, 9) + 0.5 * sine_sweep(160, 70, d) * env(int(d * SR), 0.001, d, 7)
        return 0.38 * x / (np.max(np.abs(x)) + 1e-9)
    if kind == "jingle":
        d = 0.42; out = np.zeros(int(d * SR)); rng = np.random.default_rng(seed)
        for k in range(6):
            f = 2400 + rng.random() * 1800; dd = 0.16; c = (sine_sweep(f, f * 0.995, dd) + 0.4 * sine_sweep(f * 1.51, f * 1.5, dd)) * env(int(dd * SR), 0.001, dd, 6)
            i = int((k * 0.055 + rng.random() * 0.02) * SR); out[i:i + len(c)] += c[: len(out) - i]
        return 0.13 * out / (np.max(np.abs(out)) + 1e-9) * 1.6
    if kind == "whistle":
        d = 0.55; n = int(d * SR); t = np.arange(n) / SR
        f = (1500 - 1150 * (t / d) ** 0.8) * (1 + 0.012 * np.sin(2 * math.pi * 7 * t))
        x = np.sin(2 * math.pi * np.cumsum(f) / SR) * env(n, 0.02, d, 2.5)
        return 0.13 * x
    if kind == "poof":
        d = 0.3; x = svf_bandpass(noise(d, seed), 700, 260, 0.6) * env(int(d * SR), 0.01, d, 5)
        return 0.28 * x / (np.max(np.abs(x)) + 1e-9)
    if kind == "clink":
        d = 0.45; x = (sine_sweep(2200, 2190, d) + 0.6 * sine_sweep(3350, 3340, d) + 0.3 * sine_sweep(5100, 5080, d)) * env(int(d * SR), 0.0008, d, 7)
        return 0.16 * x
    return np.zeros(1)


LIB = os.environ.get("SFX_LIB") or os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "..", "shorts-work", "sfx-lib"))
_cache = {}


def load(name):
    if name not in _cache:
        with wave.open(os.path.join(LIB, name + ".wav")) as w:
            x = np.frombuffer(w.readframes(w.getnframes()), "<i2").astype(np.float64) / 32768.0
            if w.getnchannels() > 1:
                x = x.reshape(-1, w.getnchannels()).mean(axis=1)
        _cache[name] = x
    return _cache[name]


def sample(e):
    x = load(e["src"]); rate = float(e.get("rate", 1.0)); ss = int(float(e.get("ss", 0)) * SR)
    d = float(e.get("d", (len(x) - ss) / SR / rate)); need = int(d * SR * rate) + 2
    seg = x[ss:ss + need]
    if e.get("loop") and len(seg) < need:
        reps = int(np.ceil(need / max(1, len(x) - ss))) + 1; seg = np.tile(x[ss:], reps)[:need]
    if rate != 1.0 and len(seg) > 2:
        n = int(len(seg) / rate); seg = np.interp(np.arange(n) * rate, np.arange(len(seg)), seg)
    seg = seg[: int(d * SR)].copy(); n = len(seg)
    if n == 0:
        return seg
    fi, fo = int(float(e.get("fi", 0.004)) * SR), int(float(e.get("fo", 0.03)) * SR)
    if fi > 0: seg[: min(fi, n)] *= np.linspace(0, 1, min(fi, n))
    if fo > 0: seg[-min(fo, n):] *= np.linspace(1, 0, min(fo, n))
    return seg * 10 ** (float(e.get("g", 0)) / 20)


def main():
    events = json.load(open(sys.argv[1]))
    dur = float(sys.argv[2])
    out = np.zeros((int((dur + 1.5) * SR), 2))
    for k, e in enumerate(events):
        s = sample(e) if "src" in e else make(e["type"], e.get("p"), 1000 + k) * 10 ** (float(e.get("g", 0)) / 20)
        i = int(max(0, e["t"]) * SR)
        if i >= len(out) or len(s) == 0:
            continue
        pan = max(-1.0, min(1.0, float(e.get("pan", 0)))); gl, gr = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
        m = min(len(s), len(out) - i); out[i:i + m, 0] += s[:m] * gl * 1.414; out[i:i + m, 1] += s[:m] * gr * 1.414
    out = out[: int(dur * SR)]
    peak = np.max(np.abs(out)) or 1.0
    if peak > 0.89:
        out *= 0.89 / peak
    pcm = (out * 32767).astype("<i2")
    with wave.open(sys.argv[3], "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    print(f"sfx: {len(events)} cues, {dur:.2f}s -> {sys.argv[3]}")


if __name__ == "__main__":
    main()
