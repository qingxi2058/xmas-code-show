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
  constructor(scene, pr, isMobile = false) {
    const N = isMobile ? 1000 : 1800, pos = new Float32Array(N * 3), rnd = new Float32Array(N);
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
          vColor = vec3(0.75, 0.8, 1.0) * 0.6; vAlpha = 0.3 + 0.7*tw;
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
  constructor(scene, pr, isMobile = false) {
    const N = isMobile ? 1200 : 2200, pos = new Float32Array(N * 3), spd = new Float32Array(N), rnd = new Float32Array(N);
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
          vColor = vec3(0.85, 0.9, 1.0) * 0.65; vAlpha = uAmount * (0.4 + 0.6*aRand);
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
  constructor(scene, pr, max = 10000) {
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
  launch(onBurst, sides = false, fast = false) {
    const x = sides ? (Math.random() < 0.5 ? -1 : 1) * rand(12, 22) : rand(-15, 15);
    const z = sides ? rand(-16, -8) : rand(-10, -2);
    const ty = sides ? rand(6, 12) : rand(4, 10);
    const dur = fast ? rand(0.45, 0.6) : rand(0.9, 1.2);
    this.rockets.push({ x, y: -9, z, vy: (ty + 9) / dur, ty, onBurst });
  }
  show(count, onBurst, fast = false) {
    for (let k = 0; k < count; k++) setTimeout(() => this.launch(onBurst, k > 1, fast), (fast ? k * 300 : k * 420) + Math.random() * 200);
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

// ---------------- 3D 立体圣诞老人与驯鹿雪橇 ----------------
export class Santa {
  constructor(scene, sparks) {
    this.sparks = sparks;
    this.active = false;
    this.t = 0;

    this.root = new THREE.Group();
    this.root.visible = false;
    scene.add(this.root);

    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xffd27a, emissive: 0x664400, emissiveIntensity: 0.35, metalness: 0.92, roughness: 0.16,
    });
    const crimsonMat = new THREE.MeshStandardMaterial({
      color: 0xc0293b, emissive: 0x33050a, emissiveIntensity: 0.25, metalness: 0.5, roughness: 0.3,
    });
    const whiteTrimMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, emissive: 0x444455, emissiveIntensity: 0.2, roughness: 0.5,
    });
    const deerMat = new THREE.MeshStandardMaterial({
      color: 0xd4a359, emissive: 0x3b2608, emissiveIntensity: 0.2, metalness: 0.85, roughness: 0.22,
    });
    const noseMat = new THREE.MeshStandardMaterial({
      color: 0xff2a2a, emissive: 0xff2222, emissiveIntensity: 2.2, roughness: 0.2,
    });
    this.goldMat = goldMat;

    // 1. 雪橇主体（朝向 -X 方向飞行）
    const sleigh = new THREE.Group();
    sleigh.position.set(1.8, 0, 0);
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.72, 1.15), crimsonMat);
    body.position.y = 0.42;
    sleigh.add(body);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.95, 1.15), crimsonMat);
    back.position.set(0.9, 0.72, 0);
    back.rotation.z = -0.2;
    sleigh.add(back);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.12, 1.22), goldMat);
    trim.position.y = 0.78;
    sleigh.add(trim);
    // 礼物袋 + 圣诞老人剪影
    const sack = new THREE.Mesh(new THREE.DodecahedronGeometry(0.5, 1), crimsonMat);
    sack.position.set(0.45, 1.0, 0);
    sleigh.add(sack);
    const torso = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.75, 12), crimsonMat);
    torso.position.set(-0.25, 1.05, 0);
    sleigh.add(torso);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 12), whiteTrimMat);
    head.position.set(-0.25, 1.5, 0);
    sleigh.add(head);
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.36, 12), crimsonMat);
    hat.position.set(-0.2, 1.72, 0);
    hat.rotation.z = -0.25;
    sleigh.add(hat);

    // 双雪橇滑板
    const runnerCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.45, 0.28, 0),
      new THREE.Vector3(-1.15, 0.0, 0),
      new THREE.Vector3(1.15, 0.0, 0),
      new THREE.Vector3(1.35, 0.18, 0),
    ]);
    const runnerGeo = new THREE.TubeGeometry(runnerCurve, 20, 0.055, 8, false);
    [-0.5, 0.5].forEach((zOff) => {
      const r = new THREE.Mesh(runnerGeo, goldMat);
      r.position.z = zOff;
      sleigh.add(r);
    });
    this.root.add(sleigh);

    // 2. 两只 3D 金属质感驯鹿
    this.deers = [];
    const buildDeer = (isLead) => {
      const d = new THREE.Group();
      const torsoM = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.42, 0.38), deerMat);
      torsoM.position.y = 0.55;
      d.add(torsoM);
      const neck = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.52, 0.22), deerMat);
      neck.position.set(-0.42, 0.85, 0);
      neck.rotation.z = 0.38;
      d.add(neck);
      const headM = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.22, 0.22), deerMat);
      headM.position.set(-0.62, 1.08, 0);
      d.add(headM);
      if (isLead) {
        const nose = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), noseMat);
        nose.position.set(-0.82, 1.08, 0);
        d.add(nose);
      }
      // 鹿角
      [-0.08, 0.08].forEach((zOff) => {
        const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.42, 6), goldMat);
        ant.position.set(-0.55, 1.32, zOff);
        ant.rotation.z = -0.25;
        ant.rotation.x = zOff * 2.2;
        d.add(ant);
      });
      // 4条腿（用于奔跑摆动）
      const legs = [];
      const legGeo = new THREE.BoxGeometry(0.1, 0.46, 0.1);
      [[-0.32, 0.12], [-0.32, -0.12], [0.32, 0.12], [0.32, -0.12]].forEach(([lx, lz], idx) => {
        const piv = new THREE.Group();
        piv.position.set(lx, 0.42, lz);
        const leg = new THREE.Mesh(legGeo, deerMat);
        leg.position.y = -0.2;
        piv.add(leg);
        d.add(piv);
        legs.push({ piv, phase: idx < 2 ? 0 : Math.PI });
      });
      d.userData.legs = legs;
      return d;
    };

    const deer1 = buildDeer(true);
    deer1.position.set(-2.3, 0.1, 0);
    const deer2 = buildDeer(false);
    deer2.position.set(-0.6, 0.05, 0.38);
    const deer3 = buildDeer(false);
    deer3.position.set(-0.6, 0.05, -0.38);
    this.deers.push(deer1, deer2, deer3);
    this.root.add(deer1, deer2, deer3);

    // 3. 发光金色缰绳
    const reinMat = new THREE.LineBasicMaterial({ color: 0xffe484, transparent: true, opacity: 0.75 });
    [
      [new THREE.Vector3(1.1, 0.9, 0.2), new THREE.Vector3(-0.6, 0.75, 0.38), new THREE.Vector3(-2.3, 0.85, 0.1)],
      [new THREE.Vector3(1.1, 0.9, -0.2), new THREE.Vector3(-0.6, 0.75, -0.38), new THREE.Vector3(-2.3, 0.85, -0.1)],
    ].forEach((pts) => {
      const curve = new THREE.CatmullRomCurve3(pts);
      const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(16));
      this.root.add(new THREE.Line(geo, reinMat));
    });

    this.root.scale.setScalar(0.9);
    this.cA = new THREE.Color();
    this.cB = new THREE.Color(1, 1, 1);
    this.cTmp = new THREE.Color();
  }

  start(hex) {
    if (this.active) return false;
    this.goldMat.emissive.setHex(hex).multiplyScalar(0.35);
    this.cA.setHex(hex);
    this.active = true;
    this.t = 0;
    this.root.visible = true;
    return true;
  }

  update(dt) {
    if (!this.active) return;
    this.t += dt / 7.5;
    const t = this.t;
    if (t >= 1) {
      this.active = false;
      this.root.visible = false;
      return;
    }
    const x = 32 - 64 * t;
    const y = 3.8 + Math.sin(t * Math.PI) * 4.2 + Math.sin(t * 20) * 0.2;
    const z = 5.5 - Math.sin(t * Math.PI) * 3.5;
    this.root.position.set(x, y, z);
    this.root.rotation.z = (0.5 - t) * 0.25 + Math.sin(t * 16) * 0.04;
    this.root.rotation.y = Math.cos(t * Math.PI) * 0.28;

    // 驯鹿奔跑动画
    const gallop = t * 48;
    this.deers.forEach((d, idx) => {
      d.position.y = Math.sin(gallop + idx) * 0.12;
      d.userData.legs.forEach((l) => {
        l.piv.rotation.z = Math.sin(gallop + l.phase + idx) * 0.6;
      });
    });

    // 金色星尘拖尾
    for (let k = 0; k < 10; k++) {
      this.cTmp.copy(this.cA).lerp(this.cB, Math.random() * 0.65);
      this.sparks.emit(
        x + 2.5 + gauss() * 0.35, y + 0.15 + gauss() * 0.25, z + gauss() * 0.4,
        rand(0.5, 2.2), rand(-1.0, 0.3), rand(-0.6, 0.6),
        rand(0.9, 2.1), this.cTmp, rand(1.0, 2.2), 0.96, -0.5,
      );
    }
  }
}
