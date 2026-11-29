#!/usr/bin/env python3
"""Motion-capture tools for the stickman cast.

Real recorded human motion (the modern rotoscope) is retargeted onto one fixed stickman
skeleton, so every move shares the same body proportions and can be blended.

  python3 -I bin/mocap.py fetch   <clip id>... --out <dir>       download CMU clips (e.g. 136_20) as BVH
  python3 -I bin/mocap.py import  <clip.bvh>... --out <dir>      BVH -> canonical 30 fps tracks (.npz)
  python3 -I bin/mocap.py loops   <track.npz> t0 t1 min max      best loop points inside [t0, t1]
  python3 -I bin/mocap.py sheet   <dir> <out.jpg> [clip ...]     contact sheets to choose segments
  python3 -I bin/mocap.py build   <moves.json> <tracks_dir> <library.json>
                                                                 cut, loop, mirror and pack the library

Tracks are in centimetres for a 175 cm figure: +Y up, the figure faces +Z, its left is +X.
Source data: CMU Graphics Lab Motion Capture Database (http://mocap.cs.cmu.edu), BVH conversion
by B. Hahne. Free for research and commercial use.
"""
import base64
import json
import math
import os
import re
import sys

import numpy as np

FPS = 30
# Canonical skeleton: (name, parent, source joint in the CMU/Hahne BVH, end site?)
JOINTS = [
    ('root', None, 'Hips'),
    ('lHip', 'root', 'LeftUpLeg'), ('lKnee', 'lHip', 'LeftLeg'), ('lAnkle', 'lKnee', 'LeftFoot'),
    ('lToe', 'lAnkle', 'LeftToeBase'), ('lToeTip', 'lToe', 'LeftToeBase/end'),
    ('rHip', 'root', 'RightUpLeg'), ('rKnee', 'rHip', 'RightLeg'), ('rAnkle', 'rKnee', 'RightFoot'),
    ('rToe', 'rAnkle', 'RightToeBase'), ('rToeTip', 'rToe', 'RightToeBase/end'),
    ('spine', 'root', 'Spine'), ('chest', 'spine', 'Spine1'), ('neck', 'chest', 'Neck1'),
    ('head', 'neck', 'Head'), ('headTop', 'head', 'Head/end'),
    ('lShoulder', 'neck', 'LeftArm'), ('lElbow', 'lShoulder', 'LeftForeArm'), ('lWrist', 'lElbow', 'LeftHand'),
    ('lFinger', 'lWrist', 'LeftHandIndex1/end'), ('lThumb', 'lWrist', 'LThumb/end'),
    ('rShoulder', 'neck', 'RightArm'), ('rElbow', 'rShoulder', 'RightForeArm'), ('rWrist', 'rElbow', 'RightHand'),
    ('rFinger', 'rWrist', 'RightHandIndex1/end'), ('rThumb', 'rWrist', 'RThumb/end'),
]
NAMES = [j[0] for j in JOINTS]
IDX = {n: i for i, n in enumerate(NAMES)}
PARENT = [IDX[p] if p else -1 for _, p, _ in JOINTS]
# Canonical bone lengths (cm) for a 175 cm adult, from anthropometric averages.
# Hand bones are a little longer than life so the stickman's hands read at Shorts size.
BONE = {
    'lHip': 10.5, 'lKnee': 43.0, 'lAnkle': 42.0, 'lToe': 14.0, 'lToeTip': 6.0,
    'spine': 11.0, 'chest': 17.0, 'neck': 23.0, 'head': 9.0, 'headTop': 19.0,
    'lShoulder': 19.0, 'lElbow': 29.5, 'lWrist': 25.5, 'lFinger': 11.0, 'lThumb': 7.5,
}
for k in list(BONE):
    if k[0] == 'l':
        BONE['r' + k[1:]] = BONE[k]
MIRROR = [IDX[('r' + n[1:]) if n[0] == 'l' and n[1].isupper() else ('l' + n[1:]) if n[0] == 'r' and n[1].isupper() else n] for n in NAMES]


# ---------------------------------------------------------------- BVH parsing + forward kinematics
def parse_bvh(path):
    txt = open(path, encoding='utf-8', errors='replace').read()
    head, motion = txt.split('MOTION', 1)
    tok = re.findall(r'[^\s{}]+|[{}]', head)
    joints, stack, i, cur = [], [], 0, None
    while i < len(tok):
        t = tok[i]
        if t in ('ROOT', 'JOINT'):
            cur = {'name': tok[i + 1], 'parent': stack[-1] if stack else -1, 'offset': None, 'ch': [], 'end': None}
            joints.append(cur); i += 2; continue
        if t == 'End':
            joints[stack[-1]]['end'] = 'pending'; cur = None; i += 2; continue
        if t == '{':
            if cur is not None:
                stack.append(len(joints) - 1)
            else:
                stack.append('end')
            cur = None if cur is None else cur
            i += 1; continue
        if t == '}':
            stack.pop(); i += 1; continue
        if t == 'OFFSET':
            off = [float(x) for x in tok[i + 1:i + 4]]
            if stack and stack[-1] == 'end':
                joints[stack[-2]]['end'] = off
            else:
                joints[stack[-1]]['offset'] = off
            i += 4; continue
        if t == 'CHANNELS':
            n = int(tok[i + 1]); joints[stack[-1]]['ch'] = tok[i + 2:i + 2 + n]; i += 2 + n; continue
        i += 1
    lines = motion.strip().splitlines()
    frames = int(lines[0].split(':')[1]); ft = float(lines[1].split(':')[1])
    data = np.array([[float(x) for x in l.split()] for l in lines[2:2 + frames]], dtype=np.float64)
    return joints, data, ft


def rot(axis, deg):
    a = np.radians(deg); c, s = np.cos(a), np.sin(a); z, o = np.zeros_like(a), np.ones_like(a)
    if axis == 'X':
        m = [[o, z, z], [z, c, -s], [z, s, c]]
    elif axis == 'Y':
        m = [[c, z, s], [z, o, z], [-s, z, c]]
    else:
        m = [[c, -s, z], [s, c, z], [z, z, o]]
    return np.moveaxis(np.array(m), [0, 1], [-2, -1])


def fk(joints, data):
    F = data.shape[0]; col = 0
    Rg, Pg, out = [], [], {}
    for j in joints:
        off = np.array(j['offset'])
        R = np.broadcast_to(np.eye(3), (F, 3, 3)).copy(); pos = None
        for c in j['ch']:
            v = data[:, col]; col += 1
            if c.endswith('position'):
                if pos is None:
                    pos = np.zeros((F, 3))
                pos[:, 'XYZ'.index(c[0])] = v
            else:
                R = R @ rot(c[0], v)
        if j['parent'] < 0:
            P = off + (pos if pos is not None else 0); G = R
        else:
            pr, pp = Rg[j['parent']], Pg[j['parent']]
            P = pp + np.einsum('fij,j->fi', pr, off); G = pr @ R
        Rg.append(G); Pg.append(P); out[j['name']] = P
        if isinstance(j['end'], list):
            out[j['name'] + '/end'] = P + np.einsum('fij,j->fi', G, np.array(j['end']))
    rots = {j['name']: Rg[k] for k, j in enumerate(joints)}
    return out, rots


# ---------------------------------------------------------------- retarget onto the stickman skeleton
def smooth(x, sigma):
    """Gaussian smoothing along axis 0 (frames), edge-padded."""
    if sigma <= 0:
        return x
    r = int(math.ceil(sigma * 3)); k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2); k /= k.sum()
    pad = np.concatenate([np.repeat(x[:1], r, 0), x, np.repeat(x[-1:], r, 0)], 0)
    out = np.zeros_like(x)
    for i, w in enumerate(k):
        out += w * pad[i:i + x.shape[0]]
    return out


def resample(x, src_fps, dst_fps):
    n = x.shape[0]; dur = (n - 1) / src_fps; m = int(math.floor(dur * dst_fps)) + 1
    t = np.arange(m) / dst_fps * src_fps; i0 = np.clip(np.floor(t).astype(int), 0, n - 1); i1 = np.clip(i0 + 1, 0, n - 1)
    w = (t - i0).reshape((-1,) + (1,) * (x.ndim - 1))
    return x[i0] * (1 - w) + x[i1] * w


def retarget(src, rots, ft):
    """Joint directions from the recording, bone lengths from the canonical stickman. The legs are
    placed by position instead: each ankle sits where the recording had it relative to its own hip
    (scaled), so a foot that touched the floor still touches it. Recorded skeletons often have
    uneven legs (CMU 80_14: right thigh 10% longer), so the scale comes from the longer leg and
    either leg can reach."""
    F = next(iter(src.values())).shape[0]
    raw = np.stack([src[s] for _, _, s in JOINTS], 1)  # F,J,3 (source units)
    leglen = lambda s: np.median(np.linalg.norm(raw[:, IDX[s + 'Knee']] - raw[:, IDX[s + 'Hip']], axis=1) +
                                 np.linalg.norm(raw[:, IDX[s + 'Ankle']] - raw[:, IDX[s + 'Knee']], axis=1))
    k = (BONE['lKnee'] + BONE['lAnkle']) / max(leglen('l'), leglen('r'))
    out = np.zeros_like(raw)
    out[:, 0] = raw[:, 0] * k
    for j in range(1, len(JOINTS)):
        p = PARENT[j]; d = raw[:, j] - raw[:, p]; n = np.linalg.norm(d, axis=1, keepdims=True)
        out[:, j] = out[:, p] + d / np.maximum(n, 1e-6) * BONE[NAMES[j]]
    for s in 'lr':
        leg_ik(out, s, out[:, IDX[s + 'Hip']] + (raw[:, IDX[s + 'Ankle']] - raw[:, IDX[s + 'Hip']]) * k)
    hf = np.einsum('fij,j->fi', rots['Head'], np.array([0, 0, 1.0]))
    return out, hf, k


def facing(P):
    """Facing angle (radians, 0 = +Z, positive towards +X) from the hips, per frame."""
    left = P[:, IDX['lHip']] - P[:, IDX['rHip']]
    sh = P[:, IDX['lShoulder']] - P[:, IDX['rShoulder']]
    v = left / np.linalg.norm(left, axis=1, keepdims=True) + sh / np.linalg.norm(sh, axis=1, keepdims=True)
    fwd = np.stack([v[:, 2] * 0 + (-v[:, 2]), np.zeros(len(v)), v[:, 0]], 1)  # left x up = (-lz, 0, lx)
    return np.arctan2(fwd[:, 0], fwd[:, 2])


def import_bvh(path, outdir):
    joints, data, ft = parse_bvh(path)
    src, rots = fk(joints, data)
    P, hf, k = retarget(src, rots, ft)
    # light low-pass at the source rate, then 30 fps
    P = smooth(P, 1.2); hf = smooth(hf, 1.2)
    P = resample(P, 1 / ft, FPS); hf = resample(hf, 1 / ft, FPS)
    hf /= np.linalg.norm(hf, axis=1, keepdims=True)
    feet = P[:, [IDX['lToe'], IDX['rToe'], IDX['lAnkle'], IDX['rAnkle']], 1]
    floor = float(np.percentile(feet.min(1), 5)) - 3.0  # toe joint sits ~3 cm above the sole
    P[:, :, 1] -= floor
    name = os.path.splitext(os.path.basename(path))[0]
    np.savez_compressed(os.path.join(outdir, name + '.npz'), P=P.astype(np.float32), hf=hf.astype(np.float32),
                        face=facing(P).astype(np.float32), scale=k)
    return name, P.shape[0] / FPS


# ---------------------------------------------------------------- contact sheets (choosing segments)
def sheet(trackdir, out, clips=None, cols=12, cell=112):
    """Rows of front + side views across each clip, with a speed strip (orange = left wrist,
    blue = right wrist, white = hips) and one tick per second, to choose in/out points."""
    from PIL import Image, ImageDraw
    files = sorted(f[:-4] for f in os.listdir(trackdir) if f.endswith('.npz'))
    if clips:
        files = [c for c in clips if c in files]
    bones = [(j, PARENT[j]) for j in range(1, len(JOINTS))]
    rows = []
    for f in files:
        d = np.load(os.path.join(trackdir, f + '.npz')); P = d['P']; n = len(P)
        W = 130 + cell * cols; G = 46
        img = Image.new('RGB', (W, cell * 2 + G), (23, 25, 30)); dr = ImageDraw.Draw(img)
        dr.text((6, 6), f, fill=(255, 216, 77)); dr.text((6, 22), f'{n / FPS:.1f}s', fill=(164, 167, 175))
        f0 = float(np.arctan2(np.sin(d['face']).mean(), np.cos(d['face']).mean()))
        for c in range(cols):
            fi = int(round(c * (n - 1) / (cols - 1))); p = P[fi]
            for v in range(2):  # front view, side view
                ox, oy = 130 + c * cell + cell / 2, v * cell + cell - 6
                th = -f0 if v == 0 else -f0 + math.pi / 2
                ca, sa = math.cos(th), math.sin(th)
                def pr(q):
                    x = q[0] - P[fi, 0, 0]; z = q[2] - P[fi, 0, 2]
                    return ox + (x * ca + z * sa) * .5, oy - q[1] * .5
                for a, b in bones:
                    col = (255, 120, 71) if NAMES[a][0] == 'l' else (110, 193, 255) if NAMES[a][0] == 'r' else (243, 239, 230)
                    dr.line([pr(p[a]), pr(p[b])], fill=col, width=2)
                if v == 0:
                    dr.text((ox - cell / 2 + 3, 3), f'{fi / FPS:.1f}', fill=(120, 124, 132))
        # speed strip
        y0 = cell * 2; x0 = 130; xw = cell * cols
        sp = lambda j: np.linalg.norm(np.diff(P[:, j], axis=0), axis=1) * FPS
        for j, col in [(IDX['root'], (243, 239, 230)), (IDX['lWrist'], (255, 120, 71)), (IDX['rWrist'], (110, 193, 255))]:
            v = smooth(sp(j)[:, None], 2)[:, 0]; pts = [(x0 + i / max(1, n - 2) * xw, y0 + G - 4 - min(v[i], 400) / 400 * (G - 8)) for i in range(len(v))]
            dr.line(pts, fill=col, width=1)
        for s_ in range(int(n / FPS) + 1):
            x = x0 + s_ * FPS / max(1, n - 1) * xw; dr.line([(x, y0), (x, y0 + 6)], fill=(95, 99, 108)); dr.text((x + 2, y0), str(s_), fill=(95, 99, 108))
        rows.append(img)
    W = max(r.width for r in rows); H = sum(r.height for r in rows)
    canvas = Image.new('RGB', (W, H), (10, 10, 12)); y = 0
    for r in rows:
        canvas.paste(r, (0, y)); y += r.height
    canvas.save(out, quality=86)


# ---------------------------------------------------------------- library build
def yaw(P, a):
    c, s = math.cos(a), math.sin(a); Q = P.copy()
    Q[..., 0] = P[..., 0] * c - P[..., 2] * s
    Q[..., 2] = P[..., 0] * s + P[..., 2] * c
    return Q


def build(manifest, trackdir, out):
    man = json.load(open(manifest)); lib = {'fps': FPS, 'joints': NAMES, 'parent': PARENT, 'bone': BONE,
                                           'source': man.get('source', ''), 'moves': {}}
    for mv in man['moves']:
        d = np.load(os.path.join(trackdir, mv['clip'] + '.npz')); P = d['P'].astype(np.float64); hf = d['hf'].astype(np.float64)
        a, b = int(round(mv['in'] * FPS)), int(round(mv['out'] * FPS))
        m = max(2, int(round(mv.get('blend', .3) * FPS))) if mv.get('loop') else 0
        if b + m >= len(P):
            raise SystemExit(f"{mv['name']}: out + blend runs past the end of {mv['clip']}")
        P, hf = P[a:b + m + (0 if m else 1)].copy(), hf[a:b + m + (0 if m else 1)].copy()
        # face +Z: rotate by the mean facing over the segment (or the facing at 'faceAt')
        fa = facing(P)
        ref = fa[int(round((mv['faceAt'] - mv['in']) * FPS))] if 'faceAt' in mv else math.atan2(np.sin(fa).mean(), np.cos(fa).mean())
        ref += math.radians(mv.get('turn', 0))
        P = yaw(P, ref); hf = yaw(hf, ref)
        if mv.get('mirror'):
            P = P[:, MIRROR]; P[..., 0] *= -1; hf[..., 0] *= -1
        org = P[0, 0].copy(); P[..., 0] -= org[0]; P[..., 2] -= org[2]
        if 'lift' in mv:
            P[..., 1] += mv['lift']
        travel = [float(P[-1, 0, 0]), float(P[-1, 0, 2])]
        if mv.get('loop'):
            P, hf, travel = make_loop(P, hf, b - a, m)
        if mv.get('inPlace'):
            P = in_place(P)
        plant = plant_feet(P, bool(mv.get('loop')), travel) if mv.get('plant', True) else {}
        ew = [float(np.linalg.norm(np.diff(P[:, IDX[h + 'Wrist']], axis=0), axis=1).sum()) for h in 'lr']
        hand = 'l' if ew[0] > ew[1] * 1.25 else 'r' if ew[1] > ew[0] * 1.25 else 'both'
        dur = len(P) / FPS if mv.get('loop') else (len(P) - 1) / FPS
        speed = math.hypot(*travel) / dur if mv.get('loop') else 0.0
        Q = np.round(P * 10).astype(np.int16)  # millimetres
        H = np.round(hf * 1000).astype(np.int16)
        lib['moves'][mv['name']] = {
            'label': mv.get('label', mv['name']), 'clip': mv['clip'], 'desc': mv.get('desc', ''),
            'group': mv.get('group', ''), 'n': int(len(P)), 'loop': bool(mv.get('loop')),
            'travel': [round(travel[0], 1), round(travel[1], 1)], 'view': mv.get('view', 30),
            'tags': mv.get('tags', {}), 'hand': hand, 'speed': round(speed, 1),
            'P': base64.b64encode(Q.tobytes()).decode(), 'hf': base64.b64encode(H.tobytes()).decode(),
        }
        pl = '  '.join(f"{s_}:{plant[s_][0]}f slide {plant[s_][1]:.1f}" for s_ in plant) or '-'
        print(f"{mv['name']:<12} {mv['clip']:<7} {dur:5.2f}s  loop={'y' if mv.get('loop') else 'n'}  hand={hand:<4}  speed={speed:5.1f} cm/s  contact {pl}")
    js = json.dumps(lib, separators=(',', ':'))
    open(out, 'w').write(js)
    print(f'{out}: {len(lib["moves"])} moves, {len(js) / 1024:.0f} KB')


HW = 1.65  # half the stickman's line width (cm): a planted sole's stroke rests its edge on the floor
# The drawn sole hangs off the foot line ankle -> toe tip (pitch 12.24 deg when flat), so a flat foot
# (ankle 7.2 cm up, toe joint and toe tip 3 cm up) draws a flat sole whose edge touches the floor.
# Keep in step with soleOf() in engine/stickman.js.
CP, SP = 0.9773, 0.2120


def sole_low(P, s):
    """Per frame: the lowest drawn edge of one foot's sole, and the sole's centre."""
    A, T, E = (P[:, IDX[s + j]] for j in ('Ankle', 'Toe', 'ToeTip'))
    unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=1, keepdims=True), 1e-6)
    fd = unit(E - A); dn = np.array([0, -1.0, 0]); n = dn - fd * (fd @ dn)[:, None]
    n = np.where(np.linalg.norm(n, axis=1, keepdims=True) > 1e-3, unit(n), unit(-fd + 1e-3))
    heel = A + n * ((7.2 + 3 * SP - HW) / CP) - fd * 3; ball = T + n * ((3.0 - HW) / CP); tip = E + n * ((3.0 - HW - 0.5 * SP) / CP) + fd * 0.5
    return np.minimum.reduce([heel[:, 1], ball[:, 1], tip[:, 1]]) - HW, (heel + ball) / 2


def leg_ik(P, s, target):
    """Two-bone IK, all frames: the ankle goes to target, the hip stays, the knee keeps its side;
    the toes travel with the ankle."""
    jH, jK, jA = IDX[s + 'Hip'], IDX[s + 'Knee'], IDX[s + 'Ankle']
    L1, L2 = BONE[s + 'Knee'], BONE[s + 'Ankle']
    Hp = P[:, jH]; d = target - Hp; D = np.linalg.norm(d, axis=1, keepdims=True); u = d / np.maximum(D, 1e-6)
    D = np.minimum(D, (L1 + L2) * 0.999)
    pv = P[:, jK] - Hp; pv = pv - u * np.sum(pv * u, axis=1, keepdims=True)
    pl = np.linalg.norm(pv, axis=1, keepdims=True); pv = np.where(pl > 1e-3, pv / np.maximum(pl, 1e-6), np.array([0, 0, 1.0]))
    a = (L1 * L1 - L2 * L2 + D * D) / (2 * D); h = np.sqrt(np.maximum(0, L1 * L1 - a * a))
    P[:, jK] = Hp + u * a + pv * h
    delta = Hp + u * D - P[:, jA]
    for j in (jA, IDX[s + 'Toe'], IDX[s + 'ToeTip']):
        P[:, j] += delta


def _segments(c, loop):
    """Runs of True in c, in time order; for a loop a run may wrap past the end."""
    F = len(c)
    if c.all():
        return [np.arange(F)]
    order = (np.arange(F) + int(np.argmin(c))) % F if loop else np.arange(F)
    segs, cur = [], []
    for i in order:
        if c[i]:
            cur.append(i)
        elif cur:
            segs.append(np.array(cur)); cur = []
    if cur:
        segs.append(np.array(cur))
    return segs


def plant_feet(P, loop, travel=(0.0, 0.0)):
    """Foot contact cleanup, the way game engines plant feet. Recorded feet are unreliable (in some
    CMU clips the toes point up), but ankles are good. A foot is in contact while its ankle is low and
    nearly still. In contact it becomes a canonical flat foot on the floor, pinned where it landed; where
    the leg can't reach, the heel rises and the foot rolls onto its toes. Contact fades in and out over a
    few frames and the leg follows by IK. Returns per-foot (contact frames, slide removed in cm)."""
    F = len(P); T = np.array([travel[0], 0, travel[1]])
    circ = lambda x, sg: smooth(np.concatenate([x[-F:], x, x[:F]]), sg)[F:2 * F] if loop else smooth(x, sg)

    def speed(x):
        ext = np.concatenate([x[-1:] - T, x, x[:1] + T]) if loop else np.concatenate([2 * x[:1] - x[1:2], x, 2 * x[-1:] - x[-2:-1]])
        return np.hypot(*(ext[2:] - ext[:-2])[:, [0, 2]].T) * FPS / 2

    con, ref = {}, {}
    for s in 'lr':
        A_, T_ = P[:, IDX[s + 'Ankle']], P[:, IDX[s + 'Toe']]
        # where the sole is: from the ball of the foot, or from the ankle when the recorded toes point up
        lvl = np.where(T_[:, 1] < A_[:, 1] - 1.0, T_[:, 1] - 3.0, A_[:, 1] - 7.2)
        cand = (np.minimum(speed(A_), speed(T_)) < 30) & (lvl < 22)
        con[s] = np.zeros(F, bool)
        if cand.sum() >= 2:
            ref[s] = np.percentile(lvl[cand], 10); con[s] = cand & (lvl < ref[s] + 3.0)
    if ref:  # the higher standing foot defines the floor: the other knee bends a little (always reachable)
        P[:, :, 1] -= max(ref.values())
    report = {}
    for s in 'lr':
        jA, jT, jE, jH = (IDX[s + j] for j in ('Ankle', 'Toe', 'ToeTip', 'Hip'))
        A, Tt, E = P[:, jA].copy(), P[:, jT].copy(), P[:, jE].copy()
        w = np.clip(circ(con[s].astype(float), 1.2), 0, 1); w = w * w * (3 - 2 * w)
        if w.max() < 0.01:
            continue
        # where each contact pins the ball of the foot (frames just outside hold the pin while it fades)
        pin = Tt[:, [0, 2]].copy(); slide = 0.0
        for seg in _segments(con[s], loop):
            wraps = np.zeros(len(seg)) if not loop else np.concatenate([[0], np.cumsum(np.diff(seg) < 0)])
            un = Tt[seg][:, [0, 2]] + wraps[:, None] * T[[0, 2]]
            if np.ptp(un, 0).max() > 14:  # a shuffle or pivot, not a plant: leave its path alone
                continue
            anchor = un.mean(0); slide = max(slide, float(np.ptp(un, 0).max()))
            pin[seg] = anchor - wraps[:, None] * T[[0, 2]]
            for side, k0 in ((-1, seg[0]), (1, seg[-1])):
                for k in range(1, 5):
                    f = k0 + side * k
                    if loop:
                        f %= F
                    elif not 0 <= f < F:
                        break
                    if con[s][f]:
                        break
                    pin[f] = pin[k0] + (T[[0, 2]] * (-1 if f < k0 and side > 0 else 1 if f > k0 and side < 0 else 0) if loop else 0)
        # the planted foot: ball and toes on the floor along the recorded heading; the heel as recorded
        # (flat at most: toes never point up in contact), raised further if the leg can't reach
        dxz = E[:, [0, 2]] - A[:, [0, 2]]; nrm = np.linalg.norm(dxz, axis=1, keepdims=True)
        fwd = np.where(nrm > 2, dxz / np.maximum(nrm, 1e-6), np.array([0, 1.0]))
        f3 = np.stack([fwd[:, 0], np.zeros(F), fwd[:, 1]], 1)
        pt = np.stack([pin[:, 0], np.full(F, 3.0), pin[:, 1]], 1); pe = pt + f3 * 6.0
        th = np.clip(np.arcsin(np.clip((A[:, 1] - Tt[:, 1]) / 14, -1, 1)), math.radians(17.46), math.radians(70))
        heel = lambda th_: pt - f3 * (14 * np.cos(th_))[:, None] + np.stack([np.zeros(F), 14 * np.sin(th_), np.zeros(F)], 1)
        pa = heel(th); Lmax = (BONE[s + 'Knee'] + BONE[s + 'Ankle']) * 0.995; Hp = P[:, jH]
        for _ in range(40):
            far = np.linalg.norm(pa - Hp, axis=1) > Lmax
            if not far.any():
                break
            th = np.where(far, np.minimum(th + math.radians(1.6), math.radians(82)), th); pa = heel(th)
        P[:, jA] = A + (pa - A) * w[:, None]; P[:, jT] = Tt + (pt - Tt) * w[:, None]; P[:, jE] = E + (pe - E) * w[:, None]
        leg_ik(P, s, P[:, jA].copy())
        report[s] = (int(con[s].sum()), slide)
    for s in 'lr':  # nothing below the floor between contacts either
        lift = np.maximum(0, -sole_low(P, s)[0])
        if lift.max() > 0.05:
            leg_ik(P, s, P[:, IDX[s + 'Ankle']] + lift[:, None] * np.array([0, 1.0, 0]))
    return report


def make_loop(P, hf, nloop, m):
    """P holds nloop + m frames (the loop plus m frames past its end). The first m frames are
    cross-faded with the frames just past the end, so frame nloop - 1 runs straight into frame 0.
    Returns the loop frames and the travel per loop."""
    travel = P[nloop, 0, [0, 2]] - P[0, 0, [0, 2]]
    body, hb = P[:nloop].copy(), hf[:nloop].copy()
    for i in range(m):
        w = 0.5 - 0.5 * math.cos(math.pi * i / m)  # 0 -> 1
        tail = P[nloop + i].copy(); tail[:, 0] -= travel[0]; tail[:, 2] -= travel[1]
        body[i] = tail * (1 - w) + P[i] * w
        hb[i] = hf[nloop + i] * (1 - w) + hf[i] * w
    return body, hb / np.linalg.norm(hb, axis=1, keepdims=True), [float(travel[0]), float(travel[1])]


def in_place(P):
    """Remove the slow root drift (keeps sway, removes travel)."""
    drift = smooth(P[:, 0, :].copy(), 12)
    drift -= drift[0]
    Q = P.copy(); Q[..., 0] -= drift[:, None, 0]; Q[..., 2] -= drift[:, None, 2]
    return Q


MIRROR_URL = 'https://raw.githubusercontent.com/sfd158/cmu-mocap/master/data/{s:03d}/{c}.bvh'


def fetch(clips, outdir):
    """Download CMU clips (e.g. 136_20) as BVH from the public mirror of the database."""
    import urllib.request
    os.makedirs(outdir, exist_ok=True)
    for c in clips:
        dst = os.path.join(outdir, c + '.bvh')
        if not os.path.exists(dst):
            urllib.request.urlretrieve(MIRROR_URL.format(s=int(c.split('_')[0]), c=c), dst)
        print(dst)


def find_loops(npz, t0, t1, lmin, lmax, top=6):
    """Best loop points inside [t0, t1]: pose + velocity match after removing travel and facing."""
    d = np.load(npz); P = d['P'].astype(np.float64); fa = facing(P)
    a0, a1 = int(t0 * FPS), min(len(P) - 2, int(t1 * FPS))
    def canon(i):
        q = P[i] - P[i, 0] * np.array([1, 0, 1]); return yaw(q, fa[i])
    C = np.array([canon(i) for i in range(len(P))])
    V = np.diff(C, axis=0, append=C[-1:])
    res = []
    for a in range(a0, a1):
        for b in range(a + int(lmin * FPS), min(a1, a + int(lmax * FPS)) + 1):
            e = np.sqrt(((C[a] - C[b]) ** 2).sum(1).mean()) + 2.0 * np.sqrt(((V[a] - V[b]) ** 2).sum(1).mean())
            turn = abs((fa[b] - fa[a] + math.pi) % (2 * math.pi) - math.pi)
            res.append((e + 40 * turn, a / FPS, b / FPS, e, math.degrees(turn)))
    res.sort()
    out, seen = [], []
    for r in res:
        if all(abs(r[1] - s1) > .25 or abs(r[2] - s2) > .25 for s1, s2 in seen):
            out.append(r); seen.append((r[1], r[2]))
        if len(out) >= top:
            break
    for r in out:
        print(f'  in {r[1]:6.2f}  out {r[2]:6.2f}  len {r[2] - r[1]:5.2f}s  pose err {r[3]:5.1f} cm  turn {r[4]:4.1f} deg')


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    if cmd == 'import':
        args = sys.argv[2:]; outdir = args[args.index('--out') + 1]; files = [a for a in args if a.endswith('.bvh')]
        os.makedirs(outdir, exist_ok=True)
        for f in files:
            n, dur = import_bvh(f, outdir); print(f'{n:<8} {dur:6.1f}s')
    elif cmd == 'sheet':
        sheet(sys.argv[2], sys.argv[3], sys.argv[4:] or None)
    elif cmd == 'fetch':
        a = sys.argv[2:]; outdir = a[a.index('--out') + 1]; fetch([x for x in a if re.match(r'^\d+_\d+$', x)], outdir)
    elif cmd == 'loops':
        find_loops(sys.argv[2], *map(float, sys.argv[3:7]))
    elif cmd == 'build':
        build(sys.argv[2], sys.argv[3], sys.argv[4])
    else:
        print(__doc__); sys.exit(2)
