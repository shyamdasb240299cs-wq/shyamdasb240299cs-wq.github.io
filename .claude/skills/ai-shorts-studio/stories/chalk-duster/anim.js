/* Small animation helpers shared by the duster tests and the story (CD.A). Pure functions of time. */
(function (G) {
  'use strict';
  const CD = G.CD = G.CD || {};
  const clamp01 = v => Math.max(0, Math.min(1, v)), lerp = (a, b, u) => a + (b - a) * u;
  const ease = u => { u = clamp01(u); return u * u * (3 - 2 * u); }, easeOut = u => 1 - Math.pow(1 - clamp01(u), 3), easeIn = u => Math.pow(clamp01(u), 3);
  const back = u => { u = clamp01(u); const c = 1.70158; return 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2); }; // overshoot
  const seg = (t, a, b) => clamp01((t - a) / (b - a)), mixA = (a, b, u) => a.map((v, i) => lerp(v, b[i], u));
  /* piecewise keys [[t, value, easeFn?], ...] for numbers or arrays (smoothstep by default) */
  function keys(t, ks) {
    if (t <= ks[0][0]) return ks[0][1];
    for (let i = 1; i < ks.length; i++) if (t <= ks[i][0]) {
      const [t0, a] = ks[i - 1], [t1, b, e] = ks[i]; const u = (e || ease)((t - t0) / (t1 - t0));
      return Array.isArray(a) ? mixA(a, b, u) : lerp(a, b, u);
    }
    return ks[ks.length - 1][1];
  }
  /* a crab-shuffle sideways along a line: nHalf half-steps from x0 to x1 over [t0, t1], feet start at x +- w.
     Returns {cx, bob, fL, fR, liftL, liftR, k} (fL = the duster's left foot, at +x when it faces the camera). */
  function shuffle(t, t0, t1, x0, x1, nHalf, w = 1.8) {
    const L = (x1 - x0) / (nHalf / 2), dir = Math.sign(x1 - x0) || 1, u = clamp01((t - t0) / (t1 - t0)) * nHalf;
    const k = Math.min(nHalf, Math.floor(u)), f = u - k;
    const leadAt = n => x0 + dir * w + L * Math.ceil(n / 2), trailAt = n => x0 - dir * w + L * Math.floor(n / 2);
    let fl = leadAt(k), ft = trailAt(k), liftLead = 0, liftTrail = 0;
    if (k < nHalf) { const e = ease(f); if (k % 2 === 0) { fl = lerp(leadAt(k), leadAt(k + 1), e); liftLead = Math.sin(Math.PI * f); } else { ft = lerp(trailAt(k), trailAt(k + 1), e); liftTrail = Math.sin(Math.PI * f); } }
    const lead = dir > 0 ? 'L' : 'R', bob = k < nHalf ? Math.sin(Math.PI * f) : 0;
    return {cx: (fl + ft) / 2, bob, k, fL: lead === 'L' ? fl : ft, fR: lead === 'L' ? ft : fl, liftL: lead === 'L' ? liftLead : liftTrail, liftR: lead === 'L' ? liftTrail : liftLead};
  }
  /* wobbly blink: 0 open .. 1 closed, around time tb, lasting d */
  const blink = (t, tb, d = 0.14) => { const u = (t - tb) / d; return u > 0 && u < 1 ? Math.sin(Math.PI * u) : 0; };
  CD.A = {clamp01, lerp, ease, easeOut, easeIn, back, seg, mixA, keys, shuffle, blink};
})(window);
