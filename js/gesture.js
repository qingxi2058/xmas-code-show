// MediaPipe 手势识别（浏览器端，需联网加载模型 + 摄像头权限）
const VER = '0.10.14';
const BASE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VER}`;
const MODEL = 'https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task';

export class GestureController {
  constructor(video, onStatus) {
    this.video = video; this.onStatus = onStatus || (() => {});
    this.onGesture = () => {};
    this.hand = { present: false, x: 0.5, y: 0.5 };
    this.ready = false; this.enabled = false; this.loading = false;
    this.cand = 'None'; this.candCount = 0; this.current = 'None';
    this.lastFire = {}; this.lastVideoTime = -1;
  }

  async start() {
    if (this.ready) { this.enabled = true; this.onStatus('ready'); return; }
    if (this.loading) return;
    this.loading = true; this.onStatus('loading');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: 'user' }, audio: false });
      this.video.srcObject = stream;
      await this.video.play();
      const { GestureRecognizer, FilesetResolver } = await import(`${BASE}/vision_bundle.mjs`);
      const fs = await FilesetResolver.forVisionTasks(`${BASE}/wasm`);
      const opts = (delegate) => ({ baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: 'VIDEO', numHands: 1 });
      try { this.rec = await GestureRecognizer.createFromOptions(fs, opts('GPU')); }
      catch (e) { this.rec = await GestureRecognizer.createFromOptions(fs, opts('CPU')); }
      this.ready = true; this.enabled = true; this.onStatus('ready');
    } catch (err) {
      console.error('[gesture]', err);
      this.onStatus('error', err);
    } finally { this.loading = false; }
  }

  stop() { this.enabled = false; this.hand.present = false; this.onStatus('off'); }
  toggle() { (this.enabled || this.loading) ? this.stop() : this.start(); }

  update() {
    if (!this.enabled || !this.ready) return;
    const v = this.video;
    if (v.readyState < 2 || v.currentTime === this.lastVideoTime) return;
    this.lastVideoTime = v.currentTime;
    let res;
    try { res = this.rec.recognizeForVideo(v, performance.now()); } catch (e) { return; }

    if (res.landmarks && res.landmarks.length) {
      const lm = res.landmarks[0][9]; // 掌心
      this.hand.present = true;
      this.hand.x += ((1 - lm.x) - this.hand.x) * 0.35; // 镜像：与用户左右一致
      this.hand.y += (lm.y - this.hand.y) * 0.35;
    } else this.hand.present = false;

    const g = res.gestures && res.gestures[0] && res.gestures[0][0];
    const name = g && g.score > 0.55 ? g.categoryName : 'None';
    if (name === this.cand) this.candCount++; else { this.cand = name; this.candCount = 1; }
    // 连续 4 帧稳定才触发，防误触
    if (this.candCount === 4 && name !== this.current) {
      this.current = name;
      this.onStatus('gesture', name);
      if (name !== 'None') {
        const now = performance.now();
        if (!this.lastFire[name] || now - this.lastFire[name] > 1200) { this.lastFire[name] = now; this.onGesture(name); }
      }
    }
  }
}
