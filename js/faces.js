// Емоції: малюємо обличчя прямо на текстурі моделі (як «PixelFace» у відео).
// Кожен улюбленець має власну копію текстури, тому змінюється лише він.
import * as THREE from 'three';

// ——— бджілка: текстура 64×64, очі — два блоки 3×3 пікселі ———
const BEE = {
  eyes: [[9, 48], [15, 48]],
  brows: [[[10, 47], [11, 47]], [[15, 47], [16, 47]]],
  cheeks: [[7, 51], [8, 51], [17, 51], [18, 51]],
  tears: [[9, 51], [9, 52], [17, 51], [17, 52]],
  skin: '#edc343',
  colors: { d: '#1e1e28', c: '#7cc9d1', r: '#c8202a', w: '#ffffff', p: '#ff3860' },
  pat: {
    closed: ['...', '...', 'ddd'],
    happy: ['.d.', 'd.d', '...'],
    angry: ['rrr', 'rrr', 'rrr'],
    wide: ['www', 'wdw', 'www'],
    sad: ['...', 'ddd', 'dcd'],
    love: ['p.p', 'ppp', '.p.'],
  },
};

// ——— аксолотль: текстура 1024×1024, очі — два прямокутники ———
const AXO = {
  rects: [[19, 899, 77, 959], [418, 899, 532, 959]],
  skin: '#ffc8eb',
  colors: { d: '#29004c', r: '#e0202c', w: '#ffffff', p: '#ff3366', c: '#6ec6ff' },
  pat: {
    closed: ['...', '...', 'ddd'],
    happy: ['.d.', 'd.d', '...'],
    angry: ['rrr', 'rrr', 'rrr'],
    wide: ['www', 'wdw', 'www'],
    sad: ['...', 'ddd', 'dcd'],
    love: ['p.p', 'ppp', '.p.'],
  },
};

// назва емоції → візерунок очей
const MAP = {
  sleepy: 'closed', blink: 'closed', happy: 'happy', angry: 'angry',
  surprised: 'wide', scared: 'wide', confused: 'wide', sad: 'sad', love: 'love',
};

export class Face {
  constructor(kind, image) {
    this.kind = kind;
    this.cfg = kind === 'bee' ? BEE : kind === 'axolotl' ? AXO : null;
    const w = image.width, h = image.height;
    this.canvas = document.createElement('canvas');
    this.canvas.width = w; this.canvas.height = h;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    this.ctx.drawImage(image, 0, 0);
    this.base = this.ctx.getImageData(0, 0, w, h);
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.flipY = false;                       // як у glTF
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.magFilter = THREE.NearestFilter;
    this.texture.minFilter = THREE.NearestFilter;
    this.texture.generateMipmaps = false;
  }

  set(emotion, { blush = false } = {}) {
    if (!this.cfg) return;
    const c = this.ctx;
    c.putImageData(this.base, 0, 0);
    const name = MAP[emotion];
    if (this.kind === 'bee') this._bee(name, emotion, blush);
    else this._axo(name);
    this.texture.needsUpdate = true;
  }

  _bee(name, emotion, blush) {
    const c = this.ctx, k = BEE;
    const px = (x, y, col) => { c.fillStyle = col; c.fillRect(x, y, 1, 1); };
    if (name) {
      const rows = k.pat[name];
      for (const [ex, ey] of k.eyes) {
        for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) {
          const ch = rows[y][x];
          px(ex + x, ey + y, ch === '.' ? k.skin : k.colors[ch]);
        }
      }
      if (name === 'angry') for (const b of k.brows) for (const [x, y] of b) px(x, y, k.colors.d);
      if (name === 'sad') for (const [x, y] of k.tears) px(x, y, k.colors.c);
    }
    if (blush || emotion === 'love') for (const [x, y] of k.cheeks) px(x, y, '#ff8fa3');
  }

  _axo(name) {
    if (!name) return;
    const c = this.ctx, k = AXO;
    for (const [x0, y0, x1, y1] of k.rects) {
      const w = x1 - x0, h = y1 - y0;
      c.fillStyle = k.skin; c.fillRect(x0 - 2, y0 - 2, w + 4, h + 4);
      const rows = k.pat[name];
      const bw = w / 3, bh = h / 3;
      for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) {
        const ch = rows[y][x];
        if (ch === '.') continue;
        c.fillStyle = k.colors[ch];
        c.fillRect(Math.round(x0 + x * bw), Math.round(y0 + y * bh), Math.ceil(bw), Math.ceil(bh));
      }
    }
  }
}
