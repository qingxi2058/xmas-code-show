// 第 1 幕：终端敲代码 + 闪烁 ASCII 圣诞树
const CODE = `<pr>$</pr> vim merry-christmas.js

// 🎄 2026 · Build a 3D interactive Christmas tree
import { Tree, Ornaments, Santa } from 'christmas';

const tree = new Tree({
  particles: 18000,
  pbrOrnaments: true,
  theme: 'gold',
});

Ornaments.hang(['baubles', 'crystals', 'polaroids']);
Santa.ready('3D-Sleigh');

await tree.grow(); // Press ⏎ Enter`;

const ASCII = [
  '        ★',
  '       /*\\',
  '      /o*o\\',
  '     /*o*o*\\',
  '    /o*o*o*o\\',
  '   /*o*o*o*o*\\',
  '  /o*o*o*o*o*o\\',
  ' /*o*o*o*o*o*o*\\',
  '       |||',
];
const LIGHTS = ['#ff5a5a', '#ffd25a', '#5ad1ff', '#7dff8a', '#ff8af0', '#ffffff'];

function tokenize(src) {
  const segs = [];
  src = src.replace('<pr>$</pr>', '\u0001');
  const re = /(\u0001)|(\/\/[^\n]*)|('[^']*')|(\b\d+\b)|(\b(?:import|from|const|new|await|true|false)\b)|([A-Za-z_]\w*)(?=\s*\()|([A-Za-z_]\w*)(?=\s*:)/g;
  let last = 0, m;
  while ((m = re.exec(src))) {
    if (m.index > last) segs.push(['', src.slice(last, m.index)]);
    if (m[1]) segs.push(['pr', '$']);
    else if (m[2]) segs.push(['c', m[2]]);
    else if (m[3]) segs.push(['s', m[3]]);
    else if (m[4]) segs.push(['n', m[4]]);
    else if (m[5]) segs.push(['k', m[5]]);
    else if (m[6]) segs.push(['f', m[6]]);
    else if (m[7]) segs.push(['p', m[7]]);
    last = re.lastIndex;
  }
  if (last < src.length) segs.push(['', src.slice(last)]);
  return segs;
}

export class Intro {
  constructor(audio) {
    this.audio = audio;
    this.el = document.getElementById('intro');
    this.code = document.getElementById('code');
    this.ascii = document.getElementById('ascii');
    this.hint = document.getElementById('intro-hint');
    this.stage = 0; // 0 等待  1 打字中  2 完成  3 已隐藏
    this.segs = tokenize(CODE);
    this.cursor = document.createElement('span');
    this.cursor.className = 'cursor';
    this.code.appendChild(this.cursor);
    this.onDoneText = '';
    this.onTypingText = '';
  }

  setHints(waitHtml, typingHtml, doneHtml) {
    this.onTypingText = typingHtml;
    this.onDoneText = doneHtml;
    if (this.stage === 0) this.hint.innerHTML = waitHtml;
    else if (this.stage === 1) this.hint.innerHTML = typingHtml;
    else if (this.stage === 2) this.hint.innerHTML = doneHtml;
  }

  begin() {
    if (this.stage !== 0) return;
    this.stage = 1;
    if (this.onTypingText) this.hint.innerHTML = this.onTypingText;
    this.si = 0; this.ci = 0; this.span = null;
    this._type();
  }

  _type() {
    if (this.stage !== 1) return;
    const seg = this.segs[this.si];
    if (!seg) return this._done();
    if (!this.span) {
      this.span = document.createElement('span');
      if (seg[0]) this.span.className = seg[0];
      this.code.insertBefore(this.span, this.cursor);
    }
    const chars = Array.from(seg[1]);
    const ch = chars[this.ci++];
    this.span.textContent += ch;
    if (this.ci >= chars.length) { this.si++; this.ci = 0; this.span = null; }
    if (ch.trim()) this.audio.tick();
    const delay = ch === '\n' ? 110 : 18 + Math.random() * 35;
    this.timer = setTimeout(() => this._type(), delay);
  }

  skip() {
    if (this.stage !== 1) return;
    clearTimeout(this.timer);
    for (; this.si < this.segs.length; this.si++) {
      const seg = this.segs[this.si];
      const text = Array.from(seg[1]).slice(this.ci).join('');
      if (!this.span) {
        this.span = document.createElement('span');
        if (seg[0]) this.span.className = seg[0];
        this.code.insertBefore(this.span, this.cursor);
      }
      this.span.textContent += text;
      this.span = null; this.ci = 0;
    }
    this._done();
  }

  _done() {
    this.stage = 2;
    const html = ASCII.map((line) => Array.from(line).map((c) => {
      if (c === '★') return '<span class="a-star">★</span>';
      if (c === '*' || c === 'o') return `<span class="a-light">${c}</span>`;
      if (c === '/' || c === '\\') return `<span class="a-leaf">${c}</span>`;
      if (c === '|') return `<span class="a-trunk">|</span>`;
      return c;
    }).join('')).join('\n') + '\n\n<span class="a-msg">  Merry Christmas! ✨</span>';
    this.ascii.innerHTML = html;
    this.ascii.classList.add('show');
    const lights = this.ascii.querySelectorAll('.a-light');
    const blink = () => lights.forEach((l) => { if (Math.random() < 0.5) l.style.color = LIGHTS[(Math.random() * LIGHTS.length) | 0]; });
    blink();
    this.blinkTimer = setInterval(blink, 350);
    if (this.onDoneText) this.hint.innerHTML = this.onDoneText;
  }

  hide(immediate = false) {
    this.stage = 3;
    clearTimeout(this.timer);
    clearInterval(this.blinkTimer);
    if (immediate) {
      this.el.style.display = 'none';
      return;
    }
    this.el.classList.add('gone');
    setTimeout(() => { this.el.style.display = 'none'; }, 1100);
  }
}
