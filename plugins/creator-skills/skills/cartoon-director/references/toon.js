// "The Rented Pineapple" — a vertical cartoon short built entirely in code (three.js r149).
// Flat hand-drawn characters (redrawn every frame on canvas) live in lit, textured 3D sets.
// Deterministic: everything is a function of the time passed to render(t). No Math.random, no clocks.
(function () {
  const TAU = Math.PI * 2;
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, k) => a + (b - a) * k;
  const ease = (x) => { x = clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  const easeOut = (x) => 1 - Math.pow(1 - clamp(x), 3);
  const wob = (t, s) => Math.sin(t * 1.7 + s) * 0.5 + Math.sin(t * 2.9 + s * 1.3) * 0.3 + Math.sin(t * 5.3 + s * 2.1) * 0.2;
  function rng(seed) { return function () { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // ---------- procedural textures ----------
  function canvasTex(w, h, draw, rx = 1, ry = 1) {
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    draw(c.getContext("2d"), w, h);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
    t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
    return t;
  }
  const woodTex = (base, dark, rx, ry, seed = 1) => canvasTex(512, 512, (g, w, h) => {
    const R = rng(seed);
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    const ph = 64;
    for (let y = 0; y < h; y += ph) {
      const off = R() * w;
      g.fillStyle = `rgba(0,0,0,${0.05 + R() * 0.12})`; g.fillRect(0, y, w, ph);
      for (let k = 0; k < 9; k++) { // grain
        g.strokeStyle = `rgba(40,20,5,${0.10 + R() * 0.15})`; g.lineWidth = 1 + R() * 2;
        g.beginPath();
        const yy = y + 6 + R() * (ph - 12);
        for (let x = 0; x <= w; x += 16) g.lineTo(x, yy + Math.sin((x + off) / 60 + k) * 3);
        g.stroke();
      }
      g.fillStyle = dark; g.fillRect(0, y, w, 3); // plank gap
      const jx = (off * 1.7) % w; g.fillRect(jx, y, 3, ph);
      for (let k = 0; k < 2; k++) { // knots
        g.fillStyle = "rgba(60,30,10,0.35)"; g.beginPath(); g.ellipse(R() * w, y + ph / 2, 10 + R() * 8, 5, 0, 0, TAU); g.fill();
      }
    }
  }, rx, ry);
  const wallpaperTex = (bg, fg, rx, ry) => canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = fg;
    for (let i = 0; i < 4; i++) g.fillRect(i * 64 + 28, 0, 8, h); // stripes
    g.globalAlpha = 0.55;
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { // damask-ish motif
      const cx = x * 128 + 64, cy = y * 128 + 64;
      g.beginPath(); g.moveTo(cx, cy - 34); g.quadraticCurveTo(cx + 26, cy - 6, cx, cy + 34); g.quadraticCurveTo(cx - 26, cy - 6, cx, cy - 34); g.fill();
      g.beginPath(); g.arc(cx, cy - 40, 7, 0, TAU); g.fill();
    }
    g.globalAlpha = 0.1; g.fillStyle = "#000";
    for (let i = 0; i < 300; i++) g.fillRect((i * 37) % w, (i * 91) % h, 2, 2);
  }, rx, ry);
  let clothTex, cobbleTex, stoneTex, grassTex, soilTex, pineTex;
  function baseTextures() {
    clothTex = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = "#f4efe2"; g.fillRect(0, 0, w, h);
      g.strokeStyle = "rgba(120,100,70,0.10)";
      for (let i = 0; i < w; i += 4) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); }
    }, 3, 2);
    cobbleTex = canvasTex(512, 512, (g, w, h) => {
      const R = rng(7);
      g.fillStyle = "#2a2622"; g.fillRect(0, 0, w, h);
      for (let y = 0; y < 16; y++) for (let x = 0; x < 12; x++) {
        const cx = x * 44 + (y % 2) * 22 + 8, cy = y * 32 + 16, v = 70 + R() * 40;
        g.fillStyle = `rgb(${v},${v - 6},${v - 14})`;
        g.beginPath(); g.ellipse(cx, cy, 19 + R() * 3, 13, R() * 0.3, 0, TAU); g.fill();
        g.fillStyle = "rgba(255,255,255,0.08)"; g.beginPath(); g.ellipse(cx - 4, cy - 4, 9, 5, 0, 0, TAU); g.fill();
      }
    }, 6, 10);
    stoneTex = canvasTex(512, 512, (g, w, h) => {
      const R = rng(11);
      g.fillStyle = "#8f8577"; g.fillRect(0, 0, w, h);
      for (let y = 0; y < 8; y++) for (let x = 0; x < 5; x++) {
        const v = 150 + R() * 40, x0 = x * 128 + (y % 2) * 64 - 64 + 3;
        g.fillStyle = `rgb(${v},${v - 8},${v - 20})`;
        g.fillRect(x0, y * 64 + 3, 122, 58);
        for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(60,50,40,${R() * 0.2})`; g.fillRect(x0 + R() * 122, y * 64 + R() * 58, 3, 3); }
      }
    }, 2, 2);
    grassTex = canvasTex(256, 256, (g, w, h) => {
      const R = rng(5);
      g.fillStyle = "#5f8f3a"; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 1400; i++) { g.strokeStyle = `rgba(${40 + R() * 60},${100 + R() * 70},${20 + R() * 30},0.8)`; g.beginPath(); const x = R() * w, y = R() * h; g.moveTo(x, y); g.lineTo(x + R() * 4 - 2, y - 6 - R() * 6); g.stroke(); }
    }, 30, 30);
    soilTex = canvasTex(256, 256, (g, w, h) => {
      const R = rng(9);
      g.fillStyle = "#4a3222"; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${90 + R() * 40},${60 + R() * 30},40,0.4)`; g.fillRect(R() * w, R() * h, 3, 2); }
    }, 4, 2);
    pineTex = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = "#b8791f"; g.fillRect(0, 0, w, h);
      const n = 6;
      for (let y = 0; y <= n * 2; y++) for (let x = -1; x <= n; x++) {
        const cx = x * (w / n) + (y % 2) * (w / n / 2), cy = y * (h / n / 2);
        const grd = g.createRadialGradient(cx, cy, 2, cx, cy, 24);
        grd.addColorStop(0, "#7a4b10"); grd.addColorStop(0.35, "#e2a63a"); grd.addColorStop(1, "#9c6418");
        g.fillStyle = grd;
        g.beginPath(); g.moveTo(cx, cy - 22); g.lineTo(cx + 22, cy); g.lineTo(cx, cy + 22); g.lineTo(cx - 22, cy); g.closePath(); g.fill();
        g.strokeStyle = "#5a3408"; g.lineWidth = 2; g.stroke();
        g.fillStyle = "#3d2405"; g.beginPath(); g.arc(cx, cy, 3, 0, TAU); g.fill();
      }
    }, 3, 2);
  }
  const brickTex = (base, rx, ry, seed = 3) => canvasTex(512, 512, (g, w, h) => {
    const R = rng(seed);
    g.fillStyle = "#b9ab95"; g.fillRect(0, 0, w, h);
    const c = new THREE.Color(base);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 10; x++) {
      const v = R() * 30 - 15;
      g.fillStyle = `rgb(${clamp(c.r * 255 + v, 0, 255) | 0},${clamp(c.g * 255 + v, 0, 255) | 0},${clamp(c.b * 255 + v, 0, 255) | 0})`;
      g.fillRect(x * 60 + (y % 2) * 30 - 30 + 2, y * 32 + 2, 56, 28);
    }
  }, rx, ry);
  function textTex(lines, opt = {}) {
    const w = opt.w || 512, h = opt.h || 256;
    return canvasTex(w, h, (g) => {
      g.fillStyle = opt.bg || "#2b1a0e"; g.fillRect(0, 0, w, h);
      g.strokeStyle = opt.border || "#d4a94a"; g.lineWidth = 12; g.strokeRect(8, 8, w - 16, h - 16);
      g.fillStyle = opt.fg || "#f3d98b"; g.textAlign = "center"; g.textBaseline = "middle";
      lines.forEach((ln, i) => { g.font = `${ln[1] || 700} ${ln[2] || 64}px Georgia, serif`; g.fillText(ln[0], w / 2, h / 2 + (i - (lines.length - 1) / 2) * (opt.lh || 76)); });
    });
  }

  // ---------- materials ----------
  const M = {};
  function mats() {
    baseTextures();
    const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.85, metalness: 0 }, o));
    M.floor = std({ map: woodTex("#8a5a32", "#3a2210", 3, 3, 2) });
    M.table = std({ map: woodTex("#6b3f1f", "#2a160a", 1, 1, 4) });
    M.door = std({ map: woodTex("#5a3a22", "#24140a", 1, 2, 6) });
    M.cloth = std({ map: clothTex, roughness: 0.95 });
    M.wain = std({ map: woodTex("#4d2f1a", "#20120a", 4, 1, 8) });
    M.walls = {
      rose: std({ map: wallpaperTex("#a8484f", "#c96a6f", 6, 3) }),
      green: std({ map: wallpaperTex("#2f5b45", "#3f7a5d", 6, 3) }),
      blue: std({ map: wallpaperTex("#2c4a7a", "#3e64a0", 6, 3) }),
      ochre: std({ map: wallpaperTex("#a07a2c", "#c49a44", 6, 3) }),
    };
    M.gold = std({ color: 0xd8a640, metalness: 0.9, roughness: 0.3 });
    M.silver = std({ color: 0xd9dde2, metalness: 0.95, roughness: 0.25 });
    M.iron = std({ color: 0x262422, metalness: 0.6, roughness: 0.6 });
    M.brick = std({ map: brickTex("#8a3b25", 3, 2) });
    M.brickDark = std({ map: brickTex("#5d3a2c", 6, 3, 13) });
    M.cobble = std({ map: cobbleTex, roughness: 1 });
    M.stone = std({ map: stoneTex, roughness: 1 });
    M.grass = std({ map: grassTex, roughness: 1 });
    M.soil = std({ map: soilTex, roughness: 1 });
    M.pine = std({ map: pineTex, roughness: 0.7 });
    M.leaf = std({ color: 0x3f8a3a, roughness: 0.6, flatShading: true });
    M.glass = new THREE.MeshStandardMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0.18, roughness: 0.05, metalness: 0.1, depthWrite: false });
    M.frameWhite = std({ color: 0xeeeae0 });
    M.plate = std({ color: 0xfaf7f0, roughness: 0.3 });
    M.wax = std({ color: 0xfff6dc, roughness: 0.5, emissive: 0x332a10 });
    M.flame = new THREE.MeshBasicMaterial({ color: 0xffd27a });
    M.win = new THREE.MeshBasicMaterial({ color: 0xffc865 });
    M.darkWin = std({ color: 0x1b2a44, emissive: 0x0b1426 });
    M.velvet = std({ color: 0x7a1530, roughness: 1 });
    M.curtain = std({ color: 0x6d1424, roughness: 1 });
    M.copper = std({ color: 0xb86b3a, metalness: 0.8, roughness: 0.35 });
    M.smoke = new THREE.MeshBasicMaterial({ color: 0xcfc8be, transparent: true, opacity: 0.35, depthWrite: false });
  }
  const box = (w, h, d, m, x, y, z, parent) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent && parent.add(o); return o; };
  const cyl = (rt, rb, h, m, x, y, z, parent, seg = 20) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent && parent.add(o); return o; };
  const planeTex = (tex, w, h, x, y, z, parent, ry = 0, basic = false) => {
    const m = basic ? new THREE.MeshBasicMaterial({ map: tex, transparent: true }) : new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 });
    const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.position.set(x, y, z); o.rotation.y = ry; o.receiveShadow = !basic; parent && parent.add(o); return o;
  };

  // ---------- the pineapple ----------
  function makePineapple(scale = 1) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 32, 24), M.pine.clone());
    body.scale.set(0.72, 1, 0.72); body.position.y = 0.5; body.castShadow = true; g.add(body);
    const crown = new THREE.Group(); crown.position.y = 0.95; g.add(crown);
    const leaves = [];
    for (let i = 0; i < 16; i++) {
      const L = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.75 - (i % 3) * 0.12, 4), M.leaf.clone());
      const piv = new THREE.Group(); piv.rotation.y = (i / 16) * TAU + (i % 2) * 0.2; crown.add(piv);
      L.geometry.translate(0, 0.35, 0); L.castShadow = true; piv.add(L);
      leaves.push(L);
    }
    g.scale.setScalar(scale);
    const flies = [];
    const fm = new THREE.MeshBasicMaterial({ color: 0x111111 });
    for (let i = 0; i < 5; i++) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 6), fm); g.add(f); flies.push(f); }
    // rot: 0 fresh .. 1 rotten. t: time for flies.
    g.userData.set = (rot, t) => {
      leaves.forEach((L, i) => { L.rotation.z = 0.25 + (i % 3) * 0.18 + rot * 0.9; L.material.color.setRGB(lerp(0.25, 0.42, rot), lerp(0.55, 0.36, rot), lerp(0.22, 0.12, rot)); });
      body.material.color.setRGB(lerp(1, 0.55, rot), lerp(1, 0.42, rot), lerp(1, 0.3, rot));
      body.scale.set(0.72 + rot * 0.06, 1 - rot * 0.12, 0.72 + rot * 0.06); body.position.y = 0.5 - rot * 0.06;
      flies.forEach((f, i) => { f.visible = rot > 0.55; const a = t * (3 + i) + i * 2; f.position.set(Math.cos(a) * (0.5 + i * 0.07), 0.9 + Math.sin(t * 5 + i) * 0.25, Math.sin(a) * (0.5 + i * 0.07)); });
    };
    g.userData.set(0, 0);
    return g;
  }

  // ---------- characters: flat cartoon cards, redrawn every frame ----------
  const CW = 360, CH = 720, CARD_H = 2.2; // world height of a card
  function makeChar(spec) {
    const c = document.createElement("canvas"); c.width = CW; c.height = CH;
    const tex = new THREE.CanvasTexture(c); tex.encoding = THREE.sRGBEncoding;
    const geo = new THREE.PlaneGeometry(CARD_H * CW / CH, CARD_H); geo.translate(0, CARD_H / 2, 0);
    const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.28 });
    const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = true;
    mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.5 });
    const ch = { mesh, spec, g: c.getContext("2d"), tex, handL: { x: 0, y: 0 }, handR: { x: 0, y: 0 } };
    ch.draw = (p) => { drawChar(ch.g, spec, p, ch); tex.needsUpdate = true; };
    // world position of a canvas pixel on this card (the card faces the camera in yaw)
    ch.px2world = (px, py) => {
      const s = CARD_H / CH; const v = new THREE.Vector3((px - CW / 2) * s * mesh.scale.x, (CH - py) * s * mesh.scale.y, 0.06);
      v.applyEuler(mesh.rotation); return v.add(mesh.position);
    };
    return ch;
  }
  const outline = "#151515";
  function limb(g, x1, y1, x2, y2, x3, y3, col, w) {
    g.lineCap = "round"; g.lineJoin = "round";
    g.strokeStyle = outline; g.lineWidth = w + 9; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.lineTo(x3, y3); g.stroke();
    g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.lineTo(x3, y3); g.stroke();
  }
  // a1: shoulder angle from straight down (0) outward/up; a2: elbow bend. Returns the hand position in canvas px.
  function arm(g, sx, sy, a1, a2, len, col, side) {
    const ex = sx + Math.sin(a1) * len * side, ey = sy + Math.cos(a1) * len;
    const hx = ex + Math.sin(a1 + a2) * len * 0.95 * side, hy = ey + Math.cos(a1 + a2) * len * 0.95;
    limb(g, sx, sy, ex, ey, hx, hy, col, 20);
    g.fillStyle = "#fbf7ef"; g.strokeStyle = outline; g.lineWidth = 6;
    g.beginPath(); g.arc(hx, hy, 15, 0, TAU); g.fill(); g.stroke();
    return { x: hx, y: hy };
  }
  // the canvas transform used for the body, so hand positions can be mapped back to the card
  function bodyXf(p) {
    const sq = p.squash || 1, bob = p.walk != null ? Math.abs(Math.sin(p.walk * TAU)) * 10 : 0;
    const m = new DOMMatrix(); m.translateSelf(CW / 2, CH); m.scaleSelf(1 / Math.sqrt(sq), sq); m.rotateSelf((p.lean || 0) * 57.2958); m.translateSelf(-CW / 2, -CH - bob);
    return m;
  }
  // p: { mouth 0..1, mood, look -1..1, blink 0..1, armL [a1,a2], armR [a1,a2], walk phase|null, squash, nose, lean }
  function drawChar(g, s, p, ch) {
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, CW, CH);
    const X = bodyXf(p); g.setTransform(X);
    const cx = CW / 2;
    // legs
    const lw = p.walk != null ? Math.sin(p.walk * TAU) * 0.45 : 0;
    const hipY = 520;
    if (!s.dress) {
      [[-1, lw], [1, -lw]].forEach(([sd, a]) => {
        const kx = cx + sd * 22 + Math.sin(a) * 45, ky = hipY + 80;
        limb(g, cx + sd * 22, hipY, kx, ky, kx + Math.sin(a) * 30, CH - 28, s.legs || "#2b2b33", 18);
        g.fillStyle = outline; g.beginPath(); g.ellipse(kx + Math.sin(a) * 30 + sd * 10, CH - 22, 24, 12, 0, 0, TAU); g.fill();
      });
    }
    // body
    g.strokeStyle = outline; g.lineWidth = 8; g.lineJoin = "round";
    if (s.dress) {
      g.fillStyle = s.coat; g.beginPath();
      g.moveTo(cx - 52, 360); g.lineTo(cx + 52, 360); g.quadraticCurveTo(cx + 150, 600, cx + 140, CH - 20); g.lineTo(cx - 140, CH - 20); g.quadraticCurveTo(cx - 150, 600, cx - 52, 360);
      g.closePath(); g.fill(); g.stroke();
      g.fillStyle = "rgba(255,255,255,0.25)"; for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(cx, 470 + i * 60, 60 + i * 18, 8, 0, 0, TAU); g.fill(); }
      if (p.walk != null) { g.fillStyle = outline; [-1, 1].forEach((sd, i) => { g.beginPath(); g.ellipse(cx + sd * 40 + Math.sin(p.walk * TAU + i * Math.PI) * 14, CH - 14, 26, 10, 0, 0, TAU); g.fill(); }); }
    } else {
      g.fillStyle = s.coat; g.beginPath();
      g.moveTo(cx - 56, 350); g.lineTo(cx + 56, 350); g.lineTo(cx + 70, 560); g.lineTo(cx + 20, 548); g.lineTo(cx, 530); g.lineTo(cx - 20, 548); g.lineTo(cx - 70, 560); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = s.vest || "#efe6cf"; g.beginPath(); g.moveTo(cx - 22, 352); g.lineTo(cx + 22, 352); g.lineTo(cx + 16, 520); g.lineTo(cx - 16, 520); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = "#d8b24a"; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(cx, 380 + i * 36, 5, 0, TAU); g.fill(); }
    }
    // arms
    const aL = p.armL || [0.25, 0.25], aR = p.armR || [0.25, 0.25];
    const hl = arm(g, cx - 50, 372, aL[0], aL[1], 78, s.coat, -1);
    const hr = arm(g, cx + 50, 372, aR[0], aR[1], 78, s.coat, 1);
    const map = (h) => { const q = X.transformPoint(new DOMPoint(h.x, h.y)); return { x: q.x, y: q.y }; };
    ch.handL = map(hl); ch.handR = map(hr);
    // head
    const hx = cx, hy = 230, hr0 = 104;
    g.lineWidth = 9; g.strokeStyle = outline;
    if (s.wig === "lady") { // tall powdered wig
      g.fillStyle = "#f1efe9";
      for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(hx + (i % 2 ? 18 : -18), hy - 80 - i * 30, 62 - i * 6, 0, TAU); g.fill(); g.stroke(); }
      g.fillStyle = "#d94a6a"; g.beginPath(); g.arc(hx + 40, hy - 196, 16, 0, TAU); g.fill(); g.stroke();
    }
    if (s.wig === "curls") {
      g.fillStyle = "#efede6";
      [-1, 1].forEach((sd) => { for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(hx + sd * 96, hy - 30 + i * 36, 26, 0, TAU); g.fill(); g.stroke(); } });
    }
    g.fillStyle = "#fbf7ef"; g.beginPath(); g.arc(hx, hy, hr0, 0, TAU); g.fill(); g.stroke();
    if (s.wig === "curls") { g.fillStyle = "#efede6"; g.beginPath(); g.arc(hx, hy - 42, 86, Math.PI * 1.08, Math.PI * 1.92); g.closePath(); g.fill(); g.stroke(); }
    // face
    const lx = (p.look || 0) * 26;
    const bl = clamp(p.blink || 0);
    g.fillStyle = "#f4b3b3"; g.globalAlpha = 0.6;
    g.beginPath(); g.ellipse(hx - 58 + lx * 0.6, hy + 30, 20, 11, 0, 0, TAU); g.fill();
    g.beginPath(); g.ellipse(hx + 58 + lx * 0.6, hy + 30, 20, 11, 0, 0, TAU); g.fill();
    g.globalAlpha = 1;
    const mood = p.mood || "neutral";
    const eyeR = mood === "gasp" ? 26 : 21;
    [-1, 1].forEach((sd) => {
      const ex = hx + sd * 36 + lx, ey = hy - 8;
      g.fillStyle = "#fff"; g.strokeStyle = outline; g.lineWidth = 5;
      g.beginPath(); g.ellipse(ex, ey, eyeR, Math.max(1, eyeR * (1 - bl * 0.92)), 0, 0, TAU); g.fill(); g.stroke();
      if (bl < 0.6) { g.fillStyle = outline; g.beginPath(); g.arc(ex + lx * 0.25, ey + 2, mood === "gasp" ? 8 : 10, 0, TAU); g.fill(); }
      g.lineWidth = 7; g.beginPath();
      const by = ey - eyeR - 12 - (mood === "gasp" ? 12 : 0);
      const tilt = mood === "disgust" ? 8 * sd : mood === "sly" ? -6 * sd : 0;
      g.moveTo(ex - 18, by + tilt); g.lineTo(ex + 18, by - tilt); g.stroke();
    });
    // mouth
    const mx = hx + lx * 0.7, my = hy + 52, op = clamp(p.mouth || 0);
    g.strokeStyle = outline; g.lineWidth = 7; g.fillStyle = "#5a1d1d";
    if (mood === "gasp") { g.beginPath(); g.ellipse(mx, my + 6, 18, 24 + op * 6, 0, 0, TAU); g.fill(); g.stroke(); }
    else if (mood === "disgust") { g.beginPath(); g.moveTo(mx - 30, my + 8); for (let i = 1; i <= 6; i++) g.lineTo(mx - 30 + i * 10, my + 8 + (i % 2 ? -8 : 0)); g.stroke(); }
    else if (op > 0.08) {
      g.beginPath(); g.moveTo(mx - 34, my - 2); g.quadraticCurveTo(mx, my + 4 + op * 50, mx + 34, my - 2); g.quadraticCurveTo(mx, my + 4, mx - 34, my - 2); g.fill(); g.stroke();
      g.fillStyle = "#fff"; g.fillRect(mx - 18, my, 36, 7);
    } else {
      const smile = mood === "smile" || mood === "sly" ? 22 : 8;
      g.beginPath(); g.moveTo(mx - 32, my); g.quadraticCurveTo(mx, my + smile, mx + 32, my); g.stroke();
    }
    if (p.nose) { g.fillStyle = "#fbf7ef"; g.beginPath(); g.arc(mx, my - 22, 14, 0, TAU); g.fill(); g.stroke(); }
    if (s.mustache) { g.fillStyle = outline; g.beginPath(); g.ellipse(mx - 22, my - 16, 24, 8, 0.3, 0, TAU); g.ellipse(mx + 22, my - 16, 24, 8, -0.3, 0, TAU); g.fill(); }
    // hats
    g.fillStyle = s.hatCol || "#1d1d22"; g.lineWidth = 8; g.strokeStyle = outline;
    if (s.hat === "tricorn") { g.beginPath(); g.moveTo(hx - 130, hy - 70); g.quadraticCurveTo(hx, hy - 210, hx + 130, hy - 70); g.quadraticCurveTo(hx, hy - 110, hx - 130, hy - 70); g.fill(); g.stroke(); g.fillStyle = "#d8b24a"; g.beginPath(); g.arc(hx + 70, hy - 110, 9, 0, TAU); g.fill(); }
    if (s.hat === "top") { g.fillRect(hx - 70, hy - 250, 140, 160); g.strokeRect(hx - 70, hy - 250, 140, 160); g.fillRect(hx - 110, hy - 100, 220, 22); g.strokeRect(hx - 110, hy - 100, 220, 22); g.fillStyle = "#a01c2c"; g.fillRect(hx - 70, hy - 130, 140, 18); }
    if (s.hat === "cap") { g.beginPath(); g.arc(hx, hy - 40, 100, Math.PI * 1.05, Math.PI * 1.95); g.closePath(); g.fill(); g.stroke(); }
    if (s.hat === "bonnet") { g.fillStyle = "#f6f1e6"; g.beginPath(); g.arc(hx, hy - 10, 120, Math.PI * 1.02, Math.PI * 1.98); g.closePath(); g.fill(); g.stroke(); }
    g.setTransform(1, 0, 0, 1, 0, 0);
  }

  // ---------- sets ----------
  function room(parent, wallMat, W = 14, D = 12, H = 6.5) {
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), M.floor); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; parent.add(floor);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(W, H), wallMat); back.position.set(0, H / 2, -D / 2); back.receiveShadow = true; parent.add(back);
    [-1, 1].forEach((sd) => { const s = new THREE.Mesh(new THREE.PlaneGeometry(D, H), wallMat); s.position.set(sd * W / 2, H / 2, 0); s.rotation.y = -sd * Math.PI / 2; s.receiveShadow = true; parent.add(s); });
    box(W, 1.2, 0.08, M.wain, 0, 0.6, -D / 2 + 0.05, parent);
    [-1, 1].forEach((sd) => box(0.08, 1.2, D, M.wain, sd * (W / 2 - 0.05), 0.6, 0, parent));
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ color: 0x3a2a20 })); ceil.rotation.x = Math.PI / 2; ceil.position.y = H; parent.add(ceil);
    return { back };
  }
  function candle(parent, x, y, z) {
    const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g);
    cyl(0.04, 0.04, 0.32, M.wax, 0, 0.16, 0, g, 10);
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), M.flame); f.scale.set(1, 2, 1); f.position.y = 0.38; g.add(f);
    return f;
  }
  function candelabra(parent, x, y, z) {
    const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g);
    cyl(0.04, 0.16, 0.08, M.gold, 0, 0.04, 0, g); cyl(0.03, 0.03, 0.7, M.gold, 0, 0.4, 0, g);
    box(0.8, 0.04, 0.04, M.gold, 0, 0.7, 0, g);
    const flames = [-0.38, 0, 0.38].map((dx) => candle(g, dx, 0.72 + (dx === 0 ? 0.1 : 0), 0));
    const light = new THREE.PointLight(0xffb15c, 1.6, 9, 1.6); light.position.set(0, 1.25, 0); light.castShadow = true; light.shadow.mapSize.set(512, 512); light.shadow.bias = -0.004; g.add(light);
    return { flames, light };
  }
  function painting(parent, x, y, z, seed, w = 1.4, h = 1.1) {
    const R = rng(seed);
    const tex = canvasTex(256, 200, (g, W, H) => {
      const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, `hsl(${190 + R() * 30},40%,${55 + R() * 10}%)`); sky.addColorStop(1, "#e9d9a8"); g.fillStyle = sky; g.fillRect(0, 0, W, H);
      g.fillStyle = `hsl(${90 + R() * 40},35%,35%)`; g.beginPath(); g.moveTo(0, H * 0.7); for (let x = 0; x <= W; x += 32) g.lineTo(x, H * (0.55 + R() * 0.15)); g.lineTo(W, H); g.lineTo(0, H); g.fill();
      g.fillStyle = "#3d2a1a"; g.fillRect(W * 0.6, H * 0.45, 8, 40); g.fillStyle = "#2f5a2a"; g.beginPath(); g.arc(W * 0.6 + 4, H * 0.42, 22, 0, TAU); g.fill();
    });
    box(w + 0.16, h + 0.16, 0.06, M.gold, x, y, z, parent);
    planeTex(tex, w, h, x, y, z + 0.035, parent);
  }
  function chair(parent, x, z, ry) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; parent.add(g);
    box(0.6, 0.08, 0.6, M.table, 0, 0.55, 0, g); box(0.6, 0.9, 0.08, M.table, 0, 1.0, -0.28, g);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => box(0.06, 0.55, 0.06, M.table, a * 0.26, 0.27, b * 0.26, g));
    box(0.5, 0.06, 0.5, M.velvet, 0, 0.61, 0, g);
  }

  function buildDining(S) {
    const g = new THREE.Group(); S.scene.add(g);
    const r = room(g, M.walls.rose);
    const night = canvasTex(256, 256, (c, W, H) => { const gr = c.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, "#0c1430"); gr.addColorStop(1, "#24345e"); c.fillStyle = gr; c.fillRect(0, 0, W, H); c.fillStyle = "#fff"; const R = rng(21); for (let i = 0; i < 60; i++) c.fillRect(R() * W, R() * H * 0.7, 2, 2); c.fillStyle = "#f6f0d0"; c.beginPath(); c.arc(190, 60, 22, 0, TAU); c.fill(); });
    planeTex(night, 1.8, 2.4, 4.2, 3.2, -5.95, g, 0, true);
    box(2.0, 0.1, 0.12, M.frameWhite, 4.2, 4.45, -5.9, g); box(2.0, 0.1, 0.12, M.frameWhite, 4.2, 1.95, -5.9, g); box(0.08, 2.5, 0.1, M.frameWhite, 4.2, 3.2, -5.9, g);
    [-1, 1].forEach((sd) => box(0.5, 3.4, 0.1, M.curtain, 4.2 + sd * 1.2, 3.1, -5.85, g));
    painting(g, -2.6, 3.4, -5.94, 3); painting(g, 0.4, 3.6, -5.94, 8, 1.0, 1.3);
    const door = box(0.12, 3.0, 1.6, M.door, -6.94, 1.5, -2.5, g);
    box(0.14, 0.12, 1.8, M.frameWhite, -6.92, 3.06, -2.5, g);
    box(6.4, 0.12, 2.2, M.table, 0, 0.9, -1.5, g);
    box(6.6, 0.02, 2.4, M.cloth, 0, 0.97, -1.5, g);
    [-1, 1].forEach((sd) => box(6.6, 0.5, 0.02, M.cloth, 0, 0.73, -1.5 + sd * 1.2, g));
    [[-3, -2.4], [3, -2.4], [-3, -0.6], [3, -0.6]].forEach(([x, z]) => box(0.14, 0.9, 0.14, M.table, x, 0.45, z, g));
    for (let i = -2; i <= 2; i++) {
      if (!i) continue;
      cyl(0.28, 0.24, 0.03, M.plate, i * 1.2, 1.0, -0.75, g); cyl(0.28, 0.24, 0.03, M.plate, i * 1.2, 1.0, -2.25, g);
      const gl = new THREE.Group(); gl.position.set(i * 1.2 + 0.35, 0.98, -0.6); g.add(gl); cyl(0.02, 0.1, 0.02, M.silver, 0, 0.01, 0, gl); cyl(0.015, 0.015, 0.18, M.silver, 0, 0.1, 0, gl); cyl(0.09, 0.05, 0.16, M.glass, 0, 0.27, 0, gl);
    }
    const cA = candelabra(g, -2.1, 0.98, -1.5), cB = candelabra(g, 2.1, 0.98, -1.5);
    cyl(0.1, 0.35, 0.08, M.silver, 0, 1.02, -1.5, g); cyl(0.05, 0.05, 0.28, M.silver, 0, 1.2, -1.5, g); cyl(0.42, 0.2, 0.08, M.silver, 0, 1.36, -1.5, g);
    for (let i = 0; i < 6; i++) chair(g, -2.5 + i * 1.0, -3.4, 0);
    const ch = new THREE.Group(); ch.position.set(0, 5.2, -1.5); g.add(ch);
    cyl(0.02, 0.02, 1.2, M.gold, 0, 0.6, 0, ch); const ring = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.04, 8, 32), M.gold); ring.rotation.x = Math.PI / 2; ch.add(ring);
    const chFlames = []; for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; chFlames.push(candle(ch, Math.cos(a) * 0.8, 0.02, Math.sin(a) * 0.8)); }
    const chl = new THREE.PointLight(0xffc47a, 1.1, 14, 1.4); chl.position.set(0, 4.8, -1.5); g.add(chl);
    g.add(new THREE.HemisphereLight(0x5a6a9a, 0x3a2416, 0.45));
    S.dining = { g, back: r.back, walls: M.walls, door, flames: [...cA.flames, ...cB.flames, ...chFlames], lights: [cA.light, cB.light, chl], ch };
  }
  let wallNow = "rose";
  function setWall(S, key) {
    if (key === wallNow) return;
    const D = S.dining, from = D.walls[wallNow], to = D.walls[key];
    D.g.traverse((o) => { if (o.isMesh && o.material === from) o.material = to; });
    wallNow = key;
  }

  function buildGlass(S) {
    const g = new THREE.Group(); S.scene.add(g);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), M.brickDark); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; g.add(ground);
    box(6, 0.6, 2.2, M.brick, 0, 0.3, -2, g);
    box(5.8, 0.05, 2.0, M.soil, 0, 0.62, -2, g);
    const plants = [];
    for (let i = 0; i < 5; i++) {
      const p = new THREE.Group(); p.position.set(-2.3 + i * 1.15, 0.62, -2 + (i % 2) * 0.4); g.add(p);
      for (let k = 0; k < 12; k++) { const L = new THREE.Mesh(new THREE.ConeGeometry(0.06, 1.0, 4), M.leaf); L.geometry.translate(0, 0.5, 0); const piv = new THREE.Group(); piv.rotation.y = (k / 12) * TAU; piv.add(L); L.rotation.z = 0.5 + (k % 3) * 0.2; L.castShadow = true; p.add(piv); }
      plants.push(p);
    }
    box(0.9, 1.1, 0.9, M.stone, 2.2, 0.55, 0.8, g);
    const cush = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 12), M.velvet); cush.scale.set(1, 0.3, 1); cush.position.set(2.2, 1.15, 0.8); cush.castShadow = true; g.add(cush);
    const fr = M.frameWhite;
    for (let i = -4; i <= 4; i++) box(0.1, 4, 0.1, fr, i * 1.5, 2, -4, g);
    box(12, 0.1, 0.1, fr, 0, 4, -4, g); box(12, 0.1, 0.1, fr, 0, 2, -4, g);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(12, 4), M.glass); pane.position.set(0, 2, -4.02); g.add(pane);
    for (let i = -4; i <= 4; i++) { const b = box(0.08, 0.08, 6, fr, i * 1.5, 5.3, -1, g); b.rotation.x = -0.45; }
    const roof = new THREE.Mesh(new THREE.PlaneGeometry(12, 6), M.glass); roof.position.set(0, 5.3, -1); roof.rotation.x = -Math.PI / 2 - 0.45; g.add(roof);
    const stove = box(1.2, 1.4, 1.0, M.iron, -4.3, 0.7, 0.2, g);
    const fireDoor = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.45), new THREE.MeshBasicMaterial({ color: 0xff7a22 })); fireDoor.position.set(-4.3, 0.6, 0.71); g.add(fireDoor);
    cyl(0.14, 0.14, 4.2, M.iron, -4.3, 3.5, 0.2, g);
    const fire = new THREE.PointLight(0xff7a2a, 2.2, 7, 1.5); fire.position.set(-4.3, 0.8, 1.2); fire.castShadow = true; fire.shadow.mapSize.set(512, 512); g.add(fire);
    const smoke = []; for (let i = 0; i < 6; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 10), M.smoke.clone()); g.add(s); smoke.push(s); }
    const sky = canvasTex(64, 256, (c, W, H) => { const gr = c.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, "#5f9ad8"); gr.addColorStop(0.7, "#cfe3f2"); gr.addColorStop(1, "#f2dcae"); c.fillStyle = gr; c.fillRect(0, 0, W, H); });
    planeTex(sky, 60, 24, 0, 8, -14, g, 0, true);
    for (let i = 0; i < 6; i++) { const tr = new THREE.Group(); tr.position.set(-12 + i * 5, 0, -9 - (i % 2) * 2); g.add(tr); cyl(0.2, 0.25, 2.4, M.table, 0, 1.2, 0, tr, 8); const top = new THREE.Mesh(new THREE.IcosahedronGeometry(1.4, 1), M.leaf); top.position.y = 3; top.castShadow = true; tr.add(top); }
    const sun = new THREE.DirectionalLight(0xfff0d0, 1.6); sun.position.set(6, 12, 6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, far: 40 }); sun.shadow.bias = -0.0005; g.add(sun);
    g.add(new THREE.HemisphereLight(0xcfe6ff, 0x6a4a30, 0.6));
    const price = planeTex(textTex([["£80", 800, 120]], { w: 512, h: 256 }), 1.6, 0.8, 2.2, 3.1, 0.8, g, 0, true);
    const coach = planeTex(canvasTex(512, 320, (c) => {
      c.fillStyle = "#2b1a0e"; c.fillRect(0, 0, 512, 320); c.strokeStyle = "#d4a94a"; c.lineWidth = 12; c.strokeRect(6, 6, 500, 308);
      c.fillStyle = "#f3d98b"; c.font = "700 46px Georgia"; c.textAlign = "center"; c.fillText("= a new coach", 256, 290);
      c.fillStyle = "#7a1530"; c.strokeStyle = "#111"; c.lineWidth = 6; c.beginPath(); c.rect(150, 70, 220, 130); c.fill(); c.stroke();
      c.fillStyle = "#cfe3f2"; c.fillRect(200, 95, 50, 45); c.fillRect(270, 95, 50, 45);
      c.fillStyle = "#d4a94a"; [190, 330].forEach((x) => { c.beginPath(); c.arc(x, 215, 34, 0, TAU); c.fill(); c.stroke(); });
    }), 1.6, 1.0, 2.2, 2.0, 0.8, g, 0, true);
    const years = planeTex(textTex([["2 YEARS", 800, 96]], { w: 512, h: 200 }), 1.8, 0.7, -1.0, 3.2, -1.4, g, 0, true);
    const yearsAlt = planeTex(textTex([["YEAR 1", 800, 96]], { w: 512, h: 200 }), 1.8, 0.7, -1.0, 3.2, -1.4, g, 0, true);
    [price, coach, years, yearsAlt].forEach((o) => (o.renderOrder = 5));
    S.glass = { g, plants, stove, fireDoor, fire, smoke, price, coach, years, yearsAlt, sun };
  }

  function buildStreet(S) {
    const g = new THREE.Group(); S.scene.add(g);
    const road = new THREE.Mesh(new THREE.PlaneGeometry(14, 60), M.cobble); road.rotation.x = -Math.PI / 2; road.position.z = -20; road.receiveShadow = true; g.add(road);
    const R = rng(31);
    [-1, 1].forEach((sd) => {
      for (let i = 0; i < 7; i++) {
        const h = 7 + R() * 3, z = 2 - i * 6.2;
        box(4, h, 6, i % 2 ? M.brick : M.stone, sd * 7, h / 2, z, g);
        for (let fl = 0; fl < 3; fl++) for (let k = -1; k <= 1; k += 2) {
          const lit = R() > 0.35;
          const wv = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.3), lit ? M.win : M.darkWin);
          wv.position.set(sd * 4.98, 1.8 + fl * 2.3, z + k * 1.4); wv.rotation.y = -sd * Math.PI / 2; g.add(wv);
          box(0.12, 0.12, 1.1, M.frameWhite, sd * 4.96, 1.1 + fl * 2.3, z + k * 1.4, g);
        }
      }
    });
    box(0.12, 2.6, 1.4, M.door, -4.92, 1.3, -1, g);
    const sign = planeTex(textTex([["PINEAPPLES", 800, 70], ["FOR HIRE", 700, 60]], { w: 512, h: 256 }), 2.4, 1.2, 4.9, 3.6, -3.5, g, -Math.PI / 2, true);
    const shopWin = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.6), M.win); shopWin.position.set(4.95, 1.4, -3.5); shopWin.rotation.y = -Math.PI / 2; g.add(shopWin);
    const lamps = [];
    for (let i = 0; i < 4; i++) {
      const lp = new THREE.Group(); lp.position.set(i % 2 ? 3.6 : -3.6, 0, -1 - i * 8); g.add(lp);
      cyl(0.06, 0.09, 3.6, M.iron, 0, 1.8, 0, lp, 8); box(0.4, 0.5, 0.4, M.iron, 0, 3.8, 0, lp);
      const gl = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), M.flame); gl.position.y = 3.8; lp.add(gl);
      const L = new THREE.PointLight(0xffb05a, 1.8, 11, 1.5); L.position.y = 3.6; if (i < 2) { L.castShadow = true; L.shadow.mapSize.set(512, 512); } lp.add(L); lamps.push(L);
    }
    const moonL = new THREE.DirectionalLight(0x8fa8ff, 0.5); moonL.position.set(-6, 14, 4); moonL.castShadow = true; moonL.shadow.mapSize.set(1024, 1024); Object.assign(moonL.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12 }); g.add(moonL);
    g.add(new THREE.HemisphereLight(0x3a4a7a, 0x1a1410, 0.5));
    const sky = canvasTex(256, 512, (c, W, H) => { const gr = c.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, "#050a1c"); gr.addColorStop(1, "#22305a"); c.fillStyle = gr; c.fillRect(0, 0, W, H); const R2 = rng(4); c.fillStyle = "#fff"; for (let i = 0; i < 160; i++) c.fillRect(R2() * W, R2() * H * 0.8, 1.5, 1.5); c.fillStyle = "#f7f1d2"; c.beginPath(); c.arc(170, 90, 26, 0, TAU); c.fill(); });
    planeTex(sky, 50, 40, 0, 14, -40, g, 0, true);
    S.street = { g, lamps, sign };
  }

  function buildKitchen(S) {
    const g = new THREE.Group(); S.scene.add(g);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 10), M.cobble); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; g.add(floor);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(12, 6), M.brickDark); back.position.set(0, 3, -4); back.receiveShadow = true; g.add(back);
    [-1, 1].forEach((sd) => { const s = new THREE.Mesh(new THREE.PlaneGeometry(10, 6), M.brickDark); s.position.set(sd * 6, 3, 1); s.rotation.y = -sd * Math.PI / 2; s.receiveShadow = true; g.add(s); });
    box(3, 2.4, 0.8, M.stone, 2.6, 1.2, -3.6, g);
    const hearth = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.2), new THREE.MeshBasicMaterial({ color: 0xff8a2a })); hearth.position.set(2.6, 0.8, -3.19); g.add(hearth);
    const fire = new THREE.PointLight(0xff8a3a, 2.6, 10, 1.4); fire.position.set(2.6, 1.0, -2.6); fire.castShadow = true; fire.shadow.mapSize.set(1024, 1024); g.add(fire);
    box(3.2, 0.12, 1.4, M.table, -1, 1.2, -1.6, g); [[-2.4, -2.1], [0.4, -2.1], [-2.4, -1.1], [0.4, -1.1]].forEach(([x, z]) => box(0.12, 1.2, 0.12, M.table, x, 0.6, z, g));
    for (let i = 0; i < 5; i++) { const p = cyl(0.25, 0.2, 0.3, M.copper, -3 + i * 0.7, 3.4, -3.75, g); p.rotation.x = Math.PI / 2; }
    box(4, 0.08, 0.4, M.table, -1.6, 2.9, -3.8, g);
    cyl(0.4, 0.34, 0.04, M.plate, -1, 1.28, -1.6, g);
    const slices = []; for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 16, 1, false, 0, Math.PI), new THREE.MeshStandardMaterial({ color: 0xf2d24a, roughness: 0.5 })); s.position.set(-1.25 + i * 0.12, 1.32 + i * 0.05, -1.55); s.rotation.y = i * 0.5; s.castShadow = true; g.add(s); slices.push(s); }
    g.add(new THREE.HemisphereLight(0x6a5a4a, 0x2a1a10, 0.5));
    S.kitchen = { g, fire, hearth, slices };
  }

  function buildDunmore(S) {
    const g = new THREE.Group(); S.scene.add(g);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), M.grass); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; g.add(ground);
    box(8, 4.4, 4, M.stone, 0, 2.2, -6, g);
    for (let i = -1; i <= 1; i++) box(0.5, 3.4, 0.5, M.stone, i * 1.4, 1.7, -3.8, g);
    const doorArch = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 2.4), new THREE.MeshStandardMaterial({ color: 0x1a1410 })); doorArch.position.set(-0.7, 1.2, -3.99); g.add(doorArch);
    box(9, 0.4, 4.6, M.stone, 0, 4.6, -6, g);
    const pts = []; for (let i = 0; i <= 24; i++) { const v = i / 24; pts.push(new THREE.Vector2(Math.max(0.05, 1.9 * Math.pow(Math.sin(v * Math.PI), 0.7) * (1 - 0.18 * v) + 0.25 * (1 - v)), v * 6.2)); }
    const lt = pineTex.clone(); lt.needsUpdate = true; lt.repeat.set(6, 4);
    const lathe = new THREE.Mesh(new THREE.LatheGeometry(pts, 48), new THREE.MeshStandardMaterial({ map: lt, color: 0xa9a49a, roughness: 1 }));
    lathe.material.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = vec3(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15))) * vec3(1.05, 1.0, 0.92);'); };
    lathe.position.set(0, 4.8, -6); lathe.castShadow = true; g.add(lathe);
    for (let i = 0; i < 14; i++) { const L = new THREE.Mesh(new THREE.ConeGeometry(0.25, 2.4 - (i % 3) * 0.5, 4), M.stone); L.geometry.translate(0, 1.1, 0); const piv = new THREE.Group(); piv.position.set(0, 10.9, -6); piv.rotation.y = (i / 14) * TAU; L.rotation.z = 0.35 + (i % 3) * 0.2; L.castShadow = true; piv.add(L); g.add(piv); }
    [-1, 1].forEach((sd) => box(14, 3, 0.6, M.brick, sd * 11, 1.5, -6, g));
    for (let i = 0; i < 10; i++) { const tr = new THREE.Group(); tr.position.set(-24 + i * 5.3, 0, -20 - (i % 3) * 3); g.add(tr); cyl(0.3, 0.4, 3, M.table, 0, 1.5, 0, tr, 8); const top = new THREE.Mesh(new THREE.IcosahedronGeometry(2.4, 1), M.leaf); top.position.y = 4.2; top.castShadow = true; tr.add(top); }
    const sky = canvasTex(64, 256, (c, W, H) => { const gr = c.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, "#3f7fd0"); gr.addColorStop(0.75, "#bcdaf2"); gr.addColorStop(1, "#eef3e6"); c.fillStyle = gr; c.fillRect(0, 0, W, H); });
    planeTex(sky, 200, 80, 0, 30, -60, g, 0, true);
    const clouds = []; const cm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 });
    for (let i = 0; i < 6; i++) { const cl = new THREE.Group(); [0, 2.4, -2.2, 1.1].forEach((dx, j) => { const p = new THREE.Mesh(new THREE.CircleGeometry(2.4 - j * 0.4, 20), cm); p.position.set(dx, j === 3 ? 1.2 : -0.3 * j, 0); cl.add(p); }); cl.position.set(-30 + i * 12, 18 + (i % 3) * 4, -45); g.add(cl); clouds.push(cl); }
    const sun = new THREE.DirectionalLight(0xfff2d8, 1.8); sun.position.set(14, 22, 12); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, far: 70 }); sun.shadow.bias = -0.0005; g.add(sun);
    g.add(new THREE.HemisphereLight(0xcfe6ff, 0x4a6a30, 0.7));
    const sign = planeTex(textTex([["1761", 800, 90], ["still standing", 700, 52]], { w: 512, h: 256, lh: 90 }), 2.6, 1.3, 3.0, 2.0, -0.6, g, -0.3, true);
    sign.renderOrder = 5;
    S.dunmore = { g, clouds, sign };
  }

  // ---------- the cast ----------
  const CAST = {
    gardener: { coat: "#6b5a3a", vest: "#e9dfc6", hat: "cap", hatCol: "#5b3d22", legs: "#3a3024" },
    lady: { coat: "#d9718b", dress: true, wig: "lady" },
    hire: { coat: "#2c2c3a", vest: "#7a1530", hat: "tricorn", legs: "#1b1b22", mustache: true },
    duke: { coat: "#2f6b4a", vest: "#efe6cf", hat: "top", wig: "curls", legs: "#1d2a22" },
    banker: { coat: "#2c4a8a", vest: "#efe6cf", wig: "curls", legs: "#1b2236", mustache: true },
    merchant: { coat: "#b07a2a", vest: "#f2e6c2", hat: "tricorn", hatCol: "#5a3a1a", legs: "#3a2a14" },
    guestA: { coat: "#5a2a6a", vest: "#efe6cf", wig: "curls", legs: "#24182a" },
    guestB: { coat: "#9c3b2a", dress: true, wig: "lady" },
    cook: { coat: "#e8e2d2", vest: "#ffffff", hat: "bonnet", legs: "#4a4038" },
  };

  const S = {};
  S.init = function (canvas, opts = {}) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1); renderer.setSize(canvas.width, canvas.height, false);
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputEncoding = THREE.sRGBEncoding; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, canvas.width / canvas.height, 0.1, 300);
    Object.assign(S, { renderer, scene, camera });
    mats();
    buildDining(S); buildGlass(S); buildStreet(S); buildKitchen(S); buildDunmore(S);
    S.pine = makePineapple(0.62); scene.add(S.pine);
    S.ch = {}; for (const k in CAST) { S.ch[k] = makeChar(CAST[k]); scene.add(S.ch[k].mesh); }
    S.shots = opts.shots || [];
    S.beats = opts.beats || {};
    S.env = opts.env || null; S.envFps = opts.envFps || 30;
    S.naive = !!opts.naive; S.cover = opts.cover !== false;
    if (S.naive) { // the "first try" look: one flat light, no textures, no shadows, still camera
      renderer.shadowMap.enabled = false; renderer.toneMapping = THREE.NoToneMapping;
      scene.traverse((o) => { if (o.isMesh && o.material && o.material.isMeshStandardMaterial && o.material.map && !o.material.alphaTest) { o.material = o.material.clone(); o.material.map = null; } });
      scene.traverse((o) => { if (o.isLight) o.visible = false; });
      scene.add(new THREE.AmbientLight(0xffffff, 1.2));
    }
  };

  const voiceAt = (t) => { if (!S.env) return 0; const i = Math.floor(t * S.envFps); return S.env[Math.max(0, Math.min(S.env.length - 1, i))] || 0; };
  const blinkAt = (t, seed) => { const per = 2.6 + (seed % 5) * 0.37; const ph = ((t + seed * 0.71) % per) / per; return ph > 0.94 ? Math.sin(((ph - 0.94) / 0.06) * Math.PI) : 0; };
  function pose(name, t, p) {
    const ch = S.ch[name]; const seed = name.length * 3.1;
    const base = { blink: blinkAt(t, seed), mood: "neutral", look: 0, armL: [0.25 + wob(t, seed) * 0.05, 0.3], armR: [0.25 + wob(t, seed + 2) * 0.05, 0.3], squash: 1 + Math.sin(t * 2.2 + seed) * 0.012 };
    for (const k in p) if (p[k] !== undefined) base[k] = p[k];
    if (S.naive) Object.assign(base, { blink: 0, armL: [0.25, 0.3], armR: [0.25, 0.3], squash: 1, walk: null, mouth: 0, mood: "neutral", look: 0 });
    ch.draw(base);
  }
  function place(name, x, z, scale = 1, y = 0) {
    const m = S.ch[name].mesh; m.visible = true; m.position.set(x, y, z); m.scale.setScalar(scale);
    m.rotation.set(0, Math.atan2(S.camera.position.x - x, S.camera.position.z - z), 0);
  }
  function pineInHand(name, hand = "handR", lift = 0.2) {
    const ch = S.ch[name]; const h = ch[hand];
    const v = ch.px2world(h.x, h.y); S.pine.position.set(v.x, v.y - lift, v.z);
  }
  // keyframes [{u, p:[x,y,z], l:[x,y,z], fov}] across a shot; eased between keys + gentle handheld drift
  function camPath(keys, u, t) {
    let a = keys[0], b = keys[keys.length - 1];
    for (let i = 0; i < keys.length - 1; i++) if (u >= keys[i].u && u <= keys[i + 1].u) { a = keys[i]; b = keys[i + 1]; break; }
    const k = b.u === a.u ? 0 : ease((u - a.u) / (b.u - a.u));
    const P = a.p.map((v, i) => lerp(v, b.p[i], k)), L = a.l.map((v, i) => lerp(v, b.l[i], k));
    let fov = lerp(a.fov || 42, b.fov || 42, k);
    // coverage cuts: a long shot is split into ~2.4 s pieces; every other piece is a closer angle
    // from the side (rule measured on Rick's shorts: median shot length 2.4 s)
    const sh = S.curShot;
    if (S.cover && sh && sh.b - sh.a > 3.2) {
      const n = Math.round((sh.b - sh.a) / 2.4), j = Math.min(n - 1, Math.floor(((t - sh.a) / (sh.b - sh.a)) * n));
      if (j % 2 === 1) {
        const dx = L[0] - P[0], dz = L[2] - P[2], side = ((j + 1) / 2) % 2 ? 1 : -1;
        P[0] += dx * 0.32 + dz * 0.18 * side; P[2] += dz * 0.32 - dx * 0.18 * side; P[1] += (L[1] - P[1]) * 0.2;
        fov *= 0.9;
      }
    }
    S.camera.position.set(P[0] + wob(t * 0.6, 1) * 0.05, P[1] + wob(t * 0.5, 2) * 0.04, P[2]);
    S.camera.lookAt(L[0] + wob(t * 0.4, 3) * 0.03, L[1], L[2]);
    if (S.camera.fov !== fov) { S.camera.fov = fov; S.camera.updateProjectionMatrix(); }
  }
  function only(setName) {
    ["dining", "glass", "street", "kitchen", "dunmore"].forEach((k) => (S[k].g.visible = k === setName));
    for (const k in S.ch) S.ch[k].mesh.visible = false;
    S.pine.visible = true; S.pine.scale.setScalar(0.62); S.pine.rotation.set(0, 0, 0);
    S.dining.door.rotation.y = 0; S.dining.door.position.set(-6.94, 1.5, -2.5);
  }
  function flicker(list, t, lights, base) {
    list.forEach((f, i) => f.scale.set(1 + wob(t * 6, i) * 0.15, 2 + wob(t * 7, i + 9) * 0.4, 1));
    (lights || []).forEach((L, i) => (L.intensity = base[i] * (1 + wob(t * 5, i * 4) * 0.12)));
  }
  const B = (k) => (S.beats[k] != null ? S.beats[k] : 0);
  const after = (t, k, d = 0.25) => easeOut((t - B(k)) / d);
  function smoke(t) { S.glass.smoke.forEach((s, i) => { const ph = (t * 0.35 + i / 6) % 1; s.position.set(-4.3 + ph * 0.8, 5.6 + ph * 3, 0.2); s.scale.setScalar(0.5 + ph * 1.6); s.material.opacity = 0.4 * (1 - ph); }); }
  function street(t) { S.street.lamps.forEach((L, i) => (L.intensity = 1.8 * (1 + wob(t * 4, i) * 0.1))); }
  function dining(t, wall) { setWall(S, wall); const D = S.dining; flicker(D.flames, t, D.lights, [1.6, 1.6, 1.1]); D.ch.rotation.y = Math.sin(t * 0.4) * 0.03; }

  // ---------- shots ----------
  const SHOT = {
    price(t, u) {
      only("glass"); const G = S.glass;
      G.years.visible = G.yearsAlt.visible = false;
      S.pine.position.set(2.2, 1.22, 0.8); S.pine.rotation.y = t * 0.35; S.pine.userData.set(0, t);
      G.coach.visible = t > B("coach") - 0.15; G.coach.scale.setScalar(lerp(0.3, 1, after(t, "coach", 0.3)));
      G.price.visible = t > B("cost") - 0.1; G.price.scale.setScalar(lerp(0.4, 1, after(t, "cost", 0.3)));
      G.price.position.y = lerp(2.6, 3.3, after(t, "coach", 0.3));
      camPath([{ u: 0, p: [2.6, 1.6, 2.4], l: [2.2, 1.5, 0.8], fov: 36 }, { u: 0.55, p: [3.2, 2.4, 4.8], l: [2.2, 2.2, 0.8], fov: 40 }, { u: 1, p: [3.0, 2.6, 5.4], l: [2.2, 2.4, 0.8], fov: 40 }], u, t);
      smoke(t);
    },
    grow(t, u) {
      only("glass"); const G = S.glass;
      G.price.visible = G.coach.visible = false; S.pine.visible = false;
      const yr = t > B("two") - 0.1; G.years.visible = yr; G.yearsAlt.visible = !yr && t > B("stove");
      G.years.scale.setScalar(lerp(0.5, 1, after(t, "two", 0.3)));
      place("gardener", -2.9, 1.3, 1.1);
      const shovel = Math.sin(t * 5) * 0.35;
      pose("gardener", t, { armR: [1.5 + shovel, 0.5], armL: [1.2 - shovel, 0.6], look: -0.6, mood: t > B("night") ? "disgust" : "neutral", lean: Math.sin(t * 5) * 0.03 });
      G.fireDoor.material.color.setHSL(0.07, 1, 0.5 + wob(t * 8, 1) * 0.08);
      G.fire.intensity = 2.2 * (1 + wob(t * 6, 2) * 0.25);
      G.plants.forEach((p, i) => p.scale.setScalar(lerp(0.45, 1, after(t, "two", 2.5)) + Math.sin(t * 1.5 + i) * 0.02));
      camPath([{ u: 0, p: [-2.4, 1.9, 6.4], l: [-3.5, 1.3, 0.6], fov: 46 }, { u: 0.5, p: [-1.8, 2.2, 6.0], l: [-2.5, 1.6, -0.4], fov: 46 }, { u: 1, p: [-0.8, 2.6, 5.2], l: [-1.0, 2.5, -1.4], fov: 44 }], u, t);
      smoke(t);
    },
    rent(t, u, sh) {
      only("street"); street(t);
      const out = t > B("rented");
      const k = ease((t - sh.a) / Math.max(0.5, B("rented") - sh.a - 0.3));
      place("lady", lerp(0.0, 2.5, k), -3.2, 1);
      place("hire", 3.5, -3.7, 1);
      pose("lady", t, { walk: k > 0 && k < 1 ? t * 1.4 : null, mood: out ? "sly" : "neutral", look: out ? -0.6 : 0.6, armR: out ? [2.2, 0.7] : [0.3, 0.3] });
      pose("hire", t, { mood: "sly", look: -0.5, armL: out ? [0.3, 0.3] : [2.0, 0.5], mouth: out ? 0 : voiceAt(t) * 0.6 });
      if (out) pineInHand("lady", "handR", 0.1); else pineInHand("hire", "handL", 0.1);
      S.pine.userData.set(0, t);
      camPath([{ u: 0, p: [0.6, 1.8, 3.0], l: [1.4, 1.6, -3.4], fov: 50 }, { u: 0.6, p: [1.8, 1.7, 1.6], l: [2.8, 1.6, -3.5], fov: 46 }, { u: 1, p: [2.0, 1.6, 1.0], l: [2.7, 1.7, -3.4], fov: 42 }], u, t);
    },
    party(t, u) {
      only("dining"); dining(t, "rose");
      S.pine.position.set(0, 1.4, -1.5); S.pine.rotation.y = t * 0.2; S.pine.userData.set(0, t);
      const gasp = t > B("gasped") - 0.05 && t < B("gasped") + 1.6;
      place("guestA", -1.5, -2.9, 1.1); place("guestB", -0.55, -3.0, 1.1); place("banker", 0.6, -2.9, 1.1); place("lady", 1.6, -3.0, 1.1);
      ["guestA", "guestB", "banker"].forEach((n, i) => pose(n, t, { mood: gasp ? "gasp" : "smile", squash: gasp ? 1 + 0.08 * Math.sin(clamp((t - B("gasped")) * 4) * Math.PI) : undefined, look: 0.2 + i * 0.2, armL: gasp ? [2.4, 0.4] : undefined, mouth: gasp ? 0 : Math.max(0, Math.sin(t * 9 + i * 2)) * 0.5 }));
      pose("lady", t, { mood: "smile", look: -0.6, armL: [1.2, 1.2], armR: [0.6, 0.4], squash: t > B("rich") ? 1.04 : 1 });
      camPath([{ u: 0, p: [0, 1.6, 0.7], l: [0, 1.45, -1.5], fov: 40 }, { u: 0.42, p: [-0.9, 1.9, 3.4], l: [-0.9, 1.6, -2.4], fov: 46 }, { u: 1, p: [1.1, 1.9, 3.0], l: [1.2, 1.7, -2.6], fov: 44 }], u, t);
    },
    knock(t, u) {
      only("dining"); dining(t, "rose");
      const kn = t > B("knock") && t < B("knock") + 0.6; S.dining.door.position.x = -6.94 + (kn ? Math.sin(t * 60) * 0.03 : 0);
      const op = clamp((t - B("knock") - 0.35) / 0.4) - clamp((t - B("back") - 1.2) / 0.4); S.dining.door.rotation.y = ease(op) * 1.1; S.dining.door.position.z = -2.5 + ease(op) * 0.45;
      const enter = clamp((t - B("knock") - 0.4) / 1.4);
      const take = t > B("took");
      const leave = clamp((t - B("back")) / 1.0);
      place("hire", lerp(-6.2, -0.7, ease(enter)) - ease(leave) * 4, lerp(-2.4, -0.4, ease(enter)) - ease(leave) * 1.5, 1.1);
      pose("hire", t, { walk: (enter > 0 && enter < 1) || (leave > 0 && leave < 1) ? t * 1.5 : null, mood: "sly", look: take ? -1 : 0.6, armR: take ? [2.2, 0.7] : [0.4, 0.3], mouth: voiceAt(t) * 0.5 });
      S.ch.hire.mesh.visible = enter > 0.01;
      place("lady", 0.9, -3.0, 1.1);
      pose("lady", t, { mood: take ? "gasp" : "smile", look: -0.8, squash: take ? 1.05 : 1 });
      if (take) pineInHand("hire", "handR", 0.1); else S.pine.position.set(0, 1.4, -1.5);
      S.pine.userData.set(0, t);
      // the camera waits on the door, then follows the man in the long coat
      const hp = S.ch.hire.mesh.position, fk = ease(clamp((t - B("knock") - 0.2) / 1.2));
      const tx = lerp(-6.9, hp.x, fk), tz = lerp(-2.5, hp.z, fk);
      camPath([{ u: 0, p: [tx + lerp(3.4, 1.4, fk), 1.9, tz + lerp(4.0, 4.4, fk)], l: [tx + lerp(0, 0.5, fk), 1.5, tz], fov: 46 }, { u: 1, p: [tx + lerp(3.4, 1.4, fk), 1.9, tz + lerp(4.0, 4.4, fk)], l: [tx + lerp(0, 0.5, fk), 1.5, tz], fov: 46 }], u, t);
    },
    tour(t) {
      only("dining");
      const k = t < B("banker") ? 0 : t < B("merchant") ? 1 : 2;
      dining(t, ["green", "blue", "ochre"][k]);
      const host = ["duke", "banker", "merchant"][k];
      const hb = [B("duke"), B("banker"), B("merchant")][k];
      S.pine.position.set(0, 1.4, -1.5); S.pine.rotation.y = t * 0.25; S.pine.userData.set(0.08 * k, t);
      place(host, 0.85, -2.9, 1.1); pose(host, t, { mood: "smile", look: -0.5, armL: [1.4, 1.1], mouth: Math.max(0, Math.sin(t * 8)) * 0.5, squash: 1 + 0.05 * Math.sin(clamp((t - hb) * 3) * Math.PI) });
      place("guestA", -0.85, -2.9, 1.1); pose("guestA", t, { mood: "gasp", look: 0.5 });
      const side = k % 2 ? -1 : 1;
      camPath([{ u: 0, p: [side * 1.2, 1.9, 3.4], l: [0, 1.5, -1.8], fov: 46 }, { u: 1, p: [side * 0.4, 1.7, 2.0], l: [0, 1.45, -1.6], fov: 42 }], clamp((t - hb) / 1.4), t);
    },
    carry(t, u) {
      only("dining"); dining(t, "ochre");
      const x = lerp(-2.2, 2.2, u);
      place("merchant", x, 0.4, 1.1);
      pose("merchant", t, { walk: t * 1.3, mood: "smile", look: 0.7, armR: [2.2, 0.8], armL: [0.2, 0.4] });
      pineInHand("merchant", "handR", 0.12); S.pine.userData.set(0.15, t);
      place("guestA", -1.0, -2.9, 1.1); pose("guestA", t, { mood: "gasp", look: lerp(-0.8, 0.8, u) });
      place("banker", 0.9, -2.9, 1.1); pose("banker", t, { mood: "smile", look: lerp(-0.8, 0.8, u), mouth: Math.max(0, Math.sin(t * 8)) * 0.4 });
      camPath([{ u: 0, p: [-1.8, 1.7, 5.0], l: [-1.6, 1.4, 0.0], fov: 46 }, { u: 1, p: [1.8, 1.7, 5.0], l: [1.6, 1.4, 0.0], fov: 46 }], u, t);
    },
    rot(t, u, sh) {
      only("dining");
      const nights = [sh.a, B("party"), B("softer"), B("until")];
      let k = 0; nights.forEach((n, i) => { if (t >= n) k = i; });
      dining(t, ["rose", "green", "blue", "ochre"][k]);
      const rot = clamp((t - sh.a) / Math.max(0.5, B("smell") - sh.a)) * 0.95;
      S.pine.position.set(0, 1.4, -1.5); S.pine.rotation.y = t * 0.15; S.pine.userData.set(rot, t);
      const smelly = t > B("smell") - 0.1;
      place("duke", -0.8, -2.9, 1.1); pose("duke", t, { mood: smelly ? "disgust" : "smile", nose: smelly, armR: smelly ? [2.9, 2.0] : undefined, look: 0.4, lean: smelly ? -0.08 : 0 });
      place("guestB", 0.8, -2.9, 1.1); pose("guestB", t, { mood: smelly ? "disgust" : "smile", nose: smelly, armL: smelly ? [2.9, 2.0] : undefined, look: -0.4, lean: smelly ? 0.08 : 0 });
      const us = clamp((B("smell") - 0.6 - sh.a) / (sh.b - sh.a));
      camPath([{ u: 0, p: [0.5, 1.7, 1.2], l: [0, 1.5, -1.5], fov: 44 }, { u: us, p: [0.1, 1.6, 0.6], l: [0, 1.5, -1.5], fov: 40 }, { u: Math.min(1, us + 0.12), p: [0, 1.9, 3.4], l: [0, 1.6, -2.2], fov: 46 }, { u: 1, p: [0, 1.9, 3.2], l: [0, 1.6, -2.2], fov: 46 }], u, t);
    },
    eat(t, u) {
      only("kitchen"); const K = S.kitchen;
      K.fire.intensity = 2.6 * (1 + wob(t * 6, 3) * 0.25); K.hearth.material.color.setHSL(0.07, 1, 0.5 + wob(t * 8, 4) * 0.08);
      S.pine.position.set(-0.2, 1.26, -1.6); S.pine.rotation.y = 0.4; S.pine.userData.set(1, t); S.pine.scale.setScalar(0.5);
      place("cook", -1.6, -0.5, 1.1);
      const bite = t > B("eat") - 0.1; const chew = bite ? Math.max(0, Math.sin((t - B("eat")) * 14)) : 0;
      pose("cook", t, { mood: bite ? "smile" : "neutral", mouth: chew * 0.8, armR: bite ? [2.6, 1.6] : [0.8, 0.6], look: bite ? 0 : 0.6, squash: 1 + chew * 0.03 });
      K.slices[2].visible = !bite;
      camPath([{ u: 0, p: [1.0, 2.0, 4.6], l: [-0.8, 1.4, -1.1], fov: 46 }, { u: 1, p: [0.2, 1.9, 3.4], l: [-0.9, 1.5, -1.0], fov: 44 }], u, t);
    },
    pose(t, u) {
      only("dining"); dining(t, "rose");
      S.pine.position.set(0, 1.4, -1.5); S.pine.rotation.y = t * 0.2; S.pine.userData.set(0, t);
      ["guestA", "duke", "lady", "banker"].forEach((n, i) => { place(n, -1.3 + i * 0.86 + (i > 1 ? 0.2 : 0), -2.9 - (i % 2) * 0.15, 1.1); pose(n, t, { mood: "smile", look: (i - 1.5) * -0.3, armL: i % 2 ? [2.4, 0.5] : undefined, squash: 1 + Math.sin(t * 3 + i) * 0.02 }); });
      camPath([{ u: 0, p: [0, 1.6, 0.9], l: [0, 1.5, -1.5], fov: 40 }, { u: 1, p: [0, 2.0, 5.2], l: [0, 1.6, -2.2], fov: 48 }], u, t);
    },
    dunmore(t, u) {
      only("dunmore"); S.pine.visible = false; const D = S.dunmore;
      D.clouds.forEach((c, i) => (c.position.x = -30 + i * 12 + t * 0.5));
      D.sign.visible = t > B("standing") - 0.2; D.sign.scale.setScalar(lerp(0.5, 1, after(t, "standing", 0.3)));
      camPath([{ u: 0, p: [3, 1.6, 10], l: [0, 3, -6], fov: 52 }, { u: 0.6, p: [1.6, 4.5, 15], l: [0, 7, -6], fov: 50 }, { u: 1, p: [1, 6, 17], l: [0, 7.4, -6], fov: 50 }], u, t);
    },
  };

  S.render = function (t) {
    let sh = S.shots[0];
    for (const x of S.shots) if (t >= x.a) sh = x;
    const u = clamp((t - sh.a) / Math.max(0.01, sh.b - sh.a));
    S.curShot = sh;
    SHOT[sh.id](t, u, sh); // pass 1 places the camera
    SHOT[sh.id](t, u, sh); // pass 2: cards face this frame's camera, props follow the hands
    if (S.naive) { S.camera.position.set(0, 2.4, 7.5); S.camera.lookAt(0, 1.8, -1); if (S.camera.fov !== 45) { S.camera.fov = 45; S.camera.updateProjectionMatrix(); } }
    S.renderer.render(S.scene, S.camera);
    return sh.id;
  };
  S.SHOT_IDS = Object.keys(SHOT);
  window.Toon = S;
})();
