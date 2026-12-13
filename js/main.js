import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildTree, THEMES, THEME_KEYS } from './tree.js?v=20261213c';
import { Stars, Snow, Sparks, Fireworks, Santa } from './effects.js?v=20261213c';
import { PhotoWall } from './photos.js?v=20261213c';
import { AudioEngine } from './audio.js?v=20261213c';
import { GestureController } from './gesture.js?v=20261213c';
import { Intro } from './intro.js?v=20261213c';
import { DICT, detectLang } from './i18n.js?v=20261213c';

window.__xmasLoaded = true;
const $loader = document.getElementById('loader');
if ($loader) $loader.hidden = true;

const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) || innerWidth < 768;
const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;
const params = new URLSearchParams(location.search);
const cardParams = {
  to: (params.get('to') || '').trim(),
  from: (params.get('from') || '').trim(),
  msg: (params.get('msg') || '').trim(),
  theme: params.get('theme') || '',
  skip: params.get('skip') === '1',
};
const isCardMode = !!(cardParams.to || cardParams.msg);

let lang = detectLang();
const t = () => DICT[lang];

// ---------------- 高清渲染管线 ----------------
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
const pr = Math.min(devicePixelRatio, isMobile ? 1.5 : 2);
renderer.setPixelRatio(pr);
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.getElementById('stage').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x040712, 0.011);

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

scene.add(new THREE.AmbientLight(0xdbe8ff, 0.45));
const keyLight = new THREE.DirectionalLight(0xfff1d6, 1.8);
keyLight.position.set(10, 18, 14);
scene.add(keyLight);
const rimLight = new THREE.DirectionalLight(0x8bb8ff, 0.9);
rimLight.position.set(-14, 6, -12);
scene.add(rimLight);
const treeGlow = new THREE.PointLight(0xffcb6b, 3.2, 22, 1.5);
treeGlow.position.set(0, 1.5, 0);
scene.add(treeGlow);

const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.1, 500);
const rt = new THREE.WebGLRenderTarget(innerWidth * pr, innerHeight * pr, {
  type: THREE.HalfFloatType,
  samples: isMobile ? 0 : 4,
});
const composer = new EffectComposer(renderer, rt);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.55, 0.35, 0.72);
composer.addPass(bloom);
composer.addPass(new OutputPass());

const treeGroup = new THREE.Group();
scene.add(treeGroup);
const tree = buildTree(pr, isMobile);
treeGroup.add(tree.group);

const photos = new PhotoWall(treeGroup, scene, camera);
const stars = new Stars(scene, pr, isMobile);
const snow = new Snow(scene, pr, isMobile);
if (reduceMotion) snow.uniforms.uAmount.value = 0.35;
const sparks = new Sparks(scene, pr, isMobile ? 6000 : 11000);
const fireworks = new Fireworks(sparks);
const santa = new Santa(scene, sparks);
const audio = new AudioEngine();
const intro = new Intro(audio);

// ---------------- DOM 引用 ----------------
const $toast = document.getElementById('toast');
const $g = document.getElementById('gstate');
const $m = document.getElementById('minfo');
const $handCursor = document.getElementById('hand-cursor');
const $cardPill = document.getElementById('card-pill');
const $cardWelcome = document.getElementById('card-welcome');
const $makeOwnBtn = document.getElementById('make-own-btn');
const $moreSheet = document.getElementById('more-sheet');
const $helpModal = document.getElementById('help-modal');
const $shareModal = document.getElementById('share-modal');
const $dropOverlay = document.getElementById('drop-overlay');
const video = document.getElementById('cam');

let toastTimer;
function toast(msg) {
  $toast.textContent = msg;
  $toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $toast.classList.remove('show'), 2200);
}

// ---------------- 状态机 ----------------
const S = {
  started: false, theme: 0,
  scatter: 1, scatterT: 1, text: 0, textT: 0, boostUntil: 0,
  rotY: 0, spin: reduceMotion ? 0.04 : 0.18, camY: 1, camYT: 1, dist: 48, distT: 26,
  clean: false, auto: false, autoTimers: [], climaxTimers: [],
  tapCycle: 0,
  gestureKind: 'off', gestureData: null, gestureRequested: false,
};

function baseDist() {
  const a = innerWidth / innerHeight;
  if (a < 1.0) return Math.min(34, Math.max(27, 13.5 / a));
  if (a < 1.25) return (26 * 1.25) / a;
  return 26;
}
S.distT = baseDist();

function clearClimaxTimers() {
  S.climaxTimers.forEach(clearTimeout);
  S.climaxTimers = [];
}

function applyTheme(i) {
  S.theme = (i + THEME_KEYS.length) % THEME_KEYS.length;
  const key = THEME_KEYS[S.theme];
  tree.setTheme(key);
  fireworks.setPalette(THEMES[key].fireworks);
  treeGlow.color.setHex(THEMES[key].santa);
  document.querySelectorAll('.theme-dot').forEach((el) => {
    el.classList.toggle('active', Number(el.dataset.themeIdx) === S.theme);
  });
  return lang === 'zh' ? THEMES[key].name : THEMES[key].nameEn;
}
const initThemeIdx = THEME_KEYS.indexOf(cardParams.theme);
applyTheme(initThemeIdx >= 0 ? initThemeIdx : 0);

function applyGreetingText(msgStr, toStr) {
  const m = (msgStr || '').trim() || 'Merry Christmas';
  const recip = (toStr || '').trim();
  const isPortrait = innerWidth < 768;
  if (isPortrait) {
    const words = m.split(/\s+/);
    let lines;
    if (words.length >= 2) {
      const mid = Math.ceil(words.length / 2);
      lines = [words.slice(0, mid).join(' '), words.slice(mid).join(' ')];
    } else {
      lines = [m];
    }
    if (recip) lines.push(`For ${recip}`);
    tree.setText(lines, '', true);
    return;
  }
  if (recip) tree.setText(m, `For ${recip}`, false);
  else {
    const parts = m.split(/\s+/);
    if (parts.length === 2 && m.length > 8) tree.setText(parts[0], parts[1], false);
    else tree.setText(m, '', false);
  }
}
if (isCardMode) applyGreetingText(cardParams.msg, cardParams.to);
else if (innerWidth < 768) applyGreetingText('Merry Christmas', '');

// ---------------- 多语言刷新 ----------------
function refreshI18n() {
  const d = t();
  document.title = d.pageTitle;
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  intro.setHints(d.introWait, d.introTyping, d.introDone);
  document.getElementById('btn-skip-intro').textContent = d.skipBtn;
  document.getElementById('btn-enter-tree').textContent = d.enterBtn;
  document.getElementById('btn-intro-card').textContent = d.introCardBtn;
  document.getElementById('btn-card-open').textContent = d.cardOpenBtn;
  $makeOwnBtn.textContent = d.makeOwnBtn;

  document.getElementById('lbl-photos').textContent = d.dockPhotos;
  document.getElementById('lbl-music').textContent = d.dockMusic;
  document.getElementById('lbl-mp3').textContent = d.dockUploadMp3;
  document.getElementById('lbl-gesture').textContent = d.dockGesture;
  document.getElementById('lbl-share').textContent = d.dockShare;
  document.getElementById('lbl-more').textContent = d.dockMore;
  document.getElementById('lbl-help').textContent = d.dockHelp;
  document.getElementById('btn-copy-only').textContent = d.copyBtn;
  document.getElementById('lbl-hide').textContent = d.dockHide;
  document.getElementById('btn-lang').textContent = d.dockLang;
  document.getElementById('drop-text').textContent = d.dropHint;

  document.getElementById('more-title').textContent = d.moreTitle;
  document.getElementById('lbl-more-theme').textContent = d.labelTheme;
  document.getElementById('btn-act-scatter').textContent = d.actScatter;
  document.getElementById('btn-act-santa').textContent = d.actSanta;
  document.getElementById('btn-act-finale').textContent = d.actFinale;
  document.getElementById('btn-act-tree').textContent = d.actTree;
  document.getElementById('lbl-more-mp3').textContent = d.dockUploadMp3;
  document.getElementById('lbl-more-gesture').textContent = d.dockGesture;
  document.getElementById('lbl-more-help').textContent = d.dockHelp;
  document.getElementById('lbl-more-hide').textContent = d.dockHide;
  document.getElementById('btn-more-lang').textContent = d.dockLang;

  document.getElementById('help-title').textContent = d.helpTitle;
  document.getElementById('btn-help-close').textContent = d.helpClose;
  document.getElementById('help-list').innerHTML = d.helpRows
    .map(([k, desc]) => `<div class="help-row"><kbd>${k}</kbd><span>${desc}</span></div>`).join('');

  document.getElementById('share-title').textContent = d.shareTitle;
  document.getElementById('share-desc').textContent = d.shareDesc;
  document.getElementById('share-note').textContent = d.shareNote;
  document.getElementById('lbl-to').textContent = d.labelTo;
  document.getElementById('inp-to').placeholder = d.phTo;
  document.getElementById('lbl-from').textContent = d.labelFrom;
  document.getElementById('inp-from').placeholder = d.phFrom;
  document.getElementById('lbl-msg').textContent = d.labelMsg;
  document.getElementById('inp-msg').placeholder = d.phMsg;
  document.getElementById('lbl-theme').textContent = d.labelTheme;
  document.getElementById('btn-copy-link').textContent = d.copyLinkBtn;
  document.getElementById('btn-preview-text').textContent = d.previewTextBtn;
  document.querySelectorAll('.preset-chip').forEach((el) => {
    const p = d.presets[Number(el.dataset.preset)];
    if (p) el.textContent = p.label;
  });

  renderCardBadge();
  renderGestureStatus();
  updateMusicInfo();
}

function renderCardBadge() {
  const d = t();
  if (!cardParams.to && !cardParams.from && !cardParams.msg) {
    $cardPill.hidden = true;
    return;
  }
  const bits = [];
  if (cardParams.to) bits.push(`${d.cardForPrefix} ${cardParams.to}`);
  if (cardParams.from) bits.push(`${d.cardFromPrefix} ${cardParams.from}`);
  $cardPill.textContent = `🎄 ${bits.join(' · ') || cardParams.msg}`;
  $cardPill.hidden = false;

  const wTitle = document.getElementById('card-welcome-title');
  const wSub = document.getElementById('card-welcome-sub');
  wTitle.textContent = cardParams.to ? `${d.cardForPrefix} ${cardParams.to}` : 'Merry Christmas';
  wSub.textContent = cardParams.msg || (cardParams.from ? `${d.cardFromPrefix} ${cardParams.from}` : '');
}

function renderGestureStatus() {
  const d = t();
  const kind = S.gestureKind;
  // 只有用户开启手势后才在顶部显示手势胶囊，避免平时占屏幕
  if (!S.gestureRequested && kind === 'off') {
    $g.hidden = true;
    return;
  }
  $g.hidden = false;
  if (kind === 'loading') $g.textContent = d.gestureLoading;
  else if (kind === 'ready') $g.textContent = d.gestureReady;
  else if (kind === 'off') { $g.textContent = d.gestureOff; $g.hidden = true; }
  else if (kind === 'error') $g.textContent = d.gestureErr;
  else if (kind === 'gesture') $g.textContent = d.gestures[S.gestureData] || S.gestureData;
}

const gesture = new GestureController(video, (kind, data) => {
  S.gestureKind = kind;
  S.gestureData = data;
  renderGestureStatus();
});

// ---------------- 核心动作 ----------------
function assemble() {
  photos.clearFocus();
  if (S.scatterT === 0 && S.textT === 0) return;
  S.scatterT = 0; S.textT = 0;
  toast(t().toastAssemble);
  audio.chime();
}
function scatterAct() {
  photos.clearFocus();
  if (S.scatterT === 1 && S.textT === 0) return;
  S.scatterT = 1; S.textT = 0;
  toast(t().toastScatter);
  audio.whoosh();
}
function textAct() {
  photos.clearFocus();
  S.textT = 1;
  toast(t().toastText);
  audio.chime();
}
function santaAct() {
  if (santa.start(THEMES[THEME_KEYS[S.theme]].santa)) {
    toast(t().toastSanta);
    audio.jingle();
  }
}
function finale() {
  photos.clearFocus();
  fireworks.show(7, () => audio.boom(), performance.now() < S.boostUntil);
  S.climaxTimers.push(setTimeout(textAct, performance.now() < S.boostUntil ? 600 : 1400));
  toast(t().toastFinale);
}
function burstOne() { fireworks.launch(() => audio.boom(), false, performance.now() < S.boostUntil); }
function pinchPhoto() {
  if (S.textT > 0) S.textT = 0;
  const idx = photos.focusedIdx >= 0 ? photos.nextFocus() : photos.toggleFocus(0);
  if (idx >= 0) { toast(t().toastFocus); audio.chime(); }
}

function cycleTapEffect() {
  clearClimaxTimers();
  const steps = [scatterAct, santaAct, finale, assemble];
  const fn = steps[S.tapCycle % steps.length];
  S.tapCycle++;
  fn();
}

function runCardClimax() {
  clearClimaxTimers();
  // 树聚合成型约 3 秒后自动放烟花 + 定制粒子字，停留 8 秒后回树并出现「我也做一张」
  S.climaxTimers.push(setTimeout(() => {
    finale();
    S.climaxTimers.push(setTimeout(() => {
      assemble();
      $makeOwnBtn.hidden = false;
    }, 9400));
  }, 3000));
}

function updateMusicInfo() {
  const btn = document.getElementById('btn-music');
  btn.classList.toggle('active', audio.musicOn);
  if (!audio.musicOn) { $m.textContent = ''; return; }
  $m.textContent = audio.customName ? `♪ ${audio.customName}` : '♪ Jingle Bells';
}

function startShow(immediate = false) {
  if (S.started) return;
  S.started = true;
  document.body.classList.add('started');
  $cardWelcome.hidden = true;
  audio.unlock();
  if (audio.wantMusic) audio.startMusic();
  updateMusicInfo();
  intro.hide(immediate);
  setTimeout(() => {
    S.scatterT = 0;
    audio.whoosh();
    if (isCardMode) runCardClimax();
  }, immediate ? 80 : 280);
}

function toggleAuto() {
  S.autoTimers.forEach(clearTimeout); S.autoTimers = [];
  S.auto = !S.auto;
  if (!S.auto) { toast('⏹ Auto'); return; }
  toast('▶ Auto');
  const seq = [
    [0.5, assemble], [5.5, scatterAct], [9.5, assemble],
    [13.5, pinchPhoto], [18, () => photos.clearFocus()],
    [20, santaAct], [27.5, finale], [37, assemble], [41, () => { S.auto = false; }],
  ];
  seq.forEach(([sec, fn]) => S.autoTimers.push(setTimeout(fn, sec * 1000)));
}

function toggleGestureWithOptIn(showHelp = true) {
  S.gestureRequested = true;
  const turningOn = !(gesture.enabled || gesture.loading);
  try { localStorage.setItem('xmas_gesture_optin', turningOn ? '1' : '0'); } catch {}
  gesture.toggle();
  const active = gesture.enabled || gesture.loading;
  document.getElementById('btn-gesture').classList.toggle('active', active);
  document.getElementById('btn-more-gesture').classList.toggle('active', active);
  if (turningOn && showHelp) { $helpModal.hidden = false; $shareModal.hidden = true; }
}

gesture.onGesture = (name) => {
  if (!S.started) {
    if (name === 'Closed_Fist' && intro.stage === 2) startShow();
    return;
  }
  // 手势触发时动画提速约 2.5 倍，让「做完手势马上看到变化」；点屏和贺卡自动高潮保持原节奏
  S.boostUntil = performance.now() + 3000;
  ({
    Closed_Fist: assemble,
    Open_Palm: scatterAct,
    Pinch: pinchPhoto,
    Victory: santaAct,
    Thumb_Up: finale,
    Pointing_Up: burstOne,
  }[name] || (() => {}))();
};

// ---------------- 入口分发（普通模式 vs 分享贺卡直达模式） ----------------
if (isCardMode || cardParams.skip) {
  intro.hide(true);
  if (cardParams.skip) {
    S.started = true;
    document.body.classList.add('started');
    S.scatterT = 0;
    if (isCardMode) runCardClimax();
  } else {
    $cardWelcome.hidden = false;
  }
}

document.getElementById('btn-skip-intro').onclick = () => startShow(true);
document.getElementById('btn-enter-tree').onclick = () => startShow(false);
document.getElementById('btn-intro-card').onclick = () => { startShow(true); openShareModal(true); };
document.getElementById('btn-card-open').onclick = () => startShow(true);

// ---------------- 底部胶囊与弹窗交互 ----------------
document.querySelectorAll('.theme-dot').forEach((el) => {
  el.addEventListener('click', () => toast('🎨 ' + applyTheme(Number(el.dataset.themeIdx))));
});

const $photoInput = document.getElementById('photo-input');
const $mp3Input = document.getElementById('mp3-input');
document.getElementById('btn-photos').onclick = () => $photoInput.click();
$photoInput.onchange = async (e) => {
  const n = await photos.addPhotos(e.target.files);
  if (n > 0) toast(t().photoAdded(n));
  $photoInput.value = '';
};

document.getElementById('btn-music').onclick = () => {
  audio.unlock();
  audio.toggleMusic();
  updateMusicInfo();
  toast(audio.musicOn ? t().toastMusicOn : t().toastMusicOff);
};

const openMp3Picker = () => { $moreSheet.hidden = true; $mp3Input.click(); };
document.getElementById('btn-mp3').onclick = openMp3Picker;
document.getElementById('btn-more-mp3').onclick = openMp3Picker;
$mp3Input.onchange = (e) => {
  const f = e.target.files?.[0];
  if (f) {
    audio.unlock();
    const name = audio.loadCustomFile(f);
    updateMusicInfo();
    toast(t().musicLoaded(name));
  }
  $mp3Input.value = '';
};

document.getElementById('btn-gesture').onclick = toggleGestureWithOptIn;
document.getElementById('btn-more-gesture').onclick = () => { $moreSheet.hidden = true; toggleGestureWithOptIn(); };

const switchLang = () => { lang = lang === 'zh' ? 'en' : 'zh'; refreshI18n(); };
document.getElementById('btn-lang').onclick = switchLang;
document.getElementById('btn-more-lang').onclick = switchLang;

const $cleanHint = Object.assign(document.createElement('div'), { id: 'clean-hint' });
document.body.appendChild($cleanHint);
let cleanHintTimer = 0;
function setClean(on) {
  S.clean = on;
  document.body.classList.toggle('clean', on);
  clearTimeout(cleanHintTimer);
  $cleanHint.textContent = t().cleanHint;
  $cleanHint.classList.toggle('show', on);
  if (on) cleanHintTimer = setTimeout(() => $cleanHint.classList.remove('show'), 2500);
}
const toggleClean = () => { $moreSheet.hidden = true; setClean(!S.clean); };
document.getElementById('btn-hide').onclick = toggleClean;
document.getElementById('btn-more-hide').onclick = toggleClean;

document.getElementById('btn-more').onclick = () => { $moreSheet.hidden = false; };
document.getElementById('btn-more-close').onclick = () => { $moreSheet.hidden = true; };

document.getElementById('btn-act-scatter').onclick = () => { $moreSheet.hidden = true; scatterAct(); };
document.getElementById('btn-act-santa').onclick = () => { $moreSheet.hidden = true; santaAct(); };
document.getElementById('btn-act-finale').onclick = () => { $moreSheet.hidden = true; clearClimaxTimers(); finale(); };
document.getElementById('btn-act-tree').onclick = () => { $moreSheet.hidden = true; assemble(); };

const openHelp = () => { $moreSheet.hidden = true; $helpModal.hidden = false; $shareModal.hidden = true; };
document.getElementById('btn-help').onclick = openHelp;
document.getElementById('btn-more-help').onclick = openHelp;
document.getElementById('btn-help-close').onclick = () => { $helpModal.hidden = true; };

function openShareModal(blankForRecipient = false) {
  clearClimaxTimers();
  $moreSheet.hidden = true;
  document.getElementById('inp-to').value = blankForRecipient ? '' : cardParams.to;
  document.getElementById('inp-from').value = blankForRecipient ? '' : cardParams.from;
  document.getElementById('inp-msg').value = blankForRecipient ? 'Merry Christmas' : (cardParams.msg || 'Merry Christmas');
  $shareModal.hidden = false;
  $helpModal.hidden = true;
  document.getElementById('share-link-box').hidden = true;
}
document.getElementById('btn-share').onclick = () => openShareModal(false);
$makeOwnBtn.onclick = () => { $makeOwnBtn.hidden = true; openShareModal(true); };
document.getElementById('btn-share-close').onclick = () => { $shareModal.hidden = true; };
document.querySelectorAll('.preset-chip').forEach((el) => {
  el.addEventListener('click', () => {
    const p = t().presets[Number(el.dataset.preset)];
    if (!p) return;
    document.getElementById('inp-to').value = p.to;
    // 只在祝福语还是空的或默认／预设文字时才替换，不覆盖用户自己写的
    const $msg = document.getElementById('inp-msg');
    const presetMsgs = new Set(['', 'Merry Christmas', ...Object.values(DICT).flatMap((d) => (d.presets || []).map((x) => x.msg))]);
    if (presetMsgs.has($msg.value.trim())) $msg.value = p.msg;
    document.querySelectorAll('.preset-chip').forEach((c) => c.classList.toggle('active', c === el));
  });
});

document.querySelectorAll('.modal-backdrop').forEach((m) => {
  m.addEventListener('click', (e) => { if (e.target === m) m.hidden = true; });
});

document.getElementById('btn-preview-text').onclick = () => {
  const toVal = document.getElementById('inp-to').value.trim();
  const msgVal = document.getElementById('inp-msg').value.trim();
  applyGreetingText(msgVal, toVal);
  $shareModal.hidden = true;
  textAct();
};

document.getElementById('btn-copy-link').onclick = async () => {
  const u = new URL(location.href.split('?')[0]);
  const toVal = document.getElementById('inp-to').value.trim();
  const fromVal = document.getElementById('inp-from').value.trim();
  const msgVal = document.getElementById('inp-msg').value.trim();
  if (toVal) u.searchParams.set('to', toVal);
  if (fromVal) u.searchParams.set('from', fromVal);
  if (msgVal) u.searchParams.set('msg', msgVal);
  u.searchParams.set('theme', THEME_KEYS[S.theme]);
  u.searchParams.set('lang', lang);
  const urlStr = u.toString();
  try { history.replaceState(null, '', urlStr); } catch {}
  $linkInput.value = urlStr;
  $linkBox.hidden = false;

  if (navigator.share) {
    try {
      const title = toVal
        ? (lang === 'zh' ? `🎄 给 ${toVal} 的 3D 圣诞贺卡` : `🎄 A 3D Christmas card for ${toVal}`)
        : (lang === 'zh' ? '🎄 送你一棵 3D 圣诞树' : '🎄 A 3D Christmas Tree for You');
      await navigator.share({ title, url: urlStr });
      return;
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
  }
  copyLink(urlStr);
};
const $linkBox = document.getElementById('share-link-box');
const $linkInput = document.getElementById('share-link-input');
async function copyLink(urlStr) {
  try {
    await navigator.clipboard.writeText(urlStr);
    toast(t().copiedToast);
  } catch {
    $linkInput.focus();
    $linkInput.select();
    const ok = (() => { try { return document.execCommand('copy'); } catch { return false; } })();
    toast(ok ? t().copiedToast : t().copyFail);
  }
}
document.getElementById('btn-copy-only').onclick = () => copyLink($linkInput.value);

// 拖拽图片或 MP3 到页面
addEventListener('dragover', (e) => { e.preventDefault(); $dropOverlay.hidden = false; });
addEventListener('dragleave', (e) => { if (e.clientX <= 0 || e.clientY <= 0) $dropOverlay.hidden = true; });
addEventListener('drop', async (e) => {
  e.preventDefault();
  $dropOverlay.hidden = true;
  const files = Array.from(e.dataTransfer?.files || []);
  const imgs = files.filter((f) => f.type.startsWith('image/'));
  const mp3 = files.find((f) => f.type.startsWith('audio/') || /\.(mp3|wav|m4a|ogg)$/i.test(f.name));
  if (imgs.length) {
    const n = await photos.addPhotos(imgs);
    if (n > 0) toast(t().photoAdded(n));
  }
  if (mp3) {
    audio.unlock();
    const name = audio.loadCustomFile(mp3);
    updateMusicInfo();
    toast(t().musicLoaded(name));
  }
});

// ---------------- 键盘与指针交互 ----------------
const held = new Set();
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  audio.unlock();
  const k = e.key.toLowerCase();
  if (k === 'h') { setClean(!S.clean); return; }
  if (k === 'escape') { $moreSheet.hidden = true; $helpModal.hidden = true; $shareModal.hidden = true; photos.clearFocus(); return; }
  if (!S.started) {
    if (intro.stage === 0) intro.begin();
    else if (intro.stage === 1) intro.skip();
    else if (k === 'enter' || k === ' ') startShow();
    return;
  }
  if (e.key.startsWith('Arrow')) { held.add(e.key); e.preventDefault(); return; }
  switch (k) {
    case 'a': case 'enter': case 'r': clearClimaxTimers(); assemble(); break;
    case 'd': clearClimaxTimers(); scatterAct(); break;
    case 's': santaAct(); break;
    case 'f': clearClimaxTimers(); finale(); break;
    case 'b': burstOne(); break;
    case 'x': clearClimaxTimers(); textAct(); break;
    case ' ': pinchPhoto(); break;
    case '1': case '2': case '3': toast('🎨 ' + applyTheme(+k - 1)); break;
    case 't': toast('🎨 ' + applyTheme(S.theme + 1)); break;
    case 'm': audio.toggleMusic(); updateMusicInfo(); toast(audio.musicOn ? t().toastMusicOn : t().toastMusicOff); break;
    case 'p': toggleAuto(); break;
    case 'g': toggleGestureWithOptIn(); break;
    case 'c': video.classList.toggle('show'); break;
  }
});
addEventListener('keyup', (e) => held.delete(e.key));

let dragging = false, lastX = 0, lastY = 0, moved = 0, longPressTimer = 0, longPressed = false;
const $stage = document.getElementById('stage');
$stage.addEventListener('contextmenu', (e) => { if (S.clean) e.preventDefault(); });
$stage.addEventListener('pointerdown', (e) => {
  audio.unlock();
  if (!S.started && !isCardMode && intro.stage === 0) intro.begin();
  dragging = true;
  lastX = e.clientX;
  lastY = e.clientY;
  moved = 0;
  clearTimeout(longPressTimer);
  if (S.clean) longPressTimer = setTimeout(() => { if (moved < 12) { longPressed = true; setClean(false); } }, 800);
});
addEventListener('pointerup', (e) => {
  if (!dragging) return;
  dragging = false;
  clearTimeout(longPressTimer);
  if (longPressed) { longPressed = false; return; }
  if (S.started && moved < 8) {
    const wasFocused = photos.focusedIdx >= 0;
    const hitPhoto = photos.pickAt(e.clientX, e.clientY);
    if (hitPhoto) {
      if (photos.focusedIdx >= 0) { toast(t().toastFocus); audio.chime(); }
      return;
    }
    if (!wasFocused) cycleTapEffect();
  }
});
addEventListener('pointermove', (e) => {
  if (!dragging || !S.started) return;
  const dx = e.clientX - lastX, dy = e.clientY - lastY;
  moved += Math.hypot(dx, dy);
  S.rotY += dx * 0.006;
  S.camYT = THREE.MathUtils.clamp(S.camYT + dy * 0.03, -5, 10);
  lastX = e.clientX; lastY = e.clientY;
});

$stage.addEventListener('wheel', (e) => {
  if (!S.started) return;
  S.distT = THREE.MathUtils.clamp(S.distT + e.deltaY * 0.015, 14, 42);
}, { passive: true });

addEventListener('dblclick', (e) => {
  if (e.target.closest('.ui, .modal-backdrop')) return;
  if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
  else document.exitFullscreen?.();
});

addEventListener('resize', () => {
  const newPr = Math.min(devicePixelRatio, innerWidth < 768 ? 1.5 : 2);
  renderer.setPixelRatio(newPr);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
  bloom.resolution.set(innerWidth, innerHeight);
  S.distT = baseDist();
});

refreshI18n();
// 仅当用户曾主动开启过手势，且当前为桌面非贺卡模式时自动恢复；否则绝不擅自弹窗请求摄像头
try {
  if (!isMobile && !isCardMode && localStorage.getItem('xmas_gesture_optin') === '1') {
    toggleGestureWithOptIn(false);
  }
} catch {}

// 桌面端页面空闲后静默预下载手势模型（不开摄像头），点「手势」时几乎不用等；手机、贺卡收件人和省流量模式不预载
if (!isMobile && !isCardMode && !navigator.connection?.saveData) {
  setTimeout(() => gesture.preload().catch(() => {}), 4000);
}

// ---------------- 主循环 ----------------
const approach = (v, target, step) => (v < target ? Math.min(v + step, target) : Math.max(v - step, target));
const clock = new THREE.Clock();
const TAU = Math.PI * 2;

function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05);
  const tNow = clock.elapsedTime;
  const nowMs = performance.now();

  gesture.update(dt, nowMs);

  if (S.started && gesture.enabled && gesture.hand.present && !S.clean) {
    $handCursor.style.opacity = '1';
    $handCursor.style.transform = `translate3d(${gesture.hand.x * innerWidth}px, ${gesture.hand.y * innerHeight}px, 0)`;
  } else {
    $handCursor.style.opacity = '0';
  }

  let spinT = (photos.focusedIdx >= 0 || dragging) ? 0.0 : (reduceMotion ? 0.04 : 0.18);
  if (S.started && gesture.enabled && gesture.hand.present) {
    const dx = gesture.hand.x - 0.5;
    spinT = Math.abs(dx) > 0.07 ? dx * 3.4 + gesture.hand.vx * 0.45 : 0.04;
    S.camYT = THREE.MathUtils.clamp((0.5 - gesture.hand.y) * 13 + 1, -5, 9);
  }
  if (held.has('ArrowLeft')) spinT = -1.4;
  if (held.has('ArrowRight')) spinT = 1.4;
  if (held.has('ArrowUp')) S.camYT = Math.min(S.camYT + dt * 8, 10);
  if (held.has('ArrowDown')) S.camYT = Math.max(S.camYT - dt * 8, -5);
  S.spin += (spinT - S.spin) * Math.min(1, dt * 4);

  if (S.textT > 0) {
    const goal = Math.round(S.rotY / TAU) * TAU;
    S.rotY += (goal - S.rotY) * Math.min(1, dt * 2.5);
  } else {
    S.rotY += S.spin * dt;
  }
  treeGroup.rotation.y = S.rotY;

  const boost = performance.now() < S.boostUntil ? 2.5 : 1;
  S.scatter = approach(S.scatter, S.scatterT, dt * 0.8 * boost);
  S.text = approach(S.text, S.textT, dt * 0.65 * boost);

  tree.update(dt, tNow, S.scatter, S.text);
  photos.update(dt, tNow, S.scatter, S.text);

  const focusDamp = photos.focusAmt * 0.3;
  bloom.strength = Math.max(0.2, 0.54 + S.scatter * 0.16 - S.text * 0.28 - focusDamp);
  bloom.radius = Math.max(0.18, 0.35 - S.text * 0.15 - focusDamp * 0.2);

  if (S.started) S.dist += (S.distT - S.dist) * Math.min(1, dt * 1.4);
  S.camY += (S.camYT - S.camY) * Math.min(1, dt * 2.5);
  const camY = S.textT > 0 ? S.camY * (1 - S.text) + 1 * S.text : S.camY;
  const aspect = innerWidth / innerHeight;
  const targetVisW = 24;
  const neededZ = targetVisW / (2 * 0.4142 * Math.max(aspect, 0.35));
  const textZ = aspect < 1.0 ? S.text * Math.max(0, neededZ - S.dist) : 0;
  camera.position.set(0, camY, S.dist + S.scatter * 5.5 + textZ);
  camera.lookAt(0, 0.5, 0);

  stars.update(tNow);
  snow.update(reduceMotion ? tNow * 0.35 : tNow);
  fireworks.update(dt);
  santa.update(dt);
  sparks.update(dt);
  composer.render();
}
frame();

window.__xmas = {
  S, photos, tree, audio, gesture,
  assemble, scatterAct, santaAct, finale, textAct, pinchPhoto, startShow, applyTheme,
};
