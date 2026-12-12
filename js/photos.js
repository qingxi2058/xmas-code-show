import * as THREE from 'three';

const DEFAULT_CARDS = [
  { title: 'Winter Magic', sub: '2026 · Holiday', bg: ['#1f2d4d', '#0b132b'], accent: '#ffd27a' },
  { title: 'Warm Wishes', sub: 'Peace & Joy', bg: ['#5a1827', '#260812'], accent: '#ffccd5' },
  { title: 'Starry Night', sub: 'Under the Tree', bg: ['#12382c', '#061a14'], accent: '#a8f0c6' },
  { title: 'Golden Hour', sub: 'Best Memories', bg: ['#3d2c11', '#1a1104'], accent: '#ffe7a3' },
];

function drawPolaroidCanvas(drawContent, caption) {
  const W = 512, H = 620;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');

  // 拍立得白底与微弱纸张渐变
  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#fcfaf5');
  bg.addColorStop(1, '#ede8dd');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);

  // 内框阴影
  const pad = 28, imgW = W - pad * 2, imgH = 448;
  g.fillStyle = '#111';
  g.fillRect(pad, pad, imgW, imgH);

  g.save();
  g.beginPath();
  g.rect(pad, pad, imgW, imgH);
  g.clip();
  drawContent(g, pad, pad, imgW, imgH);
  g.restore();

  // 底部手写风文字
  g.fillStyle = '#2c2620';
  g.font = '600 28px "Snell Roundhand", "PingFang SC", Georgia, serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const label = (caption || 'Holiday Memory').slice(0, 22);
  g.fillText(label, W / 2, pad + imgH + (H - pad - imgH) / 2);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeDefaultTexture(card) {
  return drawPolaroidCanvas((g, x, y, w, h) => {
    const grad = g.createLinearGradient(x, y, x + w, y + h);
    grad.addColorStop(0, card.bg[0]);
    grad.addColorStop(1, card.bg[1]);
    g.fillStyle = grad;
    g.fillRect(x, y, w, h);

    // 装饰光点
    g.fillStyle = card.accent;
    for (let i = 0; i < 24; i++) {
      const px = x + ((i * 73) % w);
      const py = y + ((i * 137) % h);
      const r = 1.5 + (i % 4) * 1.4;
      g.globalAlpha = 0.25 + (i % 5) * 0.12;
      g.beginPath(); g.arc(px, py, r, 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 1;
    g.fillStyle = card.accent;
    g.textAlign = 'center';
    g.font = '700 44px "Snell Roundhand", Georgia, serif';
    g.fillText(card.title, x + w / 2, y + h * 0.46);
    g.fillStyle = 'rgba(255,255,255,0.75)';
    g.font = '400 22px -apple-system, sans-serif';
    g.fillText(card.sub, x + w / 2, y + h * 0.58);
  }, card.title);
}

function makeImageTexture(img, caption) {
  return drawPolaroidCanvas((g, x, y, w, h) => {
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const scale = Math.max(w / iw, h / ih);
    const dw = iw * scale, dh = ih * scale;
    g.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  }, caption);
}

export class PhotoWall {
  constructor(treeGroup, scene, camera) {
    this.treeGroup = treeGroup;
    this.scene = scene;
    this.camera = camera;
    this.items = [];
    this.hitMeshes = [];
    this.hasCustom = false;
    this.focusedIdx = -1;
    this.focusAmt = 0;

    this.group = new THREE.Group();
    this.treeGroup.add(this.group);

    this.cardGeo = new THREE.PlaneGeometry(1.15, 1.39);
    this.hitGeo = new THREE.PlaneGeometry(1.58, 1.88);
    this.hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    this.hitMeshes = [];
    this.raycaster = new THREE.Raycaster();
    this.ptr = new THREE.Vector2();

    // 默认先放 4 张节日拍立得，确保开箱即可捏合/点击看特写
    DEFAULT_CARDS.forEach((c) => this._addCard(makeDefaultTexture(c)));
    this._layout();
  }

  _addCard(tex) {
    const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(this.cardGeo, mat);
    const idx = this.items.length;
    mesh.userData.photoIdx = idx;
    const hit = new THREE.Mesh(this.hitGeo, this.hitMat);
    hit.userData.photoIdx = idx;
    mesh.add(hit);
    this.hitMeshes.push(hit);
    this.group.add(mesh);
    this.items.push({
      mesh,
      tex,
      treePos: new THREE.Vector3(),
      treeRotY: 0,
      scatterPos: new THREE.Vector3(),
      curPos: new THREE.Vector3(),
      curQuat: new THREE.Quaternion(),
      curScale: 1,
    });
  }

  _layout() {
    const n = this.items.length;
    const R = 5.4, Y0 = -4.2, HT = 9.0;
    this.items.forEach((it, i) => {
      const f = (i + 0.5) / Math.max(n, 1);
      const t = 0.12 + f * 0.72;
      const r = R * (1 - t) + 1.05;
      const ang = i * 2.15 + 0.4;
      it.treePos.set(Math.cos(ang) * r, Y0 + t * HT, Math.sin(ang) * r);
      it.treeRotY = -ang + Math.PI / 2;

      const sAng = (i / Math.max(n, 1)) * Math.PI * 2;
      const sRad = 10.5 + (i % 2) * 2.2;
      it.scatterPos.set(Math.cos(sAng) * sRad, Math.sin(i * 1.7) * 2.8, Math.sin(sAng) * sRad);
      if (it.curPos.lengthSq() === 0) it.curPos.copy(it.treePos);
    });
  }

  async addPhotos(fileList) {
    const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
    if (!files.length) return 0;

    if (!this.hasCustom) {
      this.clearAll();
      this.hasCustom = true;
    }

    let added = 0;
    for (const file of files.slice(0, 16)) {
      try {
        const url = URL.createObjectURL(file);
        const img = await new Promise((res, rej) => {
          const im = new Image();
          im.onload = () => res(im);
          im.onerror = rej;
          im.src = url;
        });
        URL.revokeObjectURL(url);
        const name = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
        this._addCard(makeImageTexture(img, name));
        added++;
      } catch { /* ignore broken image */ }
    }
    this._layout();
    return added;
  }

  clearAll() {
    this.focusedIdx = -1;
    this.items.forEach((it) => {
      this.group.remove(it.mesh);
      it.mesh.material.dispose();
      it.tex.dispose();
    });
    this.items = [];
    this.hitMeshes = [];
  }

  toggleFocus(idx = -1) {
    if (!this.items.length) return -1;
    if (idx >= 0 && idx < this.items.length) {
      this.focusedIdx = this.focusedIdx === idx ? -1 : idx;
    } else if (this.focusedIdx >= 0) {
      this.focusedIdx = -1;
    } else {
      this.focusedIdx = 0;
    }
    return this.focusedIdx;
  }

  nextFocus() {
    if (!this.items.length) return -1;
    this.focusedIdx = (this.focusedIdx + 1) % this.items.length;
    return this.focusedIdx;
  }

  clearFocus() {
    this.focusedIdx = -1;
  }

  pickAt(clientX, clientY) {
    this.ptr.x = (clientX / innerWidth) * 2 - 1;
    this.ptr.y = -(clientY / innerHeight) * 2 + 1;
    this.raycaster.setFromCamera(this.ptr, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitMeshes, false);
    if (hits.length) {
      const idx = hits[0].object.userData.photoIdx;
      this.toggleFocus(idx);
      return true;
    }
    if (this.focusedIdx >= 0) {
      this.clearFocus();
      return true;
    }
    return false;
  }

  update(dt, t, scatter, textVal) {
    const k = Math.min(1, dt * 6);
    const vis = Math.max(0, 1 - textVal * 1.6);
    this.group.visible = vis > 0.02;
    this.focusAmt += ((this.focusedIdx >= 0 ? 1 : 0) - this.focusAmt) * Math.min(1, dt * 7);

    // 计算相机正前方（在 treeGroup 局部坐标系中的位置与旋转）
    let frontLocal = null;
    let frontQuat = null;
    if (this.focusedIdx >= 0) {
      const camDir = new THREE.Vector3();
      this.camera.getWorldDirection(camDir);
      const worldTarget = this.camera.position.clone().addScaledVector(camDir, 7.2);
      frontLocal = this.treeGroup.worldToLocal(worldTarget);

      const dummy = new THREE.Object3D();
      dummy.position.copy(this.camera.position.clone().addScaledVector(camDir, 7.2));
      dummy.lookAt(this.camera.position);
      const invTree = this.treeGroup.quaternion.clone().invert();
      frontQuat = invTree.multiply(dummy.quaternion);
    }

    const tmpTarget = new THREE.Vector3();
    const tmpQuat = new THREE.Quaternion();
    const tmpEuler = new THREE.Euler();

    this.items.forEach((it, i) => {
      const isFocused = i === this.focusedIdx;
      if (isFocused && frontLocal && frontQuat) {
        tmpTarget.copy(frontLocal);
        tmpQuat.copy(frontQuat);
        it.curScale += (3.1 * vis - it.curScale) * k;
      } else {
        tmpTarget.lerpVectors(it.treePos, it.scatterPos, scatter);
        tmpTarget.y += Math.sin(t * 1.4 + i) * 0.12;
        tmpEuler.set(Math.sin(t + i) * 0.05, it.treeRotY + Math.sin(t * 0.5 + i) * 0.12, Math.cos(t * 0.8 + i) * 0.04);
        tmpQuat.setFromEuler(tmpEuler);
        const targetScale = (this.focusedIdx >= 0 ? 0.55 : 1.0) * vis;
        it.curScale += (targetScale - it.curScale) * k;
      }
      it.curPos.lerp(tmpTarget, k);
      it.curQuat.slerp(tmpQuat, k);
      it.mesh.position.copy(it.curPos);
      it.mesh.quaternion.copy(it.curQuat);
      it.mesh.scale.setScalar(Math.max(0.001, it.curScale));
    });
  }
}
