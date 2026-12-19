// Прозоре вікно на весь екран: тут живе помічник.
import { PetWorld } from '../js/pet-engine.js';
import { analyzeFile } from '../js/analyzer.js';
import { analyzeScreenText } from '../js/screen-analyzer.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const world = new PetWorld(document.body);
window.beeWorld = world;   // для налагодження
world.onChange = () => { if (!world.pets.length && !starting) window.bee.allGone(); };
world.attachInput({ setIgnore: (v) => window.bee.setIgnore(v) });

let starting = false;

async function applyPets(kinds) {
  if (starting) return;
  starting = true;
  try {
    const kind = kinds[0];
    for (const p of [...world.pets]) if (p.kind !== kind) world.remove(p.kind, true);
    if (!world.has(kind)) await world.add(kind);
  } finally { starting = false; }
}

const pick = (a) => a[Math.floor(Math.random() * a.length)];

let asking = false, again = false, lastAutoSig = null;
const keyOf = (t) => (t || '').replace(/ \(рядок розпізнано.*$/, '').replace(/ Якщо в тебе тут усе.*$/, '').slice(0, 70);
const rowOf = (t) => { const m = /Рядок (\d+)/.exec(t || ''); return m ? +m[1] : 9999; };

async function shot(pet) {
  const r = await window.bee.askScreen();            // щоразу — свіжий знімок екрана
  if (r.error || r.mode === 'ai') return { raw: r };
  return { raw: r, a: analyzeScreenText(r.text || '', r.conf || 0, r.code || null, r.code2 || null, r.marks || []) };
}

async function ask(pet, auto = false) {
  pet = pet || world.pets[0];
  if (!pet || pet.bye) return;
  if (asking) { if (!auto) again = true; return; }     // клік під час перевірки: одразу після неї зробимо НОВИЙ знімок
  if (auto && pet.expanded) return;                    // не заважаємо, поки читаєш докладне пояснення
  asking = true;
  const t0 = Date.now();
  let label = 'читаю…';
  const tick = setInterval(() => { if (pet.thinking) pet.say(`${label} ${Math.round((Date.now() - t0) / 1000)} с`, { dots: true, ms: 0 }); }, 1000);
  try {
    pet.think(true);
    let { raw: r, a } = await shot(pet);
    if (!pet.bye && !pet.gone && a && a.kind === 'code' && a.items && a.items.length) {
      // щось знайшла — у фоні перевіряю ще раз на НОВОМУ знімку, щоб нічого не пропустити й не вигадати
      label = 'перевіряю ще раз…';
      const second = await shot(pet);
      if (second.a && second.a.kind === 'code' && second.a.items) {
        const k1 = new Set(a.items.filter((i) => i.text && /Рядок|\d/.test(i.text)).map((i) => keyOf(i.text)));
        const k2 = new Set(second.a.items.map((i) => keyOf(i.text)));
        const merged = new Map();
        for (const it of [...a.items, ...second.a.items]) {
          if (!it.detail && !/Рядок/.test(it.text)) continue;                       // застереження додамо в кінці самі
          const k = keyOf(it.text);
          if (!merged.has(k)) merged.set(k, { ...it, both: k1.has(k) && k2.has(k) });
        }
        const list = [...merged.values()].sort((x, y) => rowOf(x.text) - rowOf(y.text)).slice(0, 14);
        const items = list.map((i) => ({ text: i.both || /VS Code підкреслив|випадкових літер|двокрапки/.test(i.text) ? i.text : i.text + ' (бачу не на кожному знімку — перевір)', detail: i.detail }));
        const caveat = a.items[a.items.length - 1];
        const n = items.length;
        const word = n % 10 === 1 && n % 100 !== 11 ? 'помилку' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'помилки' : 'помилок';
        a = { ...a, title: a.title.replace(/Знайшов \d+ [^:]+:/, `Знайшов ${n} ${word}:`), items: [...items, caveat], lines: [...items.map((i) => i.text), caveat.text] };
      }
    }
    pet.think(false);
    if (pet.bye || pet.gone) return;
    if (r.error) {
      if (!auto) { pet.emote('sad', 3); pet.say('Ой, не вийшло глянути на екран. ' + r.error, { ms: 8000 }); }
    } else if (r.mode === 'ai') {
      if (!auto) { pet.emote('happy', 3); pet.say(r.text || 'Нічого цікавого не бачу.', { ms: 18000 }); }
    } else {
      const sig = a.items ? a.items.map((i) => i.text).join('|') : '';
      if (auto) {
        if (a.kind !== 'code') return;                                  // це не код — мовчимо
        if (sig === lastAutoSig || (!sig && lastAutoSig === null)) return;   // нічого нового
      }
      lastAutoSig = sig;
      pet.emote(a.emotion, 4);
      const secs = Math.round((Date.now() - t0) / 1000);
      if (auto && !sig) pet.say('Ура, помилок більше не бачу!', { ms: 6000 });
      else pet.say(a.title + (a.kind === 'code' && secs >= 2 ? ` (думала ${secs} с)` : ''), a.items ? { items: a.items, ms: 60000 } : { lines: a.lines, ms: 20000 });
    }
  } finally {
    clearInterval(tick);
    asking = false;
    if (again) { again = false; ask(pet); }
  }
}

async function handleFile(pet, files) {
  const f = files[0];
  pet.think(true);
  await sleep(600);
  let res;
  try { res = await analyzeFile(f); }
  catch (e) { res = { title: `Файл «${f.name}»`, lines: ['Не вдалося прочитати: ' + e.message], text: null }; }
  pet.think(false);
  pet.emote(res.lines.some((l) => l.startsWith('✗')) ? 'sad' : 'happy', 3);
  pet.say(res.title, res.items ? { items: res.items, ms: 60000 } : { lines: res.lines, ms: 14000 });
  window.bee.fileModeDone();
  if (res.text) {
    const r = await window.bee.askFile({ name: f.name, text: res.text });
    if (r.text) { pet.say(r.text, { ms: 18000 }); }   // без ключа r.needKey — мовчимо, правила вже відповіли
  }
}

world.onAsk = (pet) => ask(pet);
world.onFiles = (pet, files) => handleFile(pet, files);

window.bee.onCommand(async (m) => {
  if (m.type === 'start') {
    await applyPets(m.pets);
    const p = world.pets[0];
    if (p && !m.silent) {
      p.emote('happy', 2.5);
      p.say('Привіт! Клікни — гляну на екран. Клікни 3 рази — і я зникну.', { ms: 6000 });
    }
  } else if (m.type === 'stop') {
    world.clear();
  } else if (m.type === 'ask') {
    ask(null, !!m.auto);
  } else if (m.type === 'file-mode') {
    world.captureAll = m.on;
    document.getElementById('filemode').hidden = !m.on;
    world.pets.forEach((p, i) => { p.followPoint = m.on ? { x: world.width / 2 + (i - (world.pets.length - 1) / 2) * 200, y: world.height / 2 } : null; });
    if (m.on) world.pets[0]?.say('Кидай файл!', { ms: 0 });
    else world.pets.forEach((p) => p.hideBubble());
  }
});

window.bee.ready(); // повідомляємо програмі, що вікно готове приймати команди
