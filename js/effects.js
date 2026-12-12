import * as THREE from 'three';

const rand = (a, b) => a + Math.random() * (b - a);
const gauss = () => {
  let u = 0, v = 0;
  while (!u) u = Math.random();
  while (!v) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};

const SOFT_FRAG = /* glsl */`
  varying vec3 vColor; varying float vAlpha;
  void main(){
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float a = smoothstep(0.5, 0.0, d); a *= a;
    gl_FragColor = vec4(vColor * a * vAlpha, 1.0);
  }`;

// ---------------- 远景星空 ----------------
export class Stars {
  constructor(scene, pr) {
    const N = 1800, pos = new Float32Array(N * 3), rnd = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const v = new THREE.Vector3(gauss(), Math.abs(gauss()) * 0.8 + 0.05, gauss()).normalize().multiplyScalar(rand(90, 150));
      if (v.z > 40) v.z *= -1;
      pos.set([v.x, v.y - 20, v.z], i * 3); rnd[i] = Math.random();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aRand', new THREE.BufferAttribute(rnd, 1));
    this.uniforms = { uTime: { value: 0 }, uPR: { value: pr } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */`
        uniform float uTime, uPR; attribute float aRand; varying vec3 vColor; varying float vAlpha;
        void main(){
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float tw = 0.5 + 0.5*sin(uTime*(0.8+aRand*2.0) + aRand*80.0);
          gl_PointSize = uPR * (1.0 + aRand*1.8);
          vColor = vec3(0.75, 0.8, 1.0) * 0.55; vAlpha = 0.3 + 0.7*tw;
        }`,
      fragmentShader: SOFT_FRAG,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }
  update(t) { this.uniforms.uTime.value = t; }
}

// ---------------- 飘雪 ----------------
export class Snow {
  constructor(scene, pr) {
    const N = 2200, pos = new Float32Array(N * 3), spd = new Float32Array(N), rnd = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      pos.set([rand(-35, 35), rand(-14, 22), rand(-25, 18)], i * 3);
      spd[i] = rand(0.6, 1.6); rnd[i] = Math.random();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSpeed', new THREE.BufferAttribute(spd, 1));
    geo.setAttribute('aRand', new THREE.BufferAttribute(rnd, 1));
    this.uniforms = { uTime: { value: 0 }, uPR: { value: pr }, uAmount: { value: 1 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */`
        uniform float uTime, uPR, uAmount; attribute float aSpeed; attribute float aRand;
        varying vec3 vColor; varying float vAlpha;
        void main(){
          vec3 p = position;
          p.y = mod(p.y - uTime*aSpeed + 14.0, 36.0) - 14.0;
          p.x += sin(uTime*0.6 + aRand*6.2831)*0.8;
          p.z += cos(uTime*0.5 + aRand*6.2831)*0.5;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = uPR * (1.0 + aRand*1.6) * (60.0 / max(-mv.z, 0.1));
          vColor = vec3(0.85, 0.9, 1.0) * 0.6; vAlpha = uAmount * (0.4 + 0.6*aRand);
        }`,
      fragmentShader: SOFT_FRAG,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }
  update(t) { this.uniforms.uTime.value = t; }
}

// ---------------- 通用火花粒子池（烟花 / 雪橇拖尾） ----------------
export class Sparks {
  constructor(scene, pr, max = 12000) {
    this.max = max; this.idx = 0;
    this.pos = new Float32Array(max * 3); this.vel = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3); this.size = new Float32Array(max);
    this.alpha = new Float32Array(max); this.life = new Float32Array(max); this.maxLife = new Float32Array(max);
    this.drag = new Float32Array(max); this.grav = new Float32Array(max);
    const geo = new THREE.BufferGeometry();
    const mk = (arr, n) => { const a = new THREE.BufferAttribute(arr, n); a.setUsage(THREE.DynamicDrawUsage); return a; };
    geo.setAttribute('position', mk(this.pos, 3));
    geo.setAttribute('aColor', mk(this.col, 3));
    geo.setAttribute('aSize', mk(this.size, 1));
    geo.setAttribute('aAlpha', mk(this.alpha, 1));
    this.geo = geo;
    const mat = new THREE.ShaderMaterial({
      uniforms: { uPR: { value: pr } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */`
        uniform float uPR; attribute vec3 aColor; attribute float aSize; attribute float aAlpha;
        varying vec3 vColor; varying float vAlpha;
        void main(){
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = aAlpha > 0.0 ? aSize * uPR * (100.0 / max(-mv.z, 0.1)) : 0.0;
          vColor = aColor; vAlpha = aAlpha;
        }`,
      fragmentShader: SOFT_FRAG,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }
  emit(x, y, z, vx, vy, vz, life, color, size, drag = 0.98, grav = -2) {
    const i = this.idx; this.idx = (i + 1) % this.max;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.col[i * 3] = color.r; this.col[i * 3 + 1] = color.g; this.col[i * 3 + 2] = color.b;
    this.life[i] = life; this.maxLife[i] = life; this.size[i] = size; this.alpha[i] = 1;
    this.drag[i] = drag; this.grav[i] = grav;
  }
  update(dt) {
    const k = dt * 60;
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.alpha[i] = 0; continue; }
      const dr = Math.pow(this.drag[i], k);
      const j = i * 3;
      this.vel[j] *= dr; this.vel[j + 1] = this.vel[j + 1] * dr + this.grav[i] * dt; this.vel[j + 2] *= dr;
      this.pos[j] += this.vel[j] * dt; this.pos[j + 1] += this.vel[j + 1] * dt; this.pos[j + 2] += this.vel[j + 2] * dt;
      const f = this.life[i] / this.maxLife[i];
      this.alpha[i] = Math.pow(f, 0.7) * (0.75 + 0.25 * Math.random());
    }
    const a = this.geo.attributes;
    a.position.needsUpdate = a.aColor.needsUpdate = a.aSize.needsUpdate = a.aAlpha.needsUpdate = true;
  }
}

// ---------------- 烟花 ----------------
export class Fireworks {
  constructor(sparks) { this.sparks = sparks; this.rockets = []; this.palette = [new THREE.Color(0xffd27a)]; this.c = new THREE.Color(); }
  setPalette(hexes) { this.palette = hexes.map((h) => new THREE.Color(h)); }
  launch(onBurst, sides = false) {
    // sides=true 时避开画面中央，免得盖住祝福文字
    const x = sides ? (Math.random() < 0.5 ? -1 : 1) * rand(12, 22) : rand(-15, 15);
    const z = sides ? rand(-16, -8) : rand(-10, -2);
    const ty = sides ? rand(6, 12) : rand(4, 10);
    const dur = rand(0.9, 1.2);
    this.rockets.push({ x, y: -9, z, vy: (ty + 9) / dur, ty, onBurst });
  }
  show(count, onBurst) {
    for (let k = 0; k < count; k++) setTimeout(() => this.launch(onBurst, k > 1), k * 420 + Math.random() * 200);
  }
  burst(x, y, z) {
    const pal = this.palette;
    const c1 = pal[(Math.random() * pal.length) | 0], c2 = pal[(Math.random() * pal.length) | 0];
    const n = 340, speed = rand(7, 10);
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3(gauss(), gauss(), gauss()).normalize().multiplyScalar(speed * rand(0.85, 1.05));
      this.sparks.emit(x, y, z, v.x, v.y, v.z, rand(1.4, 2.4), i % 3 ? c1 : c2, rand(2.2, 3.4), 0.955, -3.2);
    }
    this.c.setRGB(1, 1, 1);
    for (let i = 0; i < 40; i++) {
      const v = new THREE.Vector3(gauss(), gauss(), gauss()).normalize().multiplyScalar(rand(1, 5));
      this.sparks.emit(x, y, z, v.x, v.y, v.z, rand(1.5, 2.8), this.c, rand(1.0, 1.8), 0.95, -1.5);
    }
  }
  update(dt) {
    this.c.setRGB(1, 0.8, 0.5);
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      r.y += r.vy * dt;
      for (let k = 0; k < 3; k++) this.sparks.emit(r.x + gauss() * 0.05, r.y, r.z, gauss() * 0.3, -rand(0.5, 2), gauss() * 0.3, rand(0.3, 0.6), this.c, rand(1, 1.8), 0.95, -1);
      if (r.y >= r.ty) {
        this.burst(r.x, r.y, r.z);
        r.onBurst && r.onBurst();
        this.rockets.splice(i, 1);
      }
    }
  }
}

// ---------------- 圣诞老人驾雪橇（金色剪影 + 星尘拖尾） ----------------
export class Santa {
  constructor(scene, sparks) {
    this.sparks = sparks; this.active = false; this.t = 0;
    const W = 1024, H = 300;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.textBaseline = 'middle';
    const emo = (s) => `${s}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    g.font = emo(150);
    g.fillText('🦌', 0, 165); g.fillText('🦌', 175, 165); g.fillText('🦌', 350, 165);
    g.font = emo(220); g.fillText('🛷', 560, 190);
    g.font = emo(130); g.fillText('🎅', 640, 105);
    // 转成带明暗层次的单色剪影，交给材质着色 + 辉光
    const img = g.getImageData(0, 0, W, H), d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const lum = (0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]) / 255;
      const v = 255 * (0.35 + 0.4 * lum);
      d[i] = d[i + 1] = d[i + 2] = v;
    }
    g.putImageData(img, 0, 0);
    // 缰绳
    g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(600, 175); g.bezierCurveTo(500, 200, 300, 120, 90, 130); g.stroke();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffd98a });
    this.mat.opacity = 0.85;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(12, 12 * H / W), this.mat);
    this.mesh.visible = false;
    scene.add(this.mesh);
    this.cA = new THREE.Color(); this.cB = new THREE.Color(1, 1, 1); this.cTmp = new THREE.Color();
  }
  start(hex) {
    if (this.active) return false;
    this.mat.color.setHex(hex); this.cA.setHex(hex);
    this.active = true; this.t = 0; this.mesh.visible = true;
    return true;
  }
  update(dt) {
    if (!this.active) return;
    this.t += dt / 7;
    const t = this.t;
    if (t >= 1) { this.active = false; this.mesh.visible = false; return; }
    const x = 34 - 68 * t;
    const y = 3.2 + Math.sin(t * Math.PI) * 4.5 + Math.sin(t * 20) * 0.25;
    const z = 3;
    this.mesh.position.set(x, y, z);
    this.mesh.rotation.z = Math.sin(t * 20) * 0.04 + (0.5 - t) * 0.25;
    for (let k = 0; k < 12; k++) {
      this.cTmp.copy(this.cA).lerp(this.cB, Math.random() * 0.6);
      this.sparks.emit(x + 3.6 + gauss() * 0.3, y - 0.7 + gauss() * 0.25, z + gauss() * 0.3,
        rand(0.3, 1.6), rand(-1.2, 0.2), rand(-0.5, 0.5), rand(1.0, 2.4), this.cTmp, rand(1.0, 2.4), 0.96, -0.6);
    }
  }
}
