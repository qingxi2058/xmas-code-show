import * as THREE from 'three';

// 三套配色：黑金 / 经典红绿 / 冰雪梦幻
export const THEMES = {
  gold: {
    name: '黑金',
    foliage: [0xd4a017, 0x9c7a2a, 0xf3d27a, 0x1f5a3c, 0xc9a227],
    light: [0xffe7a3, 0xffc75a, 0xffffff],
    ornament: [0xffd27a, 0xff9f43, 0xfff1c1],
    star: [0xfff2b0, 0xffffff],
    trunk: [0x6b4a1e],
    base: [0xd4a017, 0x9c7a2a],
    fireworks: [0xffd27a, 0xffffff, 0xffb347, 0xfff1c1],
    santa: 0xffd98a,
  },
  classic: {
    name: '经典红绿',
    foliage: [0x1f8f4e, 0x15693a, 0x2fbf68, 0x0d4d2a],
    light: [0xff3b3b, 0xffd23b, 0x3bb2ff, 0xffffff],
    ornament: [0xff2a2a, 0xffcc33, 0xff6fae],
    star: [0xffe066, 0xffffff],
    trunk: [0x7a4a22],
    base: [0xff4d4d, 0x2fbf68],
    fireworks: [0xff4d4d, 0x45d07a, 0xffe08a, 0xffffff],
    santa: 0xffe0b0,
  },
  ice: {
    name: '冰雪梦幻',
    foliage: [0x7fd8ff, 0x4aa8ff, 0xc8f0ff, 0x9b8cff],
    light: [0xffffff, 0xff9ad5, 0x9be7ff],
    ornament: [0xff8fd0, 0xb6a4ff, 0xffffff],
    star: [0xffffff, 0xcff4ff],
    trunk: [0x8aa0c8],
    base: [0x9be7ff, 0xb6a4ff],
    fireworks: [0x9be7ff, 0xff9ad5, 0xffffff, 0xb6a4ff],
    santa: 0xdff6ff,
  },
};
export const THEME_KEYS = ['gold', 'classic', 'ice'];

const TYPE = { foliage: 0, light: 1, ornament: 2, star: 3, trunk: 4, base: 5 };
const TYPE_NAMES = ['foliage', 'light', 'ornament', 'star', 'trunk', 'base'];
const BRIGHT = [0.42, 0.9, 0.95, 0.5, 0.35, 0.38];

const rand = (a, b) => a + Math.random() * (b - a);
const gauss = () => {
  let u = 0, v = 0;
  while (!u) u = Math.random();
  while (!v) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};

// 用 Canvas 把 "Merry Christmas" 采样成点阵
function textPoints() {
  const W = 1400, H = 700;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const font = (s) => `700 ${s}px "Snell Roundhand", "Apple Chancery", "Brush Script MT", Georgia, serif`;
  g.strokeStyle = '#fff'; g.lineWidth = 7; g.lineJoin = 'round';
  g.font = font(250); g.fillText('Merry', W / 2, H * 0.28); g.strokeText('Merry', W / 2, H * 0.28);
  g.font = font(230); g.fillText('Christmas', W / 2, H * 0.7); g.strokeText('Christmas', W / 2, H * 0.7);
  const d = g.getImageData(0, 0, W, H).data;
  const pts = [];
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
    if (d[(y * W + x) * 4 + 3] > 128) pts.push([((x - W / 2) / W) * 30, (-(y - H / 2) / W) * 30 + 1.2]);
  }
  return pts;
}

function inStar(x, y, outer, inner) {
  // 五角星多边形内判断
  const poly = [];
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? inner : outer;
    poly.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function buildTree(pixelRatio) {
  const P = [], T = [], SZ = [];
  const add = (x, y, z, type, size) => { P.push(x, y, z); T.push(type); SZ.push(size); };
  const R = 5.4, Y0 = -5.2, HT = 11.2;

  // 树叶：分层锥体，粒子集中在表面
  for (let i = 0; i < 14000; i++) {
    const t = (1 - Math.sqrt(Math.random())) * 0.97;
    const tier = (t * 7) % 1;
    let r = R * (1 - t) * (0.8 + 0.2 * (1 - tier));
    r *= 1 - 0.45 * Math.pow(Math.random(), 2);
    const a = Math.random() * Math.PI * 2;
    const y = Y0 + t * HT - tier * 0.3 * (1 - t) + (Math.random() - 0.5) * 0.12;
    add(Math.cos(a) * r, y, Math.sin(a) * r, TYPE.foliage, rand(0.6, 1.25));
  }
  // 螺旋灯带
  for (let s = 0; s < 2; s++) {
    for (let k = 0; k < 900; k++) {
      const t = 1 - Math.sqrt(1 - (k / 900) * 0.96); // 顶部变细处灯更稀疏，避免过曝
      const a = t * Math.PI * 2 * 6.5 + s * Math.PI;
      const r = R * (1 - t) * 1.03 + 0.08;
      add(Math.cos(a) * r + gauss() * 0.04, Y0 + t * HT + gauss() * 0.04, Math.sin(a) * r + gauss() * 0.04, TYPE.light, rand(1.6, 2.4));
    }
  }
  // 挂饰大光球
  for (let i = 0; i < 230; i++) {
    const t = Math.pow(Math.random(), 1.3) * 0.92;
    const r = R * (1 - t) * 1.02;
    const a = Math.random() * Math.PI * 2;
    add(Math.cos(a) * r, Y0 + t * HT, Math.sin(a) * r, TYPE.ornament, rand(2.8, 3.8));
  }
  // 树顶五角星 + 光晕
  const sy = Y0 + HT + 0.6;
  let n = 0;
  // 先描边再少量填充，让五角星轮廓清晰
  for (let i = 0; i < 10; i++) {
    const a1 = Math.PI / 2 + (i * Math.PI) / 5, a2 = Math.PI / 2 + ((i + 1) * Math.PI) / 5;
    const r1 = i % 2 ? 0.42 : 1.0, r2 = i % 2 ? 1.0 : 0.42;
    for (let k = 0; k < 22; k++) {
      const f = k / 22;
      add(Math.cos(a1) * r1 * (1 - f) + Math.cos(a2) * r2 * f, sy + Math.sin(a1) * r1 * (1 - f) + Math.sin(a2) * r2 * f, 0, TYPE.star, 1.3);
    }
  }
  while (n < 160) {
    const x = rand(-1, 1), y = rand(-1, 1);
    if (inStar(x, y, 1.0, 0.42)) { add(x, sy + y, gauss() * 0.05, TYPE.star, rand(0.8, 1.4)); n++; }
  }
  for (let i = 0; i < 120; i++) {
    const v = new THREE.Vector3(gauss(), gauss(), gauss()).normalize().multiplyScalar(rand(0.9, 2.0));
    add(v.x, sy + v.y, v.z, TYPE.star, rand(0.5, 1.1));
  }
  // 树干
  for (let i = 0; i < 500; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.random() * 0.55;
    add(Math.cos(a) * r, rand(Y0 - 1.0, Y0), Math.sin(a) * r, TYPE.trunk, rand(0.7, 1.1));
  }
  // 底部光环
  for (let i = 0; i < 2600; i++) {
    const a = Math.random() * Math.PI * 2, r = 1 + Math.pow(Math.random(), 0.6) * 6.8;
    add(Math.cos(a) * r, Y0 - 1.0 + gauss() * 0.05, Math.sin(a) * r, TYPE.base, rand(0.5, 1.0));
  }

  const N = T.length;
  const scatter = new Float32Array(N * 3);
  const text = new Float32Array(N * 3);
  const rnd = new Float32Array(N);
  const pick = new Float32Array(N);
  const tPts = textPoints();
  const tilt = 0.5, ct = Math.cos(tilt), st = Math.sin(tilt);
  // 打乱粒子顺序，把文字点均匀分配给所有粒子（笔画覆盖均匀、不清一块糊一块）
  const perm = Array.from({ length: N }, (_, i) => i);
  for (let i = N - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [perm[i], perm[j]] = [perm[j], perm[i]]; }
  const slot = new Int32Array(N);
  perm.forEach((p, j) => { slot[p] = j; });

  for (let i = 0; i < N; i++) {
    rnd[i] = Math.random();
    pick[i] = Math.random();
    // 散开：三旋臂星河 + 外层星尘
    let x, y, z;
    if (Math.random() < 0.15) {
      const v = new THREE.Vector3(gauss(), gauss(), gauss()).normalize().multiplyScalar(rand(12, 30));
      x = v.x; y = v.y; z = v.z;
    } else {
      const rr = 2.5 + Math.pow(Math.random(), 0.7) * 24;
      const ang = (i % 3) * 2.094 + rr * 0.32 + gauss() * 0.3 * (1 + rr / 20);
      x = Math.cos(ang) * rr; z = Math.sin(ang) * rr;
      y = gauss() * (0.4 + (1 - rr / 27) * 1.4);
      const y2 = y * ct - z * st, z2 = y * st + z * ct;
      y = y2; z = z2;
    }
    scatter.set([x, y, z], i * 3);
    // 文字
    if (tPts.length) {
      const p = tPts[Math.floor((slot[i] * tPts.length) / N)];
      text.set([p[0], p[1], gauss() * 0.04], i * 3);
    } else text.set([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], i * 3);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('aScatter', new THREE.BufferAttribute(scatter, 3));
  geo.setAttribute('aText', new THREE.BufferAttribute(text, 3));
  geo.setAttribute('aSize', new THREE.Float32BufferAttribute(SZ, 1));
  geo.setAttribute('aRand', new THREE.BufferAttribute(rnd, 1));
  const colors = new Float32Array(N * 3);
  geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));

  const uniforms = {
    uTime: { value: 0 }, uScatter: { value: 1 }, uText: { value: 0 },
    uSize: { value: 0.8 }, uPR: { value: pixelRatio },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      uniform float uTime, uScatter, uText, uSize, uPR;
      attribute vec3 aScatter; attribute vec3 aText; attribute vec3 aColor;
      attribute float aSize; attribute float aRand;
      varying vec3 vColor;
      vec3 rotY(vec3 p, float a){ float c=cos(a), s=sin(a); return vec3(c*p.x+s*p.z, p.y, -s*p.x+c*p.z); }
      void main(){
        vec3 tp = position;
        tp.x += sin(uTime*1.3 + position.y*0.8 + aRand*6.2831)*0.04;
        tp.z += cos(uTime*1.1 + position.y*0.7 + aRand*6.2831)*0.04;
        vec3 sp = rotY(aScatter, uTime*0.04*(0.6+aRand));
        sp.y += sin(uTime*0.7 + aRand*30.0)*0.25;
        vec3 xp = aText + vec3(sin(uTime*1.7+aRand*40.0), cos(uTime*1.3+aRand*50.0), sin(uTime*1.1+aRand*60.0))*0.012;
        float d = aRand*0.45;
        float sc = smoothstep(d, d+0.55, uScatter);
        float tx = smoothstep(d, d+0.55, uText);
        vec3 p = mix(tp, sp, sc);
        p = mix(p, xp, tx);
        float bulge = sc*(1.0-sc) + tx*(1.0-tx);
        p += normalize(p + vec3(0.001)) * bulge * 3.0 * (0.3+aRand);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float tw = 0.55 + 0.45*sin(uTime*(1.5+aRand*3.0) + aRand*60.0);
        gl_PointSize = uSize * aSize * uPR * (0.75+0.35*tw) * mix(1.0, 0.7, tx) * (100.0 / max(-mv.z, 0.1));
        vColor = aColor * (0.65 + 0.6*tw) * mix(1.0, 1.15, tx);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vColor;
      void main(){
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        float core = smoothstep(0.24, 0.0, d);
        float halo = smoothstep(0.5, 0.0, d); halo *= halo;
        float a = core * 0.85 + halo * 0.45;
        gl_FragColor = vec4(vColor * a, 1.0);
      }`,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;

  const tmp = new THREE.Color();
  function setTheme(key) {
    const th = THEMES[key];
    for (let i = 0; i < N; i++) {
      const pal = th[TYPE_NAMES[T[i]]];
      tmp.setHex(pal[Math.floor(pick[i] * pal.length)]).multiplyScalar(BRIGHT[T[i]]);
      colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b;
    }
    geo.attributes.aColor.needsUpdate = true;
  }
  setTheme('gold');

  return { points, uniforms, setTheme, count: N };
}
