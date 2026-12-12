// 柔和八音盒 WebAudio 合成 + 本地 .mp3/.wav/.m4a 自定义音乐支持
const E = 76, G = 79, C = 72, D = 74, F = 77, R = 0;
const SONG = [
  [E, 1], [E, 1], [E, 2], [E, 1], [E, 1], [E, 2], [E, 1], [G, 1], [C, 1.5], [D, 0.5], [E, 4],
  [F, 1], [F, 1], [F, 1.5], [F, 0.5], [F, 1], [E, 1], [E, 1], [E, 0.5], [E, 0.5], [E, 1], [D, 1], [D, 1], [E, 1], [D, 2], [G, 2],
  [E, 1], [E, 1], [E, 2], [E, 1], [E, 1], [E, 2], [E, 1], [G, 1], [C, 1.5], [D, 0.5], [E, 4],
  [F, 1], [F, 1], [F, 1.5], [F, 0.5], [F, 1], [E, 1], [E, 1], [E, 0.5], [E, 0.5], [G, 1], [G, 1], [F, 1], [D, 1], [C, 4], [R, 2],
];
const BEAT = 0.34;
const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.musicOn = false;
    this.wantMusic = true;
    this.customEl = null;
    this.customUrl = null;
    this.customName = '';
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.78;

      // 温暖低通滤波，去掉八音盒尖刺高频
      this.warmth = this.ctx.createBiquadFilter();
      this.warmth.type = 'lowpass';
      this.warmth.frequency.value = 4200;
      this.warmth.connect(this.master).connect(this.ctx.destination);

      this.reverb = this.ctx.createConvolver();
      this.reverb.buffer = this._impulse(2.8);
      const rg = this.ctx.createGain();
      rg.gain.value = 0.4;
      this.reverb.connect(rg).connect(this.warmth);

      this.dry = this.ctx.createGain();
      this.dry.connect(this.warmth);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  get ready() { return !!this.ctx && this.ctx.state === 'running'; }

  _impulse(sec) {
    const r = this.ctx.sampleRate, len = r * sec, b = this.ctx.createBuffer(2, len, r);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    return b;
  }

  _out(node) { node.connect(this.dry); node.connect(this.reverb); }

  _noise(sec) {
    const r = this.ctx.sampleRate, b = this.ctx.createBuffer(1, r * sec, r), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = this.ctx.createBufferSource(); s.buffer = b; return s;
  }

  _bell(freq, time, dur = 1.6, vol = 0.12) {
    const ctx = this.ctx, g = ctx.createGain();
    g.gain.setValueAtTime(0, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    this._out(g);
    [[1, 1], [2.0, 0.22], [3.0, 0.06]].forEach(([m, v]) => {
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.type = 'sine'; o.frequency.value = freq * m; og.gain.value = v;
      o.connect(og).connect(g); o.start(time); o.stop(time + dur + 0.05);
    });
  }

  loadCustomFile(file) {
    if (!file) return false;
    if (this.customUrl) URL.revokeObjectURL(this.customUrl);
    if (this.customEl) { this.customEl.pause(); this.customEl = null; }
    this.customUrl = URL.createObjectURL(file);
    this.customName = file.name.replace(/\.[^.]+$/, '');
    const el = new Audio(this.customUrl);
    el.loop = true;
    el.volume = 0.65;
    this.customEl = el;
    this.stopMusic();
    this.wantMusic = true;
    this.startMusic();
    return this.customName;
  }

  startMusic() {
    if (this.musicOn) return;
    if (this.customEl) {
      this.musicOn = true;
      this.customEl.play().catch(() => {});
      return;
    }
    if (!this.ctx) return;
    this.musicOn = true;
    this.noteIdx = 0;
    this.nextTime = this.ctx.currentTime + 0.15;
    this.timer = setInterval(() => this._schedule(), 60);
  }

  stopMusic() {
    this.musicOn = false;
    clearInterval(this.timer);
    if (this.customEl) this.customEl.pause();
  }

  toggleMusic() {
    this.wantMusic = !this.musicOn;
    this.musicOn ? this.stopMusic() : this.startMusic();
    return this.musicOn;
  }

  _schedule() {
    while (this.nextTime < this.ctx.currentTime + 0.4) {
      const [m, b] = SONG[this.noteIdx];
      if (m > 0) this._bell(midi(m), this.nextTime, 1.8, 0.11);
      this.nextTime += b * BEAT;
      this.noteIdx = (this.noteIdx + 1) % SONG.length;
    }
  }

  tick() {
    if (!this.ready) return;
    const t = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'sine'; o.frequency.value = 1200 + Math.random() * 350;
    g.gain.setValueAtTime(0.02, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.025);
    o.connect(g).connect(this.dry); o.start(t); o.stop(t + 0.03);
  }

  whoosh() {
    if (!this.ready) return;
    const t = this.ctx.currentTime, s = this._noise(1.4), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    f.type = 'bandpass'; f.Q.value = 1.2;
    f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(3200, t + 0.6); f.frequency.exponentialRampToValueAtTime(600, t + 1.3);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.3, t + 0.25); g.gain.exponentialRampToValueAtTime(0.001, t + 1.35);
    s.connect(f).connect(g); this._out(g); s.start(t);
  }

  chime() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    [84, 88, 91, 96].forEach((m, i) => this._bell(midi(m), t + i * 0.09, 1.8, 0.08));
  }

  jingle() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 24; i++) {
      const tt = t + i * 0.11 + Math.random() * 0.03;
      this._bell(2200 + Math.random() * 1400, tt, 0.35, 0.045);
      this._bell(2900 + Math.random() * 1200, tt + 0.02, 0.3, 0.03);
    }
  }

  boom() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const s = this._noise(2), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(120, t + 1.2);
    g.gain.setValueAtTime(0.45, t); g.gain.exponentialRampToValueAtTime(0.001, t + 1.8);
    s.connect(f).connect(g); this._out(g); s.start(t);
    for (let i = 0; i < 14; i++) {
      const tt = t + 0.35 + Math.random() * 1.2, c = this._noise(0.05), cg = this.ctx.createGain(), hf = this.ctx.createBiquadFilter();
      hf.type = 'highpass'; hf.frequency.value = 3000;
      cg.gain.setValueAtTime(0.1 * Math.random(), tt); cg.gain.exponentialRampToValueAtTime(0.0001, tt + 0.04);
      c.connect(hf).connect(cg).connect(this.dry); c.start(tt);
    }
  }
}
