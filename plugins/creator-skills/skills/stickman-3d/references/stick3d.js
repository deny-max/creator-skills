// stick3d.js - 3D stickman films from a data file. MIT, part of creator-skills / stickman-3d.
// Every frame is a pure function of time: no clocks, no Math.random. Needs three.bundle.min.js (global THREE).
(function () {
  "use strict";
  const THREE = window.THREE, TAU = Math.PI * 2, D2R = Math.PI / 180;

  // ------------------------------------------------------------------ math
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, k) => a + (b - a) * k;
  const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
  const EASE = {
    linear: (x) => clamp(x), smooth, hold: (x) => (x >= 1 ? 1 : 0),
    in: (x) => Math.pow(clamp(x), 2.4), out: (x) => 1 - Math.pow(1 - clamp(x), 3),
    inout: (x) => { x = clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; },
    back: (x) => { x = clamp(x); const c = 1.9; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); },
    act: (x) => { x = clamp(x); const c = 0.9 * 1.525; return x < 0.5 ? (Math.pow(2 * x, 2) * ((c + 1) * 2 * x - c)) / 2 : (Math.pow(2 * x - 2, 2) * ((c + 1) * (x * 2 - 2) + c) + 2) / 2; }, // dips back first, overshoots after
    bounce: (x) => { x = clamp(x); const n = 7.5625, d = 2.75; if (x < 1 / d) return n * x * x; if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75; if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375; return n * (x -= 2.625 / d) * x + 0.984375; },
  };
  const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const strHash = (s) => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 99991; return h; };
  function rng(seed) { return function () { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const wob = (t, s = 0) => Math.sin(t * 1.7 + s) * 0.5 + Math.sin(t * 2.9 + s * 1.3) * 0.3 + Math.sin(t * 5.3 + s * 2.1) * 0.2;
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const v3 = (a) => (a && a.isVector3 ? a.clone() : V(a[0], a.length > 2 ? a[1] : 0, a.length > 2 ? a[2] : a[1]));
  const angLerp = (a, b, k) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return a + d * k; };

  // ------------------------------------------------------------------ palette
  const PAL = { ink: "#17122e", cream: "#f6ead2", night: "#0d1b34", teal: "#124a56", deep: "#0a2230", warm: "#ffb257", accent: "#ff5530", gold: "#f3b43c", paper: "#f3e7cf", green: "#3f9b6e" };
  const CROWD = ["#3c7d84", "#d9a441", "#8f4f63", "#5b6ea6", "#6f9a68", "#b8683f", "#42566e", "#c98a80", "#7c6a9c", "#a9a06a"];

  // ------------------------------------------------------------------ shader patches: g-buffer, soft shadows, wet floors
  const CH = THREE.ShaderChunk;
  // Location 1 carries view normal (xy), a material id and the ink weight. Transparent things write zero and leave it untouched.
  CH.fog_pars_fragment = "layout(location = 1) out highp vec4 gInfo;\nuniform vec4 uTag;\n" + CH.fog_pars_fragment;
  CH.fog_fragment = CH.fog_fragment + `
#ifdef STANDARD
  gInfo = uTag.w > 0.5 ? vec4(normalize(normal).xy * 0.5 + 0.5, uTag.y, uTag.x) : vec4(0.0);
#else
  gInfo = uTag.w > 0.5 ? vec4(0.5, 0.5, uTag.y, uTag.x) : vec4(0.0);
#endif
`;
  (function patchShadows() { // contact-hardening shadows: 12 blocker taps, 24 filter taps
    const src = CH.shadowmap_pars_fragment, a = src.indexOf("float getShadow("), b = src.indexOf("vec2 cubeToUV(");
    CH.shadowmap_pars_fragment = src.slice(0, a) + `
	float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 sc ) {
		float shadow = 1.0, w0 = sc.w;
		sc.xyz /= sc.w; sc.z += shadowBias;
		if ( sc.x >= 0.0 && sc.x <= 1.0 && sc.y >= 0.0 && sc.y <= 1.0 && sc.z <= 1.0 ) {
			float phi = 6.2831853 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
			vec2 tx = shadowRadius / shadowMapSize; float zb = 0.0, nb = 0.0;
			for ( int i = 0; i < 12; i ++ ) { float r = sqrt( ( float( i ) + 0.5 ) / 12.0 ), a = float( i ) * 2.39996323 + phi;
				float d = unpackRGBAToDepth( texture2D( shadowMap, sc.xy + r * tx * vec2( cos( a ), sin( a ) ) ) );
				if ( d < sc.z ) { zb += d; nb += 1.0; } }
			if ( nb > 0.0 ) {
				zb /= nb; float pen;
				if ( abs( w0 - 1.0 ) < 1e-4 ) pen = ( sc.z - zb ) * 22.0;
				else { float lz = 60.0 / ( 60.0 - sc.z * 59.0 ), lb = 60.0 / ( 60.0 - zb * 59.0 ); pen = ( lz - lb ) / lb * 5.0; }
				tx *= clamp( pen, 0.10, 1.0 ); float s = 0.0;
				for ( int i = 0; i < 24; i ++ ) { float r = sqrt( ( float( i ) + 0.5 ) / 24.0 ), a = float( i ) * 2.39996323 + phi;
					s += texture2DCompare( shadowMap, sc.xy + r * tx * vec2( cos( a ), sin( a ) ), sc.z ); }
				shadow = s / 24.0;
			}
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
	` + src.slice(b);
  })();
  const NOISE_GLSL = `
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<4;i++){ s+=a*vnoise(p); p=p*2.03+17.1; a*=.5; } return s; }
`;
  const REFL = { tRefl: { value: null }, uReflM: { value: new THREE.Matrix4() } };
  function tagMaterial(sh) { sh.uniforms.uTag = this.userData.tag; }
  function floorMaterial(sh) { // planar reflection, stronger at grazing angles, broken up by puddles
    sh.uniforms.uTag = this.userData.tag; sh.uniforms.uRefl = this.userData.refl; sh.uniforms.tRefl = REFL.tRefl; sh.uniforms.uReflM = REFL.uReflM;
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D tRefl; uniform mat4 uReflM; uniform vec4 uRefl;\n" + NOISE_GLSL)
      .replace("#include <opaque_fragment>", `
  { vec3 wp = (inverse(viewMatrix) * vec4(-vViewPosition, 1.0)).xyz; vec4 rp = uReflM * vec4(wp, 1.0); vec2 ruv = rp.xy / rp.w * 0.5 + 0.5;
    float pud = uRefl.y > 0.0 ? smoothstep(0.42, 0.62, fbm(wp.xz * 0.55 + 3.0)) : 1.0, wet = mix(1.0 - uRefl.y, 1.0, pud);
    vec2 jit = (vec2(vnoise(wp.xz * 9.0), vnoise(wp.xz * 9.0 + 40.0)) - 0.5) * uRefl.z * (1.6 - pud);
    float nv = clamp(dot(normalize(vViewPosition), normalize(normal)), 0.0, 1.0), fr = uRefl.x * wet * (0.28 + 0.72 * pow(1.0 - nv, 2.5)), lod = uRefl.w + (1.0 - pud) * 1.5;
    vec3 rc = vec3(0.0); float ph = 6.2831 * h21(gl_FragCoord.xy * 0.37);
    for (int i = 0; i < 6; i++) { float a = float(i) * 2.4 + ph, r = sqrt((float(i) + 0.5) / 6.0) * 0.004 * uRefl.w; rc += textureLod(tRefl, ruv + jit + r * vec2(cos(a), sin(a) * 1.8), lod).rgb; }
    outgoingLight = mix(outgoingLight, rc / 6.0, fr); }
  #include <opaque_fragment>`);
  }

  // ------------------------------------------------------------------ canvas textures
  const FONT = "Bricolage";
  function canvasTex(w, h, draw, o = {}) {
    const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = o.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    if (!o.data) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (o.rep) t.repeat.set(o.rep[0], o.rep[1]); return t;
  }
  const rgba = (hex, a) => { const c = parseInt(hex.slice(1), 16); return `rgba(${c >> 16},${(c >> 8) & 255},${c & 255},${a})`; };
  const shade = (hex, k) => { const c = parseInt(hex.slice(1), 16), f = (v) => Math.round(clamp(k < 0 ? v * (1 + k) : v + (255 - v) * k, 0, 255)); return "#" + [f(c >> 16), f((c >> 8) & 255), f(c & 255)].map((v) => v.toString(16).padStart(2, "0")).join(""); };
  function blotch(g, w, h, R, color, n, rMax, aMax) { for (let i = 0; i < n; i++) { const x = R() * w, y = R() * h, r = rMax * (0.3 + R() * 0.7), gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, rgba(color, aMax * R())); gr.addColorStop(1, rgba(color, 0)); g.fillStyle = gr; for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) { g.setTransform(1, 0, 0, 1, dx, dy); g.fillRect(x - r, y - r, 2 * r, 2 * r); } } g.setTransform(1, 0, 0, 1, 0, 0); }
  const TEX = {
    plain: (c) => canvasTex(256, 256, (g, w, h) => { const R = rng(3); g.fillStyle = c; g.fillRect(0, 0, w, h); blotch(g, w, h, R, "#000000", 14, 90, 0.10); blotch(g, w, h, R, "#ffffff", 14, 80, 0.08); }),
    wood: (c, plank = 4) => canvasTex(512, 512, (g, w, h) => { const R = rng(strHash(c)); g.fillStyle = c; g.fillRect(0, 0, w, h); const ph = h / plank;
      for (let p = 0; p < plank; p++) { const y0 = p * ph; g.fillStyle = rgba("#000000", R() * 0.18); g.fillRect(0, y0, w, ph);
        for (let k = 0; k < 16; k++) { g.strokeStyle = rgba(k % 3 ? "#1d0d05" : "#ffe2b0", 0.05 + R() * 0.11); g.lineWidth = 0.8 + R() * 2.4; const yy = y0 + R() * ph, a = R() * 5; g.beginPath(); for (let x = 0; x <= w; x += 16) g.lineTo(x, yy + Math.sin((x / w) * TAU + a) * 3 + Math.sin((x / w) * TAU * 3 + a) * 1.2); g.stroke(); }
        g.fillStyle = rgba("#0c0502", 0.75); g.fillRect(0, y0, w, 2.5); } }),
    marble: (c, vein) => canvasTex(1024, 1024, (g, w, h) => { const R = rng(21); g.fillStyle = c; g.fillRect(0, 0, w, h); blotch(g, w, h, R, "#ffffff", 22, 260, 0.14); blotch(g, w, h, R, vein, 22, 260, 0.16);
      for (let k = 0; k < 20; k++) { let x = R() * w, y = R() * h, a = R() * TAU; g.strokeStyle = rgba(vein, 0.14 + R() * 0.3); g.lineWidth = 0.6 + R() * 2.8; g.beginPath(); g.moveTo(x, y); for (let i = 0; i < 40; i++) { a += (R() - 0.5) * 0.7; x += Math.cos(a) * 16; y += Math.sin(a) * 16; g.lineTo(x, y); } g.stroke(); } }),
    checker: (a, b, vein) => canvasTex(1024, 1024, (g, w, h) => { const R = rng(8); for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { g.fillStyle = (x + y) % 2 ? a : b; g.fillRect(x * 512, y * 512, 512, 512); g.save(); g.beginPath(); g.rect(x * 512, y * 512, 512, 512); g.clip();
      for (let k = 0; k < 9; k++) { let px = x * 512 + R() * 512, py = y * 512 + R() * 512, an = R() * TAU; g.strokeStyle = rgba(vein, 0.12 + R() * 0.28); g.lineWidth = 0.8 + R() * 2.4; g.beginPath(); g.moveTo(px, py); for (let i = 0; i < 26; i++) { an += (R() - 0.5) * 0.8; px += Math.cos(an) * 15; py += Math.sin(an) * 15; g.lineTo(px, py); } g.stroke(); } g.restore();
      g.strokeStyle = rgba("#05090f", 0.8); g.lineWidth = 4; g.strokeRect(x * 512, y * 512, 512, 512); } }),
    brick: (c, mortar = "#6d6259") => canvasTex(512, 512, (g, w, h) => { const R = rng(strHash(c)); g.fillStyle = mortar; g.fillRect(0, 0, w, h); for (let y = 0; y < 16; y++) for (let x = -1; x < 9; x++) { g.fillStyle = shade(c, (hash(((x + 8) % 8) + y * 17) - 0.5) * 0.4); g.fillRect(x * 64 + (y % 2) * 32 + 2, y * 32 + 2, 60, 28); } blotch(g, w, h, R, "#000000", 24, 60, 0.25); }),
    blocks: (c) => canvasTex(512, 512, (g, w, h) => { const R = rng(strHash(c)); g.fillStyle = shade(c, -0.45); g.fillRect(0, 0, w, h); for (let y = 0; y < 4; y++) for (let x = -1; x < 3; x++) { g.fillStyle = shade(c, (hash(((x + 2) % 2) + y * 7) - 0.5) * 0.18); g.fillRect(x * 256 + (y % 2) * 128 + 3, y * 128 + 3, 250, 122); } blotch(g, w, h, R, "#000000", 26, 90, 0.2); blotch(g, w, h, R, "#ffffff", 12, 60, 0.12); }),
    asphalt: (c) => canvasTex(512, 512, (g, w, h) => { const R = rng(5); g.fillStyle = c; g.fillRect(0, 0, w, h); for (let i = 0; i < 5200; i++) { g.fillStyle = rgba(R() > 0.5 ? "#ffffff" : "#000000", R() * 0.16); g.fillRect(R() * w, R() * h, 1 + R() * 2, 1 + R() * 2); } blotch(g, w, h, R, "#000000", 16, 120, 0.4); }),
    stripes: (a, b, n = 6) => canvasTex(512, 512, (g, w, h) => { g.fillStyle = a; g.fillRect(0, 0, w, h); g.fillStyle = b; for (let i = 0; i < n; i++) g.fillRect((i * w) / n, 0, w / n / 2, h); blotch(g, w, h, rng(2), "#000000", 12, 120, 0.1); }),
    cloth: (c) => canvasTex(256, 256, (g, w, h) => { const R = rng(6); g.fillStyle = c; g.fillRect(0, 0, w, h); for (let i = 0; i < w; i += 4) { g.fillStyle = rgba("#000000", 0.025); g.fillRect(i, 0, 2, h); g.fillStyle = rgba("#ffffff", 0.02); g.fillRect(0, i, w, 2); } blotch(g, w, h, R, "#000000", 10, 70, 0.12); }),
    quilt: (cols) => canvasTex(512, 512, (g, w, h) => { const R = rng(4); for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) { const s = w / 6; g.fillStyle = cols[Math.floor(R() * cols.length)]; g.fillRect(x * s, y * s, s, s); g.strokeStyle = rgba("#fff4da", 0.55); g.setLineDash([7, 6]); g.lineWidth = 2; g.strokeRect(x * s + 8, y * s + 8, s - 16, s - 16); } }),
    windows: (lit, dark, seed, nx = 8, ny = 14, p = 0.45) => canvasTex(256, 512, (g, w, h) => { const R = rng(seed); g.fillStyle = dark; g.fillRect(0, 0, w, h); for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) if (R() < p) { g.fillStyle = shade(lit, -R() * 0.6); g.fillRect((x + 0.25) * (w / nx), (y + 0.22) * (h / ny), (w / nx) * 0.5, (h / ny) * 0.52); } }),
    grain: (c) => canvasTex(512, 512, (g, w, h) => { const R = rng(17); g.fillStyle = c; g.fillRect(0, 0, w, h); // growth rings, seen on a turned piece of wood
      for (let k = 0; k < 46; k++) { const x0 = (k + R() * 0.8) * (w / 46), a = R() * TAU, am = 3 + R() * 7; g.strokeStyle = rgba(k % 4 ? "#5a2f12" : "#ffe0ae", 0.16 + R() * 0.3); g.lineWidth = 1 + R() * 4; for (const dx of [-w, 0, w]) { g.beginPath(); for (let y = 0; y <= h; y += 12) g.lineTo(x0 + dx + Math.sin((y / h) * TAU + a) * am + Math.sin((y / h) * TAU * 2 + a * 2) * am * 0.4, y); g.stroke(); } }
      for (const [x, y, r] of [[130, 150, 20], [372, 340, 26]]) { for (let k = 6; k > 0; k--) { g.strokeStyle = rgba("#4a240d", 0.5); g.fillStyle = rgba("#7a431d", 0.2); g.lineWidth = 2.4; g.beginPath(); g.ellipse(x, y, (r * k) / 6, (r * 1.8 * k) / 6, 0, 0, TAU); g.fill(); g.stroke(); } } }),
    note: () => canvasTex(512, 256, (g, w, h) => { g.fillStyle = "#bfe0b4"; g.fillRect(0, 0, w, h); g.strokeStyle = "#1f6b4c"; g.lineWidth = 12; g.strokeRect(14, 14, w - 28, h - 28); g.lineWidth = 3; g.strokeRect(30, 30, w - 60, h - 60);
      g.lineWidth = 1.4; for (let i = 0; i < 26; i++) { g.strokeStyle = rgba("#1f6b4c", 0.32); g.beginPath(); for (let x = 34; x < w - 34; x += 6) g.lineTo(x, 40 + i * 7 + Math.sin(x / 22 + i * 0.6) * 5); g.stroke(); }
      g.fillStyle = "#e9f5dc"; g.beginPath(); g.ellipse(w / 2, h / 2, 66, 88, 0, 0, TAU); g.fill(); g.strokeStyle = "#1f6b4c"; g.lineWidth = 6; g.stroke();
      g.beginPath(); g.arc(w / 2, h / 2 - 22, 30, 0, TAU); g.stroke(); g.beginPath(); g.moveTo(w / 2, h / 2 + 8); g.lineTo(w / 2, h / 2 + 58); g.moveTo(w / 2 - 34, h / 2 + 26); g.lineTo(w / 2 + 34, h / 2 + 26); g.stroke(); // a stickman, not a president
      g.fillStyle = "#1f6b4c"; g.font = `800 58px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle"; for (const [x, y] of [[84, 70], [w - 84, h - 66]]) g.fillText("100", x, y); }, { clamp: true }),
    bump: (kind) => canvasTex(512, 512, (g, w, h) => { const R = rng(strHash(kind)); g.fillStyle = "#808080"; g.fillRect(0, 0, w, h);
      if (kind === "clay" || kind === "clayLimb") { // thumb prints: ridges that bend round a centre, pressed in and fading out
        blotch(g, w, h, R, "#000000", 40, 60, 0.45); blotch(g, w, h, R, "#ffffff", 40, 60, 0.45);
        const big = kind === "clayLimb", N = big ? 2 : 4, z = big ? 2.6 : 1; for (let i = 0; i < N * N - (big ? 1 : 0); i++) { const x = ((i % N) + 0.25 + R() * 0.5) * (w / N), y = (Math.floor(i / N) + 0.25 + R() * 0.5) * (h / N), r = (25 + R() * 9) * z * (big ? 0.8 : 1), a = (R() - 0.5) * 1.6; const gr = g.createRadialGradient(x, y, 0, x, y, r * 1.25); gr.addColorStop(0, rgba("#000000", 0.5)); gr.addColorStop(1, rgba("#000000", 0)); g.fillStyle = gr; g.fillRect(x - r * 2, y - r * 2, r * 4, r * 4);
          g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.ellipse(0, 0, r * 0.82, r * 1.15, 0, 0, TAU); g.clip(); for (let k = 1; k < 11; k++) { g.strokeStyle = rgba("#ffffff", 0.6 * (1 - k / 13)); g.lineWidth = 1.7 * z; g.beginPath(); for (let q = 0; q <= 40; q++) { const b = (q / 40) * TAU, rr = k * 4.2 * z * (1 + 0.07 * Math.sin(b * 3 + i)); g.lineTo(Math.cos(b) * rr * 0.8, Math.sin(b) * rr * 1.2 + k * 1.1 * z); } g.stroke(); } g.restore(); } }
      else { for (let i = 0; i < 9000; i++) { g.fillStyle = rgba(R() > 0.5 ? "#ffffff" : "#000000", 0.14); g.fillRect(R() * w, R() * h, 2, 2); } } }, { data: true }),
  };
  const texCache = {};
  const tex = (k, ...a) => { const key = k + JSON.stringify(a); return texCache[key] || (texCache[key] = TEX[k](...a)); };

  // ------------------------------------------------------------------ materials
  const matCache = {};
  // mat("#hex"|{...}) -> cached standard material. ink: outline weight, tile: metres per texture repeat, refl: [strength, puddles, wobble, blur]
  function mat(o, extra) {
    if (typeof o === "string") o = { color: o }; if (extra) o = Object.assign({}, o, extra);
    if (S.style.mode === 4 && !o.bump && !o.glow && !o.refl && o.alpha == null && o.tile !== 0) o = { ...o, bump: ["clay", 5] }; const key = JSON.stringify(o); if (matCache[key]) return matCache[key];
    const m = new THREE.MeshStandardMaterial({ color: o.tex ? "#ffffff" : o.color || "#ffffff", roughness: o.rough ?? 0.75, metalness: o.metal ?? 0, side: o.double ? THREE.DoubleSide : THREE.FrontSide });
    if (o.tex) m.map = tex(...o.tex); if (o.tint) m.color.set(o.tint); if (o.vc) m.vertexColors = true;
    if (o.bump) { m.bumpMap = tex("bump", o.bump[0]); m.bumpScale = o.bump[1]; }
    if (o.glow) { m.emissive.set(o.glowColor || o.color || "#ffffff"); m.emissiveIntensity = o.glow; if (o.tex && !o.glowFlat) m.emissiveMap = m.map; }
    if (o.alpha != null) { m.transparent = true; m.opacity = o.alpha; m.depthWrite = o.alpha > 0.9; }
    if (o.env != null) m.envMapIntensity = o.env;
    m.userData.tag = { value: new THREE.Vector4(o.ink ?? 0.55, o.accent ? 1 : 0.1 + 0.75 * hash(strHash(key.replace('"ink":1.5', '"ink":1'))), 0, o.alpha != null ? 0 : 1) };
    m.userData.tile = o.tile || 1; m.userData.def = o;
    if (o.refl && ![3, 5, 6].includes(S.style.mode)) { m.userData.refl = { value: new THREE.Vector4(...o.refl) }; m.onBeforeCompile = floorMaterial; } else m.onBeforeCompile = tagMaterial;
    return (matCache[key] = m);
  }
  const METAL = { color: "#aab4bd", metal: 0.92, rough: 0.34 }, BRASS = { color: "#d9a13c", metal: 0.95, rough: 0.28 }, DARKMETAL = { color: "#2b333d", metal: 0.8, rough: 0.45 };

  // ------------------------------------------------------------------ geometry helpers
  function boxUV(geo, tile) { // box projection in metres, so a texture never stretches
    const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)); let u, v; if (ay > ax && ay > az) { u = p.getX(i); v = p.getZ(i); } else if (ax > az) { u = p.getZ(i); v = p.getY(i); } else { u = p.getX(i); v = p.getY(i); } uv[i * 2] = u / tile; uv[i * 2 + 1] = v / tile; }
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); return geo;
  }
  function put(par, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const me = new THREE.Mesh(geo, m.isMaterial ? m : mat(m)); me.position.set(x, y, z); me.rotation.set(rx, ry, rz); me.castShadow = !(me.material.transparent); me.receiveShadow = true; par.add(me); return me;
  }
  const box = (par, w, h, d, m, x, y, z, o = {}) => { const M = m.isMaterial ? m : mat(m), r = Math.min(o.r ?? 0.015, w / 2.01, h / 2.01, d / 2.01); return put(par, boxUV(new THREE.RoundedBoxGeometry(w, h, d, o.seg || 2, r), M.userData.tile || 1), M, x, y, z, o.rx, o.ry, o.rz); };
  const cyl = (par, r0, r1, h, m, x, y, z, o = {}) => put(par, new THREE.CylinderGeometry(r0, r1, h, o.seg || 32, 1, !!o.open, o.a0 || 0, o.a1 || TAU), m, x, y, z, o.rx, o.ry, o.rz);
  const ball = (par, r, m, x, y, z, o = {}) => { const me = put(par, new THREE.SphereGeometry(r, o.seg || 28, o.seg2 || 20, 0, TAU, 0, o.cut || Math.PI), m, x, y, z, o.rx, o.ry, o.rz); if (o.s) me.scale.set(...o.s); return me; };
  const upward = (p) => (p[0][1] > p[p.length - 1][1] ? [...p].reverse() : p); // a profile listed from the top down would turn the surface inside out
  const lathe = (par, pts, m, x, y, z, o = {}) => put(par, new THREE.LatheGeometry(upward(pts).map((p) => new THREE.Vector2(p[0], p[1])), o.seg || 48), m, x, y, z, o.rx, o.ry, o.rz);
  const ring = (par, R, r, m, x, y, z, o = {}) => put(par, new THREE.TorusGeometry(R, r, 14, o.seg || 48, o.arc || TAU), m, x, y, z, o.rx, o.ry, o.rz);
  const plane = (par, w, h, m, x, y, z, o = {}) => { const g = new THREE.PlaneGeometry(w, h, o.sx || 1, o.sy || 1); const M = m.isMaterial ? m : mat(m); if (M.userData.tile > 0 && M.map && !o.fit) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / M.userData.tile, (uv.getY(i) * h) / M.userData.tile); } return put(par, g, M, x, y, z, o.rx, o.ry, o.rz); };
  const floor = (par, w, d, m, x = 0, z = 0, y = 0) => { const p = plane(par, w, d, m, x, y, z, { rx: -Math.PI / 2 }); p.castShadow = false; return p; };
  function pipe(par, pts, r, m, o = {}) { const c = new THREE.CatmullRomCurve3(pts.map(v3), !!o.closed, "catmullrom", o.ten ?? 0.5); return put(par, new THREE.TubeGeometry(c, o.seg || pts.length * 8, r, o.rs || 10, !!o.closed), m); }
  function extrude(par, shapePts, depth, m, x, y, z, o = {}) { const s = new THREE.Shape(); shapePts.forEach((p, i) => (i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1]))); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: o.bevel !== 0, bevelSize: o.bevel || 0.01, bevelThickness: o.bevel || 0.01, bevelSegments: 2, curveSegments: 12 }); return put(par, g, m, x, y, z, o.rx, o.ry, o.rz); }
  const grp = (par, x = 0, y = 0, z = 0, ry = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; if (par) par.add(g); return g; };

  // ------------------------------------------------------------------ text as a solid: stacked alpha-tested layers (any font, no font parser)
  const textCache = new Map();
  function textTexture(str, o = {}) {
    const key = JSON.stringify([str, o]); if (textCache.has(key)) return textCache.get(key);
    const px = o.px || 260, c = document.createElement("canvas"), g = c.getContext("2d"), lines = String(str).split("\n"), font = `${o.weight || 800} ${px}px ${FONT}`;
    g.font = font; const W = Math.max(...lines.map((l) => g.measureText(l).width)), lh = px * 0.92, pad = px * 0.16;
    c.width = Math.ceil(W + pad * 2); c.height = Math.ceil(lh * lines.length + pad * 2); g.font = font; g.textAlign = o.align || "center"; g.textBaseline = "alphabetic";
    g.fillStyle = "#fff"; g.lineJoin = "round"; if (o.fat) { g.strokeStyle = "#fff"; g.lineWidth = px * o.fat; }
    lines.forEach((l, i) => { const x = o.align === "left" ? pad : c.width / 2, y = pad + lh * i + px * 0.76; if (o.fat) g.strokeText(l, x, y); g.fillText(l, x, y); });
    const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; const r = { t, w: c.width / lh, h: c.height / lh }; // in units of one line height
    if (textCache.size > 260) { const k = textCache.keys().next().value; textCache.get(k).t.dispose(); textCache.delete(k); }
    textCache.set(key, r); return r;
  }
  function text3d(o = {}) { // size = height of one line in metres
    const g = new THREE.Group(), N = o.flat ? 1 : o.layers || 9, depth = o.depth ?? (o.size || 1) * 0.16, col = o.color || PAL.cream, side = o.side || shade(col, -0.55), ls = [], glow = o.glow ?? 0.25;
    for (let i = 0; i < N; i++) {
      const front = i === N - 1, m = new THREE.MeshStandardMaterial({ color: front ? col : side, roughness: 0.6, alphaTest: 0.5, emissive: front ? col : side, emissiveIntensity: front ? glow : glow * 0.5, side: o.flat ? THREE.DoubleSide : THREE.FrontSide });
      m.userData.tag = { value: new THREE.Vector4(o.ink ?? 1, o.accent === false ? 0.5 : 1, 0, 1) }; m.onBeforeCompile = tagMaterial;
      const me = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m); me.position.z = N > 1 ? (i / (N - 1)) * depth : 0; me.castShadow = i === N - 1 || i === 0; me.receiveShadow = front; g.add(me); ls.push(me);
    }
    let cur = null;
    g.userData.set = (str) => { if (str === cur) { const T = textTexture(str, o.font || {}); if (ls[0].material.map === T.t) return; } cur = str; const T = textTexture(str, o.font || {}), s = o.size || 1; g.userData.w = T.w * s; g.userData.h = T.h * s; ls.forEach((m) => { const had = m.material.map; m.material.map = T.t; if (!had) m.material.needsUpdate = true; m.scale.set(T.w * s, T.h * s, 1); }); };
    g.userData.set(String(o.text ?? "")); return g;
  }

  // ------------------------------------------------------------------ character styles (one word in episode.js)
  const STYLES = {
    classic: { body: PAL.cream, limb: 1, head: 1, rough: 0.6, mode: 0, ink: 1 },
    ink: { body: "#ffffff", limb: 0.85, head: 1, rough: 1, mode: 1, ink: 1.5, noBlur: true, expo: 3.4 },
    neon: { body: "#1a1440", limb: 1.2, head: 1, rough: 0.4, mode: 2, ink: 1.05, mark: ["#ffe9b0", 1.7] },
    paper: { body: "#fbf6ea", limb: 1.25, head: 1.02, rough: 1, mode: 3, ink: 1, noBlur: true, fps: 15 },
    clay: { body: "#f0c9a0", limb: 1.8, head: 1.06, rough: 0.82, mode: 4, ink: 0, bump: ["clay", 7], fps: 12 },
    blueprint: { body: "#ffffff", limb: 0.9, head: 1, rough: 1, mode: 5, ink: 1.1, noBlur: true, mark: ["#ffffff", 8] },
    chalk: { body: "#ffffff", limb: 1, head: 1, rough: 1, mode: 6, ink: 2.2, noBlur: true, fps: 12, mark: ["#ffffff", 8] },
  };
  // A skin changes one figure, in any style: cast: { you: { skin: "wood" } }. The skeleton does not know about it, so every move still works.
  // To add your own, copy the line of "wood" under a new name. Keys: body (colour), limb and head (thickness), rough 0..1, tex [pattern, colour], bump [kind, depth], joints (colour of the balls), shoes, barrel 1 (turned wood shapes).
  const WEAR = ["shirt", "vest", "jacket", "suit", "hoodie", "coat", "raincoat", "uniform", "dress", "apron", "scarf", "tie", "bowtie", "cap", "beanie", "hat", "bowler", "guardcap", "tuft", "bun", "bob", "bald", "spikes", "curly", "glasses", "shades", "monocle", "moustache", "beard", "headphones", "watch"];
  const SKINS = {
    wood: { body: "#c98f52", limb: 1.35, rough: 0.55, tex: ["grain", "#c98f52"], joints: "#8a5228", shoes: "#6b3d1e", barrel: 1 },
  };

  // ------------------------------------------------------------------ tubes: limbs and garments, rebuilt every frame
  const sin = Math.sin, _t = V(), _b = V(), _n = V(), _p = V(), _c1 = V(), _c2 = V();
  class Tube {
    constructor(par, m, rings = 16, rad = 10, capped = true) {
      this.R = rings; this.S = rad; const nv = rings * (rad + 1), idx = [];
      this.g = new THREE.BufferGeometry(); this.pos = new Float32Array(nv * 3); this.nor = new Float32Array(nv * 3); this.col = new Float32Array(nv * 3).fill(1); const uv = new Float32Array(nv * 2);
      for (let i = 0; i < rings; i++) for (let j = 0; j <= rad; j++) {
        const k = i * (rad + 1) + j; uv[k * 2] = (j / rad) * 2; uv[k * 2 + 1] = (i / (rings - 1)) * 3;
        if (i < rings - 1 && j < rad) { const a = k, b = k + 1, c = k + rad + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
      }
      this.g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3)); this.g.setAttribute("normal", new THREE.BufferAttribute(this.nor, 3));
      this.g.setAttribute("color", new THREE.BufferAttribute(this.col, 3)); this.g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); this.g.setIndex(idx);
      this.m = new THREE.Mesh(this.g, m); this.m.frustumCulled = false; this.m.castShadow = this.m.receiveShadow = true; par.add(this.m); this.capped = capped;
    }
    paint(fn) { const c = new THREE.Color(); for (let i = 0; i < this.R; i++) { c.set(fn(i / (this.R - 1))); for (let j = 0; j <= this.S; j++) c.toArray(this.col, (i * (this.S + 1) + j) * 3); } this.g.attributes.color.needsUpdate = true; return this; }
    // A -> J -> B with a rounded bend. rad: number or f(u). ref: side vector for flattened sections. ell: depth/width ratio
    set(A, J, B, rad, o = {}) {
      const c = o.soft ?? 0.42; _c1.lerpVectors(J, A, c); _c2.lerpVectors(J, B, c);
      const l1 = A.distanceTo(_c1), lm = (_c1.distanceTo(J) + J.distanceTo(_c2)) * 0.82, l2 = _c2.distanceTo(B), L = l1 + lm + l2 || 1, pts = this.pts || (this.pts = Array.from({ length: this.R }, () => V()));
      for (let i = 0; i < this.R; i++) {
        const s = (i / (this.R - 1)) * L, p = pts[i];
        if (s < l1) p.lerpVectors(A, _c1, s / (l1 || 1)); else if (s > l1 + lm) p.lerpVectors(_c2, B, (s - l1 - lm) / (l2 || 1));
        else { const q = (s - l1) / (lm || 1), a = (1 - q) * (1 - q), b = 2 * q * (1 - q), d = q * q; p.set(_c1.x * a + J.x * b + _c2.x * d, _c1.y * a + J.y * b + _c2.y * d, _c1.z * a + J.z * b + _c2.z * d); }
      }
      return this.skin(pts, rad, o);
    }
    skin(pts, rad, o = {}) { // the first and last C rings close the tube with a half sphere
      const R = this.R, S = this.S, C = this.capped ? 3 : 0, f = typeof rad === "function" ? rad : () => rad; let ref = o.ref ? o.ref.clone().normalize() : null;
      if (!ref) { _t.subVectors(pts[R - 1], pts[0]); _b.subVectors(pts[R >> 1], pts[0]); ref = V().crossVectors(_t, _b); if (ref.lengthSq() < 1e-8) { ref.set(0, 0, 1).cross(_t); if (ref.lengthSq() < 1e-8) ref.set(1, 0, 0); } ref.normalize(); }
      for (let i = 0; i < R; i++) {
        const j0 = C ? clamp(Math.round(((i - C) / (R - 1 - 2 * C)) * (R - 1)), 0, R - 1) : i, P = C ? this.q || (this.q = V()) : pts[i]; if (C) { const w = clamp((i - C) / (R - 1 - 2 * C)) * (R - 1), w0 = Math.min(R - 2, Math.floor(w)); P.lerpVectors(pts[w0], pts[w0 + 1], w - w0); }
        _t.subVectors(pts[Math.min(R - 1, j0 + 1)], pts[Math.max(0, j0 - 1)]).normalize(); _b.copy(ref).addScaledVector(_t, -ref.dot(_t)).normalize(); _n.crossVectors(_t, _b);
        const u = C ? clamp((i - C) / (R - 1 - 2 * C)) : i / (R - 1), ell = typeof o.ell === "function" ? o.ell(u) : o.ell || 1; let r = f(u), rz = r * ell, tn = 0;
        if (i < C || i > R - 1 - C) { const e = i < C ? -(C - i) : i - (R - 1 - C), a = (e / C) * 1.5, k = Math.cos(a); tn = sin(a); P.addScaledVector(_t, tn * Math.min(r, rz)); r *= k; rz *= k; }
        for (let j = 0; j <= S; j++) {
          const a = (j / S) * TAU; let ca = Math.cos(a), sa = Math.sin(a);
          if (o.sq) { ca = Math.sign(ca) * Math.pow(Math.abs(ca), 0.7); sa = Math.sign(sa) * Math.pow(Math.abs(sa), 0.7); }
          const k = (i * (S + 1) + j) * 3;
          this.pos[k] = P.x + _b.x * ca * r + _n.x * sa * rz; this.pos[k + 1] = P.y + _b.y * ca * r + _n.y * sa * rz; this.pos[k + 2] = P.z + _b.z * ca * r + _n.z * sa * rz;
          _p.set(_b.x * ca * rz + _n.x * sa * r, _b.y * ca * rz + _n.y * sa * r, _b.z * ca * rz + _n.z * sa * r).normalize(); if (tn) _p.multiplyScalar(Math.sqrt(1 - tn * tn)).addScaledVector(_t, tn); this.nor[k] = _p.x; this.nor[k + 1] = _p.y; this.nor[k + 2] = _p.z;
        }
      }
      this.g.attributes.position.needsUpdate = true; this.g.attributes.normal.needsUpdate = true; return this;
    }
  }
  function ik(S, T, l1, l2, hint, out, end) { // two-bone IK: writes the joint into out and the reachable end into end
    const d0 = S.distanceTo(T), d = clamp(d0, 0.02, (l1 + l2) * 0.998); _t.subVectors(T, S).multiplyScalar(1 / (d0 || 1)); end.copy(S).addScaledVector(_t, d);
    const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    _b.copy(hint).addScaledVector(_t, -hint.dot(_t)); if (_b.lengthSq() < 1e-7) _b.set(0, 0, 1); _b.normalize();
    out.copy(S).addScaledVector(_t, a).addScaledVector(_b, h); return out;
  }

  // ------------------------------------------------------------------ faces
  // eh/ew eye height/width, lid 0..1, la lid angle, by/ba/bc brow height/angle/curve (ba > 0 = worried), mc mouth curve, mw width, mo open,
  // ring eye whites, pup pupil size, arc smiling eyes, ch cheeks, sk smirk, sw sweat drop
  const face = (o) => Object.assign({ eh: 0.2, ew: 0.1, lid: 0, la: 0, by: 0.4, ba: 0, bc: 0.05, mc: 0.12, mw: 0.2, mo: 0, ring: 0, pup: 1, arc: 0, ch: 0, sk: 0, sw: 0 }, o);
  const MOOD = {
    calm: face({}), happy: face({ eh: 0.21, ew: 0.11, by: 0.47, ba: 0.06, bc: 0.1, mc: 0.36, mw: 0.31, mo: 0.16, ch: 1 }),
    joy: face({ ew: 0.13, by: 0.5, ba: 0.05, bc: 0.12, mc: 0.4, mw: 0.36, mo: 0.34, arc: 1, ch: 1 }),
    worried: face({ eh: 0.23, ew: 0.11, by: 0.47, ba: 0.55, bc: 0.04, mc: -0.2, sw: 1 }),
    shock: face({ eh: 0.3, ew: 0.25, by: 0.63, ba: 0.25, bc: 0.14, mc: -0.12, mw: 0.16, mo: 0.46, ring: 1, pup: 0.5 }),
    sly: face({ eh: 0.19, ew: 0.12, lid: 0.45, la: 0.1, by: 0.36, ba: -0.2, bc: 0.06, mc: 0.22, mw: 0.28, sk: 0.16 }),
    sad: face({ eh: 0.18, lid: 0.25, la: -0.3, by: 0.38, ba: 0.7, bc: 0, mc: -0.3, mw: 0.22 }),
    angry: face({ ew: 0.12, lid: 0.28, la: 0.42, by: 0.28, ba: -0.8, bc: 0, mc: -0.22, mw: 0.28, mo: 0.06, pup: 0.9 }),
    asleep: face({ eh: 0.03, ew: 0.15, lid: 1, by: 0.36, ba: 0.1, bc: 0.06, mc: 0.16, mw: 0.12, mo: 0.06, ch: 1 }),
    suspicious: face({ ew: 0.12, lid: 0.5, by: 0.3, ba: -0.3, bc: 0, mc: -0.06, pup: 0.9, sk: -0.1 }),
  };
  const faceCache = new Map(); let faceInk = PAL.ink, faceMark = false; // faceMark: a drawing on a dark head, only lines, the rest stays clear
  function drawFace(g, w, F, gx, gy, blink, mouth, cheek) {
    const ink = faceInk, ox = gx * 0.17, oy = gy * 0.15, stroke = (lw) => { g.strokeStyle = ink; g.lineWidth = lw; }, fill = (c) => { g.globalCompositeOperation = faceMark ? "destination-out" : "source-over"; g.fillStyle = c; g.fill(); g.globalCompositeOperation = "source-over"; };
    g.translate(w / 2, w / 2); g.scale(w / 2, -w / 2); g.lineCap = g.lineJoin = "round";
    if (F.ch > 0.02 && !faceMark) for (const s of [-1, 1]) { const cx = s * 0.5 + ox * 0.6, cy = -0.2 + oy, gr = g.createRadialGradient(cx, cy, 0, cx, cy, 0.2); gr.addColorStop(0, rgba(cheek, 0.5 * F.ch)); gr.addColorStop(1, rgba(cheek, 0)); g.fillStyle = gr; g.fillRect(-1, -1, 2, 2); }
    for (const s of [-1, 1]) {
      const cx = s * 0.27 + ox, cy = 0.09 + oy, eh = F.eh * (1 - blink * 0.92), ew = F.ew * (1 + blink * 0.15);
      if (F.arc > 0.5) { stroke(0.075); g.beginPath(); g.ellipse(cx, cy - 0.07, 0.13, 0.15, 0, 0.12 * Math.PI, 0.88 * Math.PI); g.stroke(); }
      else {
        if (F.ring > 0.05 && blink < 0.7) { stroke(0.05); g.beginPath(); g.ellipse(cx, cy, ew, eh, 0, 0, TAU); g.globalAlpha = F.ring; fill("#ffffff"); g.stroke(); g.globalAlpha = 1; }
        const px = cx + F.ring * gx * 0.07, py = cy + F.ring * gy * 0.07, pw = lerp(ew, 0.16 * F.pup, F.ring), ph = lerp(eh, 0.19 * F.pup * (1 - blink), F.ring), lidY = cy + eh * (1 - 2 * F.lid);
        g.save();
        if (F.lid > 0.01 && F.lid < 0.95) { g.beginPath(); g.moveTo(cx - 0.5, -1); g.lineTo(cx + 0.5, -1); g.lineTo(cx + 0.5, lidY + s * 0.5 * F.la); g.lineTo(cx - 0.5, lidY - s * 0.5 * F.la); g.closePath(); g.clip(); } // the upper lid is a straight cut
        g.fillStyle = ink; g.beginPath(); g.ellipse(px, py, Math.max(0.02, pw), Math.max(0.022, ph), 0, 0, TAU); g.fill();
        if (ph > 0.07) { g.beginPath(); g.ellipse(px + 0.032, py + ph * 0.42, pw * 0.3, ph * 0.22, 0, 0, TAU); fill("#ffffff"); }
        g.restore();
        if (F.lid > 0.12 && F.lid < 0.95 && blink < 0.6) { stroke(0.055); g.beginPath(); g.moveTo(cx - ew * 1.35, lidY - s * ew * 1.35 * F.la); g.lineTo(cx + ew * 1.35, lidY + s * ew * 1.35 * F.la); g.stroke(); }
      }
      const by = 0.09 + F.by + oy * 1.2, bw = 0.15, tilt = F.ba * 0.12; stroke(0.062); // brow: tilt > 0 lifts the inner end
      g.beginPath(); g.moveTo(cx - s * bw, by + tilt); g.quadraticCurveTo(cx, by + F.bc * 1.5, cx + s * bw, by - tilt); g.stroke();
    }
    const mx = ox * 0.9 + F.sk * 0.4, my = -0.36 + oy * 0.8, open = Math.max(F.mo, mouth * 0.34), W = F.mw * (1 - mouth * 0.18); stroke(0.062);
    if (open > 0.05) {
      const top = my + 0.05 + F.mc * 0.05, dip = open * (F.mc >= 0 ? 1 : 0.8), smile = F.mc >= 0.05; g.beginPath();
      if (smile) { g.moveTo(mx - W, top + F.mc * 0.14); g.quadraticCurveTo(mx, top - F.mc * 0.1, mx + W, top + F.mc * 0.14 + F.sk * 0.4); g.bezierCurveTo(mx + W * 0.9, top - dip * 1.25, mx - W * 0.9, top - dip * 1.25, mx - W, top + F.mc * 0.14); } else g.ellipse(mx, my, W * 0.82, dip * 0.62, 0, 0, TAU);
      g.closePath(); fill("#5b1526"); g.stroke(); if (!faceMark) { g.save(); g.clip(); g.fillStyle = "#ff8d7a"; g.beginPath(); g.ellipse(mx, my - dip * 0.75, W * 0.6, dip * 0.42, 0, 0, TAU); g.fill(); if (smile) { g.fillStyle = "#fff"; g.fillRect(mx - W, top - 0.035, W * 2, 0.2); } g.restore(); }
    } else { g.beginPath(); g.moveTo(mx - W, my + F.mc * 0.3 - F.sk * 0.3); g.quadraticCurveTo(mx, my - F.mc * 0.55, mx + W, my + F.mc * 0.3 + F.sk * 0.75); g.stroke(); }
    if (F.sw > 0.3) { g.fillStyle = "#8fd3ee"; stroke(0.03); g.globalAlpha = F.sw; g.beginPath(); g.moveTo(0.66, 0.52); g.bezierCurveTo(0.78, 0.36, 0.74, 0.26, 0.66, 0.26); g.bezierCurveTo(0.58, 0.26, 0.54, 0.36, 0.66, 0.52); g.fill(); g.stroke(); g.globalAlpha = 1; }
  }
  function faceTexture(f, gx, gy, blink, mouth, cheek) { // quantised, so identical states share one canvas
    const q = (v, n) => Math.round(v * n) / n, F = {}; for (const k in f) F[k] = q(f[k], 40); gx = q(gx, 12); gy = q(gy, 12); blink = q(blink, 6); mouth = q(mouth, 12);
    const key = JSON.stringify([F, gx, gy, blink, mouth, cheek, faceInk]); if (faceCache.has(key)) return faceCache.get(key);
    const t = canvasTex(320, 320, (g, w) => drawFace(g, w, F, gx, gy, blink, mouth, cheek), { clamp: true });
    if (faceCache.size > 420) { const k = faceCache.keys().next().value; faceCache.get(k).dispose(); faceCache.delete(k); }
    faceCache.set(key, t); return t;
  }

  // ------------------------------------------------------------------ poses
  // Hands are in chest space: origin between the shoulders, x- is the right hand, z+ is forward. Feet (f*) in body space.
  const P0 = { hx: 0, hy: 0, hz: 0, lean: 0, side: 0, twist: 0, sh: 0, rx: -0.17, ry: -0.46, rz: 0.05, lx: 0.17, ly: -0.46, lz: 0.05, erx: -0.5, ery: -0.5, erz: -0.8, elx: 0.5, ely: -0.5, elz: -0.8, hp: 0, hyaw: 0, hr: 0, frx: -0.09, fry: 0, frz: 0, flx: 0.09, fly: 0, flz: 0, frp: 0, flp: 0, busyR: 0, busyL: 0, lie: 0, hop: 0 };
  const HANDKEYS = new Set(["rx", "ry", "rz", "lx", "ly", "lz", "erx", "ery", "erz", "elx", "ely", "elz"]);
  const R_ = (x, y, z, ex = -0.6, ey = -0.8, ez = 0, shape) => Object.assign({ rx: x, ry: y, rz: z, erx: ex, ery: ey, erz: ez, busyR: 1 }, shape ? { $R: shape } : {});
  const L_ = (x, y, z, ex = 0.6, ey = -0.8, ez = 0, shape) => Object.assign({ lx: x, ly: y, lz: z, elx: ex, ely: ey, elz: ez, busyL: 1 }, shape ? { $L: shape } : {});
  const both = (x, y, z, ex, ey, ez, shape) => Object.assign(R_(-x, y, z, -ex, ey, ez, shape), L_(x, y, z, ex, ey, ez, shape));
  const POSE = {
    idle: () => ({}),
    attention: () => ({ rx: -0.13, ry: -0.49, rz: 0, lx: 0.13, ly: -0.49, lz: 0, hy: 0.012, frx: -0.05, flx: 0.05 }),
    hips: () => ({ ...both(0.14, -0.36, 0.04, 1, 0, -0.15), lean: -0.04, frx: -0.13, flx: 0.13 }),
    point: () => ({ ...R_(-0.2, 0.02, 0.46, -0.6, -0.8, 0, "point"), lean: 0.07, twist: 0.35, frz: -0.08, flz: 0.08 }),
    present: () => ({ ...R_(-0.42, -0.03, 0.2, -0.2, -1, -0.2, "open"), twist: -0.22, side: 0.05 }),
    shrug: () => ({ ...both(0.35, -0.13, 0.2, 0.2, -1, -0.1, "open"), sh: 0.055, hr: 0.2, hp: -0.04, lean: -0.05 }),
    give: () => ({ ...R_(-0.07, -0.14, 0.46, -0.7, -0.8), lean: 0.14, frz: -0.06, flz: 0.09 }),
    take: () => ({ ...both(0.09, -0.14, 0.43, 0.6, -0.8, 0, "open"), lean: 0.13 }),
    hold: () => both(0.07, -0.2, 0.27, 1, -0.5, -0.3),
    hug: (t) => ({ ...R_(0.09, -0.21, 0.2, -1, -0.6, 0.2), ...L_(-0.09, -0.15, 0.22, 1, -0.6, 0.2), sh: 0.02, side: sin(t * 3) * 0.05 }),
    count: (t, s) => { const k = t * 6.5 + s, f = Math.max(0, sin(k)); return { ...R_(-0.1 - f * 0.1, -0.13 + f * 0.07, 0.32, -1, -0.5), ...L_(0.07, -0.17, 0.29, 1, -0.6), hp: 0.2 + sin(k) * 0.03 }; },
    panic: (t, s) => ({ ...R_(-0.21 + sin(t * 19 + s) * 0.02, 0.34, 0.08, -1, -0.1, 0.3, "open"), ...L_(0.21 + sin(t * 21 + s) * 0.02, 0.34, 0.08, 1, -0.1, 0.3, "open"), twist: sin(t * 7 + s) * 0.3, hr: sin(t * 9 + s) * 0.1, side: sin(t * 7 + s) * 0.08 }),
    flail: (t, s) => ({ ...R_(-0.28 + sin(t * 15 + s) * 0.09, 0.36 + sin(t * 15 + s + 1.6) * 0.1, 0.06, -1, 0, 0, "open"), ...L_(0.28 + sin(t * 14 + s + 2) * 0.09, 0.36 + sin(t * 14 + s + 3.6) * 0.1, 0.06, 1, 0, 0, "open") }),
    phone: (t, s) => { const up = 1 - Math.pow(Math.max(0, sin(t * 9 + s * 3)), 6); return { ...L_(0.05, -0.12, 0.29, 1, -0.7, -0.1), ...R_(-0.035, -0.13 + 0.03 * up, 0.31 - 0.035 * up, -1, -0.7, -0.1, "point"), hp: 0.42, lean: 0.04 }; },
    phone1: () => ({ ...R_(-0.08, -0.08, 0.3, -0.8, -0.8), hp: 0.28 }),
    cheer: (t, s) => { const b = Math.abs(sin(t * 6 + s)); return { ...both(0.31, 0.4 + b * 0.04, 0.05, 1, 0, 0, "fist"), hop: b * 0.12, hp: -0.18 }; },
    facepalm: () => ({ ...R_(-0.02, 0.2, 0.22, -0.6, -0.8, 0.3, "open"), ...L_(0.08, -0.24, 0.14, 1, -0.6), hp: 0.34, lean: 0.1 }),
    think: () => ({ ...R_(-0.04, 0.05, 0.2, -0.5, -1, 0.2), ...L_(-0.05, -0.22, 0.17, 1, -0.4), hr: 0.14, hp: -0.1, side: -0.04 }),
    wave: (t) => ({ ...R_(-0.31 + sin(t * 11) * 0.06, 0.28, 0.12, -0.8, -0.7, 0, "open"), side: 0.05, hr: -0.08 }),
    crossed: () => ({ ...R_(0.1, -0.17, 0.17, -1, -0.5, 0.2), ...L_(-0.1, -0.15, 0.19, 1, -0.5, 0.2), lean: -0.05, frx: -0.12, flx: 0.12 }),
    cower: (t, s) => ({ ...both(0.07, 0.06, 0.2, 0.6, -0.8, 0), hy: -0.12, lean: 0.25, sh: 0.05, hp: 0.1, hx: sin(t * 24 + s) * 0.004 }),
    push: () => ({ ...both(0.12, -0.04, 0.45, 0.6, -0.6, 0, "open"), lean: 0.42, hz: -0.1, hy: -0.06, frz: -0.34, flz: 0.04, frp: 0.5 }),
    lever: () => ({ ...both(0.05, -0.1, 0.4, 0.6, -0.8, 0, "fist"), lean: -0.18, hz: -0.06, flz: 0.16 }),
    peek: () => ({ ...L_(0.2, -0.1, 0.2, 1, -0.6, 0, "open"), lean: 0.5, side: 0.18, hy: -0.07, hz: -0.06, frz: -0.16, flz: 0.1, frp: 0.3, hp: -0.3 }),
    slump: () => ({ lean: 0.2, hy: -0.03, sh: -0.04, rx: -0.12, ry: -0.5, rz: 0.12, lx: 0.12, ly: -0.5, lz: 0.12, hp: 0.36 }),
    proud: () => ({ ...R_(-0.14, -0.36, 0.04, -1, 0, -0.2), lean: -0.11, sh: 0.02, hp: -0.16 }),
    salute: () => ({ ...R_(-0.13, 0.24, 0.13, -1, -0.2, 0, "open"), hy: 0.01, frx: -0.05, flx: 0.05 }),
    overhead: () => both(0.1, 0.4, 0.08, 1, 0, 0),
    umbrella: () => ({ ...R_(-0.1, -0.06, 0.24, -0.8, -1, -0.2, "fist"), side: 0.03 }),
    sit: () => ({ ...both(0.12, -0.34, 0.26, 0.5, -0.5, -0.8), hy: -0.28, frx: -0.1, frz: 0.36, flx: 0.1, flz: 0.36 }),
    floor: () => ({ ...both(0.14, -0.3, 0.3, 0.5, -0.5, -0.8), hy: -0.64, lean: 0.16, frx: -0.15, frz: 0.42, flx: 0.15, flz: 0.42, frp: -0.5, flp: -0.5 }),
    lie: () => ({ ...both(0.1, -0.26, 0.13, 1, -0.2, 0), lie: 1, hp: 0.62, hr: 0.12, frx: -0.07, flx: 0.07 }),
    handshake: (t) => ({ ...R_(-0.04, -0.16 + sin(t * 9) * 0.025, 0.4, -0.8, -0.8), lean: 0.09 }),
    stamp: () => ({ ...R_(-0.1, 0.22, 0.22, -1, -0.2, 0, "fist"), lean: -0.06 }),
    stamped: () => ({ ...R_(-0.08, -0.3, 0.36, -1, -0.2, 0, "fist"), lean: 0.24 }),
    carry: () => ({ ...both(0.16, -0.2, 0.27, 0.8, -0.9, 0), lean: -0.1 }),
    sneak: () => ({ ...R_(-0.12, -0.02, 0.25, -0.5, -0.5, -0.8), ...L_(0.1, -0.1, 0.28, 0.5, -0.5, -0.8), hy: -0.09, lean: 0.3 }),
    jump: () => ({ ...both(0.3, 0.35, 0, 1, 0, 0, "open"), hop: 0.4, frz: -0.14, fry: 0.1, flz: 0.08, fly: 0.2 }),
    coinflip: (t, s) => ({ ...R_(-0.16, -0.1 + Math.max(0, sin(t * 5.2)) * 0.05, 0.32, -0.7, -0.9, -0.1, "open"), ...L_(0.24, 0.0, 0.26, 1, -0.8, -0.2), side: 0.07, lean: -0.06, hr: 0.1 }),
    facegrab: (t, s) => ({ ...both(0.17, 0.17, 0.17, 1, -0.6, -0.1, "open"), sh: 0.04, hp: -0.06, twist: sin(t * 3 + s) * 0.08 }),
    pull: (t, s) => { const k = 0.5 + 0.5 * sin(t * 8 + s); return { ...both(0.05, -0.12, 0.3 + k * 0.14, 0.7, -0.8, 0, "fist"), lean: -0.28 + k * 0.2, hz: -0.1, hy: -0.07, flz: 0.2, frz: -0.12 }; },
    lean: () => ({ side: 0.22, hx: -0.06, ...R_(-0.14, -0.36, 0.04, -1, 0, -0.15), frx: -0.02, flx: 0.12, flz: 0.1, frz: -0.02 }),
  };

  // ------------------------------------------------------------------ hands
  function handGeo(kind, r) { // +y runs away from the wrist, thumb at +x
    const gs = [], s = (R, x, y, z, sx = 1, sy = 1, sz = 1) => { const g = new THREE.SphereGeometry(R, 14, 10); g.scale(sx, sy, sz); g.translate(x, y, z); gs.push(g); };
    const f = (x, y, z, rz, L, R) => { const g = new THREE.CapsuleGeometry(R, L, 5, 9); g.translate(0, L / 2, 0); g.rotateZ(rz); g.translate(x, y, z); gs.push(g); };
    if (kind === "open") { s(r, 0, r * 0.7, 0, 1, 1, 0.62); for (let i = -1; i <= 1; i++) f(i * r * 0.62, r * 1.3, 0, -i * 0.34, r * 0.8, r * 0.34); f(r * 0.7, r * 0.5, 0, -1.15, r * 0.65, r * 0.34); }
    else if (kind === "point") { s(r, 0, r * 0.7, 0, 0.95, 1, 0.9); f(0, r * 1.3, 0, 0, r * 1.35, r * 0.33); f(r * 0.6, r * 0.7, r * 0.2, -0.7, r * 0.45, r * 0.32); }
    else if (kind === "fist") { s(r * 1.04, 0, r * 0.7, 0, 1, 0.95, 0.95); f(r * 0.2, r, r * 0.72, -1.5, r * 0.4, r * 0.3); }
    else { s(r, 0, r * 0.75, 0, 0.92, 1.12, 0.72); f(r * 0.6, r * 0.55, r * 0.1, -0.62, r * 0.62, r * 0.32); }
    return THREE.mergeGeometries(gs);
  }
  const barrel = (u) => 0.62 + 0.62 * Math.pow(Math.abs(Math.sin(u * TAU)), 0.7); // two turned pieces with a thin neck at the joint
  const handGeos = {}, hg = (k, r) => handGeos[k + r] || (handGeos[k + r] = handGeo(k, r));

  // ------------------------------------------------------------------ the figure (metres; about 1.7 tall)
  const HIP = 0.74, THIGH = 0.36, SHIN = 0.36, SPINE = 0.44, UPPER = 0.265, FORE = 0.255, HEADR = 0.205, ANKLE = 0.055, HAIRS = ["#2a1d3a", "#5a3220", "#b5622e", "#1f2c46", "#d9b36a"];
  const HEADWEAR = ["cap", "hat", "bowler", "beanie", "guardcap", "bun", "bob", "spikes", "curly", "bald"];
  class Figure {
    constructor(S, spec) {
      this.S = S; this.spec = spec; this.seed = spec.seed ?? strHash(spec.who || "x") % 97; this.scaleHint = spec.scale || 1;
      if (spec.skin && !SKINS[spec.skin]) throw new Error(`stick3d: unknown skin "${spec.skin}". Known: ${Object.keys(SKINS).join(", ")}`); const st = (this.st = { ...S.style, ...(SKINS[spec.skin] || {}) }), wear = (this.wear = [].concat(spec.wear || [])), col = (this.col = spec.color || CROWD[this.seed % CROWD.length]), has = (w) => wear.includes(w), acc = !!spec.accent;
      for (const w of wear) if (!WEAR.includes(w)) throw new Error(`stick3d: "${spec.who}" wears an unknown "${w}". Known: ${WEAR.join(", ")}`);
      const g = (this.g = new THREE.Group()), b = (this.body = new THREE.Group()); S.root.add(g); g.add(b);
      const bodyC = st.tex ? "#ffffff" : spec.body || st.body, skin = { color: bodyC, rough: st.rough, ink: 1.5, bump: st.bump, tex: st.tex }, coat = (this.rain = has("raincoat")), flat = st.mode === 0 || st.mode === 4;
      this.cloth = mat({ color: col, rough: 0.88, ink: 1.5, accent: acc, bump: st.bump, tex: flat ? ["cloth", col] : undefined, tile: 1 }); this.skin = mat(skin); if (coat) this.cloth = mat({ color: "#ffffff", vc: 1, rough: 0.2, env: 1.5, ink: 1.5, double: true, accent: acc, bump: st.bump });
      const vcm = mat({ ...skin, color: "#ffffff", vc: 1, bump: st.bump && ["clayLimb", st.bump[1]] }), dark = mat({ color: spec.shoes || st.shoes || "#241d3d", rough: 0.5, ink: 1.5, bump: st.bump });
      this.lr = 0.034 * st.limb; this.jac = ["jacket", "suit", "hoodie", "coat", "uniform", "raincoat"].some(has); this.dress = has("dress") || has("apron"); this.sleeve = coat ? 1.1 : this.jac ? 0.86 : this.dress || has("shirt") || has("vest") ? 0.36 : 0;
      const pants = spec.pants || (has("suit") || has("uniform") ? shade(col, -0.35) : null), sl = this.sleeve, arm = () => new Tube(b, vcm, st.barrel ? 34 : 18, st.barrel ? 16 : 10).paint((u) => (u < sl ? col : bodyC)), leg = () => new Tube(b, vcm, st.barrel ? 34 : 20, st.barrel ? 16 : 10).paint((u) => (coat && u > 0.66 ? spec.shoes : pants && u < 0.9 ? pants : bodyC));
      this.armR = arm(); this.armL = arm(); this.legR = leg(); this.legL = leg(); this.spine = new Tube(b, this.skin, 14, 12);
      this.top = this.jac || this.dress || has("shirt") || has("vest") ? new Tube(b, this.cloth, coat ? 30 : 22, coat ? 28 : 20, !coat) : null; if (coat) this.top.paint((u) => (u > 0.07 && u < 0.135 ? "#fff6d8" : col));
      if (st.joints) { const jm = mat({ color: st.joints, rough: 0.5, ink: 1.5 }); this.joints = [["shR", 1.45], ["shL", 1.45], ["elR", 1.18], ["elL", 1.18], ["hiR", 1.4], ["hiL", 1.4], ["knR", 1.3], ["knL", 1.3], ["anR", 0.95], ["anL", 0.95], ["haR", 0.9], ["haL", 0.9]].map(([n, k]) => [n, ball(b, 0.034 * st.limb * k, jm, 0, 0, 0, { seg: 20, seg2: 14 })]); }
      this.shoeR = ball(b, 1, dark, 0, 0, 0, { seg: 18, seg2: 12 }); this.shoeL = ball(b, 1, dark, 0, 0, 0, { seg: 18, seg2: 12 });
      this.hr = 0.047 * Math.sqrt(st.limb); this.handR = put(b, hg("mitt", this.hr), this.skin); this.handL = put(b, hg("mitt", this.hr), this.skin);
      const H = (this.head = new THREE.Group()), R = (this.R = HEADR * st.head); b.add(H); ball(H, R, this.skin, 0, 0, 0, { seg: 48, seg2: 32, s: [1, 1.06, 0.98] });
      const fg = new THREE.SphereGeometry(R * 1.006, 44, 22, 0, TAU, 0, 1.12), k = R * sin(1.12); fg.rotateX(Math.PI / 2); // the face is a decal, projected from the front
      for (let i = 0, p = fg.attributes.position, uv = fg.attributes.uv; i < p.count; i++) uv.setXY(i, (p.getX(i) / k) * 0.5 + 0.5, (p.getY(i) / k) * 0.5 + 0.5);
      fg.scale(1, 1.06, 0.98); const fm = (this.faceM = new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); faceMark = !!st.mark; faceInk = faceMark ? "#ffffff" : PAL.ink; if (faceMark) { fm.color.set("#000000"); fm.emissive.set(st.mark[0]); fm.emissiveIntensity = st.mark[1]; }
      fm.userData.tag = { value: new THREE.Vector4(0, 0, 0, 0) }; fm.onBeforeCompile = tagMaterial; const fc = new THREE.Mesh(fg, fm); fc.receiveShadow = true; fc.renderOrder = 2; H.add(fc);
      ball(H, 0.03 * st.head, this.skin, 0, -0.016, R, { s: [0.8, 0.95, 0.9], seg: 16 }); // a nose, so the profile reads
      this.dressUp(H, b, has, col, R, mat({ color: spec.hair || HAIRS[this.seed % 5], rough: 0.7, ink: 1.5, bump: st.bump }));
      this.held = {}; this.J = {}; for (const n of ["hip", "mid", "neck", "chest", "shR", "shL", "elR", "elL", "haR", "haL", "hiR", "hiL", "knR", "knL", "anR", "anL", "up", "fwd", "left", "e", "h", "q", "a", "b", "lag"]) this.J[n] = V();
    }
    dressUp(H, b, has, col, R, hair) {
      const C = this.cloth, st = this.st, dk = mat({ color: shade(col, -0.4), rough: 0.85, ink: 1.5 }), navy = mat({ color: "#241d3d", rough: 0.6, ink: 1.5 }), wh = mat({ color: "#fff7e6", rough: 0.8, ink: 1.5 });
      const hatG = (y, tilt) => { const k = grp(H, 0, R * y, -0.008); k.rotation.x = tilt; return k; };
      if (has("scarf")) { this.scarf = new Tube(b, C, 26, 10, false); this.tails = [new Tube(b, C, 14, 8), new Tube(b, C, 14, 8)]; }
      if (has("tie")) this.tie = new Tube(b, has("suit") || has("vest") ? mat({ color: this.spec.tie || "#d9a441", rough: 0.7, ink: 1.5 }) : C, 14, 8);
      if (has("bowtie")) { const k = (this.bow = new THREE.Group()); b.add(k); for (const s of [-1, 1]) cyl(k, 0.006, 0.034, 0.06, dk, s * 0.032, 0, 0, { rz: (s * Math.PI) / 2, seg: 14 }); ball(k, 0.014, dk, 0, 0, 0.005); }
      if (has("cap")) { const k = hatG(0.22, -0.1); ball(k, R * 1.07, C, 0, 0, 0, { cut: Math.PI / 2, seg: 36, s: [1, 0.95, 1] }); ball(k, R * 0.82, dk, 0, 0.004, R * 0.92, { seg: 28, s: [0.95, 0.1, 0.8], rx: 0.14 }); ball(k, 0.016, dk, 0, R, 0); }
      if (has("beanie")) { const k = hatG(0.2, -0.12); ball(k, R * 1.09, C, 0, 0, 0, { cut: Math.PI / 2, seg: 36, s: [1, 1.08, 1] }); ring(k, R * 1.05, 0.03, dk, 0, 0.012, 0, { rx: Math.PI / 2 }); ball(k, 0.045, wh, 0, R * 1.2, 0); }
      if (has("hat")) { const k = hatG(0.62, -0.1); lathe(k, [[0, 0.17], [0.09, 0.175], [0.135, 0.16], [0.15, 0.1], [0.152, 0.02], [0.25, 0.005], [0.255, -0.008], [0.14, -0.012], [0, -0.012]], C, 0, 0, 0); ring(k, 0.151, 0.013, dk, 0, 0.035, 0, { rx: Math.PI / 2 }); }
      if (has("bowler")) { const k = hatG(0.6, -0.08); ball(k, 0.165, C, 0, 0, 0, { cut: Math.PI / 2, s: [1, 0.95, 1] }); lathe(k, [[0.15, 0], [0.235, 0.012], [0.245, 0.03], [0.232, 0.006], [0.15, -0.012]], C, 0, 0, 0); ring(k, 0.164, 0.012, dk, 0, 0.018, 0, { rx: Math.PI / 2 }); }
      if (has("guardcap")) { const k = hatG(0.55, -0.06); lathe(k, [[0, 0.1], [0.16, 0.105], [0.235, 0.085], [0.2, 0.03], [0.185, 0], [0, 0]], C, 0, 0, 0); ring(k, 0.188, 0.016, navy, 0, 0.008, 0, { rx: Math.PI / 2 }); ball(k, 0.15, navy, 0, -0.006, 0.15, { s: [1, 0.1, 0.6] }); ball(k, 0.026, BRASS, 0, 0.055, 0.205, { s: [1, 1.2, 0.4] }); }
      if (has("bun")) { ball(H, R * 1.035, hair, 0, 0.008, -0.022, { cut: 1.78, seg: 40, s: [1.02, 1.06, 1.02], rx: -0.86 }); ball(H, 0.08, hair, 0, R * 1.18, -0.06); }
      if (has("bob")) ball(H, R * 1.09, hair, 0, 0.002, -0.034, { cut: 1.78, seg: 40, s: [1.02, 1.04, 1], rx: -0.62 });
      if (has("bald")) for (const s of [-1, 1]) ball(H, 0.055, hair, s * R * 0.95, -0.01, -0.05, { s: [0.45, 1.1, 1.1] });
      if (has("tuft") || !HEADWEAR.some(has)) [0.35, -0.1, -0.55].forEach((a, i) => pipe(H, [[0, R * 1.02, -0.01], [0.01 + a * 0.05, R * 1.2, -0.02 + i * 0.004], [a * 0.16 + 0.02, R * 1.32 - i * 0.012, 0.02]], 0.0135 * Math.sqrt(st.limb), hair, { seg: 12 }));
      if (has("spikes")) for (let i = 0; i < 7; i++) { const a = -0.9 + i * 0.3; cyl(H, 0.004, 0.034, 0.11, hair, sin(a) * R * 1.12, Math.cos(a) * R * 1.12, -0.03 + (i % 2) * 0.03, { rz: -a, rx: -0.15, seg: 10 }); }
      if (has("curly")) { const q = rng(this.seed + 3); for (let i = 0; i < 26; i++) { const a = q() * TAU, e = 0.15 + q() * 1.35, r = R * 1.02; if (Math.cos(e) < 0.22 && sin(a) > -0.1) continue; ball(H, 0.045 + q() * 0.02, hair, Math.cos(a) * sin(e) * r, Math.cos(e) * r * 1.07, sin(a) * sin(e) * r - 0.02, { seg: 14 }); } }
      if (has("glasses") || has("shades")) { const gm = mat({ color: "#1d1733", rough: 0.4, ink: 0.4 }); for (const s of [-1, 1]) { ring(H, 0.052, 0.0085, gm, s * 0.062, 0.02, R * 0.95 + 0.012, { seg: 28, ry: s * 0.28 }); if (has("shades")) ball(H, 0.052, mat({ color: "#15102a", rough: 0.12, ink: 1.5 }), s * 0.062, 0.02, R * 0.95 + 0.01, { s: [1, 1, 0.2], ry: s * 0.28 }); } cyl(H, 0.007, 0.007, 0.03, gm, 0, 0.026, R * 0.97 + 0.018, { rz: Math.PI / 2, seg: 8 }); }
      if (has("monocle")) ring(H, 0.056, 0.007, BRASS, -0.062, 0.02, R * 0.95 + 0.014, { seg: 28 });
      if (has("moustache")) for (const s of [-1, 1]) ball(H, 0.04, hair, s * 0.032, -0.052, R * 0.96, { s: [1.1, 0.45, 0.5], rz: s * -0.3 });
      if (has("beard")) ball(H, R * 0.72, hair, 0, -0.1, 0.06, { s: [1, 0.75, 0.85] });
      if (has("headphones")) { ring(H, R * 1.12, 0.017, dk, 0, 0.01, -0.01, { arc: Math.PI }); for (const s of [-1, 1]) cyl(H, 0.06, 0.06, 0.045, C, s * R * 1.06, 0, -0.01, { rz: Math.PI / 2 }); }
      if (has("raincoat")) { const c = mat({ color: col, rough: 0.2, env: 1.5, ink: 1.5, double: true, bump: st.bump }), d = mat({ color: "#2b333d", rough: 0.35, ink: 1.5 }); ball(H, R * 1.38, c, 0, -0.01, -0.03, { cut: 2.02, seg: 48, seg2: 30, s: [1.02, 1.06, 1], rx: -1.02 }); ring(H, R * 1.25, 0.024, c, 0, 0.01, R * 0.5, { rx: 0.5, seg: 60 });
        this.btn = [0, 1, 2, 3].map(() => ball(b, 0.021, d, 0, 0, 0, { seg: 14 })); this.pock = [0, 1].map(() => box(b, 0.11, 0.1, 0.02, c, 0, 0, 0, { r: 0.008 })); }
      if (has("watch")) this.watch = ring(b, 0.044, 0.012, BRASS, 0, 0, 0);
    }
    local(w, sc, yaw, lie) { // world point -> figure space
      const q = this.J.q.copy(w).sub(this.g.position).divideScalar(sc), cy = Math.cos(yaw), sy = sin(yaw), x = q.x * cy - q.z * sy, z = q.x * sy + q.z * cy; q.set(x, q.y, z); if (lie > 0.5) { const y = q.y; q.y = -q.z; q.z = y; } return q;
    }
    // once per frame: path -> pose -> IK -> skin
    update(t0) {
      const A = this.A, st = this.st, t = st.fps ? Math.floor(t0 * st.fps + 1e-4) / st.fps : t0, g = this.g, J = this.J; g.visible = !!A && (A.show ? A.show(t) > 0.5 : true); if (!g.visible) return;
      const sc = (A.scale ? A.scale(t) : 1) * this.scaleHint, seed = this.seed, pth = pathAt(this, t), p = poseAt(this, t), W = pth.w, run = pth.mode === "run", ph = pth.phase, sw = sin(ph * Math.PI), cw = Math.cos(ph * Math.PI), yaw = yawAt(this, t, pth), lie = p.lie;
      g.position.copy(pth.pos); g.scale.setScalar(sc); g.rotation.set(0, yaw, 0); this.body.rotation.set((-lie * Math.PI) / 2, 0, 0);
      const breathe = sin(t * 1.9 + seed) * 0.5 + 0.5, idle = (1 - W) * (1 - lie), squash = A.squash ? A.squash(t) : 0, hop = p.hop + (A.hop ? A.hop(t) : 0);
      let hipY = HIP - 0.012 + p.hy - squash * 0.2, lean = p.lean + (pth.acc || 0), hx = p.hx + wob(t * 0.55, seed) * 0.016 * idle, twist = p.twist, side = p.side; g.position.y += hop * sc;
      if (W > 0) { hipY += W * (run ? -0.055 + 0.05 * Math.abs(sin(ph * Math.PI + 0.5)) : -0.034 - 0.018 * Math.cos(ph * TAU)); lean += W * (run ? 0.3 : pth.mode === "sneak" ? 0.28 : 0.07); twist += W * cw * (run ? 0.34 : 0.17); hx += W * sw * 0.018; side += W * sw * 0.03; }
      const sl = SPINE + breathe * 0.004 - squash * 0.04, hz = p.hz; J.hip.set(hx, hipY, hz); J.neck.set(hx - sin(side) * sl, hipY + Math.cos(lean) * Math.cos(side) * sl, hz + sin(lean) * sl); J.mid.set(hx - sin(side) * sl * 0.5, hipY + Math.cos(lean * 0.6) * sl * 0.52, hz + sin(lean * 0.6) * sl * 0.5 - 0.02 - lean * 0.02);
      const up = J.up.subVectors(J.neck, J.mid).normalize(), left = J.left.set(Math.cos(twist), 0, -sin(twist)); left.addScaledVector(up, -left.dot(up)).normalize(); const fwd = J.fwd.crossVectors(left, up).normalize();
      const shW = (this.jac ? 0.112 : this.dress ? 0.092 : 0.078) + (st.limb - 1) * 0.03; J.chest.copy(J.neck).addScaledVector(up, -0.035 + p.sh + breathe * 0.004); J.shR.copy(J.chest).addScaledVector(left, -shW); J.shL.copy(J.chest).addScaledVector(left, shW);
      // hands: the pose, mixed with the arm swing of the gait, or an exact world target (reach)
      const aR = W * (1 - p.busyR), aL = W * (1 - p.busyL), swing = run ? 0.3 : 0.2;
      const hand = (s, x, y, z, a, sg, out) => {
        if (a > 0) { const f = sg * cw; x = run ? lerp(x, sg * 0.16, a) : x; y = lerp(y, run ? -0.2 + f * 0.1 : -0.45 + Math.abs(f) * 0.035, a); z = lerp(z, (run ? 0.1 : 0.04) + f * swing, a); }
        out.copy(J.chest).addScaledVector(left, x).addScaledVector(up, y).addScaledVector(fwd, z); out.y += sin(t * 1.9 + seed + sg) * 0.004; const R = A.reach && A.reach[s]; if (R) { const k = R.k(t); if (k > 0) out.lerp(this.local(R.p(t), sc, yaw, lie), k); }
      };
      hand("R", p.rx, p.ry, p.rz, aR, -1, J.haR); hand("L", p.lx, p.ly, p.lz, aL, 1, J.haL);
      const hint = (x, y, z) => J.h.set(0, 0, 0).addScaledVector(left, x).addScaledVector(up, y).addScaledVector(fwd, z);
      ik(J.shR, J.haR, UPPER, FORE, hint(p.erx, p.ery, lerp(p.erz, -1, aR)), J.elR, J.e); J.haR.copy(J.e); ik(J.shL, J.haL, UPPER, FORE, hint(p.elx, p.ely, lerp(p.elz, -1, aL)), J.elL, J.e); J.haL.copy(J.e);
      // legs: planted feet live in world space and are brought back into the figure's frame
      J.hiR.set(hx - 0.045, hipY, hz); J.hiL.set(hx + 0.045, hipY, hz); const feet = footAt(this, pth), air = clamp(hop * 2.4), lr = this.lr, q = Math.sqrt(st.limb);
      const leg = (f, hi, fx, fy, fz, fp, kn, an, shoe, tube) => {
        let x = fx, y = fy, z = fz, pit = fp; const w = feet.w; if (w > 0) { const F = feet[f], L = this.local(F.p, sc, yaw, 0); x = lerp(x, L.x, w); z = lerp(z, L.z, w); y = lerp(y, F.y, w); pit = lerp(pit, F.pitch, w); }
        y += ANKLE + (feet.lift ? feet.lift[f] : 0) + Math.max(0, sin(pit)) * 0.07 + air * 0.05; pit += air * 0.6;
        J.a.set(x, y, z); ik(hi, J.a, THIGH, SHIN, J.h.set(f ? 0.16 : -0.16, 0, 1), kn, an); tube.set(hi, kn, an, (u) => (st.barrel ? lr * barrel(u) : lr * (this.rain && u > 0.66 ? 1.9 : 1.08 - 0.12 * u)), { soft: st.barrel ? 0.06 : 0.34 });
        shoe.position.set(an.x, an.y - 0.012 - sin(pit) * 0.025, an.z + 0.04 * Math.cos(pit)); shoe.rotation.set(pit, f ? 0.16 : -0.16, 0); shoe.scale.set(0.06 * q, 0.046 * q, 0.108 * q); if (this.rain) shoe.scale.multiplyScalar(1.35);
      };
      leg(0, J.hiR, p.frx, p.fry, p.frz, p.frp, J.knR, J.anR, this.shoeR, this.legR); leg(1, J.hiL, p.flx, p.fly, p.flz, p.flp, J.knL, J.anL, this.shoeL, this.legL);
      // skins
      const sv = this.sleeve, ar = (u) => (st.barrel && !sv ? lr * barrel(u) : this.rain ? lr * (1.9 + 1.25 * u) : sv && u < sv ? lr * (sv > 0.5 ? 1.55 : 1.5) * (1 - u * 0.12) : lr * (1 - 0.14 * u)); const asoft = { soft: st.barrel && !sv ? 0.06 : 0.38 }; this.armR.set(J.shR, J.elR, J.haR, ar, asoft); this.armL.set(J.shL, J.elL, J.haL, ar, asoft); if (this.joints) for (const [n, m] of this.joints) m.position.copy(J[n]);
      const nk = J.b.copy(J.neck).addScaledVector(up, 0.05); this.spine.set(J.hip, J.mid, nk, (u) => (st.barrel ? lr * (u > 0.86 ? 0.9 : 1.25 + 1.1 * smooth((u - 0.15) / 0.5)) : lr * (1.3 + 0.35 * sin(u * Math.PI) - 0.25 * u)), { soft: 0.5, ref: left });
      if (this.top) {
        const lag = this.lag(t, yaw, sc, 0.14), lo = J.a.copy(J.hip); nk.copy(J.neck).addScaledVector(up, 0.012);
        if (this.rain) { lo.y -= 0.4; lo.x += lag.x * 0.6 + sw * W * 0.03; lo.z += lag.z * 0.6 - lean * 0.12; const fl = sin(t * 2.3 + seed) * 0.008; this.top.set(lo, J.mid, nk, (u) => (u < 0.6 ? lerp(0.4 + fl, 0.19, Math.pow(u / 0.6, 0.75)) : lerp(0.19, u > 0.93 ? 0.075 : 0.15, smooth((u - 0.6) / 0.4))), { soft: 0.5, ref: left, ell: 0.86 });
          this.btn.forEach((m, i) => { const q = 0.16 + i * 0.2, r = lerp(0.335, 0.15, Math.pow(q, 0.7)); m.position.lerpVectors(lo, J.neck, q + 0.06).addScaledVector(fwd, r * 0.86 + 0.012); }); this.pock.forEach((m, i) => { m.position.lerpVectors(lo, J.mid, 0.5).addScaledVector(left, (i ? 1 : -1) * 0.15).addScaledVector(fwd, 0.205); m.quaternion.setFromRotationMatrix(_M.makeBasis(left, up, fwd)); m.rotateX(-0.28); }); }
        else if (this.dress) { lo.y -= 0.17; lo.x += lag.x * 0.5 + sw * W * 0.02; lo.z += lag.z * 0.5 - lean * 0.08; this.top.set(lo, J.mid, nk, (u) => (u < 0.5 ? lerp(0.19, 0.086, Math.pow(u * 2, 0.8)) : lerp(0.086, u > 0.9 ? 0.05 : 0.098, smooth(u * 2 - 1))), { soft: 0.5, ref: left, ell: 0.8 }); }
        else { const k = this.jac ? 1 : 0.8; lo.y -= 0.05; lo.x += lag.x * 0.15; lo.z += lag.z * 0.15; this.top.set(lo, J.mid, nk, (u) => k * (u < 0.5 ? lerp(0.118, 0.098, u * 2) : u < 0.86 ? lerp(0.098, 0.128, smooth((u - 0.5) / 0.36)) : lerp(0.128, 0.05, Math.pow((u - 0.86) / 0.14, 1.6))), { soft: 0.5, ref: left, ell: (u) => 0.72 + 0.1 * u, sq: 1 }); }
      }
      // head: the eyes lead, the neck follows
      const R = this.R, lk = lookAt(this, t, yaw, sc), H = this.head, dent = squash * 0.35 + (A.take ? A.take(t) : 0); H.position.copy(J.neck).addScaledVector(up, 0.03 + R * 0.96 - squash * 0.02); H.position.z += 0.012 + sin(lean) * 0.02; H.rotation.order = "YXZ";
      H.rotation.set(lk.pitch + p.hp + lean * 0.25 - (run ? W * 0.12 : 0) + sin(ph * TAU) * 0.02 * W, lk.yaw + p.hyaw + twist * 0.2, p.hr + side * 0.4 + wob(t * 0.6, seed + 4) * 0.025); H.scale.set(1 + dent * 0.5, 1 - dent, 1 + dent * 0.5);
      const m = moodAt(this, t), bl = Math.max(blinkAt(t, seed), lk.blink), ft = faceTexture(m, lk.gx, lk.gy, m.lid > 0.9 ? 0 : bl, A.talk ? this.S.env(t) * A.talk(t) : 0, this.spec.accent ? "#ff7a55" : "#f08a74"), had = this.faceM.map; this.faceM.map = ft; if (faceMark) this.faceM.emissiveMap = ft; if (!had) this.faceM.needsUpdate = true;
      const orient = (o, el, ha, f, kind) => { o.geometry = hg(kind, this.hr); o.position.copy(ha); _t.subVectors(ha, el).normalize(); _n.copy(fwd).addScaledVector(_t, -fwd.dot(_t)); if (_n.lengthSq() < 0.02) _n.copy(up).addScaledVector(_t, -up.dot(_t)); _n.normalize(); _b.crossVectors(_t, _n); o.quaternion.setFromRotationMatrix(_M.makeBasis(_b, _t, _n)); o.scale.set(f, 1, 1); };
      orient(this.handR, J.elR, J.haR, 1, p.$R || "mitt"); orient(this.handL, J.elL, J.haL, -1, p.$L || "mitt"); if (this.watch) { this.watch.position.lerpVectors(J.haL, J.elL, 0.14); this.watch.quaternion.copy(this.handL.quaternion).multiply(_QX); }
      this.trim(t, yaw, sc, up, left, fwd, W); g.updateMatrixWorld(true); this.hold(t);
    }
    lag(t, yaw, sc, d) { const a = pathAt(this, t).pos, b = pathAt(this, t - d).pos, dx = (b.x - a.x) / sc, dz = (b.z - a.z) / sc, cy = Math.cos(yaw), sy = sin(yaw), o = this.J.lag.set(dx * cy - dz * sy, 0, dx * sy + dz * cy); if (o.length() > 0.5) o.setLength(0.5); return o; }
    trim(t, yaw, sc, up, left, fwd, W) { // cloth that hangs: every bead remembers where the body was a moment ago
      const n = this.J.neck, beads = (tb, N) => tb.pts || (tb.pts = Array.from({ length: N }, () => V()));
      if (this.scarf) {
        const ps = beads(this.scarf, 26); ps.forEach((p, i) => { const a = (i / 25) * TAU; p.copy(n).addScaledVector(up, 0.035 + sin(a) * 0.012).addScaledVector(left, Math.cos(a) * 0.078).addScaledVector(fwd, sin(a) * 0.074 + 0.006); }); this.scarf.skin(ps, (u) => 0.04 + sin(u * 19) * 0.0035, { ref: up });
        const wind = this.A.wind ? this.A.wind(t) : 0.1, back = W > 0.1 || Math.abs(wind) > 0.5; // tails stream behind when running
        [[0.05, 0.34, 0.9], [0.085, 0.27, 1.5]].forEach(([x, len, k], q) => { const tb = this.tails[q], pt = beads(tb, 14); tb.m.visible = this.scarf.m.visible = p_lie(this, t) < 0.5; pt.forEach((p, i) => { const u = i / 13, L = this.lag(t, yaw, sc, 0.05 + u * 0.16), fl = (sin(t * 7 - u * 5 + k) * 0.05 + sin(t * 4.1 - u * 3 + k * 2) * 0.04) * u * (0.25 + W + Math.abs(wind) * 1.5), lift = Math.min(1, L.length() * 2.2 + Math.abs(wind));
          p.copy(n).addScaledVector(left, x).addScaledVector(fwd, back ? -0.06 : 0.07 - q * 0.012); p.y += 0.02 - len * u * (1 - lift * 0.72); p.x += L.x * u * 0.9 + fl + wind * u * len * 0.8; p.z += (L.z * 0.9 - lift * len * 0.25) * u + fl * 0.4 + (back ? 0 : (this.top ? 0.07 : 0.03) * sin(Math.min(1, u * 1.6) * 1.57)); }); tb.skin(pt, (u) => 0.036 + 0.012 * u, { ref: left, ell: 0.42 }); });
      }
      if (this.tie) { const ps = beads(this.tie, 14), fr = this.jac ? 0.112 : this.top ? 0.09 : 0.056; ps.forEach((p, i) => { const u = i / 13, L = this.lag(t, yaw, sc, 0.03 + u * 0.1); p.copy(n).addScaledVector(up, -u * 0.27).addScaledVector(fwd, lerp(0.056, fr, smooth(u * 3)) + Math.abs(L.z) * u * 0.4).addScaledVector(left, sin(t * 2.2 + this.seed - u * 2) * 0.008 * u + L.x * u * 0.7); }); this.tie.skin(ps, (u) => (u < 0.12 ? 0.021 : lerp(0.014, 0.034, (u - 0.12) / 0.7) * (u > 0.86 ? 1 - (u - 0.86) * 5.5 : 1)), { ref: left, ell: 0.3 }); }
      if (this.bow) this.bow.position.copy(n).addScaledVector(up, 0.012).addScaledVector(fwd, this.top ? 0.085 : 0.066);
    }
    hold(t) { // props in hands follow the wrist
      const A = this.A; for (const k in this.held) this.held[k].g.visible = false; if (!A.hold) return;
      for (const s of ["R", "L"]) {
        const name = A.hold[s] && A.hold[s](t); if (!name) continue; const key = s + name; if (!this.held[key]) { const i = name.indexOf(":"); this.held[key] = makeProp(this.S, i < 0 ? name : name.slice(0, i), { text: i < 0 ? undefined : name.slice(i + 1), held: true }); }
        const pr = this.held[key], H = s === "R" ? this.handR : this.handL, gr = pr.grip || {}, G = pr.g; G.visible = true; if (gr.hand) H.getWorldQuaternion(G.quaternion); else G.rotation.set(gr.rot ? gr.rot[0] : 0, this.g.rotation.y + (gr.rot ? gr.rot[1] : 0), gr.rot ? gr.rot[2] : 0, "YXZ");
        G.scale.setScalar((gr.scale || 1) * this.scaleHint); H.getWorldPosition(G.position); _p.set(...(gr.at || [0, 0.05, 0.04])).applyQuaternion(gr.hand ? G.quaternion : this.g.quaternion); G.position.add(_p); if (pr.update) pr.update(t, {});
      }
    }
  }
  const _M = new THREE.Matrix4(), _QX = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0));

  // ------------------------------------------------------------------ tracks on a figure: path, feet, yaw, pose, mood, look, blink
  const SPEED = { walk: 1.25, run: 3.5, sneak: 0.8 }, STEP = { walk: 0.5, run: 0.98, sneak: 0.42 };
  function pathAt(f, t) {
    const A = f.A, o = { pos: A.at.clone(), w: 0, phase: 0, mode: "walk", seg: null, acc: 0 }; if (!A.move) return o;
    for (const m of A.move) {
      if (t < m.a) break; const D = m.from.distanceTo(m.to), T = m.b - m.a, u = clamp((t - m.a) / T), r = Math.min(0.28 / T, 0.45), si = m.contIn ? 0 : r, so = m.contOut ? 0 : r, full = 1 - si / 2 - so / 2; // trapezoid speed: soft start, soft stop
      let s = u < si ? (u * u) / (2 * si) : u > 1 - so ? full - ((1 - u) * (1 - u)) / (2 * so) : u - si / 2; s /= full; o.pos.lerpVectors(m.from, m.to, s); if (t > m.b) continue;
      o.w = (m.contIn ? 1 : smooth((t - m.a) / 0.2)) * (m.contOut ? 1 : smooth((m.b - t) / 0.2)); o.mode = m.mode; o.seg = m; o.N = Math.max(1, Math.round(D / f.scaleHint / STEP[m.mode])); o.phase = s * o.N + m.n0; o.D = D;
      o.acc = (m.mode === "run" ? 0.16 : 0.05) * ((m.contIn ? 0 : 1 - smooth((t - m.a) / 0.45)) - (m.contOut ? 0 : 1.6 * (1 - smooth((m.b - t) / 0.4)))); return o;
    }
    return o;
  }
  function footAt(f, pth) { // stance feet do not move in the world; swing feet travel to the next plant
    const out = { w: pth.w, 0: { p: V() }, 1: { p: V() } }, turn = f._turn || 0; if (pth.w <= 0) { if (turn) out.lift = [Math.max(0, sin(turn * TAU)) * 0.05, Math.max(0, -sin(turn * TAU)) * 0.05]; return out; }
    const m = pth.seg, L = pth.D / pth.N, run = m.mode === "run", beta = run ? 0.36 : 0.6, dir = V().subVectors(m.to, m.from).normalize(), side = V(dir.z, 0, -dir.x), ph = pth.phase - m.n0;
    for (const k of [0, 1]) {
      const off = (k + m.n0) % 2, c = (ph + off) / 2, n = Math.floor(c), cf = c - n, plant = (j) => L * (2 * j + beta - off); let s, y = 0, pit = 0;
      if (cf < beta) { s = plant(n); const q = cf / beta; if (q > 0.7) pit = ((q - 0.7) / 0.3) * (run ? 0.8 : 0.5); else if (q < 0.15) pit = -(1 - q / 0.15) * (run ? 0.1 : 0.28); }
      else { const q = (cf - beta) / (1 - beta); s = lerp(plant(n), plant(n + 1), smooth(q) * 0.75 + q * 0.25); y = sin(Math.PI * Math.pow(q, 0.8)) * (run ? 0.26 : m.mode === "sneak" ? 0.17 : 0.085); pit = lerp(run ? 0.95 : 0.5, run ? -0.1 : -0.28, smooth(q * 1.15)); }
      out[k].p.copy(m.from).addScaledVector(dir, s).addScaledVector(side, (k ? 1 : -1) * (run ? 0.05 : 0.07)); out[k].y = y; out[k].pitch = pit;
    }
    return out;
  }
  const p_lie = (f, t) => poseAt(f, t).lie;
  const stepAt = (tr, t) => { let r = null; for (const k of tr) if (t >= k.t - 1e-6) r = k; return r; };
  const wrapPi = (a) => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };
  function yawAt(f, t, pth) { // the mean of the recent past: a turn takes a third of a second and never snaps
    const A = f.A, heading = (m) => Math.atan2(m.to.x - m.from.x, m.to.z - m.from.z);
    const val = (tt) => { const p = pathAt(f, tt), s = A.face && stepAt(A.face, tt), last = A.move && A.move.filter((m) => m.b <= tt).pop(); if (p.seg && !A.strafe) return heading(p.seg); if (s && (!last || s.t >= last.b - 0.6)) return faceYaw(f, s.v, tt); if (last && !A.strafe) return heading(last); return s ? faceYaw(f, s.v, tt) : 0; };
    const y0 = val(t - 0.32); let y = y0; for (let i = 1; i <= 8; i++) y = angLerp(y, val(t - 0.32 + i * 0.045), 0.34); const dd = Math.abs(wrapPi(val(t + 0.04) - y0)); f._turn = dd > 0.35 ? clamp(Math.abs(wrapPi(y - y0)) / dd) : 0; return y;
  }
  function targetOf(f, v, t) { const S = f.S; if (Array.isArray(v)) return v3(v); if (v === "cam") return S.camera.position.clone(); if (v === "up") return pathAt(f, t).pos.add(V(0, 5, 2)); const o = S.actors[v]; if (o && o.A) { const p = pathAt(o, t).pos; p.y += 1.42 * o.scaleHint; return p; } const pr = S.named[v]; return pr ? pr.g.position.clone() : null; }
  function faceYaw(f, v, t) { if (typeof v === "number") return v * D2R; const T = targetOf(f, v, t); if (!T) return 0; const p = pathAt(f, t).pos; return Math.atan2(T.x - p.x, T.z - p.z); }
  function poseAt(f, t) {
    const A = f.A, out = {}, tr = A.pose, get = (k) => (POSE[k.v] || POSE.idle)(t, f.seed, k); let i = 0; while (i < tr.length - 1 && t >= tr[i + 1].t - 0.12) i++;
    const cur = get(tr[i]), prev = i ? get(tr[i - 1]) : cur, D = tr[i].d || 0.42, t0 = tr[i].t - 0.12, kb = i ? EASE.act((t - t0) / D) : 1, kh = i ? EASE.act((t - t0 - 0.05) / D) : 1; // hands arrive after the body
    for (const k in P0) out[k] = lerp(prev[k] ?? P0[k], cur[k] ?? P0[k], k === "lie" ? smooth((t - t0) / D) : HANDKEYS.has(k) ? kh : kb);
    out.busyR = clamp(out.busyR); out.busyL = clamp(out.busyL); const sw = kh > 0.45 ? cur : prev, grab = (s) => (A.hold && A.hold[s] && A.hold[s](t) ? "fist" : "mitt"); out.$R = sw.$R || grab("R"); out.$L = sw.$L || grab("L"); return out;
  }
  function moodAt(f, t) {
    const tr = f.A.mood; let i = 0; while (i < tr.length - 1 && t >= tr[i + 1].t - 0.04) i++; const b = MOOD[tr[i].v] || MOOD.calm; if (!i || t > tr[i].t + 0.3) return b;
    const a = MOOD[tr[i - 1].v] || MOOD.calm, k = EASE.back((t - tr[i].t + 0.04) / 0.2), o = {}; for (const q in b) o[q] = q === "arc" ? (k > 0.5 ? b[q] : a[q]) : lerp(a[q], b[q], k);
    for (const q of ["eh", "ew", "mw"]) o[q] = Math.max(0.02, o[q]); for (const q of ["lid", "ring", "ch", "sw", "mo"]) o[q] = clamp(o[q]); return o;
  }
  function blinkAt(t, seed) { const P = 2.6 + hash(seed) * 1.7, k = Math.floor((t + seed) / P), t0 = k * P - seed + hash(k + seed * 3) * 1.1; let d = Math.abs(t - t0 - 0.09); if (hash(k * 7 + seed) > 0.75) d = Math.min(d, Math.abs(t - t0 - 0.33)); return clamp(1.5 - d / 0.055); }
  function lookAt(f, t, yaw, sc) {
    const A = f.A, o = { yaw: 0, pitch: 0, gx: 0, gy: 0, blink: 0 }, seed = f.seed;
    const one = (v) => { if (v === "ahead" || v == null) return [sin(t * 0.9 + seed) * 0.1, 0.02 + sin(t * 0.7 + seed * 2) * 0.03]; if (v === "around") return [sin(t * 2.1 + seed) * 0.9, sin(t * 1.3 + seed) * 0.12]; const T = targetOf(f, v, t); if (!T) return [0, 0]; const h = f.g.position, dx = T.x - h.x, dz = T.z - h.z; return [wrapPi(Math.atan2(dx, dz) - yaw), -Math.atan2(T.y - (h.y + 1.42 * sc), Math.hypot(dx, dz))]; };
    let a, e; const tr = A.look; if (!tr) a = e = one("ahead"); else { let i = 0; while (i < tr.length - 1 && t >= tr[i + 1].t) i++; const b = one(tr[i].v); a = e = b; if (i) { const p = one(tr[i - 1].v), dt = t - tr[i].t, k = smooth((dt - 0.05) / 0.26), ke = smooth(dt / 0.1); a = [lerp(p[0], b[0], k), lerp(p[1], b[1], k)]; e = [lerp(p[0], b[0], ke), lerp(p[1], b[1], ke)]; if (Math.abs(p[0] - b[0]) > 0.5) o.blink = clamp(1.4 - Math.abs(dt - 0.12) / 0.06); } }
    o.yaw = clamp(a[0] * 0.82, -1.25, 1.25); o.pitch = clamp(a[1] * 0.8, -0.6, 0.6); o.gx = clamp((e[0] - o.yaw) * 1.6, -1, 1); o.gy = clamp(-(e[1] - o.pitch) * 1.6, -1, 1); return o;
  }

  // ------------------------------------------------------------------ props: PROP[name](S, o) -> { g, grip?, update?(t, v) }. v holds the animated keys from episode.js

  const noteMat = () => mat({ tex: ["note"], rough: 0.9, ink: 0.7, tile: 0, double: true });
  function bundle(par, x = 0, y = 0, z = 0, ry = 0, band = PAL.accent) { // one strapped bundle of notes
    const g = grp(par, x, y, z, ry); box(g, 0.26, 0.062, 0.125, { tex: ["stripes", "#a9cf9f", "#6fa57c", 22], rough: 0.95, ink: 0.9, tile: 0.4 }, 0, 0.031, 0, { r: 0.006, rz: 0 });
    for (const s of [1, -1]) { const p = plane(g, 0.256, 0.121, noteMat(), 0, s > 0 ? 0.0635 : -0.0015, 0, { rx: (-s * Math.PI) / 2, fit: 1 }); p.castShadow = false; } box(g, 0.05, 0.066, 0.129, { color: band, rough: 0.8, ink: 0.7 }, 0, 0.031, 0, { r: 0.004 }); return g;
  }

  function notePath(i, t, o) { // position of flying note i at time t
    const h = (k) => hash(i * 3.17 + k * 7.7 + (o.seed || 0)), life = o.life || 2.4, u = ((t / life + h(1)) % 1 + 1) % 1; return { u, h };
  }
  function instanced(par, geo, m, n) { const im = new THREE.InstancedMesh(geo, m, n); im.frustumCulled = false; im.castShadow = im.receiveShadow = true; par.add(im); return im; }
  const _o3 = new THREE.Object3D();
  function bentNote(w = 0.24, h = 0.112) { const g = new THREE.PlaneGeometry(w, h, 8, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.cos((p.getX(i) / w) * Math.PI) * 0.028 + sin(p.getX(i) * 30) * 0.006); g.computeVertexNormals(); return g; }
  const signTex = (o) => { const key = "sign" + JSON.stringify(o); return texCache[key] || (texCache[key] = canvasTex(o.px || 1024, Math.round(((o.px || 1024) * o.h) / o.w), (g, w, h) => {
    g.fillStyle = o.bg || PAL.cream; g.fillRect(0, 0, w, h); if (o.border) { g.strokeStyle = o.border; g.lineWidth = h * 0.035; g.strokeRect(h * 0.05, h * 0.05, w - h * 0.1, h - h * 0.1); } if (o.deco) o.deco(g, w, h);
    const L = String(o.text || "").split("\n"); let fs = (h * (o.fill || 0.74)) / L.length; g.font = `${o.weight || 800} ${fs}px ${FONT}`; const mw = Math.max(...L.map((l) => g.measureText(l).width)); if (mw > w * 0.86) fs *= (w * 0.86) / mw; g.font = `${o.weight || 800} ${fs}px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = o.fg || PAL.ink; L.forEach((l, i) => g.fillText(l, w / 2, h / 2 + (i - (L.length - 1) / 2) * fs * 0.98 + fs * 0.04)); }, { clamp: true })); };
  const texMat = (t, o = {}) => { const m = new THREE.MeshStandardMaterial({ map: t, roughness: o.rough ?? 0.75, side: o.double ? THREE.DoubleSide : THREE.FrontSide }); if (o.glow) { m.emissive.set("#ffffff"); m.emissiveMap = t; m.emissiveIntensity = o.glow; } m.userData.tag = { value: new THREE.Vector4(o.ink ?? 0.5, o.accent ? 1 : 0.43, 0, 1) }; m.onBeforeCompile = tagMaterial; return m; };
  function board(par, w, h, o, x = 0, y = 0, z = 0) { const g = grp(par, x, y, z); box(g, w, h, 0.04, o.frame || { color: "#3a2430", rough: 0.6, ink: 1 }, 0, 0, 0, { r: 0.012 }); plane(g, w - 0.05, h - 0.05, texMat(signTex({ w: w - 0.05, h: h - 0.05, ...o }), o), 0, 0, 0.0215, { fit: 1 }); return g; }
  const G0 = () => new THREE.Group();
  // glowing cone under a lamp (additive, soft edges, no hard rim)
  const CONE_FS = `layout(location = 1) out highp vec4 gInfo; varying vec3 vN, vV; varying vec2 vU; uniform vec3 col; uniform float k;
void main(){ float f = pow(clamp(abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0), 1.6); gl_FragColor = vec4(col * k * f * pow(clamp(vU.y, 0.0, 1.0), 1.7), 1.0); gInfo = vec4(0.0); }`;
  function cone(par, r0, r1, h, color, k, x, y, z, o = {}) {
    const m = new THREE.ShaderMaterial({ uniforms: { col: { value: new THREE.Color(color) }, k: { value: k } }, vertexShader: "varying vec3 vN, vV; varying vec2 vU; void main(){ vU = uv; vN = normalMatrix * normal; vec4 p = modelViewMatrix * vec4(position, 1.0); vV = -p.xyz; gl_Position = projectionMatrix * p; }", fragmentShader: CONE_FS, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide });
    const me = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, 40, 1, true), m); me.position.set(x, y - h / 2, z); if (o.rz) me.rotation.z = o.rz; if (o.rx) me.rotation.x = o.rx; me.renderOrder = 5; me.userData.fx = 1; par.add(me); return me;
  }
  const COIN = { color: "#ffc044", metal: 0.35, rough: 0.32, glow: 0.22, glowColor: "#ff9a2a" };
  const PROP = {
    cash: () => { const g = G0(); bundle(g, 0, -0.03, 0); return { g, grip: { at: [0, 0.02, 0.07], rot: [0.15, 0, 0] } }; },
    cashfan: () => { const g = G0(); for (let i = 0; i < 6; i++) { const p = put(g, bentNote(), noteMat(), 0, 0, i * 0.004); p.geometry.translate(0.1, 0, 0); p.rotation.z = 0.7 + i * 0.3; } return { g, grip: { at: [0, 0.03, 0.05], rot: [-0.1, 0, 0] } }; },
    note: () => { const g = G0(); put(g, bentNote(0.34, 0.16), noteMat()); return { g, grip: { at: [0, 0.06, 0.04], rot: [-0.3, 0, 0] } }; },
    coin: () => { const g = G0(), c = cyl(g, 0.09, 0.09, 0.022, { ...COIN, ink: 1 }, 0, 0, 0, { rx: Math.PI / 2 }); ring(g, 0.078, 0.009, { ...COIN, ink: 0.8 }, 0, 0, 0.011); ring(g, 0.078, 0.009, { ...COIN, ink: 0.8 }, 0, 0, -0.011); box(g, 0.02, 0.09, 0.03, BRASS, 0, 0, 0, { r: 0.004 }); return { g, grip: { at: [0, 0.09, 0.03] } }; },
    stack: (S, o) => { const g = G0(), n = o.n || 6; for (let i = 0; i < n; i++) bundle(g, (hash(i) - 0.5) * 0.02, i * 0.064, (hash(i + 9) - 0.5) * 0.02, (hash(i + 3) - 0.5) * 0.16); return { g, n }; },
    pile: (S, o) => { // a pyramid of bundles; level 0..1 tells how much of it is there
      const g = G0(), items = [], w = o.w || 6, R = rng(o.seed || 4); for (let l = 0; l < w; l++) for (let a = 0; a < w - l; a++) for (let b = 0; b < w - l; b++) if (R() > 0.12 * (l / w)) items.push(bundle(g, (a - (w - l - 1) / 2) * 0.285 + (R() - 0.5) * 0.03, l * 0.064, (b - (w - l - 1) / 2) * 0.15 + (R() - 0.5) * 0.02, (R() - 0.5) * 0.2, R() > 0.8 ? PAL.accent : "#e9d9b0"));
      return { g, update: (t, v) => { const k = v.level ?? 1; items.forEach((b, i) => (b.visible = i < Math.round(items.length * k))); } }; },
    cashrain: (S, o) => { const g = G0(), n = o.n || 60, im = instanced(g, bentNote(0.26 * (o.size || 1), 0.12 * (o.size || 1)), noteMat(), n), A = o.area || [4, 4, 3]; return { g, update: (t, v) => { const amt = v.amount ?? 1; for (let i = 0; i < n; i++) { const { u, h } = notePath(i, t, { life: o.life || 3.2, seed: o.seed }); const up = o.up ? 1 - u : u; _o3.position.set((h(2) - 0.5) * A[0] + sin(t * 2 + i) * 0.16, (1 - up) * A[1], (h(3) - 0.5) * A[2] + sin(t * 1.6 + i * 2) * 0.12); _o3.rotation.set(t * (1.4 + h(4) * 2) + i, t * (h(5) - 0.5) * 3 + i, sin(t * 2.2 + i) * 0.8); _o3.scale.setScalar(i / n < amt ? smooth(Math.min(u, 1 - u) * 9) : 0); _o3.updateMatrix(); im.setMatrixAt(i, _o3.matrix); } im.instanceMatrix.needsUpdate = true; } }; },
    stream: (S, o) => { // notes flying along an arc from a to b
      const g = G0(), n = o.n || 14, im = instanced(g, bentNote(0.26 * (o.size || 1), 0.12 * (o.size || 1)), noteMat(), n), a = v3(o.a || [0, 1, 0]), b = v3(o.b || [2, 1, 0]), H = o.arc ?? 1.2; return { g, update: (t, v) => { const amt = v.amount ?? 1, T = v.t ?? t; for (let i = 0; i < n; i++) { const u = ((T / (o.life || 1.3) + i / n) % 1 + 1) % 1, e = smooth(u); _o3.position.lerpVectors(a, b, e); _o3.position.y += sin(u * Math.PI) * H * (0.8 + hash(i) * 0.4); _o3.position.x += (hash(i + 2) - 0.5) * 0.2; _o3.position.z += (hash(i + 5) - 0.5) * 0.26; _o3.rotation.set(t * 5 + i, t * 3 + i * 2, t * 2); _o3.scale.setScalar(smooth(Math.min(u, 1 - u) * 8) * amt); _o3.updateMatrix(); im.setMatrixAt(i, _o3.matrix); } im.instanceMatrix.needsUpdate = true; } }; },
    coins: (S, o) => { const g = G0(), n = o.n || 24, geo = new THREE.CylinderGeometry(0.07, 0.07, 0.018, 22), im = instanced(g, geo, mat({ ...COIN, ink: 0.8 }), n); return { g, update: (t, v) => { const T = v.t ?? t, amt = v.amount ?? 1, w = o.w || 1.6; for (let i = 0; i < n; i++) { const u = ((T / 1.5 + hash(i)) % 1 + 1) % 1, y = (o.h || 3) * (1 - u * u); _o3.position.set((hash(i + 3) - 0.5) * w, y, (hash(i + 6) - 0.5) * w * 0.6); _o3.rotation.set(t * 6 + i, i, t * 4 + i); _o3.scale.setScalar(i / n < amt && u < 0.97 ? 1 : 0); _o3.updateMatrix(); im.setMatrixAt(i, _o3.matrix); } im.instanceMatrix.needsUpdate = true; } }; },
    moneybag: () => { const g = G0(), m = mat({ tex: ["cloth", "#c99b5d"], rough: 0.95, ink: 1 }); lathe(g, [[0, 0], [0.16, 0.005], [0.23, 0.09], [0.22, 0.2], [0.12, 0.31], [0.055, 0.345], [0.06, 0.37], [0.1, 0.42], [0.085, 0.43], [0, 0.4]], m, 0, 0, 0); ring(g, 0.06, 0.014, { color: PAL.accent, ink: 1 }, 0, 0.35, 0, { rx: Math.PI / 2 }); const T = text3d({ text: "$", size: 0.2, color: "#4a2d18", depth: 0.01, layers: 2, glow: 0, ink: 0, accent: false }); T.position.set(0, 0.17, 0.222); T.rotation.x = -0.1; g.add(T); return { g, grip: { at: [0, -0.4, 0.03] } }; },
    phone: (S, o) => { const g = G0(); box(g, 0.1, 0.19, 0.014, { color: "#1b1830", rough: 0.3, ink: 1 }, 0, 0, 0, { r: 0.007 }); const scr = plane(g, 0.088, 0.175, texMat(canvasTex(256, 512, (c, w, h) => { c.fillStyle = "#dff6f2"; c.fillRect(0, 0, w, h); c.fillStyle = "#1b5a63"; c.fillRect(0, 0, w, 90); c.fillStyle = PAL.accent; c.beginPath(); c.roundRect(28, 360, w - 56, 92, 26); c.fill(); c.fillStyle = "#8fb9b9"; for (let i = 0; i < 4; i++) c.fillRect(30, 130 + i * 48, i % 2 ? 130 : 190, 22); c.fillStyle = "#fff"; c.font = `800 46px ${FONT}`; c.textAlign = "center"; c.fillText(o.text || "SEND", w / 2, 422); }, { clamp: true }), { glow: 1.6 }), 0, 0, 0.0078, { fit: 1 }); scr.castShadow = false; return { g, grip: { at: [0, 0.075, 0.03], rot: [-0.5, Math.PI, 0] } }; },
    ticket: (S, o) => { const g = G0(); plane(g, 0.17, 0.12, texMat(signTex({ w: 0.17, h: 0.12, text: o.text || "1", bg: "#fff3d6", border: PAL.accent, px: 256 }), { double: true }), 0, 0.05, 0, { fit: 1 }); return { g, grip: { at: [0, 0.06, 0.03], rot: [-0.2, 0, 0] } }; },
    paper: (S, o) => { const g = G0(); plane(g, o.w || 0.24, o.h || 0.32, texMat(signTex({ w: o.w || 0.24, h: o.h || 0.32, text: o.text || "LOAN", bg: "#fff3d6", fill: 0.3, px: 360, deco: (c, w, h) => { c.fillStyle = "#b8a888"; for (let i = 0; i < 4; i++) c.fillRect(w * 0.14, h * (0.66 + i * 0.07), w * (i % 2 ? 0.5 : 0.72), h * 0.022); } }), { double: true }), 0, 0.1, 0, { fit: 1 }); return { g, grip: { at: [0, 0.06, 0.04], rot: [-0.25, 0, 0] } }; },
    promise: (S, o) => { // the signed paper: text, a signature, a wax seal with ribbons
      const g = G0(), w = o.w || 0.75, h = o.h || 1, t = canvasTex(900, Math.round((900 * h) / w), (c, W, H) => { const G = c.createLinearGradient(0, 0, 0, H); G.addColorStop(0, "#fff8e4"); G.addColorStop(1, "#f7e6c0"); c.fillStyle = G; c.fillRect(0, 0, W, H); c.strokeStyle = "#c79a4b"; c.lineWidth = 10; c.strokeRect(34, 34, W - 68, H - 68); c.lineWidth = 3; c.strokeRect(52, 52, W - 104, H - 104); c.textAlign = "center"; c.fillStyle = "#3a2430"; c.font = `800 ${W * 0.155}px ${FONT}`; c.fillText(o.text || "PROMISE", W / 2, H * 0.25, W * 0.8); c.font = `700 ${W * 0.062}px ${FONT}`; (o.lines || ["Your money is safe,", "up to $250,000."]).forEach((l, i) => c.fillText(l, W / 2, H * (0.37 + i * 0.075), W * 0.8)); c.fillStyle = "#d9c69a"; for (let i = 0; i < 3; i++) c.fillRect(W * 0.16, H * (0.56 + i * 0.05), W * [0.68, 0.6, 0.64][i], 9); c.strokeStyle = "#26304f"; c.lineWidth = 9; c.lineCap = "round"; c.beginPath(); c.moveTo(W * 0.15, H * 0.83); for (let i = 0; i <= 60; i++) { const u = i / 60; c.lineTo(W * (0.15 + u * 0.38), H * (0.82 + Math.sin(u * 27) * 0.03 * (1 - u * 0.6) - u * 0.02)); } c.stroke(); c.lineWidth = 4; c.beginPath(); c.moveTo(W * 0.14, H * 0.875); c.lineTo(W * 0.56, H * 0.875); c.stroke(); });
      const ge = new THREE.PlaneGeometry(w, h, 1, 30), p = ge.attributes.position; for (let i = 0; i < p.count; i++) { const v = p.getY(i) / h; p.setZ(i, -0.1 * h * (v * v * 4 - 0.4) * 0.5 + (v < -0.42 ? (-(v + 0.42)) * 0.5 * h : 0) + (v > 0.42 ? (v - 0.42) * 0.5 * h : 0)); } ge.computeVertexNormals(); const m = texMat(t, { glow: o.glow ?? 0.35, double: true }); put(g, ge, m, 0, h / 2, 0);
      const s = grp(g, w * 0.27, h * 0.2, 0.05), red = { color: PAL.accent, accent: true, ink: 1, rough: 0.35 }; for (const a of [-0.35, 0.35]) { const r = extrude(s, [[-0.035, 0], [0.035, 0], [0.035, -0.2], [0, -0.165], [-0.035, -0.2]], 0.006, red, 0, 0, -0.012); r.rotation.z = a; } cyl(s, w * 0.13, w * 0.13, 0.03, red, 0, 0, 0, { rx: Math.PI / 2, seg: 28 }); ring(s, w * 0.095, 0.007, { color: "#ffb08a", ink: 0.6 }, 0, 0, 0.016); extrude(s, Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * TAU + Math.PI / 2, r = w * (i % 2 ? 0.03 : 0.068); return [Math.cos(a) * r, sin(a) * r]; }), 0.012, { color: "#ffd796", ink: 0.6 }, 0, 0, 0.01, { bevel: 0.002 });
      return { g }; },
    board: (S, o) => { const g = G0(); board(g, o.w || 2, o.h || 0.6, { text: o.text, bg: o.bg || "#3a1f2c", fg: o.fg || "#ffd796", glow: o.glow ?? 0.8, fill: o.fill ?? 0.7 }, 0, 0, 0); return { g }; },
    cup: () => { const g = G0(); lathe(g, [[0, 0], [0.032, 0], [0.04, 0.1], [0.034, 0.1], [0.028, 0.01]], { color: PAL.cream, ink: 1 }, 0, 0, 0); return { g, grip: { at: [0, 0, 0.05] } }; },
    bags: () => { const g = G0(); [["#e9c46a", 0.05], ["#3c7d84", -0.06]].forEach(([c, x], i) => { box(g, 0.17, 0.2, 0.08, { color: c, ink: 1 }, x, -0.2 - i * 0.02, i * 0.07, { r: 0.006 }); ring(g, 0.045, 0.006, { color: "#2a1d3a" }, x, -0.09 - i * 0.02, i * 0.07, { arc: Math.PI }); }); return { g, grip: { at: [0, 0.02, 0.02] } }; },
    key: () => { const g = G0(); ring(g, 0.06, 0.015, { ...BRASS, ink: 1 }, 0, 0.2, 0); cyl(g, 0.014, 0.014, 0.18, BRASS, 0, 0.07, 0); box(g, 0.06, 0.02, 0.015, BRASS, 0.03, 0, 0); box(g, 0.045, 0.02, 0.015, BRASS, 0.025, 0.04, 0); return { g, grip: { at: [0, 0, 0.03] } }; },
    lantern: () => { const g = G0(); cyl(g, 0.06, 0.07, 0.02, DARKMETAL, 0, 0, 0); cyl(g, 0.05, 0.05, 0.13, { color: "#ffd48a", glow: 3.5, glowColor: "#ffb84d" }, 0, 0.075, 0); cyl(g, 0.02, 0.07, 0.05, DARKMETAL, 0, 0.165, 0); ring(g, 0.045, 0.006, DARKMETAL, 0, 0.22, 0); return { g, grip: { at: [0, -0.24, 0.02] } }; },
    umbrella: (S, o) => { // open 0..1
      const g = G0(), R = o.r || 1, col = o.color || PAL.accent, pole = cyl(g, 0.018, 0.018, R * 1.25, { ...DARKMETAL, ink: 0.8 }, 0, R * 0.62, 0), hook = ring(g, 0.06, 0.018, { color: "#7a4526", ink: 1 }, 0.06, 0, 0, { arc: Math.PI, rz: Math.PI }), top = grp(g, 0, R * 1.25, 0), N = 8, seg = 10, mA = mat({ color: col, rough: 0.7, ink: 1, double: true, accent: !o.color }), mB = mat({ color: PAL.cream, rough: 0.7, ink: 1, double: true }), gs = [];
      for (let p = 0; p < N; p++) { const ge = new THREE.PlaneGeometry(1, 1, seg, seg), me = new THREE.Mesh(ge, p % 2 ? mB : mA); me.castShadow = me.receiveShadow = true; me.frustumCulled = false; top.add(me); gs.push([ge, p]); } ball(top, 0.03, BRASS, 0, 0.05, 0); let last = null;
      const shape = (k) => { if (k === last) return; last = k; const A = lerp(0.1, 1.32, k); for (const [ge, p] of gs) { const q = ge.attributes.position, uv = ge.attributes.uv; for (let i = 0; i < q.count; i++) { const u = uv.getX(i), r = uv.getY(i), az = ((p + u) / N) * TAU, e = r * A, sag = 1 - 0.1 * sin(u * Math.PI) * r * k; q.setXYZ(i, Math.cos(az) * sin(e) * R * sag, (Math.cos(e) - 1) * R * (k < 0.4 ? lerp(8, 0.75, smooth(k / 0.4)) * 0 + 0.75 : 0.75) - (1 - k) * r * R * 0.85, sin(az) * sin(e) * R * sag); } q.needsUpdate = true; ge.computeVertexNormals(); } };
      shape(1); return { g, grip: { at: [0, 0.0, 0.0] }, update: (t, v) => shape(clamp(v.open ?? 1, 0, 1.12)) }; },
    shield: (S, o) => { const g = G0(), s = o.size || 1, P = []; for (let i = 0; i <= 12; i++) { const u = i / 12; P.push([0.5 * (1 - Math.pow(u, 2.6)) * (1 + 0.1 * sin(u * 3)), 0.5 - u * 1.15]); } const pts = [[0, 0.58], ...P, ...P.slice(0, -1).reverse().map((p) => [-p[0], p[1]])].map((p) => [p[0] * s, p[1] * s]); extrude(g, pts, 0.1 * s, { ...BRASS, ink: 1 }, 0, 0, -0.05 * s, { bevel: 0.02 }); extrude(g, pts.map((p) => [p[0] * 0.84, p[1] * 0.84]), 0.1 * s, { color: o.color || "#1d6470", rough: 0.4, ink: 1 }, 0, 0.01, 0, { bevel: 0.015 }); if (o.text) { const T = text3d({ text: o.text, size: 0.3 * s, depth: 0.03, color: PAL.cream }); T.position.set(0, 0.06 * s, 0.12 * s); g.add(T); } return { g }; },
    piggy: () => { const g = G0(), m = mat({ color: "#f2a08c", rough: 0.35, ink: 1 }); ball(g, 0.3, m, 0, 0.36, 0, { s: [1.2, 0.95, 1] }); ball(g, 0.16, m, 0.33, 0.42, 0); cyl(g, 0.07, 0.07, 0.06, { color: "#e58570", ink: 1, rough: 0.4 }, 0.49, 0.4, 0, { rz: Math.PI / 2 }); for (const z of [-0.02, 0.02]) ball(g, 0.012, "#5b1526", 0.522, 0.41, z * 1.3); for (const z of [-1, 1]) { ball(g, 0.02, { color: PAL.ink }, 0.44, 0.5, z * 0.085); const e = cyl(g, 0.002, 0.055, 0.1, m, 0.28, 0.6, z * 0.1, { rz: -0.4, rx: z * 0.5, seg: 12 }); } for (const [x, z] of [[-0.17, -0.14], [-0.17, 0.14], [0.17, -0.14], [0.17, 0.14]]) cyl(g, 0.055, 0.065, 0.16, m, x, 0.08, z); box(g, 0.14, 0.012, 0.025, { color: "#5b1526" }, 0, 0.645, 0); pipe(g, [[-0.35, 0.4, 0], [-0.43, 0.45, 0.02], [-0.42, 0.52, -0.03], [-0.48, 0.5, 0.02]], 0.014, m); return { g }; },
    sign: (S, o) => { const g = G0(), w = o.w || 1.2, h = o.h || 0.5; cyl(g, 0.03, 0.035, 1.3, { color: "#6b4227", ink: 1 }, 0, 0.65, 0); cyl(g, 0.2, 0.24, 0.05, DARKMETAL, 0, 0.025, 0); board(g, w, h, { text: o.text, bg: o.bg || PAL.cream, fg: o.fg || PAL.ink, border: o.border || PAL.accent, glow: o.glow }, 0, 1.35, 0.04); return { g }; },
    plate: (S, o) => { const g = G0(), w = o.w || 0.62, h = o.h || 0.4, boards = []; const b = grp(g); box(b, w, h, 0.05, { color: "#241d3d", rough: 0.5, ink: 1 }, 0, 0, 0, { r: 0.02 }); const T = text3d({ text: String(o.text ?? "1"), size: h * 0.82, color: o.color || PAL.warm, depth: 0.02, layers: 3, glow: 1.1 }); T.position.z = 0.03; b.add(T); return { g, update: (t, v) => { if (v.count != null) T.userData.set(fmtNum(v.count, o.fmt || "#")); } }; }, // take-a-number display
    clock: (S, o) => { const g = G0(), r = o.r || 0.5; cyl(g, r, r, 0.1, { color: "#3a2430", ink: 1 }, 0, 0, 0, { rx: Math.PI / 2, seg: 56 }); cyl(g, r * 0.9, r * 0.9, 0.11, { color: "#fff3d6", ink: 0.6, glow: 0.2 }, 0, 0, 0, { rx: Math.PI / 2, seg: 56 }); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; box(g, 0.02 * (i % 3 ? 1 : 2) * r * 2, 0.09 * r * 2, 0.01, { color: PAL.ink }, sin(a) * r * 0.75, Math.cos(a) * r * 0.75, 0.058, { rz: -a, r: 0.003 }); } const hh = grp(g, 0, 0, 0.066), mh = grp(g, 0, 0, 0.075); box(hh, 0.06 * r * 2, r * 0.5, 0.01, { color: PAL.ink, ink: 0.6 }, 0, r * 0.2, 0, { r: 0.004 }); box(mh, 0.04 * r * 2, r * 0.76, 0.01, { color: PAL.accent, accent: true, ink: 0.6 }, 0, r * 0.32, 0, { r: 0.004 }); ball(g, r * 0.07, BRASS, 0, 0, 0.08); return { g, update: (t, v) => { const H = v.hour ?? 9.5; mh.rotation.z = -H * TAU; hh.rotation.z = (-H / 12) * TAU; } }; },
    calendar: (S, o) => { // pages tear off: page 0..1 lets the top sheet fall
      const g = G0(), w = 1, h = 1.1, top = o.text || "MARCH\n9\n2023", mk = (txt) => texMat(canvasTex(700, 770, (c, W, H) => { const L = txt.split("\n"); c.fillStyle = "#fff6e2"; c.fillRect(0, 0, W, H); c.fillStyle = PAL.accent; c.fillRect(0, 0, W, 190); c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "#fff"; c.font = `800 120px ${FONT}`; c.fillText(L[0], W / 2, 102); c.fillStyle = PAL.ink; c.font = `800 ${L[1].length > 2 ? 250 : 400}px ${FONT}`; c.fillText(L[1], W / 2, 430); if (L[2]) { c.font = `700 92px ${FONT}`; c.fillText(L[2], W / 2, 690); } }, { clamp: true }), { double: true, ink: 1 }); box(g, w + 0.06, h + 0.06, 0.09, { color: "#3a2430", ink: 1 }, 0, 0, -0.06); plane(g, w, h, mk(o.next || top), 0, 0, 0.0, { fit: 1 }); const sheet = grp(g, 0, h / 2, 0.012), sp = plane(sheet, w, h, mk(top), 0, -h / 2, 0, { fit: 1, sy: 10 }); for (const x of [-0.25, 0.25]) ring(g, 0.06, 0.013, METAL, x, h / 2 + 0.02, 0, { ry: Math.PI / 2 });
      const base = sp.geometry.attributes.position.array.slice(); return { g, update: (t, v) => { const k = clamp(v.page ?? 0); sheet.visible = k < 0.98; const p = sp.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const y = base[i * 3 + 1], d = (h / 2 - y) / h; p.setZ(i, d * d * 0.9 * sin(Math.min(k * 2, 1) * 1.57)); p.setY(i, y + d * d * 0.35 * Math.min(1, k * 2)); } p.needsUpdate = true; sp.geometry.computeVertexNormals(); const f = Math.max(0, k - 0.4) / 0.6; sheet.position.set(f * 0.5, h / 2 - f * f * 2.2, 0.012 + f * 0.9); sheet.rotation.z = -f * 0.8; } }; },
    number: (S, o) => { const g = G0(), T = text3d({ text: o.text ?? "", size: o.size || 1, color: o.color || PAL.accent, depth: o.depth, glow: o.glow ?? 0.5, side: o.side, accent: o.accent }); g.add(T); const anchor = o.align; return { g, T, update: (t, v) => { if (v.count != null) T.userData.set(fmtNum(v.count, o.fmt || "#")); T.position.y = o.base === false ? 0 : T.userData.h / 2 - 0.12 * (o.size || 1); if (anchor === "left") T.position.x = T.userData.w / 2; } }; },
    label: (S, o) => { const g = G0(), T = text3d({ text: o.text ?? "", size: o.size || 0.3, color: o.color || PAL.cream, flat: 1, glow: o.glow ?? 0.9, ink: 0.6, accent: false }); g.add(T); return { g, T }; },
    bars: (S, o) => { const g = G0(), D = o.data || [3, 5, 8], mx = o.max || Math.max(...D), H = o.h || 2, w = o.w || 0.5, gap = o.gap || 0.25, bs = D.map((d, i) => { const x = (i - (D.length - 1) / 2) * (w + gap), b = grp(g, x, 0, 0), hi = i === (o.hot ?? D.length - 1), m = box(b, w, 1, w, { color: hi ? PAL.accent : (o.color || "#2f7f86"), rough: 0.5, ink: 1, accent: hi }, 0, 0.5, 0, { r: 0.02 }); const top = text3d({ text: String((o.labels || D)[i]), size: o.ls || 0.26, color: PAL.cream, glow: 0.8, depth: 0.04, layers: 4 }); b.add(top); if (o.names) { const n = text3d({ text: o.names[i], size: 0.2, flat: 1, color: "#bcd6d6", glow: 0.9, ink: 0 }); n.position.set(0, 0.12, w / 2 + 0.2); b.add(n); } return { m, top, h: (d / mx) * H }; }); return { g, update: (t, v) => { const k = (v.grow ?? 1) * (D.length + 1); bs.forEach((b, i) => { const q = EASE.back(clamp((k - i) / 1.6)), h = Math.max(0.01, b.h * q); b.m.scale.y = h; b.m.position.y = h / 2; b.top.position.y = h + 0.2; b.top.visible = q > 0.05; }); } }; },
    line: (S, o) => { const g = G0(), D = o.data || [1, 2, 1.5, 3, 5], W = o.w || 3.4, H = o.h || 1.8, mx = Math.max(...D), pts = D.map((d, i) => V((i / (D.length - 1) - 0.5) * W, (d / mx) * H, 0)), c = new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.3), N = 160, geo = new THREE.TubeGeometry(c, N, 0.035, 10), me = put(g, geo, { color: o.color || PAL.accent, glow: 0.8, accent: true, ink: 1 }), dot = ball(g, 0.085, { color: PAL.cream, glow: 0.7, ink: 1 }, 0, 0, 0); for (let i = 0; i <= 4; i++) box(g, W + 0.3, 0.012, 0.012, { color: "#4d8990", glow: 0.25, ink: 0 }, 0, (i / 4) * H, -0.06); box(g, W + 0.3, 0.04, 0.1, { color: "#e8dcc0", ink: 1 }, 0, -0.02, 0); return { g, update: (t, v) => { const k = clamp(v.grow ?? 1); geo.setDrawRange(0, Math.floor(N * k) * 60); dot.position.copy(c.getPointAt(k)); } }; },
    arrow: (S, o) => { const g = G0(), m = { color: o.color || PAL.accent, accent: true, ink: 1, glow: 0.3 }; extrude(g, [[-0.6, -0.12], [0.2, -0.12], [0.2, -0.3], [0.7, 0], [0.2, 0.3], [0.2, 0.12], [-0.6, 0.12]], 0.12, m, 0, 0, -0.06, { bevel: 0.02 }); return { g }; },
    zzz: () => { const g = G0(), L = [0, 1, 2].map((i) => { const T = text3d({ text: "z", size: 0.3, color: "#cfe9ee", depth: 0.03, layers: 4, glow: 0.8 }); g.add(T); return T; }); return { g, update: (t) => L.forEach((T, i) => { const u = ((t / 2.4 + i / 3) % 1 + 1) % 1; T.position.set(u * 0.35 + sin(u * 7) * 0.06, u * 0.8, 0); T.rotation.z = sin(u * 6) * 0.25; T.scale.setScalar((0.4 + u) * smooth(Math.min(u, 1 - u) * 6)); }) }; },
    moth: () => { const g = G0(), m = mat({ color: "#e9dcc0", rough: 1, ink: 1, double: true }), w = [-1, 1].map((s) => { const k = grp(g); const me = put(k, new THREE.CircleGeometry(0.075, 18), m, s * 0.06, 0, 0, -Math.PI / 2); me.scale.set(1, 0.8, 1); return [k, s]; }); ball(g, 0.018, { color: "#6b5842", ink: 1 }, 0, 0, 0, { s: [1, 1, 3] }); return { g, update: (t) => w.forEach(([k, s]) => (k.rotation.z = s * (0.25 + sin(t * 34) * 0.85))) }; },
    tumbleweed: () => { const g = G0(), q = rng(12), m = mat({ color: "#b08a55", rough: 1, ink: 0.8 }); for (let i = 0; i < 16; i++) { const r = ring(g, 0.24 + q() * 0.06, 0.008, m, 0, 0, 0, { seg: 26, arc: 3 + q() * 3 }); r.rotation.set(q() * 6, q() * 6, q() * 6); } return { g }; },
    barrow: (S, o) => { const g = G0(), m = mat({ color: o.color || "#3c7d84", rough: 0.5, ink: 1 }), b = extrude(g, [[-0.42, 0.62], [0.42, 0.62], [0.3, 0.3], [-0.24, 0.3]], 0.5, m, 0, 0, -0.25, { bevel: 0.015 }); g.children[0].rotation.y = -Math.PI / 2; g.children[0].position.set(0.25, 0, 0); const wh = ring(g, 0.13, 0.04, { color: "#241d3d", ink: 1 }, 0, 0.17, 0.48, { ry: Math.PI / 2 }); for (const s of [-1, 1]) { pipe(g, [[s * 0.2, 0.42, 0.4], [s * 0.2, 0.46, -0.3], [s * 0.2, 0.62, -0.85]], 0.018, { color: "#7a4a2a", ink: 1 }); cyl(g, 0.016, 0.016, 0.34, DARKMETAL, s * 0.2, 0.17, -0.22); } const c = grp(g, 0, 0.5, 0.05, Math.PI / 2); for (let i = 0; i < 13; i++) bundle(c, (hash(i) - 0.5) * 0.36, Math.floor(i / 4) * 0.065, (hash(i + 4) - 0.5) * 0.24, (hash(i + 8) - 0.5) * 1.2); return { g, update: (t, v) => (c.visible = (v.load ?? 1) > 0.5) }; },
    case: (S, o) => { const g = G0(); box(g, 0.9, 1.15, 0.5, { color: "#5a1f2c", rough: 0.5, ink: 1 }, 0, 1.15, 0, { r: 0.03 }); box(g, 0.76, 1.0, 0.02, { color: "#c98a5a", rough: 0.9, glow: 0.35, glowColor: "#ffb765" }, 0, 1.15, 0.245, { r: 0.005 }); const um = PROP.umbrella(S, { r: 0.6 }); um.update(0, { open: 0.0 }); um.g.position.set(-0.03, 0.76, 0.34); g.add(um.g); box(g, 0.9, 0.06, 0.22, { color: "#5a1f2c", rough: 0.5, ink: 1 }, 0, 0.61, 0.33); box(g, 0.9, 0.06, 0.22, { color: "#5a1f2c", rough: 0.5, ink: 1 }, 0, 1.7, 0.33); for (const s of [-1, 1]) box(g, 0.06, 1.1, 0.22, { color: "#5a1f2c", rough: 0.5, ink: 1 }, s * 0.42, 1.15, 0.33); cyl(g, 0.05, 0.05, 0.6, DARKMETAL, 0, 0.3, 0); cyl(g, 0.3, 0.34, 0.06, DARKMETAL, 0, 0.03, 0); plane(g, 0.74, 0.98, { color: "#bfe9ee", alpha: 0.12, rough: 0.05, env: 2 }, 0, 1.15, 0.435); board(g, 0.8, 0.2, { text: o.text || "IN CASE OF PANIC", bg: PAL.cream, fg: "#5a1f2c" }, 0, 1.87, 0.32); return { g }; },
    house: (S, o) => { const g = G0(), c = o.color || "#d98b5f", w = 1.5, h = 1.15, q = rng(strHash(c)); box(g, w, h, 1.3, { tex: ["plain", c], rough: 0.9, ink: 0.9, tile: 1.4 }, 0, h / 2, 0, { r: 0.02 }); extrude(g, [[-w / 2 - 0.14, 0], [w / 2 + 0.14, 0], [0, 0.82]], 1.56, { tex: ["stripes", o.roof || "#3a2c4e", shade(o.roof || "#3a2c4e", -0.3), 12], tile: 0.8, rough: 0.9, ink: 1 }, 0, h, -0.78, { bevel: 0.02 }); box(g, 0.2, 0.6, 0.2, { tex: ["brick", "#8a4a3a"], ink: 1, tile: 0.8 }, 0.42, h + 0.6, -0.2); box(g, 0.34, 0.62, 0.05, { color: "#4a2430", ink: 1 }, -0.36, 0.31, 0.66); ball(g, 0.02, BRASS, -0.25, 0.32, 0.7); for (const [x, y] of [[0.32, 0.62]]) { box(g, 0.48, 0.46, 0.05, { color: PAL.cream, ink: 1 }, x, y, 0.655); box(g, 0.4, 0.38, 0.06, { color: "#ffc871", glow: 2.2, glowColor: "#ffab45", ink: 0.5 }, x, y, 0.655); box(g, 0.025, 0.4, 0.07, PAL.cream, x, y, 0.66); box(g, 0.42, 0.025, 0.07, PAL.cream, x, y, 0.66); } cyl(g, 0.16, 0.16, 0.06, { color: "#ffc871", glow: 1.8, glowColor: "#ffab45", ink: 1 }, 0, h + 0.36, 0.79, { rx: Math.PI / 2 }); for (let i = 0; i < 4; i++) ball(g, 0.14 + q() * 0.06, { color: "#2f6b50", rough: 1, ink: 0.9 }, 0.1 + i * 0.18, 0.1, 0.78, { seg: 14 }); return { g }; },
    tree: (S, o) => { const g = G0(), c = o.color || "#2f6b57", s = o.size || 1; cyl(g, 0.05 * s, 0.08 * s, 0.6 * s, { color: "#5a3a2a", ink: 1 }, 0, 0.3 * s, 0); [[0, 0.95, 0, 0.42], [0.22, 0.75, 0.1, 0.3], [-0.24, 0.78, 0.05, 0.3], [0.02, 1.25, -0.04, 0.28]].forEach((p) => ball(g, p[3] * s, { color: c, rough: 1, ink: 0.9 }, p[0] * s, p[1] * s, p[2] * s, { seg: 20 })); return { g }; },
    chair: () => { const g = G0(), m = { tex: ["wood", "#8a5230", 2], ink: 1, tile: 0.8 }; box(g, 0.46, 0.05, 0.44, m, 0, 0.44, 0); box(g, 0.46, 0.5, 0.04, m, 0, 0.74, -0.2); for (const [x, z] of [[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.18], [0.19, 0.18]]) cyl(g, 0.018, 0.015, 0.44, m, x, 0.22, z); return { g }; },
    desk: () => { const g = G0(), m = { tex: ["wood", "#6e3f28", 3], ink: 1, tile: 1.2 }; box(g, 1.5, 0.06, 0.75, m, 0, 0.74, 0); for (const s of [-1, 1]) box(g, 0.4, 0.7, 0.68, m, s * 0.5, 0.36, 0); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { box(g, 0.34, 0.19, 0.02, { color: "#84502f", ink: 0.8 }, s * 0.5, 0.15 + i * 0.22, 0.345); ball(g, 0.015, BRASS, s * 0.5, 0.15 + i * 0.22, 0.365); } return { g }; },
    plant: (S, o) => { const g = G0(), s = o.size || 1; lathe(g, [[0, 0], [0.14, 0], [0.19, 0.28], [0.2, 0.3], [0.17, 0.3], [0.16, 0.26], [0, 0.26]], { color: "#b5623c", rough: 0.8, ink: 1 }, 0, 0, 0); for (let i = 0; i < 11; i++) { const a = (i / 11) * TAU + hash(i), L = 0.5 + hash(i + 3) * 0.35, pts = [[0, 0.26, 0], [Math.cos(a) * 0.12, 0.26 + L * 0.7, sin(a) * 0.12], [Math.cos(a) * (0.26 + hash(i) * 0.2), 0.26 + L, sin(a) * (0.26 + hash(i) * 0.2)]].map(v3), tb = new Tube(g, mat({ color: i % 2 ? "#2f7a5a" : "#3f9268", rough: 0.6, ink: 0.9 }), 14, 8); tb.skin(new THREE.CatmullRomCurve3(pts).getPoints(13), (u) => 0.012 + 0.05 * sin(Math.pow(u, 0.8) * Math.PI), { ell: 0.2, ref: V(-sin(a), 0, Math.cos(a)) }); } g.scale.setScalar(s); const w = G0(); w.add(g); return { g: w }; },
    spot: (S, o) => { const g = G0(); cone(g, 0.1, o.r || 1.2, o.h || 5, o.color || PAL.warm, o.k || 0.5, 0, o.h || 5, 0); return { g }; },
    door: (S, o) => { const g = G0(); box(g, 1.1, 2.2, 0.12, { color: PAL.cream, ink: 1 }, 0, 1.1, -0.05); const h = grp(g, -0.46, 0, 0.04); box(h, 0.92, 2.06, 0.06, { tex: ["wood", o.color || "#a3482f", 1], ink: 1, tile: 1 }, 0.46, 1.04, 0); ball(h, 0.035, BRASS, 0.82, 1.0, 0.05); for (const y of [0.58, 1.5]) box(h, 0.62, 0.72, 0.02, { color: shade(o.color || "#a3482f", -0.2), ink: 1 }, 0.46, y, 0.03); box(g, 0.94, 2.08, 0.02, { color: "#0c0a1a" }, 0, 1.04, 0.005); return { g, update: (t, v) => (h.rotation.y = -(v.open ?? 0) * 1.9) }; },
    server: (S, o) => { const g = G0(); box(g, 0.8, 2.1, 0.8, { color: "#1a2740", rough: 0.4, metal: 0.4, ink: 1 }, 0, 1.05, 0); const L = []; for (let i = 0; i < 9; i++) { box(g, 0.7, 0.16, 0.02, { color: "#0e1628", rough: 0.4, ink: 0.7 }, 0, 0.22 + i * 0.21, 0.405); for (let k = 0; k < 5; k++) { const m = new THREE.MeshStandardMaterial({ color: "#000", emissive: k === 4 ? PAL.accent : "#5fe0d0" }); m.userData.tag = { value: new THREE.Vector4(0, 0.4, 0, 1) }; m.onBeforeCompile = tagMaterial; put(g, new THREE.BoxGeometry(0.03, 0.03, 0.01), m, -0.28 + k * 0.07, 0.22 + i * 0.21, 0.42); L.push([m, i * 5 + k]); } } return { g, update: (t) => L.forEach(([m, i]) => (m.emissiveIntensity = hash(Math.floor(t * 7 + hash(i) * 9) + i * 13) > 0.45 ? 4 : 0.3)) }; },
  };

  // the cat faces +z; its legs follow the distance it has moved, so the paws do not slide
  PROP.cat = (S, o) => {
    const g = new THREE.Group(), col = o.color || "#e0862f", I = 1.5, bump = S.style.bump, body = S.style.mode === 2 ? S.style.body : S.style.mode === 5 || S.style.mode === 6 || S.style.mode === 1 ? "#ffffff" : col, F = { color: body, rough: 0.85, ink: I, bump }, D = { color: S.style.mode === 2 ? S.style.body : shade(col, -0.4), rough: 0.85, ink: I }, W = { color: S.style.mode === 2 ? S.style.body : "#fff3df", rough: 0.85, ink: I }, B = grp(g, 0, 0.27, 0);
    ball(B, 1, F, 0, 0, 0, { s: [0.088, 0.092, 0.2], seg: 32 }); ball(B, 1, F, 0, 0.012, 0.11, { s: [0.08, 0.09, 0.1] }); ball(B, 1, W, 0, -0.028, 0.14, { s: [0.062, 0.07, 0.085] }); for (const z of [-0.1, -0.03, 0.04]) { const r = ring(B, 1, 0.1, D, 0, 0.004, z, { seg: 30, arc: Math.PI }); const k = 0.092 * Math.sqrt(1 - (z / 0.2) ** 2); r.scale.set(k, k * 1.04, 0.1); }
    const H = grp(B, 0, 0.12, 0.2); ball(H, 1, F, 0, 0, 0, { s: [0.095, 0.085, 0.085], seg: 32 }); ball(H, 1, W, 0, -0.03, 0.062, { s: [0.046, 0.032, 0.034] }); ball(H, 0.012, { color: "#d8546a", ink: 0.4 }, 0, -0.012, 0.095);
    for (const q of [-1, 1]) { cyl(H, 0.002, 0.036, 0.08, F, q * 0.056, 0.088, -0.005, { seg: 14, rz: -q * 0.28 }); const gl = { color: S.style.mode === 2 ? "#ffe9b8" : "#1d1733", ink: 0.3, glow: S.style.mark ? S.style.mark[1] : 0 }; ball(H, 1, gl, q * 0.037, 0.012, 0.075, { s: [0.014, 0.021, 0.012] }); ball(H, 0.005, { color: "#ffffff", glow: 1, ink: 0 }, q * 0.037 + 0.004, 0.02, 0.087); for (const a of [-0.12, 0.12]) pipe(H, [[q * 0.03, -0.025, 0.08], [q * 0.13, -0.03 + a * 0.2, 0.075]], 0.0022, { color: "#fff3df", ink: 0 }, { seg: 4, rs: 5 }); }
    const cl = ring(B, 0.066, 0.015, { color: o.collar || "#e0262b", rough: 0.7, ink: I, accent: true }, 0, 0.055, 0.165, { rx: 1.1, seg: 30 }); ball(B, 0.018, { ...BRASS, ink: 1 }, 0, 0.0, 0.222);
    const legs = [[-0.045, 0.13, 0], [0.045, 0.13, 0.5], [-0.045, -0.12, 0.75], [0.045, -0.12, 0.25]].map(([x, z, ph]) => { const a = grp(B, x, -0.03, z), k = grp(a, 0, -0.115, 0); cyl(a, 0.024, 0.02, 0.12, F, 0, -0.057, 0, { seg: 14 }); ball(a, 0.021, F, 0, -0.115, 0, { seg: 12 }); cyl(k, 0.019, 0.016, 0.1, F, 0, -0.05, 0, { seg: 14 }); ball(k, 1, W, 0, -0.108, 0.012, { s: [0.024, 0.018, 0.034], seg: 14 }); return { a, k, ph }; });
    const tail = new Tube(B, mat(F), 18, 10), tp = Array.from({ length: 18 }, () => V()); let x0 = null;
    return { g, update(t, v) { const p = g.position; if (!x0) x0 = p.clone(); const d = (p.x - x0.x) * Math.sin(g.rotation.y) + (p.z - x0.z) * Math.cos(g.rotation.y), st = 0.36 * (o.scale && !Array.isArray(o.scale) ? o.scale : 1), c = d / st, w = v.walk ?? 1;
      legs.forEach((L) => { const q = (((c + L.ph) % 1) + 1) % 1, sw = q < 0.6 ? lerp(0.42, -0.42, q / 0.6) : lerp(-0.42, 0.42, smooth((q - 0.6) / 0.4)), li = q < 0.6 ? 0 : sin(((q - 0.6) / 0.4) * Math.PI); L.a.rotation.x = -sw * w - li * 0.35 * w; L.k.rotation.x = li * 1.0 * w; }); B.position.y = 0.27 + Math.abs(sin(c * TAU)) * 0.008 * w; B.rotation.z = sin(c * TAU) * 0.03 * w;
      H.rotation.set(-0.05 + sin(c * TAU * 2) * 0.03 * w, (v.turn ?? 0) * D2R, (v.tilt ?? 0) * D2R); tp.forEach((q, i) => { const u = i / 17; q.set(sin(t * 3 - u * 3.2) * 0.07 * u, 0.02 + 0.36 * Math.pow(u, 0.85), -0.18 - 0.1 * sin(u * 2.6) + 0.03 * u); }); tail.skin(tp, (u) => 0.021 - 0.006 * u); } };
  };
  PROP.rain = (S, o) => { const n = o.n || 320, [w, h, d] = o.area || [8, 5, 6], g = new THREE.Group(), im = instanced(g, new THREE.CylinderGeometry(0.0035, 0.0035, 0.3, 5), mat({ color: "#cfeaf8", glow: 0.5, alpha: 0.4, ink: 0 }), n), m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0.1)), one = V(1, 1, 1); im.castShadow = false;
    return { g, update(t) { for (let i = 0; i < n; i++) { const sp = 6.5 + hash(i) * 2.5, y = h - ((t * sp + hash(i + 50) * h) % h); m.compose(_p.set((hash(i * 1.7) - 0.5) * w + y * -0.1, y, (hash(i * 2.3 + 9) - 0.5) * d), q, one); im.setMatrixAt(i, m); } im.instanceMatrix.needsUpdate = true; } }; };
  function makeProp(S, name, o = {}) { const f = PROP[name]; if (!f) throw new Error(`stick3d: unknown prop "${name}". Known: ${Object.keys(PROP).join(", ")}`); const p = f(S, o); S.root.add(p.g); return p; }
  function fmtNum(v, f) { // "#" 1,234  "$#" money  "#B" any suffix  "#.0" decimals
    const dm = f.match(/#(\.0+)?/), dec = dm && dm[1] ? dm[1].length - 1 : 0; return f.replace(/#(\.0+)?/, Number(v).toFixed(dec).replace(/\B(?=(\d{3})+(?!\d))/g, ","));
  }

  // ------------------------------------------------------------------ atmosphere helpers
  const WOOD = { tex: ["wood", "#6a3b26", 3], rough: 0.5, tile: 1.6, ink: 0.7 }, WOODD = { tex: ["wood", "#43231b", 3], rough: 0.5, tile: 1.6, ink: 0.7 };
  function skyDome(par, top, low, o = {}) {
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { a: { value: new THREE.Color(top) }, b: { value: new THREE.Color(low) }, st: { value: o.stars ?? 1 }, mo: { value: v3(o.moon || [0.45, 0.42, -0.8]).normalize() }, mk: { value: o.moonK ?? 1 }, t: { value: 0 }, cl: { value: o.clouds ?? 0.5 } },
      vertexShader: "varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }",
      fragmentShader: `layout(location = 1) out highp vec4 gInfo; varying vec3 d; uniform vec3 a, b, mo; uniform float st, mk, t, cl;` + NOISE_GLSL + `
void main(){ vec3 n = normalize(d); float h = clamp(n.y, 0.0, 1.0); vec3 c = mix(b, a, pow(h, 0.55)); vec2 q = n.xz / (abs(n.y) + 0.25);
  float s = step(0.9965, h21(floor(q * 70.0))) * st * smoothstep(0.08, 0.4, h); vec2 f = fract(q * 70.0) - 0.5; c += s * smoothstep(0.16, 0.0, dot(f, f)) * vec3(0.9, 0.95, 1.0) * (0.5 + 0.5 * h21(floor(q * 70.0) + 9.0));
  float g = dot(n, mo); c += mk * (smoothstep(0.9972, 0.9978, g) * vec3(1.0, 0.95, 0.8) * 1.6 + pow(max(g, 0.0), 90.0) * vec3(0.35, 0.42, 0.5) * 0.6);
  float k = smoothstep(0.45, 0.8, fbm(q * 1.3 + vec2(t * 0.012, 0.0))) * cl * smoothstep(0.02, 0.3, h); c = mix(c, b * 1.35 + 0.02, k * 0.55); gl_FragColor = vec4(c, 1.0); gInfo = vec4(0.5, 0.5, 0.0, 0.0); }` });
    const me = new THREE.Mesh(new THREE.SphereGeometry(50, 40, 24), m); me.renderOrder = -10; me.frustumCulled = false; me.userData.fx = 1; par.add(me); me.onBeforeRender = (r, s, c) => {}; return m;
  }
  function dust(par, n, area, at, color = "#ffd9a0", size = 0.022) { // drifting motes
    const g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), s = new Float32Array(n), q = rng(n); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) p[i * 3 + k] = (q() - 0.5) * area[k] + at[k]; s[i] = q(); } g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("s", new THREE.BufferAttribute(s, 1));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { t: { value: 0 }, c: { value: new THREE.Color(color) }, z: { value: size }, H: { value: 1080 } },
      vertexShader: "attribute float s; uniform float t, z, H; varying float k; void main(){ vec3 p = position + vec3(sin(t * 0.3 + s * 40.0), sin(t * 0.22 + s * 71.0) , cos(t * 0.26 + s * 23.0)) * 0.22; vec4 v = modelViewMatrix * vec4(p, 1.0); k = (0.35 + 0.65 * sin(t * (0.6 + s) + s * 90.0) * 0.5 + 0.3) * smoothstep(0.6, 1.8, -v.z); gl_Position = projectionMatrix * v; gl_PointSize = clamp(z * (0.5 + s) * H / -v.z, 1.0, 26.0); }",
      fragmentShader: "layout(location = 1) out highp vec4 gInfo; uniform vec3 c; varying float k; void main(){ vec2 q = gl_PointCoord - 0.5; float a = smoothstep(0.25, 0.0, dot(q, q)); gl_FragColor = vec4(c * a * k * 0.55, 1.0); gInfo = vec4(0.0); }" });
    const pt = new THREE.Points(g, m); pt.frustumCulled = false; pt.renderOrder = 6; pt.userData.fx = 1; par.add(pt); return m;
  }
  function arch(w, h) { const s = [], r = w / 2; s.push([-r, 0], [r, 0]); for (let i = 0; i <= 16; i++) { const a = (i / 16) * Math.PI; s.push([Math.cos(a) * r, h - r + sin(a) * r]); } return s; }
  function column(par, x, z, h, r, m) { const g = grp(par, x, 0, z), N = 72, prof = [[r * 1.02, 0.34], [r, 0.4], [r * 0.97, h * 0.5], [r * 0.88, h - 0.42]], ge = new THREE.LatheGeometry(prof.map((p) => new THREE.Vector2(p[0], p[1])), N), p = ge.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 - 0.055 * Math.pow(Math.abs(sin(a * 9)), 0.7); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } ge.computeVertexNormals(); put(g, ge, m);
    box(g, r * 3, 0.16, r * 3, m, 0, 0.08, 0, { r: 0.02 }); lathe(g, [[r * 1.42, 0.16], [r * 1.46, 0.22], [r * 1.3, 0.27], [r * 1.12, 0.3], [r * 1.22, 0.34], [r, 0.38]], m, 0, 0, 0); lathe(g, [[r * 0.88, h - 0.44], [r, h - 0.4], [r * 0.94, h - 0.36], [r * 1.3, h - 0.2], [r * 1.36, h - 0.16]], m, 0, 0, 0); box(g, r * 3, 0.16, r * 3, m, 0, h - 0.08, 0, { r: 0.02 }); return g; }
  function lampPost(par, x, z, o = {}) { const g = grp(par, x, 0, z, o.ry || 0), m = { ...DARKMETAL, ink: 0.9 }; lathe(g, [[0.17, 0], [0.17, 0.1], [0.1, 0.18], [0.06, 0.5], [0.045, 0.6], [0.035, 3.0]], m, 0, 0, 0, { seg: 20 }); pipe(g, [[0, 2.95, 0], [0, 3.35, 0], [0.28, 3.58, 0], [0.56, 3.45, 0]], 0.028, m); cyl(g, 0.05, 0.2, 0.15, m, 0.56, 3.36, 0); ball(g, 0.105, { color: "#ffd99a", glow: 9, glowColor: "#ffb45c", ink: 0 }, 0.56, 3.25, 0); cone(g, 0.14, 1.5, 3.2, "#ffb45c", 0.2, 0.56, 3.24, 0); return g; }
  function facade(par, x, z, w, h, o) { // a city building with lit windows, a cornice and a shop floor
    const g = grp(par, x, 0, z, o.ry || 0); box(g, w, h, 3, { tex: [o.mat || "brick", o.color], rough: 0.95, tile: o.tile || 1.6, ink: 0.8, bump: ["brick", 0.4] }, 0, h / 2, -1.5, { r: 0.02 }); box(g, w + 0.24, 0.22, 0.36, { color: shade(o.color, -0.35), ink: 1 }, 0, h - 0.1, 0.06); box(g, w + 0.1, 0.12, 0.24, { color: shade(o.color, -0.35), ink: 1 }, 0, 2.95, 0.06);
    const nx = Math.max(2, Math.round(w / 1.1)), q = rng(strHash(o.color) + Math.round(x * 10)), dy = 1.5; for (let y = 3.75; y < h - 0.8; y += dy) for (let i = 0; i < nx; i++) { const wx = (i - (nx - 1) / 2) * (w / nx), lit = q() < (o.lit ?? 0.45), c = ["#ffc671", "#ffb057", "#ffd796", "#9fd8d8"][Math.floor(q() * 3.4)]; box(g, 0.62, 0.95, 0.1, { color: shade(o.color, 0.35), ink: 1 }, wx, y, 0.02); box(g, 0.5, 0.82, 0.1, lit ? { color: c, glow: 1.5, glowColor: c, ink: 0.4 } : { color: "#16283c", rough: 0.15, env: 1.6, ink: 0.4 }, wx, y, 0.035); box(g, 0.5, 0.03, 0.12, { color: shade(o.color, 0.35), ink: 0 }, wx, y + 0.05, 0.04); box(g, 0.74, 0.07, 0.2, { color: shade(o.color, 0.2), ink: 1 }, wx, y - 0.5, 0.08); }
    if (o.shop) { const c = o.shop.glow || "#ffc671"; box(g, w * 0.62, 1.7, 0.1, { color: "#2a1d2c", ink: 1 }, -w * 0.14, 1.35, 0.03); box(g, w * 0.58, 1.56, 0.1, { color: c, glow: 1.7, glowColor: c, ink: 0.4 }, -w * 0.14, 1.35, 0.05); for (let i = -1; i <= 1; i++) box(g, 0.05, 1.6, 0.12, { color: "#2a1d2c" }, -w * 0.14 + i * w * 0.19, 1.35, 0.06); for (let i = 0; i < 7; i++) { const bx = -w * 0.14 + (i - 3) * w * 0.078; ball(g, 0.1 + q() * 0.08, { color: ["#3c7d84", "#8f4f63", "#3a2c4e"][i % 3], ink: 0.6 }, bx, 0.75, 0.12, { seg: 14 }); } box(g, w * 0.2, 2.1, 0.1, { color: shade(o.shop.awn || PAL.teal, -0.2), ink: 1 }, w * 0.33, 1.05, 0.04); box(g, w * 0.13, 1.1, 0.1, { color: c, glow: 1.2, glowColor: c }, w * 0.33, 1.35, 0.06); const aw = awning(g, w * 0.96, o.shop.awn || PAL.teal); aw.position.set(0, 2.5, 0.06); if (o.shop.text) board(g, w * 0.7, 0.36, { text: o.shop.text, bg: "#2a1d2c", fg: "#ffd796", glow: 0.7 }, 0, 2.72, 0.2); }
    return g;
  }
  function awning(par, w, col, depth = 0.8, drop = 0.42) { const g = grp(par), n = Math.max(5, Math.round(w / 0.36)), a = mat({ color: col, rough: 0.85, ink: 1, double: true }), b = mat({ color: PAL.cream, rough: 0.85, ink: 1, double: true }), L = Math.hypot(depth, drop), ang = Math.atan2(drop, depth); for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * (w / n), M = i % 2 ? b : a, s = put(g, new THREE.BoxGeometry(w / n, 0.02, L), M, x, -drop / 2, depth / 2, ang); const f = put(g, new THREE.CircleGeometry(w / n / 2, 16, Math.PI, Math.PI), M, x, -drop, depth); } return g; }
  function stanchions(par, pts) { const pole = (x, z) => { cyl(par, 0.15, 0.17, 0.04, { ...BRASS, ink: 0.8 }, x, 0.02, z); cyl(par, 0.022, 0.022, 0.9, { ...BRASS, ink: 0.8 }, x, 0.46, z); ball(par, 0.045, { ...BRASS, ink: 0.8 }, x, 0.94, z); }; pts.forEach((p, i) => { pole(...p); if (i) { const a = pts[i - 1]; pipe(par, [[a[0], 0.84, a[1]], [(a[0] + p[0]) / 2, 0.62, (a[1] + p[1]) / 2], [p[0], 0.84, p[1]]], 0.028, { color: "#7c2138", rough: 0.9, ink: 1 }, { seg: 20 }); } }); }

  // ------------------------------------------------------------------ sets: build(g, S) -> update(t, v). light: see applyLight
  const VAULT = { x: 4.1, y: 1.72, r: 1.42, z: -6 };
  function buildBank(g, S) {
    floor(g, 26, 34, { tex: ["checker", "#e7dcc6", "#1b3c44", "#8d7f6a"], rough: 0.28, tile: 2, ink: 0, refl: [0.5, 0, 0.006, 1.6] }, 0, -1); const wallC = "#23596e", marb = { tex: ["marble", "#d9cdb6", "#8d7a66"], rough: 0.4, tile: 3, ink: 0.8 };
    // back wall with a round hole for the vault
    const sh = new THREE.Shape(); sh.moveTo(-9, 0); sh.lineTo(9, 0); sh.lineTo(9, 7); sh.lineTo(-9, 7); sh.closePath(); const ho = new THREE.Path(); ho.absarc(VAULT.x, VAULT.y, VAULT.r + 0.02, 0, TAU); sh.holes.push(ho); const wm = mat({ tex: ["plain", wallC], rough: 0.95, ink: 0.6, tile: 3 }); put(g, boxUV(new THREE.ExtrudeGeometry(sh, { depth: 0.5, bevelEnabled: false, curveSegments: 64 }), 3), wm, 0, 0, VAULT.z - 0.5);
    for (const s of [-1, 1]) { const w = box(g, 0.4, 7, 26, { tex: ["plain", wallC], rough: 0.95, ink: 0.5, tile: 3 }, s * 8, 3.5, 4); } box(g, 17, 0.4, 24, { tex: ["plain", "#173d43"], tile: 3, ink: 0.5 }, 0, 6.7, 3); for (let i = 0; i < 5; i++) box(g, 16, 0.35, 0.4, WOODD, 0, 6.35, -4.5 + i * 4);
    box(g, 11.2, 1.15, 0.1, WOOD, -3.3, 0.58, VAULT.z + 0.05); box(g, 2.2, 1.15, 0.1, WOOD, 6.9, 0.58, VAULT.z + 0.05); box(g, 11.2, 0.1, 0.18, WOODD, -3.3, 1.18, VAULT.z + 0.08); box(g, 16, 0.3, 0.3, marb, 0, 5.6, VAULT.z + 0.12); for (let i = 0; i < 9; i++) box(g, 0.9, 0.7, 0.04, WOODD, -8.3 + i * 1.22, 0.6, VAULT.z + 0.11);
    for (const z of [-3.4, 0.8, 5]) for (const s of [-1, 1]) column(g, s * 6.1, z, 5.6, 0.34, mat(marb));
    // arched windows on the left, with light falling in
    for (const [i, z] of [-1.3, 2.9, 7].entries()) { const k = grp(g, -7.78, 1.5, z, Math.PI / 2); extrude(k, arch(1.9, 3.5), 0.1, marb, 0, -0.14, 0, { bevel: 0.03 }); extrude(k, arch(1.6, 3.2), 0.06, { color: "#ffd9a0", glow: 2.6, glowColor: "#ffb86b", ink: 0.3 }, 0, 0, 0.1, { bevel: 0.005 }); box(k, 0.06, 3.2, 0.05, WOODD, 0, 1.6, 0.2); for (const y of [0.8, 1.6, 2.4]) box(k, 1.6, 0.05, 0.05, WOODD, 0, y, 0.2); }
    // teller counter with brass grilles
    const c = grp(g, -1.6, 0, -2.9); box(c, 7.2, 1.0, 0.8, WOOD, 0, 0.5, 0); box(c, 7.5, 0.07, 1.0, marb, 0, 1.03, 0.02, { r: 0.025 }); for (let i = 0; i < 7; i++) { box(c, 0.84, 0.66, 0.03, WOODD, -3.06 + i * 1.02, 0.5, 0.41); box(c, 0.7, 0.52, 0.04, { color: "#7c4a30", rough: 0.5, ink: 0.8 }, -3.06 + i * 1.02, 0.5, 0.415); } const plates = [];
    for (let i = 0; i < 3; i++) { const x = -2.4 + i * 2.4; for (const s of [-1, 1]) box(c, 0.12, 1.5, 0.14, WOOD, x + s * 0.92, 1.8, 0); box(c, 2.0, 0.34, 0.2, WOOD, x, 2.6, 0); for (let k = 0; k < 13; k++) if (Math.abs(k - 6) > 3.4) cyl(c, 0.011, 0.011, 1.35, { ...BRASS, ink: 0.5 }, x + (k - 6) * 0.135, 1.75, 0, { seg: 8 }); const ar = ring(c, 0.5, 0.016, { ...BRASS, ink: 0.6 }, x, 1.95, 0, { arc: Math.PI }); for (const y of [2.42]) box(c, 1.72, 0.03, 0.03, BRASS, x, y, 0); const p = PROP.plate(S, { text: String(i + 1), w: 0.52, h: 0.3 }); p.g.position.set(x, 2.62, 0.14); c.add(p.g); plates.push(p);
      if (i === 1) continue; const L = grp(c, x + 0.74, 1.07, 0.3); cyl(L, 0.07, 0.08, 0.02, { ...BRASS, ink: 0.7 }, 0, 0.01, 0); cyl(L, 0.01, 0.01, 0.28, BRASS, 0, 0.15, 0); const sh2 = cyl(L, 0.055, 0.055, 0.24, { color: "#2f8f6b", glow: 0.9, glowColor: "#1f7f5c", rough: 0.2, ink: 0.8 }, 0, 0.3, 0.03, { rz: Math.PI / 2, seg: 24 }); }
    const T = text3d({ text: "BANK", size: 1.05, color: "#e6b04a", side: "#6b4312", depth: 0.12, glow: 0.35, accent: false }); T.position.set(-1.6, 4.35, VAULT.z + 0.16); g.add(T); const ck = PROP.clock(S, { r: 0.42 }); ck.g.position.set(-5.2, 4.2, VAULT.z + 0.12); g.add(ck.g);
    for (const [x, z] of [[-3.4, 0.6], [0.6, 0.6], [4.3, -1.2], [-3.4, 4.6], [1.4, 4.6]]) { cyl(g, 0.012, 0.012, 1.9, DARKMETAL, x, 5.5, z); cyl(g, 0.05, 0.12, 0.1, { ...BRASS, ink: 0.7 }, x, 4.6, z); ball(g, 0.24, { color: "#ffe3b5", glow: 3.2, glowColor: "#ffc27a", ink: 0.4 }, x, 4.36, z); }
    stanchions(g, [[-0.95, -1.3], [-0.95, 0.5], [-0.95, 2.3], [-0.95, 4.1]]); stanchions(g, [[-2.25, -1.3], [-2.25, 0.5], [-2.25, 2.3], [-2.25, 4.1]]); const rug = floor(g, 1.25, 7.4, { tex: ["stripes", "#5b2440", "#4d1d36", 5], rough: 1, tile: 1.2, ink: 0 }, -1.6, 1.4, 0.012); const pl = PROP.plant(S, { size: 1.7 }); pl.g.position.set(6.4, 0, -5.2); g.add(pl.g); const p2 = PROP.plant(S, { size: 1.5 }); p2.g.position.set(-6.9, 0, -5.1); g.add(p2.g);
    // vault: steel ring, door on a hinge, room behind it lined with deposit boxes
    const vx = VAULT.x, vy = VAULT.y, vz = VAULT.z, R = VAULT.r, steel = { ...METAL, ink: 1 }, sd = { color: "#6d7c88", metal: 0.85, rough: 0.38, ink: 1 }; ring(g, R + 0.14, 0.17, steel, vx, vy, vz + 0.04, { seg: 72 }); for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; ball(g, 0.045, BRASS, vx + Math.cos(a) * (R + 0.14), vy + sin(a) * (R + 0.14), vz + 0.2, { seg: 12 }); }
    put(g, new THREE.CylinderGeometry(R + 0.02, R + 0.02, 0.62, 64, 1, true), mat({ ...sd, double: true }), vx, vy, vz - 0.25, Math.PI / 2); const D = grp(g, vx - R, vy, vz + 0.12), d = grp(D, R, 0, 0); const F = cyl(d, R - 0.02, R - 0.1, 0.34, sd, 0, 0, -0.05, { rx: Math.PI / 2, seg: 72 }); cyl(d, R - 0.22, R - 0.2, 0.06, steel, 0, 0, 0.14, { rx: Math.PI / 2, seg: 72 }); ring(d, R - 0.22, 0.04, { ...BRASS, ink: 0.8 }, 0, 0, 0.17, { seg: 72 }); ring(d, 0.62, 0.03, steel, 0, 0, 0.18, { seg: 56 }); for (let i = 0; i < 12; i++) { const a = ((i + 0.5) / 12) * TAU; cyl(d, 0.055, 0.055, 0.4, steel, Math.cos(a) * (R - 0.12), sin(a) * (R - 0.12), -0.12, { rx: Math.PI / 2, seg: 16 }); ball(d, 0.05, { ...BRASS, ink: 0.8 }, Math.cos(a) * 0.92, sin(a) * 0.92, 0.17, { seg: 14 }); }
    const wh = grp(d, 0, 0, 0.3); cyl(d, 0.1, 0.14, 0.24, steel, 0, 0, 0.2, { rx: Math.PI / 2 }); ring(wh, 0.36, 0.035, { ...BRASS, ink: 1 }, 0, 0, 0.06); for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; cyl(wh, 0.022, 0.022, 0.46, { ...BRASS, ink: 1 }, Math.cos(a) * 0.22, sin(a) * 0.22, 0.06, { rz: a - Math.PI / 2, seg: 12 }); ball(wh, 0.05, { ...BRASS, ink: 1 }, Math.cos(a) * 0.46, sin(a) * 0.46, 0.06, { seg: 16 }); } ball(wh, 0.1, { ...BRASS, ink: 1 }, 0, 0, 0.07);
    const boxes = { tex: ["blocks", "#7d8c96"], metal: 0.55, rough: 0.45, tile: 1.0, ink: 0.5 }, room = grp(g, vx, 0, vz - 0.55); floor(room, 4.4, 5.6, { tex: ["checker", "#9aa5a8", "#4c5b66", "#39444d"], rough: 0.35, tile: 1.4, refl: [0.35, 0, 0.01, 2] }, 0, -2.7, 0.005); box(room, 0.2, 3.6, 5.6, boxes, -2.2, 1.8, -2.7); box(room, 0.2, 3.6, 5.6, boxes, 2.2, 1.8, -2.7); box(room, 4.6, 3.6, 0.2, boxes, 0, 1.8, -5.4); box(room, 4.6, 0.2, 5.6, sd, 0, 3.6, -2.7);
    const shelves = []; for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const y = 0.72 + k * 0.72; box(room, 0.62, 0.05, 4.2, sd, s * 1.76, y, -2.9); for (let i = 0; i < 10; i++) { const b = grp(room, s * 1.74, y + 0.026, -1.1 - i * 0.4, Math.PI / 2 + (hash(i + k * 9) - 0.5) * 0.14); const n = 2 + Math.floor(hash(i * 3 + k + s) * 4); for (let j = 0; j < n; j++) bundle(b, (hash(j + i) - 0.5) * 0.02, j * 0.064, 0, 0, j % 3 ? "#e9d9b0" : PAL.accent); shelves.push([b, hash(i * 7.7 + k * 3.1 + s)]); } for (const z of [-0.85, -2.9, -4.95]) box(room, 0.05, 2.5, 0.05, sd, s * 1.48, 1.25, z); } const bulb = ball(room, 0.1, { color: "#fff0cf", glow: 5, glowColor: "#ffd79a", ink: 0 }, 0, 3.25, -2.6); cyl(room, 0.2, 0.2, 0.05, DARKMETAL, 0, 3.4, -2.6);
    const dm = dust(g, 260, [13, 5, 12], [0, 2.6, 1]), shafts = [-1.3, 2.9, 7].map((z) => cone(g, 0.5, 1.5, 7.4, "#ffb765", 0.05, -4.6, 4.6, z, { rz: 1.02 }));
    return (t, v) => { D.rotation.y = -(v.vault ?? 0) * 2.0; wh.rotation.z = -(v.wheel ?? (v.vault ?? 0) * 2) * TAU * 0.6; shelves.forEach(([b, h]) => (b.visible = h < (v.cash ?? 0.9))); dm.uniforms.t.value = t; ck.update(t, { hour: v.hour ?? 9.1 }); plates.forEach((p, i) => { const q = (v.plates || [])[i]; if (q != null) p.update(t, { count: Math.round(q) }); }); if (v.plate != null) plates[1].update(t, { count: Math.round(v.plate) }); shafts.forEach((s) => (s.visible = (v.shafts ?? 1) > 0.5)); };
  }
  function buildStreet(g, S, day) {
    const sky = day ? skyDome(g, "#5d93a8", "#f2c9a0", { stars: 0, moonK: 0, clouds: 1 }) : skyDome(g, "#0a1533", "#2b4a68", { moon: [-0.42, 0.4, -0.8] });
    floor(g, 60, 9, { tex: ["asphalt", day ? "#4a5560" : "#25303f"], rough: 0.6, tile: 4, ink: 0, refl: day ? [0.22, 0.8, 0.02, 2.5] : [0.8, 0.5, 0.02, 1.6] }, 0, 3.4); floor(g, 60, 14, { tex: ["asphalt", "#3a4450"], tile: 4, ink: 0, rough: 0.9 }, 0, 15); for (let i = -7; i < 8; i++) { const s = floor(g, 1.6, 0.14, { color: "#d9c48f", rough: 0.9, ink: 0 }, i * 3.6, 3.6, 0.006); }
    box(g, 60, 0.16, 8.2, { tex: ["blocks", day ? "#b9ac9a" : "#7c8592"], rough: 0.8, tile: 2, ink: 0.6, refl: day ? undefined : [0.18, 0.7, 0.02, 2.5] }, 0, 0.0, -5.2, { r: 0.03 }); box(g, 60, 0.18, 0.22, { color: day ? "#cabda8" : "#8b94a0", ink: 1 }, 0, 0.0, -1.1);
    // the bank: steps, columns, pediment
    const b = grp(g, 0, 0.08, -7.6), st = { tex: ["blocks", day ? "#dccbb0" : "#b9ad9c"], rough: 0.85, tile: 2.2, ink: 0.8 }, SM = mat(st); for (let i = 0; i < 4; i++) box(b, 8.4 - i * 0.3, 0.15, 2.2 - i * 0.34, st, 0, 0.075 + i * 0.15, 0.9 - i * 0.17); box(b, 8.2, 5.2, 3, st, 0, 3.0, -1.9); for (const x of [-3.2, -1.9, 1.9, 3.2]) column(grp(b, 0, 0.6, 0), x, 0.35, 3.9, 0.25, SM); box(b, 7.9, 0.5, 1.5, st, 0, 4.75, 0.1); box(b, 8.3, 0.14, 1.7, st, 0, 5.05, 0.1); extrude(b, [[-4.1, 0], [4.1, 0], [0, 1.35]], 1.4, st, 0, 5.12, -0.55, { bevel: 0.04 }); extrude(b, [[-3.2, 0.16], [3.2, 0.16], [0, 1.08]], 0.05, { color: "#8d8172", ink: 1 }, 0, 5.12, 0.86); const T = text3d({ text: "BANK", size: 0.62, color: "#ffcf7d", side: "#7a4d18", depth: 0.08, glow: day ? 0.1 : 1.3, accent: false }); T.position.set(0, 4.74, 0.87); b.add(T); cyl(b, 0.3, 0.3, 0.1, { ...BRASS, ink: 1 }, 0, 5.62, 0.94, { rx: Math.PI / 2 });
    box(b, 1.9, 2.9, 0.12, { color: "#3a2430", ink: 1 }, 0, 2.05, -0.36); const gl = { color: "#ffcd85", glow: day ? 0.25 : 2.2, glowColor: "#ffab4d", ink: 0.4 }; for (const s of [-1, 1]) { box(b, 0.78, 2.5, 0.08, { tex: ["wood", "#7a3b26", 1], tile: 1, ink: 1 }, s * 0.42, 1.88, -0.3); box(b, 0.5, 1.5, 0.09, gl, s * 0.42, 2.2, -0.29); ball(b, 0.04, BRASS, s * 0.1, 1.75, -0.22); for (const x of [2.55]) { box(b, 0.95, 2.1, 0.1, { color: "#6d5f52", ink: 1 }, s * x, 2.5, -0.38); box(b, 0.78, 1.92, 0.1, gl, s * x, 2.5, -0.35); box(b, 0.04, 1.9, 0.12, { color: "#6d5f52" }, s * x, 2.5, -0.34); box(b, 0.78, 0.04, 0.12, { color: "#6d5f52" }, s * x, 2.7, -0.34); } }
    const shut = grp(b, 0, 3.5, -0.18); const slats = box(shut, 1.86, 2.9, 0.06, { tex: ["stripes", "#8d99a3", "#66727d", 22], tile: 2.2, metal: 0.5, rough: 0.45, ink: 1 }, 0, -1.45, 0), cs = grp(shut, 0, -1.25, 0.06); board(cs, 1.3, 0.5, { text: "CLOSED", bg: PAL.accent, fg: "#fff3dc", border: "#fff3dc", glow: 0.35, accent: true }, 0, 0, 0.05); const clip = box(b, 2.1, 1.0, 0.5, st, 0, 4.0, -0.25);
    // neighbours and skyline
    facade(g, -7.4, -7.0, 5.6, 8.2, { color: "#7c4038", shop: { awn: "#3c7d84", text: "BAKERY" } }); facade(g, 7.6, -7.0, 6, 7, { color: "#54506e", shop: { awn: "#d9a441", text: "BOOKS", glow: "#ffb869" } }); facade(g, -13.2, -7.0, 5.6, 10, { color: "#3c5560", shop: { awn: "#8f4f63", text: "TAILOR" } }); facade(g, 13.8, -7.0, 6, 9.4, { color: "#7a5a44", shop: { awn: "#5b6ea6", text: "CAFE" } }); for (let i = 0; i < 26; i++) { const h = 7 + hash(i * 3.3) * 15, w = 2.6 + hash(i + 5) * 2.6; box(g, w, h, 2.5, { tex: ["windows", "#ffcf8a", day ? "#7f98a6" : "#16263f", i % 5, 8, 14, day ? 0.06 : 0.4], glow: day ? 0.05 : 0.9, glowColor: "#ffffff", rough: 1, ink: 0.3, tile: 4.2 }, (i - 12.5) * 2.9 + hash(i) * 1.5, h / 2, -15 - hash(i + 8) * 9, { r: 0.01 }); }
    for (const x of [-9.4, -4.6, 4.0, 9.2]) lampPost(g, x, -1.7, { ry: x < 0 ? 0 : Math.PI }); for (const [x, z] of [[-5.6, -2.0], [5.6, -2.2]]) { const bn = grp(g, x, 0.08, z); box(bn, 1.3, 0.06, 0.36, { tex: ["wood", "#8a5230", 3], tile: 0.6, ink: 1 }, 0, 0.42, 0); box(bn, 1.3, 0.3, 0.04, { tex: ["wood", "#8a5230", 2], tile: 0.6, ink: 1 }, 0, 0.72, -0.17); for (const s of [-1, 1]) box(bn, 0.05, 0.42, 0.34, DARKMETAL, s * 0.52, 0.21, 0); } const hy = grp(g, 2.6, 0.08, -1.5); lathe(hy, [[0.13, 0], [0.13, 0.06], [0.09, 0.08], [0.09, 0.42], [0.11, 0.44], [0.08, 0.54], [0, 0.58]], { color: "#b5452f", ink: 1 }, 0, 0, 0, { seg: 24 }); for (const s of [-1, 1]) cyl(hy, 0.04, 0.04, 0.06, { color: "#b5452f", ink: 1 }, s * 0.11, 0.32, 0, { rz: Math.PI / 2 });
    const dm = dust(g, 140, [14, 4, 8], [0, 2, 0], day ? "#ffe4b8" : "#9fc6d8", 0.018);
    return (t, v) => { sky.uniforms.t.value = t; dm.uniforms.t.value = t; const k = v.shutter ?? 0; shut.visible = k > 0.01; shut.position.y = 3.5 + (1 - k) * 2.75; cs.rotation.z = (v.swing ?? 0) * 0.12; cs.visible = k > 0.9; slats.visible = true; };
  }
  function roomShell(g, w, h, d, wall, fl, o = {}) { floor(g, w, d, fl, 0, 0); box(g, w, h, 0.2, wall, 0, h / 2, -d / 2 - 0.1); for (const s of [-1, 1]) if (!(o.open === s)) box(g, 0.2, h, d, wall, s * (w / 2 + 0.1), h / 2, 0); for (const [y, t] of [[0.09, 0.18], [h - 0.06, 0.12]]) { box(g, w, t, 0.05, { color: o.trim || PAL.cream, rough: 0.7, ink: 0.7 }, 0, y, -d / 2 + 0.02); for (const s of [-1, 1]) if (!(o.open === s)) box(g, 0.05, t, d, { color: o.trim || PAL.cream, rough: 0.7, ink: 0.7 }, s * (w / 2 - 0.02), y, 0); } }
  function windowFrame(g, x, y, z, w, h, o = {}) { const k = grp(g, x, y, z, o.ry || 0), fr = { color: o.frame || PAL.cream, rough: 0.6, ink: 1 }; box(k, w, h, 0.04, o.pane || { color: "#24466e", glow: 0.7, glowColor: "#3f78b4", ink: 0.3 }, 0, 0, 0); if (o.city) for (let i = 0; i < 6; i++) { const bh = h * (0.25 + hash(i * 2.7) * 0.4), bw = w / 6.4; box(k, bw, bh, 0.02, { tex: ["windows", "#ffcf8a", "#12203a", i % 4, 4, 8, 0.4], glow: 0.9, glowColor: "#ffffff", ink: 0, tile: 1.1 }, (i - 2.5) * (w / 6), -h / 2 + bh / 2, 0.025); } if (o.moon) ball(k, 0.11, { color: "#fff6dc", glow: 2.2, glowColor: "#fff1cc", ink: 0 }, w * 0.2, h * 0.22, 0.03, { s: [1, 1, 0.1] }); box(k, w + 0.16, 0.09, 0.12, fr, 0, h / 2 + 0.04, 0.04); box(k, w + 0.3, 0.08, 0.24, fr, 0, -h / 2 - 0.04, 0.1); for (const s of [-1, 1]) box(k, 0.09, h + 0.1, 0.12, fr, s * (w / 2 + 0.04), 0, 0.04); box(k, 0.045, h, 0.06, fr, 0, 0, 0.05); box(k, w, 0.045, 0.06, fr, 0, h * 0.06, 0.05); return k; }
  function curtain(par, x, y, z, w, h, col, m0) { const ge = new THREE.PlaneGeometry(w, h, 40, 6), p = ge.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / w; p.setZ(i, sin(u * 34) * 0.045 * (1 + (0.5 - p.getY(i) / h) * 0.4)); } ge.computeVertexNormals(); const me = put(par, ge, mat({ color: col, rough: 1, double: true, ink: 1 }), x, y, z); return me; }
  function pendant(g, x, y, z, col, o = {}) { cyl(g, 0.01, 0.01, o.drop || 1, DARKMETAL, x, y + (o.drop || 1) / 2 + 0.1, z); lathe(g, [[0.03, 0.16], [0.06, 0.14], [0.26, -0.06], [0.27, -0.08], [0.25, -0.07], [0.05, 0.11]], mat({ color: col, rough: 0.4, ink: 1, double: true }), x, y, z); ball(g, 0.07, { color: "#ffe2ac", glow: 7, glowColor: "#ffbf6e", ink: 0 }, x, y - 0.03, z); cone(g, 0.2, 1.1, 1.9, "#ffb765", 0.16, x, y - 0.06, z); }
  function buildBedroom(g, S) {
    roomShell(g, 5.6, 3, 5, { tex: ["stripes", "#27406b", "#2c4877", 5], rough: 1, tile: 0.8, ink: 0.4 }, { tex: ["wood", "#6b4129", 4], rough: 0.5, tile: 1.6, ink: 0, refl: [0.22, 0, 0.004, 2.5] }, { trim: "#d8cdb8" }); const r = cyl(g, 1.5, 1.5, 0.02, { tex: ["stripes", "#8c3f55", "#a35368", 8], tile: 1, rough: 1, ink: 0.5 }, 0.9, 0.012, 1.0, { seg: 56 }); cyl(g, 1.32, 1.32, 0.024, { color: "#d9b98a", rough: 1, ink: 0.4 }, 0.9, 0.012, 1.0, { seg: 56 });
    const w = WOOD; box(g, 1.75, 1.25, 0.1, w, 0, 0.66, -2.36, { r: 0.05 }); box(g, 1.7, 0.3, 2.3, w, 0, 0.24, -1.2); box(g, 1.75, 0.62, 0.09, w, 0, 0.36, -0.04, { r: 0.04 }); box(g, 1.62, 0.24, 2.22, { color: "#efe4cf", rough: 1, ink: 0.9 }, 0, 0.47, -1.2, { r: 0.08, seg: 4 }); const pil = ball(g, 0.36, { color: "#fff7e8", rough: 1, ink: 1 }, 0, 0.585, -2.05, { s: [1.5, 0.27, 0.72] });
    const bl = new THREE.Group(); g.add(bl); const bg = new THREE.PlaneGeometry(1.78, 1.6, 46, 40), bp = bg.attributes.position; for (let i = 0; i < bp.count; i++) { const x = bp.getX(i), z = -bp.getY(i), side = Math.max(0, Math.abs(x) - 0.76), body = Math.exp(-Math.pow(x / 0.21, 2)) * 0.265 * smooth((0.75 - z) / 0.2), fold = sin(x * 19 + z * 5) * 0.006 + sin(z * 23 - x * 7) * 0.005; const y = 0.6 + body + fold - Math.min(0.42, side * side * 60 + side * 1.2); bp.setXYZ(i, clamp(x, -0.86, 0.86), y, z - 0.72); } bg.computeVertexNormals(); const q = put(bl, bg, mat({ tex: ["quilt", ["#c2573c", "#e0a44a", "#2f7f86", "#8f4f63", "#e9d8b4", "#36507c"]], tile: 1, rough: 1, ink: 1, double: true })); { const uv = bg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.6, uv.getY(i) * 1.5); } box(bl, 1.66, 0.05, 0.2, { color: "#fff7e8", rough: 1, ink: 1 }, 0, 0.62, -1.5, { r: 0.02 }); const bump = ball(bl, 0.2, { color: "#fff7e8", rough: 1, ink: 0.8 }, 0, 0.66, -1.5, { s: [1.2, 0.8, 0.5] });
    const ns = grp(g, 1.3, 0, -2.1); box(ns, 0.55, 0.56, 0.45, w, 0, 0.28, 0); box(ns, 0.44, 0.19, 0.02, { color: "#84502f", ink: 1 }, 0, 0.38, 0.23); ball(ns, 0.02, BRASS, 0, 0.38, 0.25); lathe(ns, [[0.09, 0.56], [0.09, 0.58], [0.03, 0.62], [0.06, 0.72], [0.02, 0.8], [0.015, 0.92]], { color: "#3c7d84", rough: 0.3, ink: 1 }, -0.06, 0, -0.04); const shd = cyl(ns, 0.12, 0.19, 0.22, { color: "#ffdca6", glow: 1.8, glowColor: "#ffb55e", ink: 1 }, -0.06, 0.99, -0.04, { open: 1 }); shd.material.side = THREE.DoubleSide; box(ns, 0.1, 0.018, 0.18, { color: "#1b1830", ink: 1 }, 0.16, 0.57, 0.08, { r: 0.006 }); const scr = box(ns, 0.088, 0.004, 0.165, mat({ color: "#bff3ee", glow: 1, glowColor: "#8fe6e0", ink: 0, rough: 0.31 }), 0.16, 0.58, 0.08, { r: 0.001 });
    windowFrame(g, -1.78, 1.75, -2.46, 1.1, 1.35, { moon: 1, city: 1 }); curtain(g, -2.5, 1.62, -2.36, 0.45, 2.0, "#3c7d84"); curtain(g, -1.14, 1.62, -2.36, 0.34, 2.0, "#3c7d84"); cyl(g, 0.018, 0.018, 2.2, BRASS, -1.8, 2.64, -2.36, { rz: Math.PI / 2 }); const pic = board(g, 0.6, 0.45, { text: "HOME", bg: "#e9d8b4", fg: "#8f4f63", fill: 0.4 }, 0.05, 1.95, -2.45); box(g, 0.5, 0.8, 1.2, w, -2.5, 0.4, -0.2); const pl = PROP.plant(S, { size: 0.7 }); pl.g.position.set(-2.5, 0.8, -0.2); g.add(pl.g); for (let i = 0; i < 5; i++) box(g, 0.045 + hash(i) * 0.03, 0.26, 0.2, { color: CROWD[i], ink: 1 }, -2.5, 0.94, 0.18 + i * 0.065, { ry: 0 });
    const dm = dust(g, 90, [5, 2.4, 4.4], [0, 1.4, 0], "#b7d6e6", 0.014); return (t, v) => { dm.uniforms.t.value = t; const b = sin(t * 1.5) * 0.5 + 0.5; bl.scale.y = 1 + b * 0.018; bl.visible = (v.blanket ?? 1) > 0.5; shd.material.emissiveIntensity = 1.8 * (v.lamp ?? 1); scr.material.emissiveIntensity = 0.1 + 3.2 * (v.phone ?? 0); };
  }
  function buildOffice(g, S) {
    roomShell(g, 8, 3.2, 6, { tex: ["plain", "#245a60"], rough: 1, tile: 3, ink: 0.4 }, { tex: ["wood", "#7a4b30", 4], rough: 0.45, tile: 1.8, ink: 0, refl: [0.25, 0, 0.004, 2.4] }, {}); box(g, 8, 1.0, 0.06, WOOD, 0, 0.5, -2.95); box(g, 8, 0.07, 0.12, WOODD, 0, 1.02, -2.94); windowFrame(g, -1.6, 2.0, -2.95, 2.4, 1.5, { city: 1, pane: { color: "#2d5c86", glow: 0.8, glowColor: "#4b86b8", ink: 0.3 } });
    const dk = PROP.desk(S, {}); dk.g.position.set(0.4, 0, -1.0); g.add(dk.g); const D = dk.g; box(D, 0.62, 0.4, 0.03, { color: "#241d3d", ink: 1 }, -0.2, 1.06, -0.12, { rx: -0.08 }); const scr = plane(D, 0.56, 0.34, { color: "#bdf0ea", glow: 1.2, glowColor: "#7fd8d0", tile: 0, ink: 0 }, -0.2, 1.06, -0.138, { ry: Math.PI }); cyl(D, 0.02, 0.1, 0.12, DARKMETAL, -0.2, 0.82, -0.12); for (let i = 0; i < 5; i++) box(D, 0.24, 0.02, 0.32, { color: i % 2 ? "#fff3d6" : "#e3d3b0", ink: 1 }, 0.46, 0.785 + i * 0.021, 0.02, { ry: (hash(i) - 0.5) * 0.4 }); const lm = grp(D, -0.6, 0.77, 0.06); cyl(lm, 0.07, 0.08, 0.02, BRASS, 0, 0.01, 0); pipe(lm, [[0, 0, 0], [-0.04, 0.26, 0], [0.1, 0.4, 0.02]], 0.01, BRASS); cyl(lm, 0.03, 0.09, 0.1, { color: PAL.accent, accent: true, ink: 1 }, 0.13, 0.37, 0.02, { rz: 0.5 }); ball(lm, 0.035, { color: "#ffe2ac", glow: 8, glowColor: "#ffbf6e", ink: 0 }, 0.15, 0.33, 0.02);
    const sh = grp(g, 2.7, 0, -2.75); box(sh, 1.5, 2.3, 0.04, WOODD, 0, 1.15, -0.13); for (const s of [-1, 1]) box(sh, 0.05, 2.3, 0.34, WOOD, s * 0.75, 1.15, 0.02); for (let k = 0; k < 5; k++) { box(sh, 1.5, 0.04, 0.34, WOOD, 0, 0.04 + k * 0.56, 0.02); if (k < 4) for (let i = 0, x = -0.68; x < 0.6; i++) { const w = 0.05 + hash(i + k * 20) * 0.05, h = 0.3 + hash(i * 2 + k) * 0.14; if (hash(i + k * 5) > 0.16) box(sh, w - 0.006, h, 0.22, { color: CROWD[Math.floor(hash(i * 3 + k * 7) * 10)], rough: 0.9, ink: 0.8 }, x + w / 2, 0.06 + k * 0.56 + h / 2, 0.02, { r: 0.006 }); x += w; } } const pl = PROP.plant(S, { size: 1.4 }); pl.g.position.set(-3.4, 0, -2.3); g.add(pl.g); const ck = PROP.clock(S, { r: 0.26 }); ck.g.position.set(0.7, 2.3, -2.93); g.add(ck.g); floor(g, 3.4, 2.4, { tex: ["stripes", "#7c3b4c", "#8f4a5c", 6], tile: 1, rough: 1, ink: 0 }, 0.4, 0, 0.012); pendant(g, 0.4, 2.35, 0.4, "#d9a441", { drop: 0.8 }); const dm = dust(g, 90, [7, 2.6, 5], [0, 1.5, 0], "#ffd9a0", 0.014);
    return (t, v) => { dm.uniforms.t.value = t; ck.update(t, { hour: v.hour ?? 10.2 + t / 60 }); };
  }
  function buildShop(g, S) {
    const sky = skyDome(g, "#122448", "#c9765a", { moonK: 0, stars: 0.5, clouds: 1 }); floor(g, 40, 12, { tex: ["blocks", "#5d6570"], rough: 0.7, tile: 2.4, ink: 0, refl: [0.45, 0.7, 0.02, 2] }, 0, 3); for (let i = 0; i < 16; i++) box(g, 3, 5 + hash(i) * 7, 2, { tex: ["windows", "#ffcf8a", "#1b2c47", i % 5, 8, 14, 0.4], glow: 0.8, glowColor: "#ffffff", ink: 0.3, tile: 4.2 }, (i - 7.5) * 3.2, 2.5 + hash(i) * 3.5, -10 - hash(i + 3) * 4); facade(g, -6.6, -2, 5, 8, { color: "#5a4a6a", shop: { awn: "#6f9a68", text: "BARBER" } }); facade(g, 6.8, -2, 5.2, 7, { color: "#3f5f66", shop: { awn: "#b8683f", text: "SHOES" } });
    box(g, 7.6, 7, 3, { tex: ["brick", "#8a4a38"], rough: 0.95, tile: 1.8, ink: 0.7, bump: ["brick", 0.4] }, 0, 3.5, -3.5); box(g, 7.8, 0.24, 0.4, { color: "#4a2430", ink: 1 }, 0, 6.9, -1.95); const wall = { color: "#1f4f57", rough: 0.5, ink: 1 }; box(g, 5.6, 3.1, 0.18, wall, 0, 1.55, -1.98); const gw = { color: "#ffcf86", glow: 1.5, glowColor: "#ffae55", ink: 0.4 }; box(g, 3.3, 1.75, 0.1, gw, -0.75, 1.6, -1.9); for (const x of [-2.4, -1.3, -0.2, 0.9]) box(g, 0.06, 1.8, 0.12, wall, x, 1.6, -1.86); box(g, 3.4, 0.08, 0.36, wall, -0.75, 0.72, -1.78); box(g, 3.3, 0.04, 0.3, wall, -0.75, 1.62, -1.84);
    for (let k = 0; k < 2; k++) for (let i = 0; i < 12; i++) { const x = -2.22 + i * 0.27, c = CROWD[Math.floor(hash(i + k * 13) * 10)]; hash(i * 3 + k) > 0.5 ? cyl(g, 0.07, 0.08, 0.2 + hash(i) * 0.1, { color: c, ink: 0.8 }, x, 0.87 + k * 0.9, -1.8) : ball(g, 0.09, { color: c, ink: 0.8 }, x, 0.85 + k * 0.9, -1.8, { seg: 18 }); } const door = grp(g, 1.35, 0, -1.86); box(door, 1.0, 2.4, 0.06, { color: "#7c2f2a", ink: 1 }, 0.5, 1.2, 0); box(door, 0.72, 1.3, 0.07, gw, 0.5, 1.55, 0.005); ball(door, 0.04, BRASS, 0.88, 1.05, 0.07); const fs = grp(door, 0.5, 1.72, 0.07); board(fs, 0.56, 0.28, { text: "OPEN", bg: "#2f8f6b", fg: "#fff6e2", glow: 0.5 }, 0, 0, 0); const bk = board(fs, 0.56, 0.28, { text: "CLOSED", bg: PAL.accent, fg: "#fff6e2", glow: 0.3 }, 0, 0, 0); bk.rotation.y = Math.PI;
    const nm = board(g, 4.6, 0.62, { text: S.labels.shop || "CORNER SHOP", bg: "#3a1f2c", fg: "#ffd796", glow: 0.8, fill: 0.7 }, 0, 3.4, -1.84); const aw = awning(g, 5.4, "#c2573c", 1.15, 0.5); aw.position.set(0, 2.98, -1.86); for (const [x, c] of [[-2.2, "#e0a44a"], [-1.45, "#c2573c"], [-0.7, "#6f9a68"]]) { const cr = grp(g, x, 0.0, -0.95); box(cr, 0.66, 0.36, 0.46, { tex: ["wood", "#a2703f", 3], tile: 0.5, ink: 1 }, 0, 0.34, 0, { rx: 0.22 }); box(cr, 0.6, 0.3, 0.4, WOODD, 0, 0.12, -0.02); for (let i = 0; i < 12; i++) ball(cr, 0.075, { color: c, rough: 0.6, ink: 1 }, -0.24 + (i % 4) * 0.16, 0.56 - Math.floor(i / 4) * 0.035, -0.14 + Math.floor(i / 4) * 0.15, { seg: 16 }); } lampPost(g, 3.5, -0.4, { ry: Math.PI }); const pl = PROP.plant(S, { size: 1.2 }); pl.g.position.set(2.75, 0, -1.4); g.add(pl.g); const dm = dust(g, 80, [8, 3, 4], [0, 1.6, 0], "#ffd9a0", 0.015);
    return (t, v) => { sky.uniforms.t.value = t; dm.uniforms.t.value = t; const k = v.awning ?? 1; aw.scale.set(1, Math.max(0.05, k), Math.max(0.02, k)); fs.rotation.y = Math.PI * (v.closed ?? 0); };
  }
  function buildHouses(g, S) {
    const sky = skyDome(g, "#122650", "#e08a5c", { stars: 0.8, moon: [-0.5, 0.32, -0.8], clouds: 1 }); const hill = new THREE.Mesh(new THREE.SphereGeometry(60, 80, 60), mat({ tex: ["plain", "#3d7a5c"], tile: 1, rough: 1, ink: 0.2 })); { const uv = hill.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 60, uv.getY(i) * 40); } hill.position.y = -60; hill.receiveShadow = true; g.add(hill); const Y = (x, z) => Math.sqrt(3600 - x * x - z * z) - 60; const road = put(g, (() => { const ge = new THREE.PlaneGeometry(40, 1.8, 80, 4), p = ge.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getY(i) + 1.5 + sin(x * 0.25) * 0.5; p.setXYZ(i, x, Y(x, z) + 0.02, z); } ge.computeVertexNormals(); return ge; })(), mat({ tex: ["asphalt", "#c9a878"], tile: 1, rough: 1, ink: 0.4, double: true }));
    const cols = [["#d98b5f", "#3a2c4e"], ["#e0b25a", "#5b2f3e"], ["#6fa3a0", "#2b3a5a"], ["#c9756a", "#33405e"], ["#e8d3a8", "#7c3b3a"], ["#8fae7a", "#3a2c4e"], ["#b98aa0", "#2b3a5a"], ["#dca070", "#5b2f3e"], ["#7fa8c0", "#4a2c3e"]], H = cols.map(([c, r], i) => { const row = i > 4 ? 1 : 0, x = row ? (i - 6.5) * 2.7 : (i - 2) * 2.5, z = row ? -4.4 : -1.2, h = PROP.house(S, { color: c, roof: r }); h.g.position.set(x, Y(x, z), z); h.g.rotation.y = (hash(i) - 0.5) * 0.3; g.add(h.g); return h.g; }); for (let i = 0; i < 26; i++) { const x = (hash(i * 5.1) - 0.5) * 22, z = -6.5 - hash(i + 2) * 7, tr = PROP.tree(S, { size: 1 + hash(i) * 0.9, color: ["#2f6b57", "#3b7c5c", "#28594f"][i % 3] }); tr.g.position.set(x, Y(x, z), z); g.add(tr.g); } for (const [x, z] of [[-6.6, 0.2], [6.5, 0.1], [-3.7, 2.9], [4.4, 3.1]]) { const tr = PROP.tree(S, { size: 0.8 }); tr.g.position.set(x, Y(x, z), z); g.add(tr.g); } for (let i = 0; i < 24; i++) { const x = (i - 11.5) * 0.5, z = 0.35; if (Math.abs(((i * 0.5 + 0.25) % 2.5) - 1.25) < 0.32) continue; box(g, 0.07, 0.34, 0.03, { color: PAL.cream, ink: 1 }, x, Y(x, z) + 0.17, z); box(g, 0.5, 0.04, 0.02, { color: PAL.cream, ink: 0.7 }, x, Y(x, z) + 0.22, z - 0.02); } const dm = dust(g, 110, [12, 2.4, 6], [0, 1.2, 1], "#ffe08a", 0.03);
    return (t, v) => { sky.uniforms.t.value = t; dm.uniforms.t.value = t; const k = (v.grow ?? 1) * (H.length + 2); H.forEach((h, i) => { const q = clamp((k - i) / 2.2), s = q <= 0 ? 0.001 : q >= 1 ? 1 : EASE.back(q); h.visible = q > 0; h.scale.set(lerp(1.15, 1, q) * Math.min(1, s * 1.2), s, lerp(1.15, 1, q) * Math.min(1, s * 1.2)); }); };
  }
  function buildNet(g, S) { // a dark hall of servers with light running through the floor
    floor(g, 50, 50, { color: "#0d1a30", rough: 0.35, ink: 0, refl: [0.75, 0, 0.004, 1.6] }, 0, 0); const sv = []; for (let i = 0; i < 22; i++) { const s = i % 2 ? 1 : -1, k = Math.floor(i / 2), p = PROP.server(S, {}); p.g.position.set(s * (4.4 + (k % 2) * 0.2), 0, 3 - k * 1.3); p.g.rotation.y = (-s * Math.PI) / 2; p.g.scale.setScalar(1.35); g.add(p.g); sv.push(p); } for (let i = -5; i <= 5; i++) { box(g, 0.02, 0.01, 40, { color: "#1f8d93", glow: 1.3, glowColor: "#1fb0b0", ink: 0 }, i * 0.8, 0.004, -8); } for (let i = 0; i < 22; i++) box(g, 8, 0.01, 0.02, { color: "#1f8d93", glow: 0.8, glowColor: "#1fb0b0", ink: 0 }, 0, 0.004, 4 - i * 1.3);
    const n = 90, im = instanced(g, new THREE.BoxGeometry(0.05, 0.05, 0.7), mat({ color: "#ffb257", glow: 5, glowColor: "#ff9a3c", ink: 0 }), n); im.castShadow = false; const dm = dust(g, 220, [9, 5, 16], [0, 2.4, -4], "#7fe0d8", 0.02);
    return (t, v) => { sv.forEach((s) => s.update(t)); dm.uniforms.t.value = t; const f = v.flow ?? 1; for (let i = 0; i < n; i++) { const u = (((t * (0.45 + hash(i) * 0.4) + hash(i + 3)) % 1) + 1) % 1; _o3.position.set((Math.floor(hash(i + 9) * 11) - 5) * 0.8, 0.05 + hash(i + 2) * 0.02 + (v.lift ?? 0) * Math.pow(u, 2) * 5, 4 - u * 22); _o3.rotation.set((v.lift ?? 0) * u * 0.8, 0, 0); _o3.scale.setScalar(i / n < f ? smooth(Math.min(u, 1 - u) * 8) : 0); _o3.updateMatrix(); im.setMatrixAt(i, _o3.matrix); } im.instanceMatrix.needsUpdate = true; };
  }
  function buildStage(g, S) { // an empty studio: curved back wall, one pool of light
    const pr = [[0, 0], [9, 0]]; for (let i = 0; i <= 10; i++) { const a = (i / 10) * (Math.PI / 2); pr.push([9 + sin(a) * 3, 3 - Math.cos(a) * 3]); } pr.push([12, 14]); const ge = new THREE.LatheGeometry(pr.map((p) => new THREE.Vector2(p[0], p[1])), 96), cy = put(g, ge, mat({ color: S.labels.stage || "#1b4a55", rough: 0.95, double: true, ink: 0 })); cy.castShadow = false; const fl = cyl(g, 9, 9, 0.01, { color: S.labels.stage || "#1b4a55", rough: 0.6, ink: 0, refl: [0.3, 0, 0.004, 2.6] }, 0, 0.004, 0, { seg: 80 }); fl.castShadow = false; const dk = ring(g, 2.62, 0.016, { color: PAL.warm, glow: 2.2, ink: 0 }, 0, 0.01, 0, { rx: Math.PI / 2, seg: 90 }); const bm = cone(g, 0.25, 2.5, 7, "#ffc27a", 0.1, 0, 7.05, 0); const dm = dust(g, 160, [8, 5, 7], [0, 2.6, 0], "#ffd9a0", 0.018);
    return (t, v) => { dm.uniforms.t.value = t; dk.visible = (v.disc ?? 1) > 0.5; bm.visible = (v.beam ?? 1) > 0.5; };
  }
  // light presets. key = spot with shadow, sun = parallel light with shadow, rim = edge light, pts = [x, y, z, colour, power, reach]
  const SETS = {
    bank: { build: buildBank, key: { from: [-5.5, 6.2, 4.5], to: [-0.5, 0.6, -1.5], color: "#ffc98a", power: 150, angle: 52, soft: 26 }, rim: { from: [5, 4, -4], color: "#6fc7d8", power: 1.5 }, hemi: ["#8fb6bd", "#4a2b20", 0.55], pts: [[-1.6, 3.4, -4.6, "#ffb765", 16, 8], [4.2, 3.6, -2.6, "#ffd09a", 12, 7], [1.2, 3.8, 3.2, "#ffb765", 14, 9], [VAULT.x, 2.7, VAULT.z - 2.8, "#ffdca8", 22, 7]], fog: ["#16383f", 0.014], env: 0.5, focusAp: 1 },
    vault: { build: buildBank, share: "bank", key: { from: [VAULT.x, 3.3, VAULT.z - 2.4], to: [VAULT.x, 0.2, VAULT.z - 2.9], color: "#ffd9a0", power: 40, angle: 75, soft: 20 }, rim: { from: [2, 4, 8], color: "#79c8d8", power: 1.2 }, hemi: ["#7fa6b4", "#2a2430", 0.4], pts: [[VAULT.x, 2.9, VAULT.z - 2.6, "#ffd79a", 9, 6], [VAULT.x, 2.6, -2.5, "#8fd0dc", 14, 8]], fog: ["#0f2a33", 0.02], env: 0.6 },
    street: { build: (g, S) => buildStreet(g, S, false), key: { from: [-6, 8, 7], to: [0, 0.6, -2.5], color: "#ffb870", power: 170, angle: 46, soft: 22 }, rim: { from: [4, 6, -9], color: "#79b8f0", power: 2.0 }, hemi: ["#4d74a8", "#2b2233", 0.75], pts: [[-4.04, 3.0, -1.7, "#ffac55", 26, 9], [3.44, 3.0, -1.7, "#ffac55", 26, 9], [0, 3.0, -6.2, "#ffbe78", 24, 8], [-7.4, 1.8, -5.6, "#ffb869", 12, 7], [7.4, 1.8, -5.6, "#ffb869", 12, 7]], fog: ["#1c3350", 0.016], env: 0.45 },
    morning: { build: (g, S) => buildStreet(g, S, true), sun: { from: [9, 8, 9], to: [0, 1, -3], color: "#ffd6a0", power: 3.4, size: 9, soft: 10 }, rim: { from: [-6, 5, -6], color: "#8fd0e6", power: 1.0 }, hemi: ["#b7d6de", "#8a6a54", 1.1], pts: [], fog: ["#c9b9a4", 0.014], env: 0.6 },
    bedroom: { build: buildBedroom, key: { from: [-4.2, 4.6, 2.2], to: [0.2, 0.5, -1.0], color: "#8fc0f0", power: 95, angle: 44, soft: 22 }, rim: { from: [-3, 3, -4], color: "#9fd0ff", power: 0.8 }, hemi: ["#4a6aa0", "#3a2430", 0.55], pts: [[1.24, 1.1, -1.9, "#ffb05a", 5.5, 5], [1.24, 2.0, -1.3, "#ffb05a", 2.2, 5]], fog: ["#14233f", 0.02], env: 0.35 },
    office: { build: buildOffice, key: { from: [-3.5, 5.2, 4.2], to: [0.4, 0.6, -0.6], color: "#ffd09a", power: 95, angle: 48, soft: 22 }, rim: { from: [4, 4, -4], color: "#7fc8dc", power: 1.2 }, hemi: ["#8fb2b8", "#4a2b20", 0.7], pts: [[0.4, 2.1, 0.4, "#ffc27a", 9, 6], [-0.1, 1.2, -0.9, "#ffbf6e", 1.6, 3]], fog: ["#16383f", 0.015], env: 0.5 },
    shop: { build: buildShop, key: { from: [-4.5, 6, 6.5], to: [0, 1, -1], color: "#ffc088", power: 130, angle: 46, soft: 22 }, rim: { from: [5, 5, -4], color: "#7fb4e8", power: 1.4 }, hemi: ["#7f95c0", "#4a2f30", 0.8], pts: [[-0.8, 1.9, -0.9, "#ffb55c", 9, 6], [2.94, 3.0, -0.4, "#ffac55", 16, 7]], fog: ["#3a4468", 0.014], env: 0.45 },
    houses: { build: buildHouses, sun: { from: [8, 6.5, 7], to: [0, 0.4, 0], color: "#ffb877", power: 3.2, size: 8, soft: 10 }, rim: { from: [-6, 5, -6], color: "#7fb0f0", power: 1.2 }, hemi: ["#7f9ad0", "#4c5a3c", 0.95], pts: [], fog: ["#8a6478", 0.013], env: 0.4 },
    net: { build: buildNet, key: { from: [0, 7, 5], to: [0, 0.8, -0.5], color: "#ffc088", power: 95, angle: 40, soft: 22 }, rim: { from: [-4, 4, -6], color: "#4fe0e0", power: 2.4 }, hemi: ["#2f6a86", "#141a36", 0.7], pts: [[-3.6, 0.5, 1, "#2fd0d0", 3.2, 6], [3.6, 0.5, 1, "#2fd0d0", 3.2, 6], [0, 3.5, -6, "#ff9a4a", 22, 12]], fog: ["#0a1c34", 0.035], env: 0.5 },
    stage: { build: buildStage, key: { from: [-2.4, 7.5, 4.6], to: [0, 0.4, 0], color: "#ffd2a0", power: 210, angle: 32, soft: 24 }, rim: { from: [4, 5, -6], color: "#6fd0e0", power: 2.0 }, hemi: ["#4f93a2", "#33283f", 0.9], pts: [[0, 2.2, -5.5, "#2f9fb0", 60, 14], [-5, 1.5, -3, "#ff8a4a", 9, 8]], fog: ["#0e2a34", 0.012], env: 0.45 },
  };

  // ------------------------------------------------------------------ post chain: occlusion, ink lines, lens blur, bloom, grade, grain
  const NEAR = 0.1, FAR = 120;
  const VS = "varying vec2 uv_; void main(){ uv_ = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }";
  const COMMON = `varying vec2 uv_; uniform vec2 px; uniform float t;
float zl(float d){ return ${NEAR.toFixed(2)} * ${FAR.toFixed(1)} / (${FAR.toFixed(1)} - d * ${(FAR - NEAR).toFixed(2)}); }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
vec2 vogel(int i, float n, float ph){ float a = float(i) * 2.39996323 + ph; return sqrt((float(i) + 0.5) / n) * vec2(cos(a), sin(a)); }
` + NOISE_GLSL;
  const AO_FS = COMMON + `uniform sampler2D tD, tN; uniform vec2 th; uniform float rad;
vec3 vp(vec2 u){ float z = zl(texture2D(tD, u).x); return vec3((u * 2.0 - 1.0) * th * z, -z); }
void main(){ vec3 p = vp(uv_); if (-p.z > 45.0) { gl_FragColor = vec4(1.0); return; } vec4 g = texture2D(tN, uv_); vec3 n; n.xy = g.xy * 2.0 - 1.0; float q = dot(n.xy, n.xy); if (g.a + g.z < 0.001 && q > 1.5) { gl_FragColor = vec4(1.0); return; } n.z = sqrt(max(0.0, 1.0 - q)); n = normalize(n);
  float ph = ign(gl_FragCoord.xy) * 6.2831, o = 0.0; vec3 a = abs(n.z) < 0.9 ? vec3(0, 0, 1) : vec3(1, 0, 0), T = normalize(cross(a, n)), B = cross(n, T);
  for (int i = 0; i < 18; i++) { vec2 d = vogel(i, 18.0, ph); float h = sqrt(1.0 - dot(d, d)), r = rad * (0.15 + 0.85 * fract(float(i) * 0.618 + ph)); vec3 s = p + (T * d.x + B * d.y + n * (h + 0.06)) * r; vec2 u = (s.xy / (-s.z * th)) * 0.5 + 0.5; float z = -zl(texture2D(tD, u).x); o += step(s.z + 0.012, z) * smoothstep(0.0, 1.0, rad * 1.3 / max(0.0001, abs(p.z - z))); }
  gl_FragColor = vec4(vec3(1.0 - o / 18.0), 1.0); }`;
  // composite: occlusion, then edges from depth + normal + material id
  const INK_FS = COMMON + `uniform sampler2D tC, tD, tN, tA; uniform float ink, aoK, mode, H; uniform vec3 inkC; uniform float raw;
float ao(){ float s = 0.0, w = 0.0, z0 = zl(texture2D(tD, uv_).x), ph = ign(gl_FragCoord.xy + 7.0) * 6.28; for (int i = 0; i < 12; i++) { vec2 u = uv_ + vogel(i, 12.0, ph) * px * 5.0; float k = exp(-abs(zl(texture2D(tD, u).x) - z0) * 9.0); s += texture2D(tA, u).x * k; w += k; } return w > 0.0 ? s / w : 1.0; }
vec3 nrm(vec4 g){ vec2 n = g.xy * 2.0 - 1.0; return vec3(n, sqrt(max(0.0, 1.0 - dot(n, n)))); }
void main(){ vec4 c = texture2D(tC, uv_); if (raw > 0.5) { gl_FragColor = vec4(c.rgb, 0.0); return; } float z = zl(texture2D(tD, uv_).x); vec4 g0 = texture2D(tN, uv_);
  float a = mix(1.0, pow(ao(), 1.5), aoK); vec3 col = c.rgb * mix(vec3(0.16, 0.12, 0.22), vec3(1.0), a);
  // a line that wobbles a little, redrawn 10 times a second
  float bt = floor(t * 10.0); vec2 wb = (vec2(vnoise(uv_ * vec2(90.0, 60.0) + bt * 3.7), vnoise(uv_ * vec2(90.0, 60.0) + 50.0 + bt * 5.1)) - 0.5) * px * 1.5 * H; vec2 u0 = uv_ + wb;
  float wd = ink * H * clamp(5.5 / z, 0.55, 1.5); if (mode > 2.5 && mode < 3.5) wd *= 2.1; float e = 0.0, wm = g0.a, zc = zl(texture2D(tD, u0).x); vec4 gc = texture2D(tN, u0); vec3 nc = nrm(gc); wm = max(wm, gc.a); float idm = 0.0, zmin = zc;
  for (int i = 0; i < 4; i++) { float an = float(i) * 0.7854 + 0.39; vec2 o = vec2(cos(an), sin(an)) * px * wd; vec2 u1 = u0 + o, u2 = u0 - o; float z1 = zl(texture2D(tD, u1).x), z2 = zl(texture2D(tD, u2).x); vec4 g1 = texture2D(tN, u1), g2 = texture2D(tN, u2); wm = max(wm, max(g1.a, g2.a)); zmin = min(zmin, min(z1, z2));
    float dz = max(z1 + z2 - 2.0 * zc, 2.0 * zc - z1 - z2) / zc; e = max(e, smoothstep(0.012, 0.04, dz)); float dn = max(1.0 - dot(nrm(g1), nc), 1.0 - dot(nrm(g2), nc)); e = max(e, smoothstep(0.32, 0.75, dn) * 0.85); float di = max(abs(g1.z - gc.z), abs(g2.z - gc.z)); idm = max(idm, step(0.012, di)); }
  e = max(e, idm * 0.8) * smoothstep(0.05, 0.6, wm) * smoothstep(34.0, 9.0, zmin); if (ink <= 0.0) e = 0.0;
  if (mode > 1.5 && mode < 2.5) { float id = gc.z; vec3 hue = id > 0.98 ? vec3(1.0, 0.16, 0.06) : mix(vec3(0.08, 0.9, 1.0), vec3(0.75, 0.22, 1.0), smoothstep(0.35, 0.6, id)); bool fig = wm > 1.2; if (fig && id < 0.98) hue = vec3(1.0, 0.55, 0.14); float lu = dot(col, vec3(0.3, 0.6, 0.1)); col = fig ? col * (g0.z > 0.98 ? 0.8 : 1.0) : col * mix(0.14, 0.36, smoothstep(0.3, 0.75, lu)); col += hue * e * (fig ? 4.2 : 1.15); gl_FragColor = vec4(col, 0.0); return; }
  if (mode > 2.5 && mode < 3.5) { vec2 so = vec2(-7.0, 8.0) * px * H * (g0.a > 1.2 ? 0.9 : 2.2); float s = 0.0; for (int i = 0; i < 6; i++) { float zz = zl(texture2D(tD, uv_ + so * (0.4 + float(i) * 0.16)).x); s += step(zz, z - 0.06); } col *= 1.0 - 0.62 * s / 6.0; gl_FragColor = vec4(mix(col, vec3(0.92, 0.88, 0.78) * 1.5, e * step(0.9, wm) * (wm > 1.2 && g0.z > 0.98 ? 0.0 : 1.0)), 0.0); return; }
  if (mode > 0.5 && mode < 1.5 || mode > 4.5) { gl_FragColor = vec4(col, e); return; }
  gl_FragColor = vec4(mix(col, inkC, e * 0.93), 0.0); }`;
  const DOF_FS = COMMON + `uniform sampler2D tC, tD; uniform float focus, ap, H;
float coc(float z){ return clamp(ap * abs(z - focus) / z, 0.0, 1.0) * 17.0 * H; }
void main(){ float z0 = zl(texture2D(tD, uv_).x), c0 = coc(z0); vec4 s = texture2D(tC, uv_); float w = 1.0, ph = ign(gl_FragCoord.xy) * 6.2831, R = 0.0; for (int i = 0; i < 8; i++) { float a = float(i) * 0.7854; R = max(R, coc(zl(texture2D(tD, uv_ + vec2(cos(a), sin(a)) * px * 12.0 * H).x))); } R = max(R * 0.95, c0); if (R < 0.6) { gl_FragColor = s; return; }
  for (int i = 0; i < 46; i++) { vec2 o = vogel(i, 46.0, ph) * R; vec2 u = uv_ + o * px; float z = zl(texture2D(tD, u).x), c = coc(z); if (z > z0) c = min(c, c0 * 1.6 + 0.0); float k = smoothstep(length(o) - 1.0, length(o) + 1.0, c); vec4 q = texture2D(tC, u); float l = max(q.r, max(q.g, q.b)); s += min(q, vec4(9.0)) * k * (1.0 + min(l, 4.0) * 0.35); w += k * (1.0 + min(l, 4.0) * 0.35); }
  gl_FragColor = s / w; }`;
  const DOWN_FS = COMMON + `uniform sampler2D tC; uniform float first; void main(){ vec3 s = vec3(0.0); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec3 c = min(texture2D(tC, uv_ + vec2(x, y) * px * 1.2).rgb, vec3(14.0)); if (first > 0.5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(0.85, 2.2, l); } s += c; } gl_FragColor = vec4(s / 9.0, 1.0); }`;
  const UP_FS = COMMON + `uniform sampler2D tC, tB; void main(){ vec3 s = vec3(0.0); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) s += texture2D(tC, uv_ + vec2(x, y) * px).rgb; gl_FragColor = vec4(texture2D(tB, uv_).rgb + s / 9.0 * 0.85, 1.0); }`;
  const OUT_FS = COMMON + `uniform sampler2D tC, tB, tN, tD; uniform float expo, bloomK, mode, H, grade, grain, vig, raw, fade, asp; uniform vec3 shT, hiT, acc, inkC;
vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
vec3 tone(vec3 x){ x *= 0.78; float m = max(x.r, max(x.g, x.b)) + 1e-5; vec3 a = aces(x), b = x / m * aces(vec3(m)); b = mix(b, vec3(1.0), smoothstep(1.2, 9.0, m) * 0.75); return mix(a, b, 0.6); } // keeps the hue of bright lamps
vec3 srgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
float lum(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float hatch(vec2 p, float a, float w){ float d = p.x * cos(a) + p.y * sin(a); d += (vnoise(p * 0.05) - 0.5) * 5.0; return smoothstep(w, w + 0.22, abs(fract(d / 7.0) - 0.5) * 2.0); }
void main(){ vec4 c4 = texture2D(tC, uv_); vec3 c = c4.rgb; float e = c4.a; vec2 P = gl_FragCoord.xy / H; if (raw > 0.5) { gl_FragColor = vec4(srgb(clamp(c, 0.0, 1.0)), 1.0); return; } vec4 g = texture2D(tN, uv_);
  c += texture2D(tB, uv_).rgb * bloomK; c *= expo; vec3 d;
  if (mode < 0.5 || (mode > 1.5 && mode < 2.5) || (mode > 3.5 && mode < 4.5)) { d = srgb(tone(c)); if (grade > 0.5) { float l = lum(d); d = mix(d, d * d * (3.0 - 2.0 * d), 0.16); d += shT * (1.0 - smoothstep(0.0, 0.55, l)) + hiT * smoothstep(0.35, 1.0, l); d = mix(vec3(lum(d)), d, 1.06); } }
  else if (mode < 1.5) { // pen and ink: paper, hatching, one colour survives
    float l = lum(tone(c)); float h = 1.0; vec2 q = P + floor(t * 8.0) * 13.0; h = min(h, mix(1.0, hatch(q, 0.78, 0.36), smoothstep(0.34, 0.22, l))); h = min(h, mix(1.0, hatch(q, 2.3, 0.4), smoothstep(0.17, 0.09, l))); h = min(h, mix(1.0, hatch(q, 1.55, 0.42), smoothstep(0.075, 0.03, l))); vec3 paper = vec3(0.965, 0.945, 0.895) * (0.96 + 0.05 * vnoise(P * 0.7)); d = mix(vec3(0.09, 0.08, 0.13), paper, mix(0.12, 1.0, h)); if (g.a > 1.2) d = mix(vec3(0.06, 0.05, 0.1), d, smoothstep(0.13, 0.24, l)); if (g.z > 0.98) d = mix(d, srgb(acc) * (0.75 + 0.4 * smoothstep(0.02, 0.3, l)), 0.92); d = mix(d, vec3(0.06, 0.05, 0.1), e); }
  else if (mode < 3.5) { // cut paper: few flat tones, fibre, a light edge
    vec3 q = srgb(tone(c * 1.25)); float l = lum(q), L = (floor(l * 5.0) + 0.55 + 0.2 * smoothstep(0.35, 0.65, fract(l * 5.0))) / 5.0; if (g.a > 1.2) L = g.z > 0.98 ? max(l, 0.34) : l > 0.5 ? 0.97 : l > 0.3 ? 0.8 : l; d = mix(vec3(L), q * (L / max(l, 0.02)), 1.18); if (g.a > 1.2) d = min(d, vec3(1.0)) * (0.95 + 0.07 * vnoise(P * vec2(0.5, 0.09))); d *= 0.93 + 0.1 * vnoise(P * 0.55) + 0.07 * (vnoise(P * vec2(0.14, 1.3)) - 0.5); }
  else if (mode < 5.5) { // blueprint
    float l = lum(tone(c)); vec3 bl = mix(vec3(0.035, 0.17, 0.42), vec3(0.10, 0.32, 0.62), smoothstep(0.02, 0.6, l)); vec2 f = abs(fract(P / 60.0) - 0.5), f2 = abs(fract(P / 12.0) - 0.5); bl += 0.07 * smoothstep(0.485, 0.5, max(f.x, f.y)) + 0.022 * smoothstep(0.46, 0.5, max(f2.x, f2.y)); d = mix(bl, vec3(0.93, 0.97, 1.0), clamp(e * 1.15, 0.0, 1.0)); if (g.z > 0.98) d = mix(d, vec3(1.0, 0.80, 0.25), 0.9 * (1.0 - e)); if (g.a > 1.2) d = mix(d, vec3(0.95, 0.98, 1.0), smoothstep(0.93, 0.98, l)); if (g.a > 1.2) d = mix(d, vec3(0.96, 0.98, 1.0), smoothstep(2.5, 5.0, lum(c))); }
  else { // chalk on a board
    float l = lum(tone(c)), n = vnoise(P * 0.9 + floor(t * 8.0) * 7.0), m = vnoise(P * 0.012); vec3 bd = mix(vec3(0.085, 0.165, 0.145), vec3(0.14, 0.24, 0.21), m); float st = smoothstep(0.55, 0.9, hatch(P * 0.8, 0.8, 0.3) * 0.0 + abs(fract((P.x + P.y) / 9.0 + (n - 0.5) * 0.3) - 0.5) * 2.0); d = bd + vec3(0.55) * st * smoothstep(0.16, 0.7, l) * (0.35 + 0.65 * n); d = mix(d, vec3(0.95, 0.94, 0.88), clamp(e * 1.8, 0.0, 1.0) * (0.62 + 0.38 * smoothstep(0.2, 0.5, n))); if (g.a > 1.2) d = mix(d, vec3(0.97, 0.96, 0.9), smoothstep(0.93, 0.98, l) * (0.6 + 0.4 * n)); if (g.z > 0.98) d = mix(d, vec3(1.0, 0.50, 0.36), 0.95 * (0.45 + 0.55 * n) * (1.0 - 0.7 * e)); if (g.a > 1.2) d = mix(d, vec3(0.97, 0.96, 0.9), smoothstep(2.5, 5.0, lum(c)) * (0.75 + 0.25 * n)); }
  vec2 v = (uv_ - 0.5) * vec2(min(asp, 1.4), 1.0); float vg = smoothstep(0.42, 1.02, length(v)); d *= 1.0 - vig * vg; float gr = h21(gl_FragCoord.xy + fract(t * 7.31) * 311.0) + h21(gl_FragCoord.xy * 1.7 + fract(t * 3.17) * 97.0) - 1.0; d += gr * grain * (1.0 - 0.6 * lum(d)); d *= fade; gl_FragColor = vec4(d, 1.0); }`;

  function makePost(S) {
    const W = S.W, H = S.H, hf = THREE.HalfFloatType, dt = new THREE.DepthTexture(W, H, THREE.UnsignedIntType); dt.format = THREE.DepthFormat;
    const A = new THREE.WebGLRenderTarget(W, H, { count: 2, type: hf, samples: S.msaa, depthTexture: dt, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); const tC = A.textures[0], tN = A.textures[1]; tN.minFilter = tN.magFilter = THREE.NearestFilter;
    const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: hf, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o }), AO = rt(W, H), B = rt(W, H), C = rt(W, H), mips = [0, 1, 2, 3, 4, 5].map((i) => rt(W >> (i + 1), H >> (i + 1))), ups = mips.map((m) => rt(m.width, m.height)), RF = rt(W >> 1, H >> 1, { depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), sc = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; sc.add(quad);
    const U = (u) => { const o = { px: { value: new THREE.Vector2(1 / W, 1 / H) }, t: { value: 0 } }; for (const k in u) o[k] = { value: u[k] }; return o; }, pass = (fs, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: U(u), depthTest: false, depthWrite: false });
    const K = H < W ? H / 1080 : W / 1080, V3 = (h) => new THREE.Vector3(...new THREE.Color(h).toArray());
    const P = { ao: pass(AO_FS, { tD: dt, tN, th: new THREE.Vector2(), rad: 0.42 }), ink: pass(INK_FS, { tC, tD: dt, tN, tA: AO.texture, ink: 1.25, aoK: 1, mode: 0, H: K, inkC: V3(PAL.ink), raw: 0 }), dof: pass(DOF_FS, { tC: B.texture, tD: dt, focus: 5, ap: 0, H: K }), dn: pass(DOWN_FS, { tC: null, first: 0 }), up: pass(UP_FS, { tC: null, tB: null }), out: pass(OUT_FS, { tC: C.texture, tB: ups[0].texture, tN, tD: dt, expo: 1, bloomK: 0.16, mode: 0, H: K, grade: 1, grain: 0.028, vig: 0.42, raw: 0, fade: 1, asp: W / H, shT: new THREE.Vector3(-0.012, 0.006, 0.03), hiT: new THREE.Vector3(0.022, 0.012, -0.008), acc: V3(S.accent), inkC: V3(PAL.ink) }) };
    const R = S.renderer, draw = (m, target) => { quad.material = m; R.setRenderTarget(target); R.render(sc, cam); };
    return { A, RF, P, run(t, f) {
      const raw = f.raw ? 1 : 0, st = S.style; for (const k in P) P[k].uniforms.t.value = t; const th = Math.tan((S.camera.fov * D2R) / 2); P.ao.uniforms.th.value.set(th * S.camera.aspect, th); if (!raw) draw(P.ao, AO);
      P.ink.uniforms.ink.value = f.ink === false ? 0 : 1.25 * st.ink; P.ink.uniforms.aoK.value = f.ao === false ? 0 : 1; P.ink.uniforms.mode.value = st.mode; P.ink.uniforms.raw.value = raw; draw(P.ink, B);
      P.dof.uniforms.focus.value = f.focus; P.dof.uniforms.ap.value = raw || st.noBlur || f.blur === false ? 0 : f.ap; draw(P.dof, C); let src = C.texture, w = W, h = H;
      if (!raw) { mips.forEach((m, i) => { P.dn.uniforms.tC.value = src; P.dn.uniforms.first.value = i ? 0 : 1; P.dn.uniforms.px.value.set(1 / w, 1 / h); draw(P.dn, m); src = m.texture; w = m.width; h = m.height; }); let prev = mips[5].texture; for (let i = 4; i >= 0; i--) { P.up.uniforms.tC.value = prev; P.up.uniforms.tB.value = mips[i].texture; P.up.uniforms.px.value.set(1 / mips[i + 1].width, 1 / mips[i + 1].height); draw(P.up, ups[i]); prev = ups[i].texture; } }
      const o = P.out.uniforms; o.mode.value = st.mode; o.raw.value = raw; o.expo.value = f.expo * (st.expo || 1); o.bloomK.value = f.grade === false ? 0 : (st.mode === 2 ? 0.5 : 0.16) * f.bloom; o.grade.value = f.grade === false ? 0 : 1; o.grain.value = f.grade === false ? 0 : 0.028; o.vig.value = f.grade === false ? 0 : f.vig; o.fade.value = f.fade; draw(P.out, null);
    } };
  }

  // ------------------------------------------------------------------ the film: reads episode.js, resolves word cues, renders any t
  const S = { W: 1920, H: 1080, msaa: 4, actors: {}, named: {}, labels: {}, style: STYLES.classic, flags: {} };
  const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, "");
  function cueFinder(words) {
    const W = words.map((w) => ({ w: norm(w.w), a: w.a, b: w.b })).filter((w) => w.w);
    return (phrase, after, end) => { const p = phrase.split(/\s+/).map(norm).filter(Boolean); for (let i = 0; i < W.length; i++) if (W[i].a >= after - 0.02 && p.every((x, j) => W[i + j] && W[i + j].w === x)) return end ? W[i + p.length - 1].b : W[i].a; return null; };
  }
  // a time is: number (seconds from the shot start), "@12.5" (film time), "end-0.4" (from the shot end), "some words", "some words+0.2", "some words>" (when they end)
  function timeOf(x, sh) {
    if (typeof x === "number") return sh.a + x; const m = String(x).match(/^(.*?)(>?)\s*([+-]\s*\d*\.?\d+)?$/), off = m[3] ? parseFloat(m[3].replace(/\s/g, "")) : 0, key = m[1].trim(); if (key[0] === "@") return parseFloat(key.slice(1)) + off; if (key === "end") return sh.b + off; if (key === "start" || key === "") return sh.a + off;
    const r = S.cue(key, (sh.from ?? sh.a) - 0.05, !!m[2]); if (r == null) throw new Error(`stick3d: shot ${sh.i + 1}: the words "${key}" are not spoken after ${sh.a.toFixed(2)} s`); return r + off;
  }
  // numeric track: 3 | [[time, value, ease?], ...]; values may be arrays
  function track(x, sh, dflt) {
    if (x == null) return dflt == null ? null : () => dflt; if (typeof x === "number") return () => x; if (!Array.isArray(x) || !Array.isArray(x[0])) return () => x;
    const K = x.map((k) => ({ t: timeOf(k[0], sh), v: k[1], e: EASE[k[2]] || smooth })), mix = (a, b, k) => (Array.isArray(a) ? a.map((q, i) => lerp(q, b[i], k)) : lerp(a, b, k));
    return (t) => { if (t <= K[0].t) return K[0].v; for (let i = 1; i < K.length; i++) if (t < K[i].t) return mix(K[i - 1].v, K[i].v, K[i].e((t - K[i - 1].t) / Math.max(1e-4, K[i].t - K[i - 1].t))); return K[K.length - 1].v; };
  }
  const steps = (x, sh, jit = 0) => { if (x == null) return null; const L = Array.isArray(x) && Array.isArray(x[0]) ? x : [[-999, x]]; return L.map((k) => ({ t: k[0] === -999 ? -1e9 : timeOf(k[0], sh) + jit, v: k[1], d: k[2] })); };
  const stepFn = (x, sh) => { const s = steps(x, sh); if (!s) return () => null; return (t) => { const k = stepAt(s, t); return k ? k.v : null; }; };

  function bindActor(f, a, sh, jit = 0) {
    const A = { at: v3(a.at || [0, 0]), lying: false }; f.scaleHint = (f.spec.scale || 1) * (typeof a.scale === "number" ? a.scale : 1); const def = (x, d) => { const s = steps(x, sh, jit) || [{ t: -1e9, v: d }]; if (s[0].t > -1e8) s.unshift({ t: -1e9, v: s.length && typeof d !== "undefined" ? d : s[0].v }); return s; };
    A.pose = def(a.pose, "idle"); A.mood = def(a.mood, "calm"); for (const [what, list, dict] of [["pose", A.pose, POSE], ["mood", A.mood, MOOD]]) for (const k of list) if (!dict[k.v]) throw new Error(`stick3d: shot ${sh.i + 1}: unknown ${what} "${k.v}". Known: ${Object.keys(dict).join(", ")}`); A.look = a.look == null ? null : def(a.look, "ahead"); A.face = a.face == null ? null : def(a.face, 0);
    if (a.move) { let from = A.at.clone(), n0 = 0, pb = -1e9; const list = Array.isArray(a.move[0]) ? a.move : [a.move]; A.move = list.map((m) => { const to = v3(m[2]), mode = m[3] || "walk", t0 = timeOf(m[0], sh) + jit, D = from.distanceTo(to), t1 = m[1] == null || m[1] === "auto" ? t0 + D / SPEED[mode] : timeOf(m[1], sh) + jit, r = { a: t0, b: Math.max(t0 + 0.1, t1), from, to, mode, n0: n0 % 2, contIn: t0 - pb < 0.04 }; n0 += Math.max(1, Math.round(D / f.scaleHint / STEP[mode])); from = to.clone(); pb = r.b; return r; }); A.move.forEach((m, i) => (m.contOut = !!(A.move[i + 1] && A.move[i + 1].contIn))); if (a.cutOut) A.move[A.move.length - 1].contOut = true; if (a.cutIn) A.move[0].contIn = true; }
    A.hold = a.hold ? { R: a.hold.R !== undefined ? stepFn(a.hold.R, sh) : null, L: a.hold.L !== undefined ? stepFn(a.hold.L, sh) : null } : null; A.strafe = a.strafe; A.talk = a.talk ? track(a.talk === true ? 1 : a.talk, sh) : null; A.hop = track(a.hop, sh); A.wind = track(a.wind, sh); A.squash = track(a.squash, sh); A.show = track(a.show, sh);
    const kb = a.pop != null ? timeOf(a.pop, sh) + jit : null, ks = Array.isArray(a.scale) ? track(a.scale, sh) : null; if (kb != null || ks) A.scale = (t) => (ks ? ks(t) : 1) * (kb != null ? (t < kb ? 0.0001 : EASE.back((t - kb) / 0.34)) : 1); if (kb != null) { const sh0 = A.show; A.show = (t) => (t < kb ? 0 : sh0 ? sh0(t) : 1); }
    if (a.reach) { A.reach = {}; for (const s of ["R", "L"]) if (a.reach[s]) { const r = a.reach[s]; A.reach[s] = { p: ((p) => { const q = V(); return (t) => { const v = p(t); return q.set(v[0], v[1], v[2]); }; })(track(r.at, sh)), k: track(r.k ?? 1, sh) }; } }
    const hits = A.mood.filter((m) => m.t > -1e8); if (hits.length) A.take = (t) => { let s = 0; for (const m of hits) { const d = t - m.t, k = m.v === "shock" ? 1.5 : 0.8; if (d > -0.1 && d < 0.5) s += k * (d < 0.04 ? 0.1 * smooth((d + 0.1) / 0.14) : 0.1 * Math.exp(-(d - 0.04) * 11) * Math.cos((d - 0.04) * 26)); } return s; }; // squash, then stretch, on a change of mood
    return A;
  }
  const WEARS = [["jacket", "tuft"], ["dress", "bun"], ["shirt", "cap"], ["hoodie", "spikes"], ["suit", "tie", "bowler"], ["jacket", "bob"], ["vest", "tie", "bald", "moustache"], ["shirt", "beanie"], ["dress", "bob", "glasses"], ["suit", "tie", "glasses", "tuft"], ["jacket", "curly"], ["shirt", "hat", "beard"], ["hoodie", "headphones", "tuft"], ["coat", "bun", "glasses"]];
  function crowdActor(i) { const id = "c" + i; if (!S.actors[id]) S.actors[id] = new Figure(S, { who: id, seed: (i * 37 + 11) % 97, wear: WEARS[(i * 5 + 2) % WEARS.length], color: CROWD[(i * 7 + 3) % CROWD.length], scale: 0.9 + hash(i * 3.1) * 0.17 }); return S.actors[id]; }
  function bindCrowd(c, sh, out) {
    const n = c.n || 12, q = rng(c.seed || 5), base = c.first || 0, sp = []; if (c.spots) sp.push(...c.spots); else if (c.line) { const a = v3(c.line[0]), b = v3(c.line[1]); for (let i = 0; i < n; i++) { const p = a.clone().lerp(b, n > 1 ? i / (n - 1) : 0); sp.push([p.x + (q() - 0.5) * (c.mess ?? 0.12), p.y, p.z + (q() - 0.5) * (c.mess ?? 0.12)]); } } else { const [x0, z0, x1, z1] = c.area || [-3, -2, 3, 2]; let tries = 0; while (sp.length < n && tries++ < 4000) { const p = [x0 + q() * (x1 - x0), z0 + q() * (z1 - z0)]; if (sp.every((s) => Math.hypot(s[0] - p[0], s[1] - p[1]) > (c.gap || 0.55) * (tries > 2000 ? 0.6 : 1))) sp.push(p); } }
    const one = (x) => (Array.isArray(x) && x.pick ? x.pick : x), pick = (x, i) => (x && x.pick ? x.pick[Math.floor(hash(i * 5.3 + (c.seed || 0)) * x.pick.length)] : x);
    sp.forEach((s, i) => { const jit = (c.stagger || 0) * hash(i * 2.9 + 1), a = { at: s, pose: pick(c.pose, i), mood: pick(c.mood, i), look: pick(c.look, i), face: pick(c.face, i), wind: c.wind, hop: c.hop, squash: c.squash, pop: c.pop, show: c.show, cutOut: c.cutOut, cutIn: c.cutIn }; if (c.hold) a.hold = { R: pick(c.hold, i) }; if (c.holdL) a.hold = { ...(a.hold || {}), L: pick(c.holdL, i) };
      if (c.move) { const p = v3(s); a.move = (Array.isArray(c.move[0]) ? c.move : [c.move]).map((m) => { const to = m[2].to ? v3(m[2].to).add(V((q() - 0.5) * (m[2].spread || 1), 0, (q() - 0.5) * (m[2].spread || 1) * 0.6)) : V(p.x + m[2][0], p.y, p.z + m[2][m[2].length - 1]); p.copy(to); return [m[0], m[1], [to.x, to.y, to.z], m[3]]; }); } out.push([crowdActor(base + i), bindActor(crowdActor(base + i), a, sh, jit)]); });
  }
  function bindProp(o, sh) {
    const p = makeProp(S, o.prop, o), at = track(o.at || [0, 0, 0], sh), keys = {}, P = { p, sh }; const rot = track(o.rot || [0, 0, 0], sh), sc = track(o.scale ?? 1, sh), a = o.from != null ? timeOf(o.from, sh) : -1e9, b = o.to != null ? timeOf(o.to, sh) : 1e9, en = o.enter, ta = o.from != null ? a : sh.a; for (const k in o.keys || {}) keys[k] = track(o.keys[k], sh); if (o.id) S.named[o.id] = p; const g = p.g; if (en === "slam") sh.bumps.push([ta + 0.16, o.hit ?? 1]); if (en === "drop") sh.bumps.push([ta + 0.2, (o.hit ?? 1) * 0.35]);
    P.update = (t) => { g.visible = t >= a && t < b; if (!g.visible) return; const q = at(t), r = rot(t); g.position.set(q[0], q[1], q[2]); if (o.on) { const [who, h] = o.on.split("."), f = S.actors[who]; if (f) { (h === "L" ? f.handL : h === "head" ? f.head : f.handR).getWorldPosition(_p); g.position.add(_p); } } g.rotation.set(r[0] * D2R, r[1] * D2R + (o.spin ? t * o.spin * TAU : 0), r[2] * D2R, "YXZ"); let s = sc(t), sy = 1; const d = t - ta;
      if (en === "pop") s *= EASE.back(d / 0.36); else if (en === "rise") g.position.y -= (1 - EASE.out(d / 0.5)) * (o.depth_ || 1.6); else if (en === "grow") sy = Math.max(0.001, EASE.back(d / 0.45)); else if (en === "slam" || en === "drop") { const T = en === "slam" ? 0.16 : 0.2, k = clamp(d / T), h = o.fall ?? (en === "slam" ? 3.2 : 2); g.position.y += (1 - k * k) * h; if (d > T) sy = 1 - 0.22 * Math.exp(-(d - T) * 10) * Math.cos((d - T) * 30); } if (o.out != null) { const k = clamp((t - timeOf(o.out, sh)) / 0.2); s *= 1 - EASE.in(k); } if (o.bob) g.position.y += sin(t * 1.8 + g.position.x) * o.bob; s = Math.max(0.0001, s); g.scale.set(s / Math.sqrt(sy), s * sy, s / Math.sqrt(sy)); if (p.update) { const v = {}; for (const k in keys) v[k] = keys[k](t); p.update(t, v); } }; g.visible = false; return P;
  }
  const SIZES = { close: [0.62, 1.42], chest: [0.95, 1.3], medium: [1.35, 1.16], full: [2.15, 0.88], wide: [4.2, 1.05] };
  function bindCam(c, sh) { // -> (t) => {p, l, fov, roll}
    const u = (t) => clamp((t - sh.a) / (sh.b - sh.a)), e = EASE[c.ease || "smooth"], tall = S.W / S.H < 1, fx = tall ? 1.62 : 1, fixF = (f) => (2 * Math.atan(Math.tan((f * D2R) / 2) * fx)) / D2R; let fn;
    if (c.on) { const list = [].concat(c.on), who = list.map((n) => S.actors[n]), [h, y] = SIZES[c.size || "medium"], f0 = c.fov || 30, an = track(c.angle ?? 15, sh), hh = track(c.height ?? 0.1, sh), zm = track(c.zoom ?? 1, sh), pu = c.push ?? 0.1, side = c.side || 0; fn = (t) => { const m = V(), tt = c.follow ? t : sh.a; let sc = 0; who.forEach((f) => { m.add(pathAt(f, tt).pos); sc += f.scaleHint; }); m.divideScalar(who.length); sc /= who.length; const D = ((h * sc) / (2 * Math.tan((f0 * D2R) / 2))) * zm(t) * (1 - pu * e(u(t))) * (tall ? 1 / fx * 1.25 : 1), a = an(t) * D2R, l = V(m.x + Math.cos(a) * side, m.y + y * sc + (c.up || 0), m.z - sin(a) * side); return { p: V(l.x + sin(a) * D, l.y + hh(t) * D * 0.5, l.z + Math.cos(a) * D), l, fov: f0 }; }; }
    else if (c.orbit) { const o = c.orbit, C = v3(o.c || [0, 1, 0]), k2 = (x) => (Array.isArray(x) ? x : [x, x]), r = k2(o.r || 5), h = k2(o.h || 1.6), a = k2(o.a || [0, 60]); fn = (t) => { const k = e(u(t)), R = lerp(r[0], r[1], k), A = lerp(a[0], a[1], k) * D2R; return { p: V(C.x + sin(A) * R, lerp(h[0], h[1], k), C.z + Math.cos(A) * R), l: C.clone(), fov: c.fov || 38 }; }; }
    else { const K = c.keys ? c.keys.map((k) => ({ t: timeOf(k[0], sh), p: v3(k[1]), l: v3(k[2]), f: k[3] || c.fov || 38, e: EASE[k[4]] || smooth })) : [{ t: sh.a, p: v3(c.from), l: v3(c.look), f: c.fov || 38, e }, { t: sh.b, p: v3(c.to || c.from), l: v3(c.lookTo || c.look), f: c.fovTo || c.fov || 38, e }]; const f = c.follow && S.actors[c.follow]; fn = (t) => { let i = 0; while (i < K.length - 2 && t > K[i + 1].t) i++; const a = K[i], b = K[i + 1] || a, k = b === a ? 0 : b.e((t - a.t) / Math.max(1e-3, b.t - a.t)), o = { p: a.p.clone().lerp(b.p, k), l: a.l.clone().lerp(b.l, k), fov: lerp(a.f, b.f, k) }; if (f) { const d = pathAt(f, t).pos.sub(pathAt(f, sh.a).pos); o.p.add(d); o.l.add(d); } return o; }; }
    const shake = track(c.shake ?? 0.35, sh), roll = track(c.roll ?? 0, sh); return (t) => { const o = fn(t), k = shake(t), d = o.p.distanceTo(o.l) * 0.012 * k; o.l.x += wob(t * 0.8, 1) * d; o.l.y += wob(t * 0.9, 5) * d; o.p.x += wob(t * 0.6, 9) * d * 0.6; let b = 0; for (const [tb, q] of sh.bumps) if (t > tb) b += q * Math.exp(-(t - tb) * 8) * sin((t - tb) * 46); o.l.y += b * 0.035 * o.p.distanceTo(o.l) * 0.3; o.roll = roll(t) * D2R + wob(t * 0.5, 3) * 0.0025 * k; o.fov = fixF(o.fov); return o; };
  }

  // ------------------------------------------------------------------ lights: one fixed rig for every set, so shaders compile once
  function makeRig() {
    const s = S.scene, R = (S.rig = {}); R.key = new THREE.SpotLight("#fff", 0, 60, 0.8, 0.55, 2); R.sun = new THREE.DirectionalLight("#fff", 0); for (const L of [R.key, R.sun]) { L.castShadow = true; L.shadow.mapSize.set(S.shadow, S.shadow); L.shadow.camera.near = 1; L.shadow.camera.far = 60; s.add(L, L.target); } R.key.shadow.bias = -0.0006; R.key.shadow.normalBias = 0.035; R.sun.shadow.bias = -0.0008; R.sun.shadow.normalBias = 0.04;
    R.rim = new THREE.DirectionalLight("#fff", 0); s.add(R.rim, R.rim.target); R.hemi = new THREE.HemisphereLight("#fff", "#000", 0); s.add(R.hemi); R.pts = [0, 1, 2, 3, 4, 5].map(() => { const p = new THREE.PointLight("#fff", 0, 8, 2); s.add(p); return p; }); s.fog = new THREE.FogExp2("#000", 0.01);
    const es = new THREE.Scene(), bx = (c, k, w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); es.add(m); }; bx("#1c3f4a", 0.5, 20, 12, 20, 0, 3, 0); bx("#ffc98a", 7, 5, 0.1, 5, -3, 8, 2); bx("#7fd0e0", 4, 0.1, 6, 2.4, 9, 3, -2); bx("#ffb765", 3, 0.1, 3, 5, -9, 2, 3); bx("#2a1c28", 0.6, 20, 0.1, 20, 0, -2.9, 0);
    const pm = new THREE.PMREMGenerator(S.renderer); s.environment = pm.fromScene(es, 0.03).texture;
  }
  const WHITE = new THREE.Color("#fff");
  function applyLight(L, dim) {
    const R = S.rig, on = (o, l, k) => { if (!o) { l.intensity = 0; return false; } l.color.set(o.color); l.intensity = o.power * k; l.position.set(...o.from); if (l.target) { l.target.position.set(...(o.to || [0, 0, 0])); l.target.updateMatrixWorld(); } return true; };
    if (on(L.key, R.key, dim)) { R.key.color.lerp(WHITE, 0.32); R.key.angle = (L.key.angle || 45) * D2R; R.key.penumbra = L.key.edge ?? 0.6; R.key.shadow.radius = (L.key.soft || 20) * (S.shadow / 2048); } if (on(L.sun, R.sun, dim)) { const c = R.sun.shadow.camera, z = L.sun.size || 8; c.left = c.bottom = -z; c.right = c.top = z; c.updateProjectionMatrix(); R.sun.shadow.radius = (L.sun.soft || 10) * (S.shadow / 2048); } on(L.rim, R.rim, dim * 1.9); R.hemi.color.set(L.hemi[0]); R.hemi.groundColor.set(L.hemi[1]); R.hemi.intensity = L.hemi[2] * 1.5 * dim;
    { const p = R.pts[5]; p.position.copy(S.camera.position); p.position.y += 0.5; p.color.set("#ffe9d2"); p.decay = 1; p.distance = 16; p.intensity = (L.fill ?? 1.7) * dim; } // a soft light that travels with the camera, so faces stay readable
    R.pts.slice(0, 5).forEach((p, i) => { const q = (L.pts || [])[i]; if (!q) { p.intensity = 0; return; } p.position.set(q[0], q[1], q[2]); p.color.set(q[3]); p.intensity = q[4] * dim; p.distance = q[5]; }); S.scene.fog.color.set(L.fog[0]).multiplyScalar(dim); S.scene.fog.density = L.fog[1]; S.scene.environmentIntensity = (L.env ?? 0.5) * dim;
  }

  // ------------------------------------------------------------------ init
  function build(canvas, ep, words) {
    S.ep = ep; S.W = canvas.width; S.H = canvas.height; S.accent = ep.accent || PAL.accent; PAL.accent = S.accent; S.labels = ep.labels || {}; S.style = STYLES[ep.style || "classic"]; if (!S.style) throw new Error(`stick3d: unknown style "${ep.style}". Known: ${Object.keys(STYLES).join(", ")}`); faceInk = S.style.mode === 2 ? "#ffe9b8" : S.style.mode === 5 ? "#0b2f66" : S.style.mode === 6 ? "#16302a" : PAL.ink;
    const W = words || { words: [], env: [], fps: 30 }; S.cue = cueFinder(W.words); S.env = (t) => { const i = t * (W.fps || 30), a = Math.floor(i), E = W.env || []; return clamp(lerp(E[a] || 0, E[a + 1] || 0, i - a) * 1.25 - 0.06); }; S.quality = ep.quality || "high"; S.msaa = S.quality === "draft" ? 0 : 4; S.shadow = S.quality === "draft" ? 1024 : 2048;
    const R = (S.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: "high-performance" })); R.setPixelRatio(1); R.setSize(S.W, S.H, false); R.outputColorSpace = THREE.LinearSRGBColorSpace; R.toneMapping = THREE.NoToneMapping; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap;
    S.scene = new THREE.Scene(); S.root = new THREE.Group(); S.scene.add(S.root); S.camera = new THREE.PerspectiveCamera(38, S.W / S.H, NEAR, FAR); S.mirror = new THREE.PerspectiveCamera(); makeRig(); S.post = makePost(S); S.sets = {};
    for (const who in ep.cast || {}) S.actors[who] = new Figure(S, { who, ...ep.cast[who] });
    const dur = ep.duration || W.duration || 10; S.duration = dur; let prev = 0; S.shots = ep.shots.map((s, i) => { const sh = { i, s, bumps: [], from: prev }; sh.a = i === 0 ? 0 : timeOf(s.at, { a: prev, from: prev + 0.01, b: dur, i }); if (typeof s.at === "number" && i) sh.a = s.at; prev = sh.a; return sh; }); S.shots.forEach((sh, i) => { sh.b = i + 1 < S.shots.length ? S.shots[i + 1].a : dur; if (sh.b <= sh.a) throw new Error(`stick3d: shot ${i + 1} ends (${sh.b}) before it starts (${sh.a})`); sh.from = sh.a - 0.12; });
    S.shots.forEach((sh) => { const s = sh.s, def = SETS[s.set]; if (!def) throw new Error(`stick3d: shot ${sh.i + 1}: unknown set "${s.set}". Known: ${Object.keys(SETS).join(", ")}`); sh.setKey = def.share || s.set; if (!S.sets[sh.setKey]) { const g = grp(S.root); S.sets[sh.setKey] = { g, update: def.build(g, S) }; } sh.light = { ...def, ...(s.light || {}) }; for (const k of ["key", "sun", "rim"]) if (s.light && s.light[k] && def[k]) sh.light[k] = { ...def[k], ...s.light[k] };
      sh.vals = {}; for (const k in s.values || {}) sh.vals[k] = track(s.values[k], sh); sh.actors = (s.actors || []).map((a) => { const f = S.actors[a.who]; if (!f) throw new Error(`stick3d: shot ${sh.i + 1}: "${a.who}" is not in cast`); return [f, bindActor(f, a, sh)]; }); for (const c of [].concat(s.crowd || [])) bindCrowd(c, sh, sh.actors); sh.props = (s.props || []).map((o) => bindProp(o, sh)); sh.actors.forEach(([f, A]) => (f.A = A)); sh.cam = bindCam(s.cam || { from: [0, 1.6, 6], look: [0, 1, 0] }, sh); sh.focus = s.focus != null ? steps(s.focus, sh) : null; sh.dim = track(s.dim ?? 1, sh); sh.fade = track(s.fade ?? 1, sh); sh.view = stepFn(s.view || "full", sh); sh.expo = track(s.expo ?? 1, sh); sh.apk = track(s.blur ?? 1, sh); });
    for (const k in S.actors) S.actors[k].A = null;
    const gm = (c, o = {}) => { const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, ...o }); m.userData.tag = { value: new THREE.Vector4(0.8, 0.4, 0, 1) }; m.onBeforeCompile = tagMaterial; return m; }; S.grey = gm("#c9c4ba"); S.wire = new THREE.MeshBasicMaterial({ color: "#58d7dc", wireframe: true, transparent: true, opacity: 0.35, depthWrite: false }); S.wire.userData.tag = { value: new THREE.Vector4(0, 0, 0, 0) }; S.wire.onBeforeCompile = tagMaterial;
  }
  function bones(on) { // joint view: what the engine really computes
    for (const k in S.actors) { const f = S.actors[k]; if (!on || !f.g.visible || !f.A) { if (f.bn) f.bn.g.visible = false; continue; } if (!f.bn) { const g = new THREE.Group(); S.root.add(g); const jm = new THREE.MeshBasicMaterial({ color: "#ffb257" }), bm = new THREE.MeshBasicMaterial({ color: "#eafcff" }); for (const m of [jm, bm]) { m.userData.tag = { value: new THREE.Vector4(0, 0, 0, 1) }; m.onBeforeCompile = tagMaterial; m.depthTest = false; m.transparent = true; } const N = ["hip", "mid", "neck", "shR", "shL", "elR", "elL", "haR", "haL", "hiR", "hiL", "knR", "knL", "anR", "anL"]; f.bn = { g, N, j: N.map(() => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.026, 14, 10), jm); m.renderOrder = 22; m.frustumCulled = false; g.add(m); return m; }), L: [["hip", "mid"], ["mid", "neck"], ["neck", "shR"], ["neck", "shL"], ["shR", "elR"], ["elR", "haR"], ["shL", "elL"], ["elL", "haL"], ["hip", "hiR"], ["hip", "hiL"], ["hiR", "knR"], ["knR", "anR"], ["hiL", "knL"], ["knL", "anL"]], b: [] }; f.bn.b = f.bn.L.map(() => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 1, 8), bm); m.renderOrder = 21; m.frustumCulled = false; g.add(m); return m; }); }
      const B = f.bn, w = {}; B.g.visible = true; for (const n of B.N) w[n] = f.body.localToWorld(f.J[n].clone()); B.N.forEach((n, i) => B.j[i].position.copy(w[n])); B.L.forEach(([a, b], i) => { const m = B.b[i]; m.position.lerpVectors(w[a], w[b], 0.5); m.scale.y = w[a].distanceTo(w[b]); m.quaternion.setFromUnitVectors(V(0, 1, 0), V().subVectors(w[b], w[a]).normalize()); }); }
  }
  function render(t) {
    if (!S.shots) return; t = clamp(t, 0, S.duration - 1e-3); let sh = S.shots[0]; for (const x of S.shots) if (t >= x.a - 1e-5) sh = x; S.shot = sh;
    if (S.cur !== sh) { S.cur = sh; for (const k in S.actors) { S.actors[k].A = null; S.actors[k].g.visible = false; for (const h in S.actors[k].held) S.actors[k].held[h].g.visible = false; } for (const x of S.shots) if (x !== sh) x.props.forEach((p) => (p.p.g.visible = false)); for (const k in S.sets) S.sets[k].g.visible = k === sh.setKey; for (const [f, A] of sh.actors) { f.A = A; } }
    for (const [f, A] of sh.actors) f.scaleHint = A.sh ?? (A.sh = f.scaleHint); const cam = S.camera, c = sh.cam(t); cam.position.copy(c.p); cam.up.set(0, 1, 0); cam.fov = c.fov; cam.lookAt(c.l); cam.rotateZ(c.roll); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const v = {}; for (const k in sh.vals) v[k] = sh.vals[k](t); S.sets[sh.setKey].update(t, v); for (const [f] of sh.actors) f.update(t); for (const p of sh.props) p.update(t); const dim = sh.dim(t); applyLight(sh.light, dim);
    let fp = c.l; if (!sh.focus && sh.actors.length && !sh.s.crowd) sh.focus = [{ t: -1e9, v: sh.s.actors[0].who }]; if (sh.focus) { const i = sh.focus.reduce((r, k, j) => (t >= k.t ? j : r), 0), at = (k) => { const x = k.v; if (Array.isArray(x)) return v3(x); const f = S.actors[x]; if (f && f.A) return f.head.getWorldPosition(V()); return S.named[x] ? S.named[x].g.position : c.l; }; fp = at(sh.focus[i]); if (i) fp = at(sh.focus[i - 1]).clone().lerp(fp, smooth((t - sh.focus[i].t) / 0.4)); }
    const dir = V(); cam.getWorldDirection(dir); const fd = Math.max(0.4, V().subVectors(fp, cam.position).dot(dir)); const view = sh.view(t) || "full", F = S.flags, R = S.renderer, sc = S.scene, raw = view === "wire" || view === "bones", lay = ["shapes", "light", "ink", "blur"].indexOf(view), grey = view === "grey" || view === "shapes"; // the layer views switch the look on step by step
    sc.traverse((o) => { if (o.userData.fx) o.visible = !raw && !grey; }); bones(view === "bones"); sc.overrideMaterial = raw ? S.wire : grey ? S.grey : null; S.wire.opacity = view === "bones" ? 0.07 : 0.3; if (raw) { sc.background = new THREE.Color("#0b1a2c"); } else sc.background = new THREE.Color(sh.light.fog[0]).multiplyScalar(dim);
    if (view === "bones") { /* bones use their own materials: draw them on top afterwards */ for (const k in S.actors) if (S.actors[k].bn) S.actors[k].bn.g.visible = false; }
    R.shadowMap.autoUpdate = true; const m = S.mirror; m.copy(cam, false); m.position.set(cam.position.x, -cam.position.y, cam.position.z); const l2 = cam.position.clone().add(dir); m.up.set(0, -1, 0); m.lookAt(l2.x, -l2.y, l2.z); m.updateMatrixWorld(); m.projectionMatrix.copy(cam.projectionMatrix); m.projectionMatrixInverse.copy(cam.projectionMatrixInverse); REFL.uReflM.value.multiplyMatrices(m.projectionMatrix, m.matrixWorldInverse);
    REFL.tRefl.value = null; const hid = []; if (!raw) { sc.traverse((o) => { if (o.isMesh && o.visible && o.material.userData.refl) { o.visible = false; hid.push(o); } }); R.setRenderTarget(S.post.RF); R.clear(); R.render(sc, m); hid.forEach((o) => (o.visible = true)); R.shadowMap.autoUpdate = false; REFL.tRefl.value = S.post.RF.texture; }
    R.setRenderTarget(S.post.A); R.clear(); R.render(sc, cam); if (view === "bones") { bones(true); sc.overrideMaterial = null; const vis = S.root.children.map((o) => o.visible), keep = new Set(Object.values(S.actors).map((f) => f.bn && f.bn.g)); S.root.children.forEach((o) => { if (!keep.has(o)) o.visible = false; }); const bg = sc.background; sc.background = null; R.autoClear = false; R.render(sc, cam); R.autoClear = true; sc.background = bg; S.root.children.forEach((o, i) => (o.visible = vis[i])); bones(false); }
    S.post.run(t, { focus: fd, ap: sh.apk(t) * (S.ep.blur ?? 1) * 0.85, expo: (S.ep.exposure || 1) * sh.expo(t), bloom: sh.s.bloom ?? 1, vig: sh.s.vignette ?? 0.42, fade: sh.fade(t), raw, ink: lay >= 0 && lay < 2 ? false : F.ink, blur: lay >= 0 && lay < 3 ? false : F.blur, grade: lay >= 0 ? false : F.grade, ao: F.ao }); sc.overrideMaterial = null;
  }
  async function start(canvas, ep, words) {
    await document.fonts.load(`800 40px ${FONT}`, "ABC123$"); await document.fonts.ready; build(canvas, ep, words); S.flags = { ...(ep.flags || {}) };
    for (const sh of S.shots) render((sh.a + sh.b) / 2); // compile everything before the first captured frame
    const px = new Uint8Array(4), gl = S.renderer.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); render(0);
  }
  window.Stick3D = { start, render, S, STYLES, SKINS, MOOD, POSE, PROP, SETS, EASE, PAL, THREE, mat, box, cyl, ball, lathe, ring, plane, pipe, floor, board, text3d, grp, track };
})();
