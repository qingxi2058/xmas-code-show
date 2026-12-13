// 轻量级 MediaPipe HandLandmarker 手势识别（320x240 + 18fps 节流，保障 60fps 渲染不卡顿）
const VER = '0.10.14';
const BASE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VER}`;
const MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

const dist2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function classifyLandmarks(lm) {
  const wrist = lm[0];
  const palmSize = Math.max(dist2(wrist, lm[9]), 0.08);
  const ext = (tip, pip) => dist2(lm[tip], wrist) > dist2(lm[pip], wrist) * 1.12;

  const indexUp = ext(8, 6);
  const middleUp = ext(12, 10);
  const ringUp = ext(16, 14);
  const pinkyUp = ext(20, 18);

  // 1. 捏合 (👌)：拇指尖(4)与食指尖(8)靠近，且至少有其他手指展开或未紧握
  const pinchRatio = dist2(lm[4], lm[8]) / palmSize;
  if (pinchRatio < 0.36 && (middleUp || ringUp || pinkyUp)) {
    return 'Pinch';
  }

  // 2. 握拳 (✊)：四指均弯曲
  if (!indexUp && !middleUp && !ringUp && !pinkyUp) {
    // 区分点赞 (👍)：拇指尖明显高于掌心与拇指根部
    const thumbUp = lm[4].y < lm[3].y - 0.04 && lm[4].y < lm[5].y - 0.03 && dist2(lm[4], lm[5]) > palmSize * 0.45;
    if (thumbUp) return 'Thumb_Up';
    return 'Closed_Fist';
  }

  // 3. 张开手掌 (🖐)：四指均展开
  if (indexUp && middleUp && ringUp && pinkyUp) {
    return 'Open_Palm';
  }

  // 4. 剪刀手 (✌️)：食指 + 中指展开，无名指 + 小指弯曲
  if (indexUp && middleUp && !ringUp && !pinkyUp) {
    return 'Victory';
  }

  // 5. 竖食指 (☝️)：仅食指展开
  if (indexUp && !middleUp && !ringUp && !pinkyUp) {
    return 'Pointing_Up';
  }

  return 'None';
}

export class GestureController {
  constructor(video, onStatus) {
    this.video = video;
    this.onStatus = onStatus || (() => {});
    this.onGesture = () => {};
    this.hand = { present: false, x: 0.5, y: 0.5, vx: 0 };
    this.ready = false;
    this.enabled = false;
    this.loading = false;
    this.cand = 'None';
    this.candCount = 0;
    this.current = 'None';
    this.lastFire = {};
    this.lastInfer = 0;
    this.lastVideoTime = -1;
    this.stream = null;
  }

  async start() {
    if (this.ready) {
      this.enabled = true;
      this.onStatus('ready');
      return;
    }
    if (this.loading) return;
    this.loading = true;
    this.onStatus('loading');
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: 24, max: 30 }, facingMode: 'user' },
        audio: false,
      });
      this.video.srcObject = this.stream;
      await this.video.play();
      this.landmarker = await this.preload();
      this.ready = true;
      this.enabled = true;
      this.onStatus('ready');
    } catch (err) {
      console.warn('[gesture]', err?.message || err);
      this.onStatus('error', err);
    } finally {
      this.loading = false;
    }
  }

  // 只下载并初始化识别模型，不碰摄像头；可提前静默调用
  preload() {
    if (!this._modelP) {
      this._modelP = (async () => {
        const { HandLandmarker, FilesetResolver } = await import(`${BASE}/vision_bundle.mjs`);
        const fs = await FilesetResolver.forVisionTasks(`${BASE}/wasm`);
        const opts = (delegate) => ({
          baseOptions: { modelAssetPath: MODEL, delegate },
          runningMode: 'VIDEO',
          numHands: 1,
          minHandDetectionConfidence: 0.55,
          minHandPresenceConfidence: 0.55,
          minTrackingConfidence: 0.55,
        });
        try {
          return await HandLandmarker.createFromOptions(fs, opts('GPU'));
        } catch {
          return await HandLandmarker.createFromOptions(fs, opts('CPU'));
        }
      })().catch((err) => { this._modelP = null; throw err; });
    }
    return this._modelP;
  }

  stop() {
    this.enabled = false;
    this.hand.present = false;
    this.hand.vx = 0;
    this.onStatus('off');
  }

  toggle() {
    (this.enabled || this.loading) ? this.stop() : this.start();
  }

  update(dt = 0.016, now = performance.now()) {
    if (!this.enabled || !this.ready) return;
    const v = this.video;
    if (v.readyState < 2) return;

    // 节流：约 18fps 跑一次视觉推理，渲染保持满帧 60fps
    if (now - this.lastInfer < 55 || v.currentTime === this.lastVideoTime) return;
    this.lastInfer = now;
    this.lastVideoTime = v.currentTime;

    let res;
    try {
      res = this.landmarker.detectForVideo(v, now);
    } catch {
      return;
    }

    if (res.landmarks && res.landmarks.length) {
      const lm = res.landmarks[0];
      const palm = lm[9];
      const tx = 1 - palm.x;
      const ty = palm.y;
      const alpha = 1 - Math.exp(-14 * Math.max(dt, 0.016));
      const prevX = this.hand.x;
      this.hand.present = true;
      this.hand.x += (tx - this.hand.x) * alpha;
      this.hand.y += (ty - this.hand.y) * alpha;
      this.hand.vx = (this.hand.x - prevX) / Math.max(dt, 0.016);

      const name = classifyLandmarks(lm);
      if (name === this.cand) this.candCount++;
      else { this.cand = name; this.candCount = 1; }

      // 连续 2 次推理稳定（约 110ms）即触发，响应更跟手
      if (this.candCount >= 2 && name !== this.current) {
        this.current = name;
        this.onStatus('gesture', name);
        if (name !== 'None') {
          if (!this.lastFire[name] || now - this.lastFire[name] > 700) {
            this.lastFire[name] = now;
            this.onGesture(name);
          }
        }
      }
    } else {
      this.hand.present = false;
      this.hand.vx *= 0.85;
      if (this.current !== 'None') {
        this.current = 'None';
        this.cand = 'None';
        this.candCount = 0;
        this.onStatus('gesture', 'None');
      }
    }
  }
}
