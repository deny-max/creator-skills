// Five three.js material studies for ep04: soap film, kintsugi porcelain, ink in water, dispersive crystal, paper lotus.
// Deterministic: every frame is a function of the time passed to render(t). No randomness, no clock.
// Usage: const s = window.Mats.create(canvas, "bubble"); s.render(t, { naive: 0 });
// naive = 1 renders the "first try" look (the common shortcut) for before/after shots.
// bubble also takes { base }: the film's base thickness (default 0.55); other values shift the whole palette.
(function () {
  const GLSL = `
float h31(vec3 p){ p=fract(p*0.3183099+0.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
vec3 h33(vec3 p){ return vec3(h31(p), h31(p+19.19), h31(p+47.7)); }
// A dark photo studio: a top softbox, coloured side strips, thin vertical sparkle strips.
vec3 envMap(vec3 d){
  d = normalize(d);
  vec3 c = mix(vec3(0.012,0.012,0.025), vec3(0.05,0.045,0.09), clamp(d.y*0.5+0.5,0.0,1.0));
  c += vec3(1.0,0.97,0.92)*3.0 * smoothstep(0.80,0.86,d.y) * (1.0-smoothstep(0.45,0.5,abs(d.x)));
  c += vec3(0.55,0.35,1.0)*2.2 * (1.0-smoothstep(-0.84,-0.78,d.x)) * (1.0-smoothstep(0.38,0.45,abs(d.y)));
  c += vec3(1.0,0.35,0.55)*2.0 * smoothstep(0.78,0.84,d.x) * (1.0-smoothstep(0.28,0.35,abs(d.y-0.1)));
  c += vec3(0.25,0.75,1.0)*1.2 * smoothstep(0.75,0.82,d.z) * (1.0-smoothstep(0.1,0.2,abs(d.y+0.15)));
#ifndef NO_STRIPS
  c += vec3(1.0)*1.2 * smoothstep(0.985,0.995,abs(sin(atan(d.z,d.x)*6.0))) * smoothstep(-0.2,0.3,d.y);
#endif
  return c;
}
vec3 tonemap(vec3 c){ c = (c*(2.51*c+0.03))/(c*(2.43*c+0.59)+0.14); return pow(clamp(c,0.0,1.0), vec3(1.0/2.2)); }
`;
  const VS_SURF = `
uniform float t; varying vec3 vN; varying vec3 vW; varying vec3 vO;
void main(){
  vO = position;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

  function bgTexture(stops, cx = 0.5, cy = 0.42) {
    const c = document.createElement("canvas");
    c.width = 512; c.height = 288;
    const g = c.getContext("2d");
    const gr = g.createRadialGradient(512 * cx, 288 * cy, 10, 512 * cx, 288 * cy, 420);
    stops.forEach(([o, col]) => gr.addColorStop(o, col));
    g.fillStyle = gr; g.fillRect(0, 0, 512, 288);
    return new THREE.CanvasTexture(c);
  }

  function base(canvas, bg) {
    const R = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, alpha: false });
    R.setPixelRatio(1);
    R.setSize(canvas.width, canvas.height, false);
    const S = new THREE.Scene();
    S.background = bg;
    const C = new THREE.PerspectiveCamera(32, canvas.width / canvas.height, 0.1, 100);
    return { R, S, C };
  }

  const U = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { value: v }]));

  // 1. Soap film: thin-film interference, thinner at the top, swirling bands, both walls visible.
  function bubble(canvas) {
    const { R, S, C } = base(canvas, bgTexture([[0, "#1a1530"], [0.6, "#0a0a14"], [1, "#040408"]]));
    const uni = U({ t: 0, naive: 0, base: 0.55 });
    const mat = new THREE.ShaderMaterial({
      uniforms: uni, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: `
uniform float t; varying vec3 vN; varying vec3 vW; varying vec3 vO;
void main(){
  vO = position;
  vec3 p = position + normal*0.025*sin(position.y*5.0 + t*1.7 + position.x*3.0);
  vec4 w = modelMatrix * vec4(p, 1.0);
  vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
      fragmentShader: "#define NO_STRIPS\n" + GLSL + `
uniform float t; uniform float naive; uniform float base; varying vec3 vN; varying vec3 vW; varying vec3 vO;
void main(){
  vec3 N = normalize(vN); if(!gl_FrontFacing) N = -N;
  vec3 V = normalize(cameraPosition - vW);
  float ct = clamp(abs(dot(N,V)), 0.0, 1.0);
  vec3 e = envMap(reflect(-V,N));
  float F = 0.04 + 0.96*pow(1.0-ct, 5.0);
  float swirl = sin(vO.x*3.1 + t*0.7 + sin(vO.y*4.0 - t*0.5)*1.5) * sin(vO.z*2.7 - t*0.4) + 0.5*sin(vO.y*6.0 + vO.x*2.0 + t*0.9);
  float thick = base - 0.32*vO.y + 0.18*swirl;
  float ctt = sqrt(1.0 - (1.0-ct*ct)/1.77);
  vec3 film = 0.5 + 0.5*cos(6.2832*(thick*ctt*2.6 + vec3(0.0,0.33,0.67)));
  vec3 col = film * (e*0.6 + 0.05) * (0.18 + 0.82*F) + e*F*0.45;
  vec3 plain = vec3(0.55,0.75,1.0)*0.08 + e*F*0.55;
  gl_FragColor = vec4(tonemap(mix(col, plain, naive)), 1.0);
}`,
    });
    const geo = new THREE.SphereGeometry(1, 96, 64);
    const B = [[0, 0.1, 0, 1.15, 0], [-2.1, 0.7, -1.2, 0.6, 1.3], [1.9, -0.5, -0.6, 0.72, 2.1], [1.2, 1.25, -2.2, 0.42, 3.4], [-1.4, -0.95, 0.4, 0.35, 4.2], [2.9, 1.0, -3.0, 0.5, 5.0], [-3.0, -0.2, -2.6, 0.55, 0.7]];
    const meshes = B.map(([x, y, z, s]) => { const m = new THREE.Mesh(geo, mat); m.scale.setScalar(s); S.add(m); return m; });
    return {
      renderer: R,
      render(t, o = {}) {
        uni.t.value = t; uni.naive.value = o.naive || 0; uni.base.value = o.base ?? 0.55;
        meshes.forEach((m, i) => { const [x, y, z, , ph] = B[i]; m.position.set(x + 0.12 * Math.sin(t * 0.4 + ph), y + 0.15 * Math.sin(t * 0.55 + ph * 1.7) + 0.05 * t, z); m.rotation.y = t * 0.15 + ph; });
        const a = 0.25 * Math.sin(t * 0.12);
        C.position.set(6.2 * Math.sin(a), 0.35, 6.2 * Math.cos(a)); C.lookAt(0, 0.1, 0);
        R.render(S, C);
      },
    };
  }

  // 2. Kintsugi: a glazed porcelain vase cracks, then the cracks fill with liquid gold.
  function kintsugi(canvas) {
    const { R, S, C } = base(canvas, bgTexture([[0, "#2a2320"], [0.55, "#120f0d"], [1, "#050404"]], 0.5, 0.35));
    const uni = U({ t: 0, naive: 0, crack: 0, gold: 0, P0: new THREE.Vector3(0.55, 0.35, 0.65) });
    const prof = [[0.001, -1.05], [0.42, -1.05], [0.58, -0.92], [0.82, -0.45], [0.92, 0.0], [0.82, 0.42], [0.55, 0.72], [0.36, 0.9], [0.34, 1.05], [0.42, 1.14], [0.44, 1.17]];
    const curve = new THREE.SplineCurve(prof.map(([x, y]) => new THREE.Vector2(x, y)));
    const geo = new THREE.LatheGeometry(curve.getPoints(90), 160);
    const mat = new THREE.ShaderMaterial({
      uniforms: uni, vertexShader: VS_SURF,
      fragmentShader: GLSL + `
uniform float t; uniform float naive; uniform float crack; uniform float gold; uniform vec3 P0;
varying vec3 vN; varying vec3 vW; varying vec3 vO;
vec2 vor(vec3 p){
  vec3 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
  for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) for(int z=-1;z<=1;z++){
    vec3 g = vec3(float(x),float(y),float(z)); vec3 r = g + h33(i+g) - f; float d = dot(r,r);
    if(d < d1){ d2 = d1; d1 = d; } else if(d < d2){ d2 = d; }
  }
  return vec2(sqrt(d1), sqrt(d2));
}
void main(){
  vec3 N = normalize(vN); vec3 V = normalize(cameraPosition - vW); vec3 R = reflect(-V,N);
  vec3 L = normalize(vec3(-0.5,0.8,0.6));
  float ct = max(dot(N,V),0.0); float F = 0.04 + 0.96*pow(1.0-ct,5.0);
  vec3 porcelain = vec3(0.93,0.91,0.87) * (0.28 + 0.62*max(dot(N,L),0.0) + 0.18*(0.5+0.5*N.y));
  porcelain += envMap(R)*F*0.9 + vec3(1.0)*pow(max(dot(R,L),0.0),90.0)*1.6;
  vec2 v = vor(vO*1.45 + vec3(0.0,0.0,1.7));
  float edge = v.y - v.x;
  float dd = distance(vO, P0);
  float cm = 1.0 - smoothstep(crack*3.4-0.2, crack*3.4, dd);
  float gm = 1.0 - smoothstep(gold*3.4-0.35, gold*3.4, dd);
  float line = (1.0 - smoothstep(0.012 + 0.03*gm, 0.03 + 0.04*gm, edge)) * cm;
  vec3 gN = normalize(N + 0.35*(h33(floor(vO*40.0))-0.5));
  vec3 goldC = vec3(1.0,0.74,0.32) * (0.25 + envMap(reflect(-V,gN))*1.1) + vec3(1.0,0.62,0.2)*0.55*(0.6+0.4*sin(t*2.0+dd*6.0));
  vec3 flatG = vec3(0.86,0.72,0.18);
  vec3 crackCol = mix(vec3(0.07,0.06,0.05), mix(goldC, flatG, naive), gm);
  gl_FragColor = vec4(tonemap(mix(porcelain, crackCol, line)), 1.0);
}`,
    });
    const vase = new THREE.Mesh(geo, mat);
    S.add(vase);
    return {
      renderer: R,
      render(t, o = {}) {
        uni.t.value = t; uni.naive.value = o.naive || 0;
        uni.crack.value = o.crack ?? Math.min(1, Math.max(0, (t - 0.6) / 1.6));
        uni.gold.value = o.gold ?? Math.min(1, Math.max(0, (t - 2.6) / 3.2));
        vase.rotation.y = -0.6 + t * 0.22;
        C.position.set(0, 0.4, 4.4); C.lookAt(0, 0.08, 0);
        R.render(S, C);
      },
    };
  }

  // 3. Ink in water: three drops roll into vortex rings that break into lobes and fingers.
  function ink(canvas) {
    const { R, S, C } = base(canvas, bgTexture([[0, "#f4f6f9"], [0.7, "#dde3ea"], [1, "#c4ccd6"]], 0.5, 0.3));
    const N = 90000, seed = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) {
      const h = (k) => { const x = Math.sin((i + 1) * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
      seed.set([h(1), h(2), h(3), h(4)], i * 4);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    geo.setAttribute("seed", new THREE.BufferAttribute(seed, 4));
    const uni = U({ t: 0, naive: 0, px: canvas.height / 2 });
    const mat = new THREE.ShaderMaterial({
      uniforms: uni, transparent: true, depthWrite: false,
      vertexShader: `
uniform float t; uniform float naive; uniform float px; attribute vec4 seed; varying vec3 vC; varying float vA;
void main(){
  float k = floor(seed.w*3.0);
  float t0 = k*1.3; vec3 drop = vec3(k==0.0?-0.9:(k==1.0?0.75:0.0), 1.55, k==2.0?-0.6:0.0);
  vC = k==0.0 ? vec3(0.04,0.12,0.5) : (k==1.0 ? vec3(0.62,0.04,0.18) : vec3(0.0,0.36,0.42));
  float s = max(0.0, t - t0);
  float cy = drop.y - 1.75*(1.0-exp(-s*0.42));
  float R = 0.12 + 0.62*(1.0-exp(-s*0.33));
  float th = seed.x*6.2832 + 0.08*s;
  R *= 1.0 + 0.18*smoothstep(1.0,4.0,s)*sin(th*7.0 + k*2.0);
  float r = (0.05 + 0.24*(1.0-exp(-s*0.5))) * sqrt(seed.y);
  float ph = seed.z*6.2832 + s*1.7;
  vec3 ring = vec3(cos(th)*(R + r*cos(ph)), cy + r*sin(ph), sin(th)*(R + r*cos(ph)));
  float stemT = fract(seed.z*7.31);
  vec3 stem = vec3(0.09*cos(th)*sqrt(seed.y), mix(drop.y, cy, stemT), 0.09*sin(th)*sqrt(seed.y));
  vec3 p = (seed.y < 0.1 ? stem : ring);
  p += smoothstep(0.3,5.0,s) * (0.1*vec3(sin(p.y*7.0 + s + seed.x*20.0), sin(p.z*6.0 - s*0.8), sin(p.x*7.0 + s*1.1)) + 0.05*vec3(sin(p.y*19.0 + s*1.3), sin(p.x*17.0 - s), sin(p.z*21.0 + s*0.7)));
  float pth = seed.x*6.2832, pph = acos(2.0*seed.z-1.0);
  vec3 pdir = vec3(sin(pph)*cos(pth), cos(pph), sin(pph)*sin(pth));
  vec3 puff = vec3(drop.x, drop.y - 0.6*(1.0-exp(-s*0.4)), drop.z) + pdir*pow(seed.y, 0.33)*0.75*(1.0-exp(-s*0.5));
  p = mix(p + drop*vec3(1.0,0.0,1.0), puff, naive);
  vA = s > 0.0 ? 0.2 : 0.0;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = (s > 0.0 ? 3.0 : 0.0) * 5.0 / -mv.z;
  gl_Position = projectionMatrix * mv;
}`,
      fragmentShader: `
varying vec3 vC; varying float vA;
void main(){ vec2 q = gl_PointCoord - 0.5; float d = dot(q,q); if(d > 0.25) discard; gl_FragColor = vec4(vC, vA*(1.0 - d*4.0)); }`,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    S.add(pts);
    return {
      renderer: R,
      render(t, o = {}) {
        uni.t.value = t; uni.naive.value = o.naive || 0;
        pts.rotation.y = t * 0.05;
        C.position.set(0, 0.1, 4.6); C.lookAt(0, 0.1, 0);
        R.render(S, C);
      },
    };
  }

  // 4. Crystal: a faceted gem; each colour channel refracts at its own index, so white light splits into fire.
  function crystal(canvas) {
    const { R, S, C } = base(canvas, bgTexture([[0, "#151a2e"], [0.5, "#07080f"], [1, "#020204"]], 0.5, 0.35));
    const prof = [[0.001, -1.0], [1.0, 0.05], [1.0, 0.12], [0.62, 0.5], [0.001, 0.5]].map(([x, y]) => new THREE.Vector2(x, y));
    let geo = new THREE.LatheGeometry(prof, 12).toNonIndexed();
    geo.computeVertexNormals();
    const uni = U({ t: 0, naive: 0 });
    const mat = new THREE.ShaderMaterial({
      uniforms: uni, vertexShader: VS_SURF,
      fragmentShader: GLSL + `
uniform float t; uniform float naive; varying vec3 vN; varying vec3 vW; varying vec3 vO;
void main(){
  vec3 N = normalize(cross(dFdx(vW), dFdy(vW)));
  vec3 V = normalize(cameraPosition - vW);
  if(dot(N,V) < 0.0) N = -N;
  float ct = max(dot(N,V),0.0); float F = 0.06 + 0.94*pow(1.0-ct,5.0);
  vec3 refl = envMap(reflect(-V,N));
  float sp = 0.28*(1.0-naive);
  vec3 axis = normalize(vec3(0.3,1.0,0.2));
  float ca = t*0.6; mat3 rot = mat3(cos(ca),0.0,sin(ca), 0.0,1.0,0.0, -sin(ca),0.0,cos(ca));
  vec3 Tr = rot*reflect(refract(-V,N,1.0/(2.42-sp)), axis);
  vec3 Tg = rot*reflect(refract(-V,N,1.0/2.42), axis);
  vec3 Tb = rot*reflect(refract(-V,N,1.0/(2.42+sp)), axis);
  vec3 body = 1.5*vec3(envMap(Tr).r, envMap(Tg).g, envMap(Tb).b);
  vec3 L = normalize(vec3(0.3,1.0,0.4));
  float glint = pow(max(dot(reflect(-V,N),L),0.0), 220.0) * 6.0 * (1.0-naive);
  gl_FragColor = vec4(tonemap(body*0.95*(1.0-F) + refl*F + glint), 1.0);
}`,
    });
    mat.extensions = { derivatives: true };
    const gem = new THREE.Mesh(geo, mat);
    S.add(gem);
    return {
      renderer: R,
      render(t, o = {}) {
        uni.t.value = t; uni.naive.value = o.naive || 0;
        gem.rotation.set(0.35 + 0.08 * Math.sin(t * 0.5), t * 0.45, 0.12);
        C.position.set(0, 0.9, 3.7); C.lookAt(0, -0.1, 0);
        R.render(S, C);
      },
    };
  }

  // 5. Paper lotus: three rings of creased paper petals open from a closed bud.
  function lotus(canvas) {
    const { R, S, C } = base(canvas, bgTexture([[0, "#1b2a3a"], [0.6, "#0a111a"], [1, "#03060a"]], 0.5, 0.3));
    const uni = U({ t: 0, naive: 0 });
    const mat = new THREE.ShaderMaterial({
      uniforms: uni, side: THREE.DoubleSide, vertexShader: VS_SURF,
      fragmentShader: GLSL + `
uniform float t; uniform float naive; varying vec3 vN; varying vec3 vW; varying vec3 vO;
void main(){
  vec3 Nf = normalize(cross(dFdx(vW), dFdy(vW)));
  vec3 N = normalize(mix(Nf, normalize(vec3(vO.x, 0.45, vO.z)), naive));
  vec3 V = normalize(cameraPosition - vW);
  if(dot(N,V) < 0.0) N = -N;
  vec3 L = normalize(vec3(-0.35,1.0,0.55));
  float h = clamp(vO.y/1.2, 0.0, 1.0);
  vec3 front = mix(vec3(0.98,0.93,0.86), vec3(0.98,0.45,0.52), h);
  vec3 back = vec3(0.97,0.92,0.84);
  vec3 paper = mix(gl_FrontFacing ? front : back, vec3(1.0,0.38,0.58), naive);
  float fiber = mix(0.92 + 0.08*h31(floor(vW*260.0)), 1.0, naive);
  float dif = 0.22 + 0.85*max(dot(N,L),0.0);
  float trans = 0.25*max(dot(-N,L),0.0);
  vec3 col = paper*fiber*(dif + trans) + vec3(0.25,0.35,0.6)*0.18*(0.5+0.5*N.y);
  col += naive * vec3(1.0) * 0.9 * pow(max(dot(reflect(-L,N),V),0.0), 30.0);
  gl_FragColor = vec4(tonemap(col*1.05), 1.0);
}`,
    });
    mat.extensions = { derivatives: true };
    const rings = [[10, 1.35, 0.42, 86, 0.0], [8, 1.15, 0.38, 64, 0.45], [8, 0.92, 0.3, 44, 0.9], [6, 0.7, 0.24, 24, 1.3]];
    const petals = [];
    rings.forEach(([n, L, w, open, delay], k) => {
      for (let i = 0; i < n; i++) {
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(18), 3));
        g.computeVertexNormals();
        const m = new THREE.Mesh(g, mat);
        const hinge = new THREE.Group();
        const az = new THREE.Group();
        az.rotation.y = (i / n) * Math.PI * 2 + (k % 2) * (Math.PI / n);
        hinge.add(m); az.add(hinge); S.add(az);
        petals.push({ m, g, hinge, L, w, open: (open * Math.PI) / 180, start: 0.4 + delay + i * 0.06 });
      }
    });
    const seedGeo = new THREE.OctahedronGeometry(0.18, 0).toNonIndexed(); seedGeo.computeVertexNormals();
    const seedM = new THREE.Mesh(seedGeo, mat); seedM.position.y = 0.12; seedM.scale.y = 1.6; S.add(seedM);
    const pad = new THREE.Mesh(new THREE.CircleGeometry(2.6, 9).toNonIndexed(), mat);
    pad.rotation.x = -Math.PI / 2; pad.position.y = -0.02;
    const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
    return {
      renderer: R,
      render(t, o = {}) {
        uni.t.value = t; uni.naive.value = o.naive || 0;
        for (const p of petals) {
          const e = ease((t - p.start) / 2.4);
          const fold = 0.22 * (1 - e) + 0.07;
          const a = p.g.attributes.position.array;
          const tip = [0, p.L, 0], l = [-p.w, p.L * 0.45, -fold], r = [p.w, p.L * 0.45, -fold], b = [0, 0, 0];
          a.set([...b, ...l, ...tip, ...b, ...tip, ...r]);
          p.g.attributes.position.needsUpdate = true;
          p.g.computeVertexNormals();
          p.hinge.rotation.x = 0.12 + e * p.open;
        }
        const a = 0.6 + t * 0.12;
        C.position.set(3.1 * Math.sin(a), 1.7 + 0.3 * Math.sin(t * 0.2), 3.1 * Math.cos(a)); C.lookAt(0, 0.35, 0);
        R.render(S, C);
      },
    };
  }

  const KINDS = { bubble, kintsugi, ink, crystal, lotus };
  window.Mats = {
    create(canvas, kind) {
      if (!KINDS[kind]) throw new Error("unknown material " + kind);
      return KINDS[kind](canvas);
    },
  };
})();
