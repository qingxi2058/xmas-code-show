import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildTree, THEMES, THEME_KEYS } from './tree.js';
import { Stars, Snow, Sparks, Fireworks, Santa } from './effects.js';
import { AudioEngine } from './audio.js';
import { GestureController } from './gesture.js';
import { Intro } from './intro.js';

// ---------------- 渲染基础 ----------------
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.setClearColor(0x000000, 1);
document.getElementById('stage').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.1, 500);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 1.0, 0.4, 0.0);
composer.addPass(bloom);
composer.addPass(new OutputPass());

const pr = renderer.getPixelRatio();
const treeGroup = new THREE.Group();
scene.add(treeGroup);
const tree = buildTree(pr);
treeGroup.add(tree.points);
const stars = new Stars(scene, pr);
const snow = new Snow(scene, pr);
const sparks = new Sparks(scene, pr);
const fireworks = new Fireworks(sparks);
const santa = new Santa(scene, sparks);
const audio = new AudioEngine();
const intro = new Intro(audio);

// ---------------- UI ----------------
const $toast = document.getElementById('toast');
const $g = document.getElementById('gstate');
const $m = document.getElementById('minfo');
let toastTimer;
function toast(msg) {
  $toast.textContent = msg; $toast.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $toast.classList.remove('show'), 1800);
}
const GNAME = { Closed_Fist: '✊ 握拳', Open_Palm: '🖐 张开手掌', Victory: '✌️ 剪刀手', Thumb_Up: '👍 点赞', Thumb_Down: '👎', Pointing_Up: '☝️ 食指', ILoveYou: '🤟 爱你', None: '等待手势…' };
function onGestureStatus(kind, data) {
  if (kind === 'loading') $g.textContent = '✋ 手势加载中…（需联网 + 允许摄像头）';
  else if (kind === 'ready') $g.textContent = '✋ 手势已就绪 · 把手放到摄像头前';
  else if (kind === 'off') $g.textContent = '✋ 手势已关闭（按 G 开启）';
  else if (kind === 'error') $g.textContent = '⚠️ 摄像头/手势不可用 · 可用键盘控制（按 G 重试）';
  else if (kind === 'gesture') $g.textContent = `✋ ${GNAME[data] || data}`;
}
const video = document.getElementById('cam');
const gesture = new GestureController(video, onGestureStatus);

// ---------------- 状态 ----------------
const S = {
  started: false, theme: 0,
  scatter: 1, scatterT: 1, text: 0, textT: 0,
  rotY: 0, spin: 0.18, camY: 1, camYT: 1, dist: 48, distT: 26,
  clean: false, auto: false, autoTimers: [],
};
function baseDist() { const a = innerWidth / innerHeight; return a < 1.25 ? 26 * 1.25 / a : 26; }
S.distT = baseDist();

function applyTheme(i) {
  S.theme = (i + THEME_KEYS.length) % THEME_KEYS.length;
  const key = THEME_KEYS[S.theme];
  tree.setTheme(key);
  fireworks.setPalette(THEMES[key].fireworks);
  return THEMES[key].name;
}
applyTheme(0);

// ---------------- 动作 ----------------
function assemble() {
  if (S.scatterT === 0 && S.textT === 0) return;
  S.scatterT = 0; S.textT = 0; toast('✊ 聚合 · 圣诞树'); audio.chime();
}
function scatterAct() {
  if (S.scatterT === 1 && S.textT === 0) return;
  S.scatterT = 1; S.textT = 0; toast('🖐 散开 · 星河'); audio.whoosh();
}
function textAct() { S.textT = 1; toast('✨ Merry Christmas'); audio.chime(); }
function santaAct() {
  if (santa.start(THEMES[THEME_KEYS[S.theme]].santa)) { toast('🦌 圣诞老人来啦'); audio.jingle(); }
}
function finale() {
  fireworks.show(8, () => audio.boom());
  setTimeout(textAct, 1500);
  toast('🎆 烟花 · 圣诞快乐');
}
function burstOne() { fireworks.launch(() => audio.boom()); }

function startShow() {
  if (S.started) return;
  S.started = true;
  document.body.classList.add('started');
  audio.unlock();
  if (audio.wantMusic) audio.startMusic();
  updateMusicInfo();
  intro.hide();
  setTimeout(() => { S.scatterT = 0; audio.whoosh(); }, 300);
}
function updateMusicInfo() { $m.textContent = audio.musicOn ? '♪ 音乐开（M）' : ''; }

function toggleAuto() {
  S.autoTimers.forEach(clearTimeout); S.autoTimers = [];
  S.auto = !S.auto;
  if (!S.auto) { toast('⏹ 自动演示已停止'); return; }
  toast('▶ 自动演示开始');
  const seq = [[1, assemble], [8, scatterAct], [12.5, assemble], [17, santaAct], [25, finale], [36, assemble], [40, () => { S.auto = false; }]];
  seq.forEach(([t, fn]) => S.autoTimers.push(setTimeout(fn, t * 1000)));
}

gesture.onGesture = (name) => {
  if (!S.started) {
    if (name === 'Closed_Fist' && intro.stage === 2) startShow();
    return;
  }
  ({ Closed_Fist: assemble, Open_Palm: scatterAct, Victory: santaAct, Thumb_Up: finale, Pointing_Up: burstOne, ILoveYou: textAct }[name] || (() => {}))();
};

// ---------------- 输入 ----------------
const held = new Set();
addEventListener('keydown', (e) => {
  audio.unlock();
  const k = e.key.toLowerCase();
  if (k === 'h') { S.clean = !S.clean; document.body.classList.toggle('clean', S.clean); return; }
  if (!S.started) {
    if (intro.stage === 0) intro.begin();
    else if (intro.stage === 1) intro.skip();
    else if (k === 'enter' || k === ' ') startShow();
    return;
  }
  if (e.key.startsWith('Arrow')) { held.add(e.key); e.preventDefault(); return; }
  switch (k) {
    case 'a': case 'enter': case 'r': assemble(); break;
    case 'd': scatterAct(); break;
    case 's': santaAct(); break;
    case 'f': finale(); break;
    case 'b': burstOne(); break;
    case 'x': textAct(); break;
    case '1': case '2': case '3': toast('🎨 ' + applyTheme(+k - 1)); break;
    case 't': toast('🎨 ' + applyTheme(S.theme + 1)); break;
    case 'm': audio.toggleMusic(); updateMusicInfo(); toast(audio.musicOn ? '♪ 音乐开' : '♪ 音乐关'); break;
    case 'p': toggleAuto(); break;
    case 'g': gesture.toggle(); break;
    case 'c': video.classList.toggle('show'); break;
  }
});
addEventListener('keyup', (e) => held.delete(e.key));

let dragging = false, lastX = 0, lastY = 0;
addEventListener('pointerdown', (e) => {
  audio.unlock();
  if (!S.started && intro.stage === 0) intro.begin();
  dragging = true; lastX = e.clientX; lastY = e.clientY;
});
addEventListener('pointerup', () => { dragging = false; });
addEventListener('pointermove', (e) => {
  if (!dragging || !S.started) return;
  S.rotY += (e.clientX - lastX) * 0.006;
  S.camYT = THREE.MathUtils.clamp(S.camYT + (e.clientY - lastY) * 0.03, -5, 10);
  lastX = e.clientX; lastY = e.clientY;
});
addEventListener('dblclick', () => {
  if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
  else document.exitFullscreen?.();
});
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
  bloom.resolution.set(innerWidth, innerHeight);
  S.distT = baseDist();
});

// 页面加载就尝试开启手势（拒绝也不影响键盘控制）
gesture.start();

// ---------------- 主循环 ----------------
const approach = (v, t, step) => (v < t ? Math.min(v + step, t) : Math.max(v - step, t));
const clock = new THREE.Clock();
const TAU = Math.PI * 2;

function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  gesture.update();

  // 旋转：手势 > 方向键 > 自动
  let spinT = 0.18;
  if (S.started && gesture.enabled && gesture.hand.present) {
    const dx = gesture.hand.x - 0.5;
    spinT = Math.abs(dx) > 0.08 ? dx * 3.2 : 0.05;
    S.camYT = THREE.MathUtils.clamp((0.5 - gesture.hand.y) * 14 + 1, -5, 9);
  }
  if (held.has('ArrowLeft')) spinT = -1.4;
  if (held.has('ArrowRight')) spinT = 1.4;
  if (held.has('ArrowUp')) S.camYT = Math.min(S.camYT + dt * 8, 10);
  if (held.has('ArrowDown')) S.camYT = Math.max(S.camYT - dt * 8, -5);
  S.spin += (spinT - S.spin) * Math.min(1, dt * 3);

  if (S.textT > 0) {
    // 文字模式：转回正面
    const goal = Math.round(S.rotY / TAU) * TAU;
    S.rotY += (goal - S.rotY) * Math.min(1, dt * 2.5);
  } else S.rotY += S.spin * dt;
  treeGroup.rotation.y = S.rotY;

  S.scatter = approach(S.scatter, S.scatterT, dt * 0.75);
  S.text = approach(S.text, S.textT, dt * 0.6);
  tree.uniforms.uTime.value = t;
  tree.uniforms.uScatter.value = S.scatter;
  tree.uniforms.uText.value = S.text;
  // 文字阶段压低辉光，字更锐利
  bloom.strength = 0.95 + S.scatter * 0.25 - S.text * 0.3;
  bloom.radius = 0.4 - S.text * 0.25;

  // 相机
  if (S.started) S.dist += (S.distT - S.dist) * Math.min(1, dt * 1.0);
  S.camY += (S.camYT - S.camY) * Math.min(1, dt * 2);
  const camY = S.textT > 0 ? S.camY * (1 - S.text) + 1 * S.text : S.camY;
  camera.position.set(0, camY, S.dist + S.scatter * 6);
  camera.lookAt(0, 0.6, 0);

  stars.update(t); snow.update(t);
  fireworks.update(dt); santa.update(dt); sparks.update(dt);
  composer.render();
}
frame();

// 调试用
window.__xmas = { S, assemble, scatterAct, santaAct, finale, textAct, startShow, intro };
