// Рушій помічників: 3D-моделі Minecraft, що неквапливо літають по екрану,
// мають емоції, реагують на клік і зникають після трьох кліків поспіль.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { Face } from './faces.js';

export const KINDS = {
  bee: {
    name: 'Бджілка',
    file: '../assets/models/bee.glb',
    size: 140,           // розмір у пікселях
    anim: 'Animation',   // вбудована анімація (крильця й лапки)
    speed: 2.2,          // швидкість махання
    yaw: Math.PI,        // куди модель «дивиться»
    tilt: 0.38,          // нахил «камери» зверху, щоб було видно крильця
    maxSpeed: 80,        // px/с — неквапливо
    idle: ['Бзз! Я тут.', 'Як справи з кодом?', 'Не забудь зберегти файл!', 'Клікни — гляну на твій екран.'],
  },
  axolotl: {
    name: 'Аксолотль',
    file: '../assets/models/axolotl.glb',
    size: 165,
    anim: 'Take 001',
    speed: 1.3,
    yaw: Math.PI,
    tilt: 0.3,
    maxSpeed: 55,
    idle: ['Буль-буль…', 'Попий водички!', 'Ти молодець!', 'Клікни — гляну на твій екран.'],
  },
};

const cache = new Map();
const loader = new GLTFLoader();

export function loadModel(kind) {
  if (!cache.has(kind)) {
    const url = new URL(KINDS[kind].file, import.meta.url).href;
    cache.set(kind, loader.loadAsync(url).then((gltf) => ({
      make: () => ({ scene: SkeletonUtils.clone(gltf.scene), animations: gltf.animations }),
    })));
  }
  return cache.get(kind);
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
function easeOutElastic(x) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const c4 = (2 * Math.PI) / 3;
  return Math.pow(2, -10 * x) * Math.sin((x * 10 - 0.75) * c4) + 1;
}

// Матеріали: власна копія текстури для кожного улюбленця (щоб малювати емоції)
function prepareMaterials(root, kind) {
  const mats = [];
  let face = null;
  root.traverse((o) => {
    if (!o.isMesh) return;
    const list = Array.isArray(o.material) ? o.material : [o.material];
    const fresh = list.map((m) => {
      const c = m.clone();
      if (c.map) {
        if (!face) face = new Face(kind, c.map.image);
        c.map = face.texture;
      }
      c.emissive = new THREE.Color(0xffe27a);
      c.emissiveIntensity = 0;
      mats.push(c);
      return c;
    });
    o.material = Array.isArray(o.material) ? fresh : fresh[0];
    o.frustumCulled = false;
  });
  return { mats, face };
}

export class Pet {
  constructor(world, kind, asset) {
    this.world = world;
    this.kind = kind;
    this.cfg = KINDS[kind];

    this.group = new THREE.Group();       // позиція на екрані
    this.holder = new THREE.Group();      // нахил і крен (осі екрана) + масштаб
    this.turn = new THREE.Group();        // поворот убік польоту
    this.group.add(this.holder);
    this.holder.add(this.turn);

    const made = asset.make();
    this.model = made.scene;
    const { mats, face } = prepareMaterials(this.model, kind);
    this.mats = mats;
    this.face = face;

    this.mixer = new THREE.AnimationMixer(this.model);
    const clip = THREE.AnimationClip.findByName(made.animations, this.cfg.anim) || made.animations[0];
    if (clip) {
      this.action = this.mixer.clipAction(clip);
      this.action.play();
      this.action.timeScale = this.cfg.speed;
    }

    // Нормалізація: центр у (0,0,0), найбільший розмір = 1 (міряємо по кількох кадрах анімації)
    const box = new THREE.Box3();
    const steps = clip ? 8 : 1;
    for (let i = 0; i < steps; i++) {
      if (clip) this.mixer.setTime((clip.duration * i) / steps);
      this.model.updateMatrixWorld(true);
      box.union(new THREE.Box3().setFromObject(this.model, true));
    }
    if (clip) this.mixer.setTime(0);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const k = 1 / Math.max(size.x, size.y, size.z);
    this.model.position.sub(center);
    this.inner = new THREE.Group();
    this.inner.add(this.model);
    this.inner.scale.setScalar(k * this.cfg.size);
    this.turn.add(this.inner);

    this.tail = this.model.getObjectByName('tail');
    this.tailBase = this.tail ? this.tail.rotation.clone() : null;

    this.radius = this.cfg.size * 0.55;
    this.pos = { x: 200, y: 200 };
    this.vel = { x: 0, y: 0 };
    this.target = { x: 200, y: 200 };
    this.retarget = 0;
    this.facing = 1;
    this.yaw = 0.7;
    this.age = 0;
    this.time = 0;
    this.state = 'spawning';      // spawning | fly | drag
    this.glow = 0;
    this.hover = false;
    this.idle = 0;
    this.sleeping = false;
    this.followPoint = null;
    this.bubble = null;
    this.bubbleUntil = 0;

    // емоції
    this.emo = 'neutral';
    this.emoUntil = 0;
    this.blushUntil = 0;
    this.faceKey = '';
    this.blinkT = rand(2, 4);
    this.blinkOn = false;
    this.fxT = 0;
    this.jump = 0;
    this.chatT = rand(90, 180);

    // кліки
    this.clicks = 0;
    this.clickTimer = 0;

    // зникнення
    this.bye = 0;
    this.gone = false;
  }

  // ——— керування ———
  place(x, y) { this.pos.x = this.target.x = x; this.pos.y = this.target.y = y; }
  flyTo(x, y) { this.target.x = x; this.target.y = y; this.retarget = rand(5, 9); }
  wake() {
    if (this.sleeping) { this.sleeping = false; if (this.action) this.action.timeScale = this.cfg.speed; this.hideBubble(); this.emote('surprised', 1); }
    this.idle = 0;
  }
  think(on) {
    this.wake();
    if (on) { this.thinking = true; this.thinkT = 0; this.say('читаю…', { dots: true, ms: 0 }); }
    else { this.thinking = false; this.hideBubble(); }
  }

  // Емоція: обличчя на текстурі + рухи + значки
  emote(name, secs = 2.5, { blush = false } = {}) {
    this.emo = name;
    this.emoUntil = this.time + secs;
    if (blush) this.blushUntil = this.time + secs;
    this.fxT = 0.2;
    const x = this.pos.x, y = this.pos.y - this.cfg.size * 0.45;
    if (name === 'surprised') { this.jump = 1; this.world.float(x, y, '❗'); }
    else if (name === 'confused') this.world.float(x, y, '❓');
    else if (name === 'love') this.world.hearts(x, y);
    else if (name === 'happy') this.world.float(x + 20, y, '✨');
    else if (name === 'angry') this.world.float(x + 25, y, '💢');
  }
  celebrate() { this.emote('love', 3, { blush: true }); this.flip = 1; }
  tickle() {
    this.wake();
    this.emote('love', 2.2, { blush: true });
    this.wiggle = 1.4;
    this.say(pick(['Хі-хі, лоскотно!', 'Ой, не лоскочи!', 'Ха-ха! Ще раз клікни — і я піду…']), { ms: 2200 });
  }
  vanish() {
    if (this.bye) return;
    this.wake();
    this.thinking = false;
    this.bye = 0.0001;
    this.emote('sad', 1.4);
    this.say(pick(['Бувай!', 'До зустрічі!', 'Я пішов… поклич мене знову!']), { ms: 1300 });
  }

  say(text, opts = {}) {
    const ms = opts.ms ?? Math.min(16000, 3500 + text.length * 55);
    if (!this.bubble) {
      this.bubble = document.createElement('div');
      this.world.layer.appendChild(this.bubble);
    }
    this.bubble.className = `pet-bubble ${this.kind}` + (opts.dots ? ' dots' : '') + (text.length > 120 ? ' long' : '');
    this.bubble.innerHTML = '';
    this.bubble.classList.toggle('interactive', !!(opts.items && opts.items.length));
    this.expanded = false; this.bubbleHover = false;
    if (opts.items && opts.items.length) {
      const t = document.createElement('strong'); t.textContent = text; this.bubble.appendChild(t);
      const x = document.createElement('button');
      x.className = 'bubble-x'; x.textContent = '✕'; x.title = 'Закрити';
      x.addEventListener('click', () => this.hideBubble());
      this.bubble.appendChild(x);
      const ul = document.createElement('ul');
      for (const it of opts.items) {
        const li = document.createElement('li');
        const span = document.createElement('span'); span.textContent = it.text; li.appendChild(span);
        if (it.detail) {
          const more = document.createElement('div'); more.className = 'more'; more.textContent = it.detail; more.hidden = true;
          const btn = document.createElement('button'); btn.className = 'more-btn'; btn.textContent = 'Докладніше ▾';
          btn.addEventListener('click', () => {
            more.hidden = !more.hidden;
            btn.textContent = more.hidden ? 'Докладніше ▾' : 'Згорнути ▴';
            this.expanded = !!this.bubble.querySelector('.more:not([hidden])');
            if (this.expanded) this.bubbleUntil = 0;   // поки читаєш — не зникає, закрий хрестиком
          });
          li.appendChild(btn); li.appendChild(more);
        }
        ul.appendChild(li);
      }
      this.bubble.appendChild(ul);
      this.bubble.onmouseenter = () => { this.bubbleHover = true; };
      this.bubble.onmouseleave = () => { this.bubbleHover = false; if (this.bubbleUntil) this.bubbleUntil = performance.now() + 8000; };
    } else if (opts.lines && opts.lines.length) {
      const t = document.createElement('strong'); t.textContent = text; this.bubble.appendChild(t);
      const ul = document.createElement('ul');
      for (const l of opts.lines) { const li = document.createElement('li'); li.textContent = l; ul.appendChild(li); }
      this.bubble.appendChild(ul);
    } else this.bubble.textContent = text;
    this.bubble.classList.add('show');
    this.bubbleUntil = ms ? performance.now() + ms : 0;
  }
  hideBubble() { if (this.bubble) this.bubble.classList.remove('show'); this.bubbleUntil = 0; this.expanded = false; this.bubbleHover = false; }

  hits(x, y, pad = 0) {
    if (this.age < 0.3 || this.bye) return false;
    const dx = x - this.pos.x, dy = y - this.pos.y;
    const r = this.radius * this.scaleNow() + pad;
    return dx * dx + dy * dy < r * r;
  }
  scaleNow() { return this.state === 'spawning' ? Math.max(0.01, easeOutElastic(this.age / 1.4)) : 1; }

  // ——— кадр ———
  update(dt, now) {
    this.age += dt; this.time += dt; this.idle += dt;
    const W = this.world.width, H = this.world.height;
    const m = this.cfg.size * 0.6;
    if (this.state === 'spawning' && this.age > 1.4) this.state = 'fly';

    // вибір цілі
    this.retarget -= dt;
    if (this.bye) {
      // під час прощання стоїмо на місці
    } else if (this.state === 'drag') {
      // позицію задає миша
    } else if (this.followPoint) {
      this.target.x = this.followPoint.x; this.target.y = this.followPoint.y;
    } else if (this.sleeping) {
      this.target.y = Math.min(this.target.y + dt * 8, H - m);
    } else if (this.retarget <= 0 || Math.hypot(this.target.x - this.pos.x, this.target.y - this.pos.y) < 30) {
      this.target.x = rand(m, Math.max(m + 1, W - m));
      this.target.y = rand(m, Math.max(m + 1, H - m));
      this.retarget = rand(6, 11);
    }

    // рух: м'яка пружина з демпфуванням і невеликою максимальною швидкістю
    if (this.state !== 'drag') {
      const k = 0.7, c = 1.9;
      let ax = (this.target.x - this.pos.x) * k - this.vel.x * c;
      let ay = (this.target.y - this.pos.y) * k - this.vel.y * c;
      if (this.thinking) { ax *= 0.1; ay *= 0.1; this.vel.x *= 0.95; this.vel.y *= 0.95; }
      this.vel.x += ax * dt; this.vel.y += ay * dt;
      const reading = this.bubble && this.bubble.classList.contains('show') && this.bubble.classList.contains('interactive') && (this.bubbleHover || this.expanded);
      const cap = this.sleeping || this.bye || reading ? 0
        : (this.thrown > 0 ? 420 : (this.followPoint ? this.cfg.maxSpeed * 3 : this.cfg.maxSpeed));
      const sp = Math.hypot(this.vel.x, this.vel.y);
      if (sp > cap) { const f = cap / (sp || 1); this.vel.x *= f; this.vel.y *= f; }
      this.pos.x += this.vel.x * dt; this.pos.y += this.vel.y * dt;
      this.thrown = Math.max(0, (this.thrown || 0) - dt);
    }
    this.pos.x = clamp(this.pos.x, m * 0.4, W - m * 0.4);
    this.pos.y = clamp(this.pos.y, m * 0.4, H - m * 0.4);

    if (Math.abs(this.vel.x) > 12) this.facing = this.vel.x > 0 ? 1 : -1;
    this.yaw = lerp(this.yaw, this.cfg.yaw + this.facing * 0.7, 1 - Math.exp(-dt * 3));

    // ——— емоція, що має зараз відображатися ———
    let want = 'neutral';
    if (this.sleeping) want = 'sleepy';
    else if (this.state === 'drag') want = 'scared';
    else if (this.thinking) want = 'surprised';
    else if (this.time < this.emoUntil) want = this.emo;
    else if (this.hover) want = 'happy';
    this.blinkT -= dt;
    if (this.blinkT <= 0) { this.blinkOn = !this.blinkOn; this.blinkT = this.blinkOn ? 0.14 : rand(2.5, 5.5); }
    if (want === 'neutral' && this.blinkOn) want = 'blink';
    const blush = this.time < this.blushUntil;
    const key = want + (blush ? '+b' : '');
    if (key !== this.faceKey) { this.faceKey = key; this.face?.set(want, { blush }); }
    const shown = want === 'blink' ? 'neutral' : want;

    // ——— рухи залежно від емоції ———
    let ex = 0, ey = 0, eroll = 0, epitch = 0, bobAmp = 7;
    const t = this.time;
    if (shown === 'happy' || shown === 'love') { ey -= Math.abs(Math.sin(t * 5)) * 9; eroll += Math.sin(t * 6) * 0.1; bobAmp = 3; }
    else if (shown === 'sad') { epitch += 0.28; bobAmp = 2; ey += 6; }
    else if (shown === 'angry') { ex += Math.sin(t * 55) * 2.2; }
    else if (shown === 'scared') { ex += Math.sin(t * 45) * 1.6; eroll += Math.sin(t * 30) * 0.05; }
    else if (shown === 'confused') { eroll += Math.sin(t * 4) * 0.22; }
    else if (shown === 'sleepy') { bobAmp = 2; epitch += 0.2; }
    if (this.jump > 0) { this.jump = Math.max(0, this.jump - dt * 2.2); ey -= Math.sin(this.jump * Math.PI) * 26; }
    if (this.wiggle > 0) { this.wiggle = Math.max(0, this.wiggle - dt); eroll += Math.sin(t * 22) * 0.28 * Math.min(1, this.wiggle); }

    // значки (сльози, піт, сни)
    this.fxT -= dt;
    if (this.fxT <= 0) {
      const fx = this.pos.x, fy = this.pos.y - this.cfg.size * 0.3;
      if (shown === 'sad') { this.world.float(fx - 20, fy + 14, '💧', { dy: 46 }); this.fxT = 0.7; }
      else if (shown === 'scared') { this.world.float(fx + 26, fy - 10, '💧', { dy: 30 }); this.fxT = 0.8; }
      else if (shown === 'sleepy' && this.sleeping) { this.world.float(fx + 30, fy - 20, '💤', { dy: -50 }); this.fxT = 1.8; }
      else this.fxT = 0.5;
    }

    const bob = Math.sin(t * 1.9 + this.phase()) * bobAmp;
    const sway = Math.sin(t * 1.3 + this.phase()) * 0.06;
    const roll = clamp(-this.vel.x / 700, -0.3, 0.3) + sway + eroll;
    const pitch = clamp(this.vel.y / 900, -0.25, 0.25) + (this.cfg.tilt || 0) + epitch;

    // поява: пружинний масштаб + розгойдування
    let sc = this.scaleNow();
    let wobble = 0;
    if (this.state === 'spawning') wobble = Math.sin(this.age * 13) * 0.45 * Math.exp(-this.age * 2.6);

    // наведення: легке світіння, збільшення і поворот
    this.glow = lerp(this.glow, this.hover || this.state === 'drag' ? 1 : 0, 1 - Math.exp(-dt * 10));
    sc *= 1 + this.glow * 0.08;

    let extraYaw = 0, extraPitch = 0;
    if (this.thinking) { this.thinkT += dt; extraYaw = Math.sin(this.thinkT * 3) * 0.5; }
    if (this.flip > 0) { this.flip = Math.max(0, this.flip - dt / 0.9); extraPitch = (1 - this.flip) * Math.PI * 2; }

    // прощання: крутиться, зменшується й підіймається
    if (this.bye) {
      this.bye += dt;
      const u = Math.min(1, this.bye / 1.2);
      sc *= 1 - u * u;
      extraYaw += u * u * 16;
      ey -= u * 70;
      if (u > 0.6 && !this.byeFx) { this.byeFx = true; this.world.ring(this.pos.x, this.pos.y); }
      if (u >= 1) this.gone = true;
    }

    // розмова «від нудьги»
    if (!this.sleeping && !this.thinking && !this.bye) {
      this.chatT -= dt;
      if (this.chatT <= 0 && !(this.bubble && this.bubble.classList.contains('show'))) {
        this.say(pick(this.cfg.idle), { ms: 3500 });
        this.emote('happy', 2);
        this.chatT = rand(150, 280);
      }
    }

    this.group.position.set(this.pos.x + ex, H - this.pos.y - bob - ey, 0);
    this.holder.rotation.set(pitch + extraPitch, 0, roll + wobble - this.glow * 0.1);
    this.turn.rotation.y = this.yaw + extraYaw;
    this.holder.scale.setScalar(Math.max(0.0001, sc));
    for (const mt of this.mats) mt.emissiveIntensity = this.glow * 0.35;

    if (this.tail && this.tailBase) this.tail.rotation.y = this.tailBase.y + Math.sin(t * 3.5) * 0.3;
    if (this.mixer) this.mixer.update(dt * (this.sleeping ? 0.12 : 1));

    // сон після тривалої бездіяльності
    if (!this.sleeping && this.idle > 90 && !this.thinking && this.state === 'fly' && !this.bye) {
      this.sleeping = true;
      if (this.action) this.action.timeScale = this.cfg.speed * 0.12;
      this.say('Zzz…', { ms: 0 });
    }

    // бульбашка над улюбленцем
    if (this.bubble && this.bubble.classList.contains('show')) {
      if (this.bubbleUntil && !this.bubbleHover && performance.now() > this.bubbleUntil) this.hideBubble();
      const bw = this.bubble.offsetWidth, bh = this.bubble.offsetHeight;
      const bx = clamp(this.pos.x - bw / 2, 8, W - bw - 8);
      let by = this.pos.y - this.cfg.size * 0.62 - bh - 12;
      if (by < 8) by = this.pos.y + this.cfg.size * 0.55;
      if (by + bh > H - 8) by = Math.max(8, H - bh - 8);
      this.bubble.style.transform = `translate(${bx}px, ${by}px)`;
      this.bubble.style.setProperty('--tip', clamp(this.pos.x - bx, 20, bw - 20) + 'px');
      this.bubble.classList.toggle('below', by > this.pos.y);
    }
  }
  phase() { return this._ph ?? (this._ph = Math.random() * 6.28); }

  dispose() {
    this.hideBubble();
    this.bubble?.remove();
    clearTimeout(this.clickTimer);
    this.group.removeFromParent();
    this.mixer?.stopAllAction();
    this.face?.texture.dispose();
  }
}

export class PetWorld {
  constructor(parent = document.body) {
    this.parent = parent;
    this.pets = [];
    this.width = window.innerWidth;
    this.height = window.innerHeight;

    this.layer = document.createElement('div');
    this.layer.className = 'pet-layer';
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'pet-canvas';
    this.layer.appendChild(this.canvas);
    parent.appendChild(this.layer);

    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true });
    this.renderer.setClearColor(0x000000, 0);
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(0, 1, 1, 0, -2000, 2000);
    this.camera.position.z = 1000;
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xb8a98a, 1.5));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(0.6, 1, 1.4);
    this.scene.add(sun);
    this.resize();

    this.clock = new THREE.Clock();
    this.running = false;
    this.drag = null;
    this.onAsk = null;     // (pet) => void — один клік
    this.onFiles = null;   // (pet, FileList) => void
    this.onChange = null;  // () => void — склад змінився
    this.onGone = null;    // (kind) => void — помічник зник
    this._lastHover = false;
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(this.width, this.height, false);
    this.canvas.style.width = this.width + 'px';
    this.canvas.style.height = this.height + 'px';
    Object.assign(this.camera, { left: 0, right: this.width, top: this.height, bottom: 0 });
    this.camera.updateProjectionMatrix();
  }

  has(kind) { return this.pets.some((p) => p.kind === kind); }
  get active() { return this.pets.length > 0; }

  async add(kind, at) {
    if (this.has(kind)) return this.pets.find((p) => p.kind === kind);
    const asset = await loadModel(kind);
    if (this.has(kind)) return this.pets.find((p) => p.kind === kind);
    const pet = new Pet(this, kind, asset);
    const x = at?.x ?? rand(this.width * 0.25, this.width * 0.75);
    const y = at?.y ?? rand(this.height * 0.25, this.height * 0.7);
    pet.place(x, y);
    pet.flyTo(rand(120, this.width - 120), rand(120, this.height - 120));
    this.pets.push(pet);
    this.scene.add(pet.group);
    this.ring(x, y);
    this.start();
    this.onChange?.();
    return pet;
  }
  remove(kind, silent = false) {
    const i = this.pets.findIndex((p) => p.kind === kind);
    if (i < 0) return;
    this.pets[i].dispose();
    this.pets.splice(i, 1);
    if (!this.pets.length) this.stop();
    if (!silent) { this.onChange?.(); this.onGone?.(kind); }
  }
  clear() {
    this.pets.forEach((p) => p.dispose());
    this.pets = [];
    this.stop();
    this.onChange?.();
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.clock.getDelta();
    const loop = () => {
      if (!this.running) return;
      this._raf = requestAnimationFrame(loop);
      const dt = Math.min(this.clock.getDelta(), 0.05);
      const now = this.clock.elapsedTime;
      for (const p of this.pets) p.update(dt, now);
      this.renderer.render(this.scene, this.camera);
      for (const p of this.pets.filter((q) => q.gone)) this.remove(p.kind);
    };
    this._raf = requestAnimationFrame(loop);
  }
  stop() {
    this.running = false;
    cancelAnimationFrame(this._raf);
    this.renderer.clear();
  }

  petAt(x, y, pad = 0) {
    for (let i = this.pets.length - 1; i >= 0; i--) if (this.pets[i].hits(x, y, pad)) return this.pets[i];
    return null;
  }
  nearest(x, y) {
    let best = null, d = Infinity;
    for (const p of this.pets) { const q = Math.hypot(p.pos.x - x, p.pos.y - y); if (q < d) { d = q; best = p; } }
    return best;
  }

  // ——— ефекти ———
  ring(x, y) {
    const el = document.createElement('div');
    el.className = 'pet-ring';
    el.style.left = x + 'px'; el.style.top = y + 'px';
    this.layer.appendChild(el);
    setTimeout(() => el.remove(), 1400);
    for (let i = 0; i < 8; i++) this.float(x, y, '✨', { dx: rand(-90, 90), dy: rand(-130, -40), delay: rand(0, 0.25) });
  }
  hearts(x, y) { for (let i = 0; i < 6; i++) this.float(x, y, '❤', { dx: rand(-70, 70), dy: rand(-120, -40), delay: rand(0, 0.3), color: '#ff5a7a' }); }
  float(x, y, ch, { dx = rand(-10, 10), dy = -60, delay = 0, color } = {}) {
    const el = document.createElement('div');
    el.className = 'pet-spark';
    el.textContent = ch;
    el.style.left = x + 'px'; el.style.top = y + 'px';
    el.style.setProperty('--dx', dx + 'px');
    el.style.setProperty('--dy', dy + 'px');
    el.style.animationDelay = delay + 's';
    if (color) el.style.color = color;
    this.layer.appendChild(el);
    setTimeout(() => el.remove(), 2000 + delay * 1000);
  }

  // ——— керування мишею ———
  // setIgnore(bool) — лише в програмі: щоб миша «проходила крізь» прозоре вікно
  attachInput({ setIgnore } = {}) {
    const on = (t, f, o) => window.addEventListener(t, f, o);

    const hover = (x, y) => {
      const p = this.petAt(x, y);
      for (const q of this.pets) q.hover = q === p;
      const el = document.elementFromPoint(x, y);
      const overBubble = !!(el && el.closest && el.closest('.pet-bubble.interactive.show'));
      const h = !!p || overBubble;
      document.documentElement.classList.toggle('pet-hover', !!p);
      if (h !== this._lastHover) {
        this._lastHover = h;
        setIgnore?.(!h && !this.drag && !this.captureAll);
      }
    };

    on('pointermove', (e) => {
      for (const p of this.pets) if (p.sleeping || p.idle > 1) p.wake();
      if (this.drag) {
        const d = this.drag;
        d.moved += Math.hypot(e.clientX - d.lx, e.clientY - d.ly);
        const dtm = Math.max(e.timeStamp - d.lt, 8);
        d.vx = lerp(d.vx, (e.clientX - d.lx) / dtm * 1000, 0.5);
        d.vy = lerp(d.vy, (e.clientY - d.ly) / dtm * 1000, 0.5);
        d.lx = e.clientX; d.ly = e.clientY; d.lt = e.timeStamp;
        d.pet.pos.x = e.clientX - d.ox; d.pet.pos.y = e.clientY - d.oy;
        d.pet.vel.x = d.pet.vel.y = 0;
        if (d.moved > 6 && d.pet.state !== 'drag') { d.pet.state = 'drag'; d.pet.hideBubble(); d.pet.clicks = 0; clearTimeout(d.pet.clickTimer); }
        return;
      }
      hover(e.clientX, e.clientY);
    }, true);
    // У програмі крізь прозоре вікно Electron пересилає саме mousemove
    on('mousemove', (e) => { if (!this.drag) hover(e.clientX, e.clientY); }, true);

    on('pointerdown', (e) => {
      if (e.button !== 0) return;
      const p = this.petAt(e.clientX, e.clientY);
      if (!p) return;
      e.preventDefault(); e.stopPropagation();
      p.wake();
      this.drag = { pet: p, ox: e.clientX - p.pos.x, oy: e.clientY - p.pos.y, moved: 0, lx: e.clientX, ly: e.clientY, lt: e.timeStamp, vx: 0, vy: 0 };
      setIgnore?.(false);
    }, true);

    on('pointerup', (e) => {
      const d = this.drag;
      if (!d) return;
      this.drag = null;
      const p = d.pet;
      if (d.moved <= 6) {
        if (p.state === 'drag') p.state = 'fly';
        this._click(p);
      } else {
        // кинули: невелика інерція, далі летить спокійно
        p.state = 'fly';
        p.vel.x = clamp(d.vx, -600, 600); p.vel.y = clamp(d.vy, -600, 600);
        p.thrown = 1.0;
        p.emote('surprised', 1);
        p.flyTo(clamp(p.pos.x + p.vel.x * 0.5, 80, this.width - 80), clamp(p.pos.y + p.vel.y * 0.5, 80, this.height - 80));
      }
      hover(e.clientX, e.clientY);
    }, true);

    on('pointercancel', () => { if (this.drag) { this.drag.pet.state = 'fly'; this.drag = null; } }, true);

    // файл: улюбленець підлітає до курсору, відпускаємо — він «читає»
    on('dragover', (e) => {
      if (!this.pets.length || !e.dataTransfer?.types?.includes('Files')) return;
      e.preventDefault();
      const p = this.nearest(e.clientX, e.clientY);
      this.pets.forEach((q) => (q.followPoint = q === p ? { x: e.clientX, y: e.clientY - 30 } : null));
      p?.wake();
    }, true);
    on('drop', (e) => {
      if (!this.pets.length || !e.dataTransfer?.files?.length) return;
      e.preventDefault(); e.stopPropagation();
      const p = this.nearest(e.clientX, e.clientY);
      this.pets.forEach((q) => (q.followPoint = null));
      if (p) this.onFiles?.(p, e.dataTransfer.files);
    }, true);
  }

  // 1 клік — дивиться на екран, 2 — лоскіт, 3 — зникає
  _click(p) {
    p.clicks += 1;
    clearTimeout(p.clickTimer);
    if (p.clicks >= 3) { p.clicks = 0; p.vanish(); return; }
    if (p.clicks === 1) p.emote('surprised', 0.6);
    p.clickTimer = setTimeout(() => {
      const n = p.clicks; p.clicks = 0;
      if (n === 1) this.onAsk?.(p);
      else if (n === 2) p.tickle();
    }, 420);
  }
}

// Невелике 3D-прев'ю для карток вибору: помічник висить у повітрі й радіє при наведенні.
export class PetPreview {
  constructor(canvas, kind) {
    this.canvas = canvas;
    this.kind = kind;
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    this.renderer.setClearColor(0x000000, 0);
    this.scene = new THREE.Scene();
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xb8a98a, 1.5));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(0.6, 1, 1.4);
    this.scene.add(sun);
    this.clock = new THREE.Clock();
    this.stub = { layer: document.createElement('div'), width: 300, height: 300, hearts() {}, float() {}, ring() {} };
  }
  async init() {
    const r = this.canvas.getBoundingClientRect();
    const W = Math.max(160, Math.round(r.width)), H = Math.max(160, Math.round(r.height));
    this.stub.width = W; this.stub.height = H;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(W, H, false);
    this.camera = new THREE.OrthographicCamera(0, W, H, 0, -2000, 2000);
    this.camera.position.z = 1000;
    const asset = await loadModel(this.kind);
    if (this.disposed) return;
    this.pet = new Pet(this.stub, this.kind, asset);
    const p = this.pet;
    p.state = 'fly'; p.age = 5; p.chatT = 1e9;
    p.place(W / 2, H * 0.5);
    p.followPoint = { x: W / 2, y: H * 0.5 };
    p.group.scale.setScalar(W / 240);
    this.scene.add(p.group);
    this.running = true;
    const loop = () => {
      if (!this.running) return;
      this._raf = requestAnimationFrame(loop);
      const dt = Math.min(this.clock.getDelta(), 0.05);
      const t = this.clock.elapsedTime;
      p.idle = 0;
      p.update(dt, t);
      p.turn.rotation.y += Math.sin(t * 0.9) * 0.45;   // повільно «роззирається»
      this.renderer.render(this.scene, this.camera);
    };
    this._raf = requestAnimationFrame(loop);
  }
  setHover(on) { if (this.pet) this.pet.hover = on; }
  dispose() {
    this.disposed = true;
    this.running = false;
    cancelAnimationFrame(this._raf);
    this.pet?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss?.();
  }
}
