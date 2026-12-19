// Аналіз коду й файлів. Працює без інтернету, правилами; ШІ — необов'язково.
import { checkCode, LANG_NAMES } from './code-check.js';

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
export const TAGS = new Set(('kbd samp var dfn ins del menu meter output progress ruby rt rp dialog template slot noscript object map area datalist optgroup bdi bdo data hgroup center font a abbr address article aside audio b blockquote body br button canvas caption cite code col colgroup dd details div dl dt em fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 head header hr html i iframe img input label legend li link main mark meta nav ol option p picture pre q script section select small source span strong style sub summary sup svg table tbody td textarea tfoot th thead time title tr u ul video').split(' '));

// Українські відмінки: plural(5, 'елемент', 'елементи', 'елементів')
export function plural(n, one, few, many) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

export function levenshtein(a, b) {
  const m = a.length, n = b.length;
  if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}
function closest(word, list, max = 2) {
  let best = null, d = max + 1;
  for (const w of list) { const k = levenshtein(word, w); if (k < d) { d = k; best = w; } }
  return d <= max ? best : null;
}

const SHORTHANDS = 'padding margin border background font overflow transition animation grid flex gap inset outline list-style text-decoration place-items place-content place-self border-radius columns mask border-top border-bottom border-left border-right'.split(' ');
let KNOWN_PROPS = null;
function knownProps() {
  if (KNOWN_PROPS) return KNOWN_PROPS;
  try { KNOWN_PROPS = new Set([...getComputedStyle(document.documentElement)]); }
  catch { KNOWN_PROPS = new Set(); }
  return KNOWN_PROPS;
}

// ——— CSS ———
export function lintCSS(code) {
  const issues = [];
  const lines = code.split('\n');
  let depth = 0, inComment = false;
  const open = [];
  for (let i = 0; i < lines.length; i++) {
    let raw = lines[i];
    // прибираємо коментарі
    let line = '';
    for (let k = 0; k < raw.length; k++) {
      if (inComment) { if (raw[k] === '*' && raw[k + 1] === '/') { inComment = false; k++; } continue; }
      if (raw[k] === '/' && raw[k + 1] === '*') { inComment = true; k++; continue; }
      line += raw[k];
    }
    const t = line.trim();
    if (!t) continue;
    const opens = (t.match(/\{/g) || []).length;
    const closes = (t.match(/\}/g) || []).length;

    // оголошення всередині блоку
    if (depth > 0 && !t.startsWith('@') && !t.includes('{')) {
      for (const part of t.replace(/\}.*$/, '').split(';')) {
        const d = part.trim();
        if (!d) continue;
        const idx = d.indexOf(':');
        if (idx < 0) { issues.push({ line: i + 1, msg: `«${d}»: немає двокрапки між властивістю та значенням` }); continue; }
        const prop = d.slice(0, idx).trim().toLowerCase();
        const val = d.slice(idx + 1).trim();
        if (prop.startsWith('--')) continue;
        const known = knownProps();
        const valid = (pr) => known.has(pr) || (typeof CSS !== 'undefined' && CSS.supports && CSS.supports(pr, 'initial'));   // зокрема скорочені: padding, margin, border…
        if (known.size && !valid(prop) && !prop.startsWith('-')) {
          const s = closest(prop, [...known, ...SHORTHANDS]);
          issues.push({ line: i + 1, msg: `Невідома властивість «${prop}»${s ? `. Можливо, ти мав на увазі «${s}»?` : ''}` });
        } else if (!val) {
          issues.push({ line: i + 1, msg: `У «${prop}» немає значення` });
        } else if (known.size && typeof CSS !== 'undefined' && CSS.supports && !CSS.supports(prop, val.replace(/\s*!important$/, ''))) {
          issues.push({ line: i + 1, msg: `Значення «${val}» не підходить для «${prop}»` });
        }
      }
      // крапка з комою на кінці?
      const isDecl = /^[a-zA-Z-]+\s*:/.test(t);
      if (isDecl && !/[;{}]\s*$/.test(t)) {
        let j = i + 1; while (j < lines.length && !lines[j].trim()) j++;
        const next = (lines[j] || '').trim();
        if (next && !next.startsWith('}')) issues.push({ line: i + 1, msg: 'Не вистачає «;» в кінці рядка' });
      }
    }
    for (let k = 0; k < opens; k++) open.push(i + 1);
    for (let k = 0; k < closes; k++) {
      if (!open.length) issues.push({ line: i + 1, msg: 'Зайва закриваюча дужка «}»' });
      else open.pop();
    }
    depth = Math.max(0, depth + opens - closes);
  }
  for (const l of open) issues.push({ line: l, msg: 'Дужка «{» не закрита — додай «}»' });
  return issues;
}

// ——— HTML ———
export function lintHTML(code) {
  const issues = [];
  const stack = [];
  const re = /<\/?([a-zA-Z][a-zA-Z0-9-]*)\b[^>]*?>/g;
  let m;
  const lineOf = (pos) => code.slice(0, pos).split('\n').length;
  const stripped = code.replace(/<!--[\s\S]*?-->/g, (s) => ' '.repeat(s.length));
  while ((m = re.exec(stripped))) {
    const tag = m[1].toLowerCase();
    const closing = m[0].startsWith('</');
    if (!TAGS.has(tag) && !tag.includes('-')) {
      const s = closest(tag, TAGS, 1);
      issues.push({ line: lineOf(m.index), msg: `Невідомий тег <${tag}>${s ? `. Можливо, <${s}>?` : ''}` });
    }
    if (VOID.has(tag)) continue;
    if (m[0].endsWith('/>')) continue;
    if (!closing) stack.push({ tag, line: lineOf(m.index) });
    else {
      const top = stack[stack.length - 1];
      if (top && top.tag === tag) stack.pop();
      else {
        const k = stack.map((s) => s.tag).lastIndexOf(tag);
        if (k >= 0) {
          for (const s of stack.splice(k + 1)) issues.push({ line: s.line, msg: `Тег <${s.tag}> не закритий (потрібен </${s.tag}>)` });
          stack.pop();
        } else issues.push({ line: lineOf(m.index), msg: `Зайвий закриваючий тег </${tag}>` });
      }
    }
  }
  for (const s of stack) issues.push({ line: s.line, msg: `Тег <${s.tag}> не закритий (потрібен </${s.tag}>)` });
  // незакриті лапки в атрибуті
  code.split('\n').forEach((ln, i) => {
    const t = ln.replace(/<!--.*?-->/g, '');
    const tags = t.match(/<[^>]*$/); // тег, що не закрився на цьому ж рядку — пропускаємо
    if (!tags && /<[a-z][^>]*>/i.test(t)) {
      for (const tg of t.match(/<[a-z][^>]*>/gi) || []) {
        if ((tg.match(/"/g) || []).length % 2) issues.push({ line: i + 1, msg: `У тезі ${tg.slice(0, 40)}… не закрито лапки «"»` });
      }
    }
  });
  return issues;
}

export function formatIssues(issues, max = 6) {
  return issues.slice(0, max).map((i) => `Рядок ${i.line}: ${i.msg}`);
}

// ——— файли ———
const TEXT_EXT = new Set(['html', 'htm', 'css', 'js', 'mjs', 'ts', 'json', 'md', 'txt', 'csv', 'xml', 'svg', 'py', 'java', 'c', 'cpp', 'cs', 'php', 'yml', 'yaml', 'ini', 'log', 'sql']);
const fmtSize = (b) => (b < 1024 ? b + ' Б' : b < 1048576 ? (b / 1024).toFixed(1) + ' КБ' : (b / 1048576).toFixed(1) + ' МБ');

export async function readText(file, limit = 300000) {
  const blob = file.size > limit ? file.slice(0, limit) : file;
  return await blob.text();
}

export async function analyzeFile(file) {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  const lines = [`Тип: .${ext || '?'}, розмір ${fmtSize(file.size)}`];
  let text = null;
  let items = null;

  if (file.type.startsWith('image/') || ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'].includes(ext)) {
    const url = URL.createObjectURL(file);
    const img = await new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = url; });
    URL.revokeObjectURL(url);
    if (img) lines.push(`Зображення ${img.naturalWidth}×${img.naturalHeight} px`);
    return { title: `Картинка «${file.name}»`, lines, text };
  }

  if (ext === 'glb' || ext === 'gltf') {
    try {
      let json;
      if (ext === 'glb') {
        const dv = new DataView(await file.arrayBuffer());
        const len = dv.getUint32(12, true);
        json = JSON.parse(new TextDecoder().decode(new Uint8Array(dv.buffer, 20, len)));
      } else json = JSON.parse(await file.text());
      lines.push(`3D-модель: ${json.nodes?.length ?? 0} вузлів, ${json.meshes?.length ?? 0} мешів, ${json.materials?.length ?? 0} матеріалів`);
      const an = (json.animations || []).map((a) => a.name || 'без назви');
      lines.push(an.length ? `Анімації: ${an.join(', ')}` : 'Анімацій немає');
      const ex = json.asset?.extras;
      if (ex?.author) lines.push(`Автор: ${ex.author}${ex.license ? ', ліцензія ' + ex.license.split(' ')[0] : ''}`);
    } catch { lines.push('Не вдалося прочитати структуру моделі'); }
    return { title: `3D-модель «${file.name}»`, lines, text };
  }

  if (TEXT_EXT.has(ext) || file.type.startsWith('text/')) {
    text = await readText(file);
    const n = text.split('\n').length;
    lines.push(`${n} ${plural(n, 'рядок', 'рядки', 'рядків')}, ${text.length} ${plural(text.length, 'символ', 'символи', 'символів')}`);
    const lang = { html: 'html', htm: 'html', css: 'css', js: 'js', mjs: 'js', py: 'python' }[ext];
    if (lang) {
      const iss = checkCode(text, lang, { partial: false });
      if (iss.length) {
        lines.push(`✗ Знайдено ${iss.length} ${plural(iss.length, 'помилку', 'помилки', 'помилок')} (${LANG_NAMES[lang]}):`);
        lines.push(...iss.slice(0, 10).map((i) => `Рядок ${i.line}: ${i.msg}`));
        items = iss.slice(0, 10).map((i) => ({ text: `Рядок ${i.line}: ${i.msg}`, detail: i.detail ? `Рядок ${i.line}.\n\n${i.detail}` : undefined }));
        if (iss.length > 10) lines.push(`…і ще ${iss.length - 10}`);
      } else lines.push(`✓ Помилок не знайдено (${LANG_NAMES[lang]})`);
      if (lang === 'js') lines.push(`Функцій: ${(text.match(/\bfunction\b|=>/g) || []).length}, console.log: ${(text.match(/console\.log/g) || []).length}`);
      if (lang === 'css') lines.push(`Правил: ${(text.match(/\{/g) || []).length}; flex: ${/display\s*:\s*(inline-)?flex/.test(text) ? 'є' : 'немає'}; grid: ${/display\s*:\s*(inline-)?grid/.test(text) ? 'є' : 'немає'}; @media: ${(text.match(/@media/g) || []).length}`);
    } else if (ext === 'json') {
      try { const o = JSON.parse(text); lines.push('✓ Правильний JSON' + (o && typeof o === 'object' ? `, ключів нагорі: ${Object.keys(o).length}` : '')); }
      catch (e) { lines.push('✗ Помилка JSON: ' + e.message); }
    } else if (ext === 'md' || ext === 'txt') {
      lines.push(`Слів: ${(text.match(/\S+/g) || []).length}` + (ext === 'md' ? `, заголовків: ${(text.match(/^#{1,6}\s/gm) || []).length}` : ''));
    }
    return { title: `Файл «${file.name}»`, lines, items: items ? [...lines.filter((l) => !/^Рядок \d+:/.test(l)).slice(0, 2).map((t) => ({ text: t })), ...items, ...lines.filter((l) => !/^Рядок \d+:/.test(l)).slice(2).map((t) => ({ text: t }))] : null, text };
  }

  lines.push('Цей формат я не вмію читати вглиб, але можу назвати тип і розмір.');
  return { title: `Файл «${file.name}»`, lines, text };
}

// ——— необов'язковий ШІ (власний ключ користувача) ———
export const AI_SYSTEM = 'Ти — дружній Minecraft-помічник на екрані студента. Відповідай українською, дуже коротко (до 6 речень), простими словами і без Markdown. Якщо є код — знайди помилки й підкажи, як виправити. Якщо файл — скажи, що в ньому і чи є проблеми.';

export function getWebAI() {
  try { return { key: localStorage.getItem('bee.ai.key') || '', model: localStorage.getItem('bee.ai.model') || 'claude-sonnet-5-5' }; }
  catch { return { key: '', model: 'claude-sonnet-5-5' }; }
}
export function setWebAI(key, model) {
  try { localStorage.setItem('bee.ai.key', key || ''); if (model) localStorage.setItem('bee.ai.model', model); } catch { /* ignore */ }
}

export async function askAI({ key, model }, { prompt, text }) {
  const content = [{ type: 'text', text: text ? `${prompt}\n\n---\n${text.slice(0, 12000)}` : prompt }];
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({ model, max_tokens: 500, system: AI_SYSTEM, messages: [{ role: 'user', content }] }),
  });
  if (!r.ok) throw new Error(`ШІ-сервіс відповів ${r.status}`);
  const j = await r.json();
  return (j.content || []).map((c) => c.text || '').join('').trim();
}
