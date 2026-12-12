import * as THREE from 'three';

// 三套配色：黑金 / 经典红绿 / 冰雪梦幻
export const THEMES = {
  gold: {
    name: '黑金',
    nameEn: 'Obsidian Gold',
    foliage: [0xd4a017, 0x9c7a2a, 0xf3d27a, 0x164a32, 0xc9a227],
    light: [0xffe7a3, 0xffc75a, 0xffffff],
    ornament: [0xffd27a, 0xd4a017, 0xfff1c1, 0xb8860b],
    crystal: [0xfff6d6, 0xffd27a, 0xffffff],
    gift: [0x8b1e24, 0xd4a017, 0x1b4d3e, 0xc0392b],
    star: [0xfff2b0, 0xffffff],
    trunk: [0x6b4a1e],
    base: [0xd4a017, 0x9c7a2a],
    fireworks: [0xffd27a, 0xffffff, 0xffb347, 0xfff1c1],
    santa: 0xffd98a,
  },
  classic: {
    name: '经典红绿',
    nameEn: 'Classic Holiday',
    foliage: [0x1f8f4e, 0x15693a, 0x2fbf68, 0x0d4d2a],
    light: [0xff3b3b, 0xffd23b, 0x3bb2ff, 0xffffff],
    ornament: [0xd92626, 0xffcc33, 0xff5a8a, 0x2ecc71],
    crystal: [0xffeaa7, 0xffffff, 0xff7675],
    gift: [0xc0392b, 0x1e8449, 0xf1c40f, 0xffffff],
    star: [0xffe066, 0xffffff],
    trunk: [0x7a4a22],
    base: [0xff4d4d, 0x2fbf68],
    fireworks: [0xff4d4d, 0x45d07a, 0xffe08a, 0xffffff],
    santa: 0xffe0b0,
  },
  ice: {
    name: '冰雪梦幻',
    nameEn: 'Arctic Aurora',
    foliage: [0x7fd8ff, 0x4aa8ff, 0xc8f0ff, 0x9b8cff],
    light: [0xffffff, 0xff9ad5, 0x9be7ff],
    ornament: [0x74b9ff, 0xa29bfe, 0xffffff, 0xfd79a8],
    crystal: [0xffffff, 0x81ecec, 0xdff9fb],
    gift: [0x0984e3, 0x6c5ce7, 0xdfe6e9, 0xe84393],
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
const BRIGHT = [0.46, 0.95, 1.0, 0.65, 0.36, 0.4];

const rand = (a, b) => a + Math.random() * (b - a);
const gauss = () => {
  let u = 0, v = 0;
  while (!u) u = Math.random();
  while (!v) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};

// 用 Canvas 把 1~3 行祝福语采样成点阵
function textPoints(linesInput = ['Merry', 'Christmas'], isPortrait = false) {
  const lines = (Array.isArray(linesInput) ? linesInput : [linesInput]).map((s) => (s || '').trim()).filter(Boolean);
  if (!lines.length) lines.push('Merry', 'Christmas');

  const W = 1400;
  const H = lines.length >= 3 ? 900 : 700;
  const worldW = isPortrait ? 24 : 30;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const isCJK = (s) => /[\u4e00-\u9fff]/.test(s);
  const fitFont = (txt, baseSize) => {
    const len = Math.max(1, txt.length);
    const scale = Math.min(1, 10 / len);
    const sz = Math.round(baseSize * (0.55 + 0.45 * scale));
    if (isCJK(txt)) return `700 ${sz}px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif`;
    return `700 ${sz}px "Snell Roundhand", "Apple Chancery", "Brush Script MT", Georgia, serif`;
  };
  g.strokeStyle = '#fff';
  g.lineWidth = isPortrait ? 9 : 7;
  g.lineJoin = 'round';

  if (lines.length >= 3) {
    const ys = [0.21, 0.50, 0.79];
    const bases = [265, 250, 200];
    for (let i = 0; i < 3; i++) {
      g.font = fitFont(lines[i], bases[i]);
      g.fillText(lines[i], W / 2, H * ys[i]);
      g.strokeText(lines[i], W / 2, H * ys[i]);
    }
  } else if (lines.length === 2) {
    g.font = fitFont(lines[0], isPortrait ? 270 : 240);
    g.fillText(lines[0], W / 2, H * 0.29);
    g.strokeText(lines[0], W / 2, H * 0.29);
    g.font = fitFont(lines[1], isPortrait ? 235 : 210);
    g.fillText(lines[1], W / 2, H * 0.70);
    g.strokeText(lines[1], W / 2, H * 0.70);
  } else {
    g.font = fitFont(lines[0], isPortrait ? 280 : 260);
    g.fillText(lines[0], W / 2, H * 0.50);
    g.strokeText(lines[0], W / 2, H * 0.50);
  }

  const d = g.getImageData(0, 0, W, H).data;
  const pts = [];
  for (let y = 0; y < H; y += 2) {
    for (let x = 0; x < W; x += 2) {
      if (d[(y * W + x) * 4 + 3] > 128) {
        pts.push([((x - W / 2) / W) * worldW, (-(y - H / 2) / W) * worldW + 1.1]);
      }
    }
  }
  return pts;
}

function createStarGeometry(outer = 0.95, inner = 0.42, depth = 0.22) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? inner : outer;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 3,
  });
  geo.center();
  return geo;
}

export function buildTree(pixelRatio, isMobile = false) {
  const q = isMobile ? 0.58 : 1.0;
  const P = [], T = [], SZ = [];
  const add = (x, y, z, type, size) => { P.push(x, y, z); T.push(type); SZ.push(size); };
  const R = 5.4, Y0 = -5.2, HT = 11.2;

  // 1. 树叶细密粒子
  const foliageN = Math.round(13500 * q);
  for (let i = 0; i < foliageN; i++) {
    const t = (1 - Math.sqrt(Math.random())) * 0.97;
    const tier = (t * 7) % 1;
    let r = R * (1 - t) * (0.8 + 0.2 * (1 - tier));
    r *= 1 - 0.45 * Math.pow(Math.random(), 2);
    const a = Math.random() * Math.PI * 2;
    const y = Y0 + t * HT - tier * 0.3 * (1 - t) + (Math.random() - 0.5) * 0.12;
    add(Math.cos(a) * r, y, Math.sin(a) * r, TYPE.foliage, rand(0.55, 1.15));
  }
  // 2. 双螺旋发光灯带
  const lightN = Math.round(850 * q);
  for (let s = 0; s < 2; s++) {
    for (let k = 0; k < lightN; k++) {
      const t = 1 - Math.sqrt(1 - (k / lightN) * 0.96);
      const a = t * Math.PI * 2 * 6.5 + s * Math.PI;
      const r = R * (1 - t) * 1.03 + 0.08;
      add(Math.cos(a) * r + gauss() * 0.04, Y0 + t * HT + gauss() * 0.04, Math.sin(a) * r + gauss() * 0.04, TYPE.light, rand(1.4, 2.2));
    }
  }
  // 3. 树顶光晕粒子
  const sy = Y0 + HT + 0.65;
  for (let i = 0; i < Math.round(180 * q); i++) {
    const v = new THREE.Vector3(gauss(), gauss(), gauss()).normalize().multiplyScalar(rand(0.6, 1.8));
    add(v.x, sy + v.y, v.z, TYPE.star, rand(0.6, 1.2));
  }
  // 4. 树干
  for (let i = 0; i < Math.round(450 * q); i++) {
    const a = Math.random() * Math.PI * 2, r = Math.random() * 0.52;
    add(Math.cos(a) * r, rand(Y0 - 1.0, Y0), Math.sin(a) * r, TYPE.trunk, rand(0.65, 1.05));
  }
  // 5. 底部星尘光环
  for (let i = 0; i < Math.round(2400 * q); i++) {
    const a = Math.random() * Math.PI * 2, r = 1 + Math.pow(Math.random(), 0.6) * 7.2;
    add(Math.cos(a) * r, Y0 - 1.0 + gauss() * 0.05, Math.sin(a) * r, TYPE.base, rand(0.5, 0.95));
  }

  const N = T.length;
  const scatter = new Float32Array(N * 3);
  const text = new Float32Array(N * 3);
  const rnd = new Float32Array(N);
  const pick = new Float32Array(N);

  const perm = Array.from({ length: N }, (_, i) => i);
  for (let i = N - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [perm[i], perm[j]] = [perm[j], perm[i]]; }
  const slot = new Int32Array(N);
  perm.forEach((p, j) => { slot[p] = j; });

  const tilt = 0.5, ct = Math.cos(tilt), st = Math.sin(tilt);
  for (let i = 0; i < N; i++) {
    rnd[i] = Math.random();
    pick[i] = Math.random();
    let x, y, z;
    if (Math.random() < 0.16) {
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
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('aScatter', new THREE.BufferAttribute(scatter, 3));
  const textAttr = new THREE.BufferAttribute(text, 3);
  geo.setAttribute('aText', textAttr);
  geo.setAttribute('aSize', new THREE.Float32BufferAttribute(SZ, 1));
  geo.setAttribute('aRand', new THREE.BufferAttribute(rnd, 1));
  const colors = new Float32Array(N * 3);
  geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));

  function setText(linesOrL1 = 'Merry', l2 = 'Christmas', isPortrait = false) {
    const lines = Array.isArray(linesOrL1) ? linesOrL1 : [linesOrL1, l2];
    const tPts = textPoints(lines, isPortrait);
    uniforms.uTextBoost.value = isPortrait ? 1.52 : 1.2;
    uniforms.uTextSize.value = isPortrait ? 0.92 : 0.72;
    for (let i = 0; i < N; i++) {
      if (tPts.length) {
        const p = tPts[Math.floor((slot[i] * tPts.length) / N)];
        text.set([p[0], p[1], gauss() * 0.035], i * 3);
      } else {
        text.set([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], i * 3);
      }
    }
    textAttr.needsUpdate = true;
  }

  const uniforms = {
    uTime: { value: 0 }, uScatter: { value: 1 }, uText: { value: 0 },
    uSize: { value: 0.82 }, uPR: { value: pixelRatio },
    uTextBoost: { value: 1.2 }, uTextSize: { value: 0.72 },
  };
  setText('Merry', 'Christmas', false);
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      uniform float uTime, uScatter, uText, uSize, uPR, uTextBoost, uTextSize;
      attribute vec3 aScatter; attribute vec3 aText; attribute vec3 aColor;
      attribute float aSize; attribute float aRand;
      varying vec3 vColor;
      vec3 rotY(vec3 p, float a){ float c=cos(a), s=sin(a); return vec3(c*p.x+s*p.z, p.y, -s*p.x+c*p.z); }
      void main(){
        vec3 tp = position;
        tp.x += sin(uTime*1.3 + position.y*0.8 + aRand*6.2831)*0.035;
        tp.z += cos(uTime*1.1 + position.y*0.7 + aRand*6.2831)*0.035;
        vec3 sp = rotY(aScatter, uTime*0.04*(0.6+aRand));
        sp.y += sin(uTime*0.7 + aRand*30.0)*0.25;
        vec3 xp = aText + vec3(sin(uTime*1.7+aRand*40.0), cos(uTime*1.3+aRand*50.0), sin(uTime*1.1+aRand*60.0))*0.01;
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
        gl_PointSize = uSize * aSize * uPR * (0.75+0.35*tw) * mix(1.0, uTextSize, tx) * (100.0 / max(-mv.z, 0.1));
        vColor = aColor * (0.68 + 0.58*tw) * mix(1.0, uTextBoost, tx);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vColor;
      void main(){
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        float core = smoothstep(0.24, 0.0, d);
        float halo = smoothstep(0.5, 0.0, d); halo *= halo;
        float a = core * 0.92 + halo * 0.38;
        gl_FragColor = vec4(vColor * a, 1.0);
      }`,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;

  // ---------------- 3D PBR 实体挂饰（InstancedMesh） + 立体五角星 ----------------
  const group = new THREE.Group();
  group.add(points);

  const baubleCount = isMobile ? 75 : 140;
  const crystalCount = isMobile ? 45 : 85;
  const giftCount = isMobile ? 14 : 24;

  const baubleMat = new THREE.MeshStandardMaterial({ metalness: 0.92, roughness: 0.14, envMapIntensity: 1.5 });
  const crystalMat = new THREE.MeshStandardMaterial({ metalness: 0.85, roughness: 0.08, envMapIntensity: 1.8, emissive: 0x222222, emissiveIntensity: 0.25 });
  const giftMat = new THREE.MeshStandardMaterial({ metalness: 0.55, roughness: 0.3, envMapIntensity: 1.2 });

  const baubleMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.18, 20, 20), baubleMat, baubleCount);
  const crystalMesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.14, 0), crystalMat, crystalCount);
  const giftMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.45, 0.36, 0.45), giftMat, giftCount);
  baubleMesh.frustumCulled = crystalMesh.frustumCulled = giftMesh.frustumCulled = false;
  group.add(baubleMesh, crystalMesh, giftMesh);

  // 立体倒角五角星树顶
  const starMat = new THREE.MeshStandardMaterial({
    color: 0xffe484, emissive: 0xffc13b, emissiveIntensity: 0.85, metalness: 0.9, roughness: 0.15, envMapIntensity: 1.6,
  });
  const starMesh = new THREE.Mesh(createStarGeometry(), starMat);
  starMesh.position.set(0, sy, 0);
  group.add(starMesh);

  // 预生成各 3D 挂饰的树态坐标 & 散开态轨道
  const makeItems = (count, kind) => {
    const items = [];
    for (let i = 0; i < count; i++) {
      let tx, ty, tz, s;
      if (kind === 'gift') {
        const a = (i / count) * Math.PI * 2 + rand(-0.15, 0.15);
        const r = rand(1.6, 4.8);
        tx = Math.cos(a) * r; ty = Y0 - 0.82; tz = Math.sin(a) * r;
        s = rand(0.75, 1.35);
      } else {
        const t = Math.pow(Math.random(), 1.15) * 0.92;
        const r = R * (1 - t) * (kind === 'bauble' ? 1.01 : 1.05);
        const a = Math.random() * Math.PI * 2;
        tx = Math.cos(a) * r; ty = Y0 + t * HT; tz = Math.sin(a) * r;
        s = rand(0.75, 1.3);
      }
      const sr = rand(7, 22), sa = Math.random() * Math.PI * 2;
      const sx = Math.cos(sa) * sr, sz = Math.sin(sa) * sr, sy2 = rand(-5, 9);
      items.push({
        treePos: new THREE.Vector3(tx, ty, tz),
        scatterPos: new THREE.Vector3(sx, sy2, sz),
        scale: s,
        phase: Math.random() * Math.PI * 2,
        rotSpeed: rand(0.4, 1.4),
        pick: Math.random(),
      });
    }
    return items;
  };

  const baubles = makeItems(baubleCount, 'bauble');
  const crystals = makeItems(crystalCount, 'crystal');
  const gifts = makeItems(giftCount, 'gift');

  const dummy = new THREE.Object3D();
  const tmpPos = new THREE.Vector3();

  function updateInstanced(mesh, list, t, scatter, textVal) {
    const textScale = Math.max(0, 1 - textVal * 1.4);
    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      tmpPos.lerpVectors(it.treePos, it.scatterPos, scatter);
      if (scatter > 0.02) {
        tmpPos.y += Math.sin(t * 0.9 + it.phase) * 0.35 * scatter;
      }
      dummy.position.copy(tmpPos);
      dummy.rotation.set(t * it.rotSpeed * 0.3 * scatter, t * it.rotSpeed + it.phase, 0);
      dummy.scale.setScalar(it.scale * textScale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.visible = textScale > 0.01;
  }

  function update(dt, t, scatter, textVal) {
    uniforms.uTime.value = t;
    uniforms.uScatter.value = scatter;
    uniforms.uText.value = textVal;
    updateInstanced(baubleMesh, baubles, t, scatter, textVal);
    updateInstanced(crystalMesh, crystals, t, scatter, textVal);
    updateInstanced(giftMesh, gifts, t, scatter, textVal);
    const starVis = Math.max(0, 1 - textVal * 1.5) * Math.max(0, 1 - scatter * 0.85);
    starMesh.visible = starVis > 0.02;
    starMesh.scale.setScalar(starVis);
    starMesh.rotation.y = t * 0.8;
    starMesh.position.y = sy + Math.sin(t * 2) * 0.08;
  }

  const tmp = new THREE.Color();
  function setTheme(key) {
    const th = THEMES[key];
    for (let i = 0; i < N; i++) {
      const pal = th[TYPE_NAMES[T[i]]];
      tmp.setHex(pal[Math.floor(pick[i] * pal.length)]).multiplyScalar(BRIGHT[T[i]]);
      colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b;
    }
    geo.attributes.aColor.needsUpdate = true;

    baubles.forEach((it, i) => {
      tmp.setHex(th.ornament[Math.floor(it.pick * th.ornament.length)]);
      baubleMesh.setColorAt(i, tmp);
    });
    if (baubleMesh.instanceColor) baubleMesh.instanceColor.needsUpdate = true;

    crystals.forEach((it, i) => {
      tmp.setHex(th.crystal[Math.floor(it.pick * th.crystal.length)]);
      crystalMesh.setColorAt(i, tmp);
    });
    if (crystalMesh.instanceColor) crystalMesh.instanceColor.needsUpdate = true;

    gifts.forEach((it, i) => {
      tmp.setHex(th.gift[Math.floor(it.pick * th.gift.length)]);
      giftMesh.setColorAt(i, tmp);
    });
    if (giftMesh.instanceColor) giftMesh.instanceColor.needsUpdate = true;

    starMat.color.setHex(th.star[0]);
    starMat.emissive.setHex(th.star[0]);
  }
  setTheme('gold');

  return { group, points, uniforms, setTheme, setText, update, count: N };
}
