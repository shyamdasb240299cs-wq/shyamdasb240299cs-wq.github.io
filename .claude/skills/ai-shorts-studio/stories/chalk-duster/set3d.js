/* Chalk vs Duster: the 3D set (three.js r149, WebGL).
   Renderer, camera, lights, the room, the blackboard (its face is a live canvas the chalk drawings are
   painted into), wooden frame and chalk tray, chalk box, the chalk stick, and small 3D effects.
   Units: cm. The board face is z = 0, its bottom edge (the stickman's floor) y = 0, +z towards the camera.
   Everything is set from the time on every frame, so render workers stay deterministic. */
(function (G) {
  'use strict';
  const T = G.THREE, CD = G.CD = G.CD || {};
  const hash = CD.hash = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; h ^= h >>> 16; return ((h >>> 0) % 100000) / 100000; };

  // ------------------------------------------------------------------ measurements
  // the board's paintable face: x0..x1, y0..y1 cm at px pixels per cm
  const B = CD.B = {x0: -46, x1: 46, y0: 0, y1: 76, px: 24};
  const BOARD = CD.BOARD = {x0: -65, x1: 65, y0: 0, y1: 100};
  B.W = Math.round((B.x1 - B.x0) * B.px); B.H = Math.round((B.y1 - B.y0) * B.px);
  CD.cv = (x, y) => [(x - B.x0) * B.px, (B.y1 - y) * B.px]; // board cm -> canvas px
  CD.bd = (cx, cy) => [cx / B.px + B.x0, B.y1 - cy / B.px]; // canvas px -> board cm
  // the rail under the board (top at y = 0, front at z = 1.2), the tray trough (floor top y = -2, z 1.2..9.4), its lip
  const TRAY = CD.TRAY = {floor: -2.0, z0: 1.2, z1: 9.4, lip: -0.4, rail: 1.2};
  const ROOM = CD.ROOM = {floor: -85, wall: -1.4};

  // ------------------------------------------------------------------ procedural textures
  const cvs = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  CD.cvs = cvs;
  function grain(x, w, h, seed, amp, mono = true) { // per-pixel noise, +-amp
    const id = x.getImageData(0, 0, w, h), d = id.data;
    for (let i = 0, k = 0; i < d.length; i += 4, k++) {
      const n = (hash(k, seed) - 0.5) * 2 * amp;
      d[i] = Math.max(0, Math.min(255, d[i] + n)); d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + (mono ? n : (hash(k, seed + 1) - 0.5) * 2 * amp))); d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
    }
    x.putImageData(id, 0, 0);
  }
  /* Wood: a base colour, broad soft bands, fine wavy grain lines along x, a knot, and pores. */
  function woodCanvas(w, h, o) {
    const c = cvs(w, h), x = c.getContext('2d'), sd = o.seed || 1;
    x.fillStyle = o.base; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 22; i++) {
      const y = hash(i, sd) * h, bh = h * (0.02 + hash(i, sd + 1) * 0.07);
      const g = x.createLinearGradient(0, y - bh, 0, y + bh); const col = hash(i, sd + 2) > 0.45 ? o.dark : o.light;
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, col); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.globalAlpha = 0.22 + hash(i, sd + 3) * 0.2; x.fillStyle = g; x.fillRect(0, y - bh, w, 2 * bh);
    }
    x.lineCap = 'round';
    for (let i = 0; i < (o.lines || 150); i++) {
      const y0 = hash(i, sd + 9) * h, f = 1 + hash(i, sd + 10) * 2.5, a = h * (0.004 + hash(i, sd + 11) * 0.014), ph = hash(i, sd + 12) * 6.28;
      x.globalAlpha = 0.07 + hash(i, sd + 13) * 0.22; x.strokeStyle = hash(i, sd + 14) > 0.3 ? o.dark : o.light; x.lineWidth = 0.6 + hash(i, sd + 15) * (h / 180);
      x.beginPath(); for (let px = 0; px <= w; px += w / 48) { const yy = y0 + Math.sin(px / w * 6.283 * f + ph) * a + Math.sin(px / w * 31 + i) * a * 0.15; px ? x.lineTo(px, yy) : x.moveTo(px, yy); } x.stroke();
    }
    if (o.knot) { const kx = w * o.knot[0], ky = h * o.knot[1];
      for (let r = 2; r < h * 0.12; r += h * 0.012) { x.globalAlpha = 0.25; x.strokeStyle = o.dark; x.lineWidth = 1.2; x.beginPath(); x.ellipse(kx, ky, r * 2.4, r, 0, 0, 7); x.stroke(); }
      x.globalAlpha = 0.6; x.fillStyle = o.dark; x.beginPath(); x.ellipse(kx, ky, h * 0.02, h * 0.01, 0, 0, 7); x.fill(); }
    x.globalAlpha = 1; grain(x, w, h, sd + 77, o.pore || 9);
    return c;
  }
  function feltCanvas(w, h, seed) {
    const c = cvs(w, h), x = c.getContext('2d'); x.fillStyle = '#3B4150'; x.fillRect(0, 0, w, h);
    grain(x, w, h, seed, 22, false);
    for (let i = 0; i < 900; i++) { x.globalAlpha = 0.15 + hash(i, seed + 3) * 0.5; x.fillStyle = '#F1EEE6'; const r = 0.4 + hash(i, seed + 4) * 1.6;
      x.beginPath(); x.ellipse(hash(i, seed + 1) * w, hash(i, seed + 2) * h, r * 2, r, hash(i, seed + 5) * 3, 0, 7); x.fill(); } // chalk dust in the felt
    x.globalAlpha = 1; return c;
  }
  function wallCanvas(w, h, seed) {
    const c = cvs(w, h), x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#71827C'); g.addColorStop(1, '#5F6E69'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) { const cx = hash(i, seed) * w, cy = hash(i, seed + 1) * h, r = 30 + hash(i, seed + 2) * 140, q = x.createRadialGradient(cx, cy, 0, cx, cy, r);
      q.addColorStop(0, hash(i, seed + 3) > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)'); q.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = q; x.fillRect(cx - r, cy - r, 2 * r, 2 * r); }
    grain(x, w, h, seed + 9, 7); return c;
  }
  function floorCanvas(w, h, seed) { // planks running towards the wall
    const c = cvs(w, h), x = c.getContext('2d'), n = 8, pw = w / n;
    for (let i = 0; i < n; i++) {
      const wc = woodCanvas(256, 1024, {base: ['#8A5A34', '#80522E', '#946339', '#7A4E2C'][i % 4], dark: '#4E2F18', light: '#B07A4A', seed: seed + i * 13, lines: 90, pore: 7});
      x.save(); x.translate(i * pw + pw, 0); x.rotate(Math.PI / 2); x.drawImage(wc, 0, 0, 1024, 256, 0, 0, h, pw); x.restore();
      x.fillStyle = 'rgba(20,10,4,0.75)'; x.fillRect(i * pw, 0, 2.5, h);
      const cut = hash(i, seed + 5) * h; x.fillRect(i * pw, cut, pw, 2);
    }
    return c;
  }
  function boxCanvas() { // the chalk box's printed front
    const c = cvs(512, 340), x = c.getContext('2d'); x.fillStyle = '#F4F1E8'; x.fillRect(0, 0, 512, 340);
    x.fillStyle = '#2F6DB5'; x.fillRect(0, 92, 512, 150); x.fillStyle = '#E8B33A'; x.fillRect(0, 242, 512, 16);
    x.fillStyle = '#FFFFFF'; x.font = '900 104px "Bricolage Slam", Arial Black, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('CHALK', 256, 170);
    x.fillStyle = '#2F6DB5'; x.font = '700 40px "Shantell Hand", sans-serif'; x.fillText('12 white sticks', 256, 300);
    x.fillStyle = '#2F6DB5'; x.font = '700 36px "Shantell Hand", sans-serif'; x.fillText('dustless!', 256, 48);
    grain(x, 512, 340, 41, 8); return c;
  }
  function chalkCanvas() { const c = cvs(256, 64), x = c.getContext('2d'); x.fillStyle = '#EFEBE2'; x.fillRect(0, 0, 256, 64); grain(x, 256, 64, 51, 18); return c; }
  const tex = (c, o = {}) => { const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4; if (o.repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(o.repeat[0], o.repeat[1]); } return t; };
  CD.tex = tex; CD.woodCanvas = woodCanvas;

  // ------------------------------------------------------------------ geometry helpers
  /* A box with rounded edges (after three.js' RoundedBoxGeometry, MIT), with box-projected UVs (u along x, v along y,
     or along z on the top/bottom), so wood grain runs along the length. */
  function roundedBox(w, h, d, segs = 3, r = 0.5) {
    segs = segs * 2 + 1; r = Math.min(w / 2, h / 2, d / 2, r);
    const g = new T.BoxGeometry(1, 1, 1, segs, segs, segs).toNonIndexed();
    const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv, half = 0.5 / segs;
    const bx = w / 2 - r, by = h / 2 - r, bz = d / 2 - r, v = new T.Vector3(), n = new T.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i); n.copy(v); n.x -= Math.sign(n.x) * half; n.y -= Math.sign(n.y) * half; n.z -= Math.sign(n.z) * half; n.normalize();
      const X = bx * Math.sign(v.x) + n.x * r, Y = by * Math.sign(v.y) + n.y * r, Z = bz * Math.sign(v.z) + n.z * r;
      pos.setXYZ(i, X, Y, Z); nor.setXYZ(i, n.x, n.y, n.z);
      const ay = Math.abs(n.y) > Math.max(Math.abs(n.x), Math.abs(n.z));
      uv.setXY(i, (X + w / 2) / w, ay ? (Z + d / 2) / d * (d / h) : (Y + h / 2) / h);
    }
    g.computeBoundingSphere(); return g;
  }
  CD.roundedBox = roundedBox;
  const mesh = (g, m, o = {}) => { const k = new T.Mesh(g, m); k.castShadow = o.cast !== false; k.receiveShadow = o.receive !== false; if (o.pos) k.position.set(...o.pos); if (o.rot) k.rotation.set(...o.rot); return k; };
  CD.mesh = mesh;
  function shapeMesh(shape, depth, mat, bevel = 0.25) {
    const g = new T.ExtrudeGeometry(shape, {depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 18});
    g.center(); return mesh(g, mat);
  }
  CD.heartShape = () => { const s = new T.Shape(); s.moveTo(0, -1); s.bezierCurveTo(-0.2, -0.75, -1.15, -0.25, -1.1, 0.35); s.bezierCurveTo(-1.05, 0.9, -0.35, 1.1, 0, 0.55);
    s.bezierCurveTo(0.35, 1.1, 1.05, 0.9, 1.1, 0.35); s.bezierCurveTo(1.15, -0.25, 0.2, -0.75, 0, -1); return s; };
  CD.starShape = () => { const s = new T.Shape(); for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.45 : 1; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); } s.closePath(); return s; };
  CD.zShape = () => { const s = new T.Shape(); s.moveTo(-0.8, 0.8); s.lineTo(0.8, 0.8); s.lineTo(0.8, 0.5); s.lineTo(-0.3, -0.5); s.lineTo(0.8, -0.5); s.lineTo(0.8, -0.8); s.lineTo(-0.8, -0.8); s.lineTo(-0.8, -0.5); s.lineTo(0.3, 0.5); s.lineTo(-0.8, 0.5); s.closePath(); return s; };
  function puffTexture() { const c = cvs(128, 128), x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.45, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return tex(c); }

  // ------------------------------------------------------------------ the world
  CD.makeWorld = function (RW, RH) {
    const R = new T.WebGLRenderer({antialias: true, preserveDrawingBuffer: true, alpha: false, powerPreference: 'high-performance'});
    R.setPixelRatio(1); R.setSize(RW, RH, false);
    R.outputEncoding = T.sRGBEncoding; R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 0.96;
    R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;
    const S = new T.Scene(); S.background = new T.Color('#2A2D2C');
    S.environment = new T.PMREMGenerator(R).fromScene(roomEnv(), 0.04).texture;
    const cam = new T.PerspectiveCamera(22, RW / RH, 8, 5000);

    // materials
    const M = {};
    M.oak = new T.MeshStandardMaterial({map: tex(woodCanvas(1024, 128, {base: '#9A6434', dark: '#553015', light: '#C08A55', seed: 7, lines: 120}), {repeat: [3, 1]}), roughness: 0.58, envMapIntensity: 0.35});
    M.oakDark = new T.MeshStandardMaterial({map: tex(woodCanvas(1024, 128, {base: '#7C5130', dark: '#3E2412', light: '#A87447', seed: 9, lines: 120}), {repeat: [3, 1]}), roughness: 0.62, envMapIntensity: 0.3});
    M.wall = new T.MeshStandardMaterial({map: tex(wallCanvas(1024, 512, 21), {repeat: [2, 1]}), roughness: 0.96, envMapIntensity: 0.15});
    M.floor = new T.MeshStandardMaterial({map: tex(floorCanvas(2048, 1024, 31), {repeat: [4, 2]}), roughness: 0.5, envMapIntensity: 0.4});
    M.base = new T.MeshStandardMaterial({color: '#3B2A20', roughness: 0.5});
    M.chalk = new T.MeshStandardMaterial({map: tex(chalkCanvas()), color: '#FFFFFF', roughness: 0.97, emissive: '#3A3934', envMapIntensity: 0.2});
    M.card = new T.MeshStandardMaterial({map: tex(boxCanvas()), roughness: 0.82, envMapIntensity: 0.25});
    M.cardPlain = new T.MeshStandardMaterial({color: '#E9E3D6', roughness: 0.85});
    M.cardIn = new T.MeshStandardMaterial({color: '#C9C0AE', roughness: 0.9});

    // the board face: a live canvas (slate + chalk), painted by chalk2d.js every frame
    const boardCanvas = cvs(B.W, B.H), boardTex = new T.CanvasTexture(boardCanvas);
    boardTex.encoding = T.sRGBEncoding; boardTex.generateMipmaps = false; boardTex.minFilter = T.LinearFilter; boardTex.magFilter = T.LinearFilter;
    M.board = new T.MeshStandardMaterial({map: boardTex, roughness: 0.9, metalness: 0, envMapIntensity: 0.12});
    const board = mesh(new T.PlaneGeometry(B.x1 - B.x0, B.y1 - B.y0), M.board, {cast: false, pos: [(B.x0 + B.x1) / 2, (B.y0 + B.y1) / 2, 0.015]});
    S.add(board);
    // the rest of the board: the same slate, static (painted once by CD.P2.paintStatic)
    const staticCanvas = cvs(Math.round((BOARD.x1 - BOARD.x0) * B.px), Math.round((BOARD.y1 - BOARD.y0) * B.px)), staticTex = new T.CanvasTexture(staticCanvas);
    staticTex.encoding = T.sRGBEncoding; staticTex.generateMipmaps = false; staticTex.minFilter = T.LinearFilter;
    M.boardStatic = new T.MeshStandardMaterial({map: staticTex, roughness: 0.9, metalness: 0, envMapIntensity: 0.12});
    S.add(mesh(new T.PlaneGeometry(BOARD.x1 - BOARD.x0, BOARD.y1 - BOARD.y0), M.boardStatic, {cast: false, pos: [(BOARD.x0 + BOARD.x1) / 2, (BOARD.y0 + BOARD.y1) / 2, 0]}));

    // room: wall, baseboard, floor
    S.add(mesh(new T.PlaneGeometry(1400, 700), M.wall, {cast: false, pos: [0, ROOM.floor + 350, ROOM.wall]}));
    S.add(mesh(new T.BoxGeometry(1400, 10, 1.6), M.base, {pos: [0, ROOM.floor + 5, ROOM.wall + 0.8]}));
    const fl = mesh(new T.PlaneGeometry(1400, 1200), M.floor, {cast: false, pos: [0, ROOM.floor, ROOM.wall + 600], rot: [-Math.PI / 2, 0, 0]}); S.add(fl);

    // frame: top and side rails stand 1.2 cm proud of the slate; the bottom rail is the stickman's floor edge
    const fw = 4.2, fz = -0.4, fd = 3.2, BX0 = BOARD.x0, BX1 = BOARD.x1, BY1 = BOARD.y1; // rail width, centre z, depth (front at z = 1.2)
    S.add(mesh(roundedBox(BX1 - BX0 + 2 * fw, fw, fd, 2, 0.5), M.oak, {pos: [0, BY1 + fw / 2, fz]}));
    S.add(mesh(roundedBox(fw, BY1 + fw + 2.4, fd, 2, 0.5), M.oak, {pos: [BX0 - fw / 2, (BY1 + fw - 2.4) / 2, fz]}));
    S.add(mesh(roundedBox(fw, BY1 + fw + 2.4, fd, 2, 0.5), M.oak, {pos: [BX1 + fw / 2, (BY1 + fw - 2.4) / 2, fz]}));
    S.add(mesh(roundedBox(BX1 - BX0 + 2 * fw, 2.4, fd, 2, 0.35), M.oak, {pos: [0, -1.2, fz]}));
    // the tray: trough floor, front lip, end caps, and a bracket underneath
    const trW = BX1 - BX0 + 2 * fw;
    S.add(mesh(roundedBox(trW, 0.9, TRAY.z1 - TRAY.z0 + 0.6, 2, 0.3), M.oakDark, {pos: [0, TRAY.floor - 0.45, (TRAY.z0 + TRAY.z1) / 2 + 0.1]}));
    S.add(mesh(roundedBox(trW, 2.6, 0.9, 2, 0.35), M.oak, {pos: [0, TRAY.floor - 0.9 + 1.3, TRAY.z1 - 0.05]}));
    for (const sx of [-1, 1]) S.add(mesh(roundedBox(0.9, 2.4, TRAY.z1 - TRAY.z0, 1, 0.3), M.oak, {pos: [sx * (trW / 2 - 0.45), TRAY.floor + 0.8, (TRAY.z0 + TRAY.z1) / 2]}));
    S.add(mesh(roundedBox(trW, 2.2, 3, 2, 0.4), M.oakDark, {pos: [0, TRAY.floor - 1.9, 2.0]}));
    // a fine layer of chalk dust in the trough
    const dustC = cvs(1024, 64), dx = dustC.getContext('2d'); for (let i = 0; i < 1600; i++) { dx.globalAlpha = 0.1 + hash(i, 5) * 0.35; dx.fillStyle = '#EDEAE2'; dx.beginPath(); dx.arc(hash(i, 6) * 1024, Math.pow(hash(i, 7), 1.6) * 64, 0.5 + hash(i, 8) * 1.8, 0, 7); dx.fill(); }
    const dustMesh = mesh(new T.PlaneGeometry(trW - 2, TRAY.z1 - TRAY.z0 - 0.6), new T.MeshStandardMaterial({map: tex(dustC), transparent: true, roughness: 1, depthWrite: false}), {cast: false, pos: [0, TRAY.floor + 0.02, (TRAY.z0 + TRAY.z1) / 2], rot: [-Math.PI / 2, 0, 0]});
    S.add(dustMesh);

    // chalk box (open top) with a few sticks standing in it
    const box = new T.Group(), bw = 9, bh = 6, bd = 5.5, th = 0.16;
    box.add(mesh(new T.BoxGeometry(bw, th, bd), M.cardIn, {pos: [0, th / 2, 0]}));
    const front = mesh(new T.BoxGeometry(bw, bh, th), [M.cardPlain, M.cardPlain, M.cardPlain, M.cardPlain, M.card, M.cardIn], {pos: [0, bh / 2, bd / 2 - th / 2]}); box.add(front);
    box.add(mesh(new T.BoxGeometry(bw, bh, th), [M.cardPlain, M.cardPlain, M.cardPlain, M.cardPlain, M.cardIn, M.cardPlain], {pos: [0, bh / 2, -bd / 2 + th / 2]}));
    for (const sx of [-1, 1]) box.add(mesh(new T.BoxGeometry(th, bh, bd), [M.cardPlain, M.cardIn, M.cardPlain, M.cardPlain, M.cardPlain, M.cardPlain].map((m, i) => (sx > 0 ? i === 0 : i === 1) ? M.cardPlain : (i < 2 ? M.cardIn : m)), {pos: [sx * (bw / 2 - th / 2), bh / 2, 0]}));
    const boxChalks = [];
    for (let i = 0; i < 6; i++) { const c = mesh(new T.CapsuleGeometry(0.62, 7.4, 4, 12), M.chalk); boxChalks.push(c); box.add(c); }
    box.userData = {w: bw, h: bh, d: bd}; S.add(box);

    // the hero chalk stick: tip at local -y
    const chalk = new T.Group(); const cm = mesh(new T.CapsuleGeometry(0.7, 7.6, 6, 16), M.chalk); chalk.add(cm); S.add(chalk);
    chalk.userData.len = 9;

    // lights: warm key from the upper left with soft shadows, sky/bounce fill, a cool rim from the upper right
    const key = new T.DirectionalLight('#FFF1DC', 1.32); key.position.set(-95, 165, 230); key.target.position.set(0, 15, 0);
    key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.00035; key.shadow.normalBias = 0.03;
    Object.assign(key.shadow.camera, {left: -95, right: 95, top: 110, bottom: -110, near: 60, far: 700}); key.shadow.camera.updateProjectionMatrix();
    S.add(key, key.target);
    const hemi = new T.HemisphereLight('#DCE6FF', '#4A3424', 0.34); S.add(hemi);
    const rim = new T.DirectionalLight('#C9DCFF', 0.5); rim.position.set(160, 140, 60); S.add(rim);
    const amb = new T.AmbientLight('#FFFFFF', 0.05); S.add(amb);
    const bulb = new T.PointLight('#FFC766', 0, 85, 1.6); bulb.position.set(0, 50, 10); S.add(bulb);

    // effects pool: hearts, stars, Zs, puffs (each made visible and placed by the story)
    const FXM = {heart: new T.MeshPhysicalMaterial({color: '#FF3B5C', roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.15, emissive: '#3A0610'}),
      star: new T.MeshPhysicalMaterial({color: '#FFD23F', roughness: 0.3, clearcoat: 1, emissive: '#3A2A00'}),
      z: new T.MeshPhysicalMaterial({color: '#E8F1FF', roughness: 0.35, clearcoat: 0.6, emissive: '#1A2230'})};
    const pool = {heart: [], star: [], z: [], puff: []};
    for (let i = 0; i < 10; i++) { const h = shapeMesh(CD.heartShape(), 0.5, FXM.heart, 0.22); h.visible = false; h.castShadow = true; pool.heart.push(h); S.add(h); }
    for (let i = 0; i < 6; i++) { const s = shapeMesh(CD.starShape(), 0.4, FXM.star, 0.12); s.visible = false; pool.star.push(s); S.add(s); }
    for (let i = 0; i < 4; i++) { const z = shapeMesh(CD.zShape(), 0.35, FXM.z, 0.1); z.visible = false; z.castShadow = false; pool.z.push(z); S.add(z); }
    const puffTex = puffTexture();
    for (let i = 0; i < 48; i++) { const sp = new T.Sprite(new T.SpriteMaterial({map: puffTex, color: '#FFFFFF', transparent: true, depthWrite: false, opacity: 0})); sp.visible = false; pool.puff.push(sp); S.add(sp); }

    const W3 = {R, S, cam, M, boardCanvas, boardTex, board, staticCanvas, staticTex, box, boxChalks, chalk, lights: {key, hemi, rim, amb, bulb}, pool, RW, RH};
    CD.W3 = W3; return W3;
  };

  /* Camera shot: look at (x, y) on the board with frame height h (cm at the board), from slightly above (tilt deg).
     pan (deg) swings the camera round the target; roll (deg) for shakes. */
  CD.setShot = function (cam, o) {
    const fov = o.fov || 22, D = o.h / (2 * Math.tan(fov * Math.PI / 360)), tl = (o.tilt == null ? 3.5 : o.tilt) * Math.PI / 180, pn = (o.pan || 0) * Math.PI / 180;
    cam.fov = fov; cam.position.set(o.x + D * Math.sin(pn) * Math.cos(tl), o.y + D * Math.sin(tl), D * Math.cos(pn) * Math.cos(tl));
    cam.up.set(Math.sin((o.roll || 0) * Math.PI / 180), Math.cos((o.roll || 0) * Math.PI / 180), 0);
    cam.lookAt(o.x, o.y, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  };
  const _v = new T.Vector3();
  /* World point -> design-space pixels (1080 × 1920) and NDC depth. */
  CD.toScreen = function (cam, p) { _v.set(p[0], p[1], p[2]).project(cam); return [(_v.x + 1) * 540, (1 - _v.y) * 960, _v.z]; };
  /* Place the chalk stick: tip at a world point, its body along dir (from the tip towards the tail). */
  const _q = new T.Quaternion(), _up = new T.Vector3(0, 1, 0);
  CD.placeChalk = function (chalk, tip, dir, spin = 0) {
    const d = new T.Vector3(dir[0], dir[1], dir[2]).normalize();
    _q.setFromUnitVectors(_up, d); chalk.quaternion.copy(_q); if (spin) chalk.rotateY(spin);
    chalk.position.set(tip[0] + d.x * 4.5, tip[1] + d.y * 4.5, tip[2] + d.z * 4.5);
  };

  // a soft studio environment for reflections (after three.js' RoomEnvironment, MIT)
  function roomEnv() {
    const s = new T.Scene(), g = new T.BoxGeometry(); g.deleteAttribute('uv');
    const room = new T.Mesh(g, new T.MeshStandardMaterial({side: T.BackSide})); room.position.set(-0.757, 13.219, 0.717); room.scale.set(31.713, 28.305, 28.591); s.add(room);
    const pl = new T.PointLight(0xffffff, 5.0, 28, 2); pl.position.set(0.418, 16.199, 0.3); s.add(pl);
    const bm = new T.MeshStandardMaterial();
    [[-10.906, 2.009, 1.846, -0.195, 2.328, 7.905, 4.651], [-5.607, -0.754, -0.758, 0.994, 1.97, 1.534, 3.955], [6.167, 0.857, 7.803, 0.561, 3.927, 6.285, 3.687],
      [-2.017, 0.018, 6.124, 0.333, 2.002, 4.566, 2.064], [2.291, -0.756, -2.621, -0.286, 1.546, 1.552, 1.496], [-2.193, -0.369, -5.547, 0.516, 3.875, 3.487, 2.986]].forEach(b => {
      const m = new T.Mesh(g, bm); m.position.set(b[0], b[1], b[2]); m.rotation.y = b[3]; m.scale.set(b[4], b[5], b[6]); s.add(m); });
    const light = (I, p, sc) => { const m = new T.MeshBasicMaterial(); m.color.setScalar(I); const k = new T.Mesh(g, m); k.position.set(...p); k.scale.set(...sc); s.add(k); };
    light(50, [-16.116, 14.37, 8.208], [0.1, 2.428, 2.739]); light(50, [-16.109, 18.021, -8.207], [0.1, 2.425, 2.751]); light(17, [14.904, 12.198, -1.832], [0.15, 4.265, 6.331]);
    light(43, [-0.462, 8.89, 14.52], [4.38, 5.441, 0.088]); light(20, [3.235, 11.486, -12.541], [2.5, 2.0, 0.1]); light(100, [0, 20, 0], [1.0, 0.1, 1.0]);
    return s;
  }
})(window);
