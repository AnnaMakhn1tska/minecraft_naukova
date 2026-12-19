// Конструктор адаптивних макетів Flexbox / Grid: генерує CSS і пояснює кожну властивість.

import { plural } from './analyzer.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ——— довідник: що робить кожна властивість ———
const DOCS = {
  'flex-direction': {
    what: 'Задає напрям головної осі — у який бік вишиковуються елементи.',
    vals: { row: 'зліва направо (за замовчуванням)', 'row-reverse': 'справа наліво', column: 'зверху вниз', 'column-reverse': 'знизу вгору' },
    tip: 'Від напряму залежить, що таке «головна» вісь для justify-content, а що «поперечна» для align-items.',
  },
  'flex-wrap': {
    what: 'Чи переносити елементи на новий рядок, коли їм бракує місця.',
    vals: { nowrap: 'усе в один рядок, елементи стискаються (за замовчуванням)', wrap: 'переносити на наступний рядок', 'wrap-reverse': 'переносити, але нові рядки йдуть вгору' },
    tip: 'Для адаптивних галерей майже завжди потрібен wrap.',
  },
  'justify-content': {
    what: 'Розподіляє елементи вздовж головної осі та вирішує, що робити з вільним місцем.',
    vals: { 'flex-start': 'притиснути до початку', center: 'по центру', 'flex-end': 'притиснути до кінця', 'space-between': 'перший і останній по краях, решта рівномірно між ними', 'space-around': 'рівні відступи навколо кожного елемента', 'space-evenly': 'рівні проміжки скрізь, у т. ч. по краях', start: 'притиснути до початку', end: 'притиснути до кінця' },
    tip: 'Типова навігація: display:flex + justify-content: space-between.',
  },
  'align-items': {
    what: 'Вирівнює елементи вздовж поперечної осі (для рядка — по вертикалі).',
    vals: { stretch: 'розтягнути на всю висоту контейнера (за замовчуванням)', 'flex-start': 'до початку поперечної осі', center: 'по центру', 'flex-end': 'до кінця', baseline: 'по базовій лінії тексту', start: 'до початку', end: 'до кінця' },
    tip: 'Щоб відцентрувати щось і по горизонталі, і по вертикалі: justify-content: center + align-items: center.',
  },
  'align-content': {
    what: 'Розподіляє ВЕСЬ набір рядків по поперечній осі. Працює лише коли елементи розбились на кілька рядків (flex-wrap: wrap).',
    vals: { stretch: 'рядки розтягуються (за замовчуванням)', 'flex-start': 'рядки до початку', center: 'рядки по центру', 'flex-end': 'рядки до кінця', 'space-between': 'рядки по краях, між ними вільне місце', 'space-around': 'рівні відступи навколо рядків' },
    tip: 'Якщо align-content «не працює» — перевір, чи увімкнено flex-wrap і чи є кілька рядків.',
  },
  gap: {
    what: 'Відстань між елементами (і між рядками, і між колонками) без жодних margin.',
    vals: {},
    tip: 'gap не додає відступів по краях контейнера — лише між елементами.',
  },
  'grid-template-columns': {
    what: 'Описує колонки сітки: скільки їх і якої ширини.',
    vals: { 'repeat(3, 1fr)': 'три рівні колонки', 'repeat(2, 1fr)': 'дві рівні колонки', 'repeat(4, 1fr)': 'чотири рівні колонки', '1fr 2fr': 'друга колонка вдвічі ширша за першу', '200px 1fr': 'перша — рівно 200px, друга забирає решту', 'repeat(auto-fit, minmax(120px, 1fr))': 'АДАПТИВНО: стільки колонок, скільки влізе, кожна не вужча за 120px', '1fr': 'одна колонка' },
    tip: 'fr — це «частка вільного місця». repeat(auto-fit, minmax(…)) — найпопулярніший спосіб зробити адаптивну сітку без @media.',
  },
  'grid-template-rows': {
    what: 'Описує рядки сітки та їхню висоту. Якщо не задано — рядки створюються автоматично під вміст.',
    vals: { auto: 'висота за вмістом (за замовчуванням)', 'repeat(2, 100px)': 'два рядки по 100px', '100px auto': 'перший 100px, другий за вмістом', 'repeat(3, 1fr)': 'три рівні рядки' },
    tip: 'Частіше за все достатньо задати лише колонки.',
  },
  'justify-items': {
    what: 'Вирівнює вміст кожної клітинки сітки по горизонталі.',
    vals: { stretch: 'на всю ширину клітинки (за замовчуванням)', start: 'до лівого краю', center: 'по центру', end: 'до правого краю' },
    tip: 'Те саме, що align-items, але по іншій осі.',
  },
  'align-items-grid': {
    what: 'Вирівнює вміст кожної клітинки сітки по вертикалі.',
    vals: { stretch: 'на всю висоту клітинки (за замовчуванням)', start: 'до верхнього краю', center: 'по центру', end: 'до нижнього краю' },
    tip: 'Щоб відцентрувати елементи в клітинках, постав center в обох: justify-items і align-items.',
  },
  'flex-grow': {
    what: 'Яку частку вільного місця забирає саме цей елемент. 0 — не росте.',
    vals: {},
    tip: 'Якщо в одного елемента flex-grow: 1 — він займе весь залишок. Якщо в усіх по 1 — вони поділять місце порівну.',
  },
  'flex-basis': {
    what: 'Початковий розмір елемента вздовж головної осі, до розподілу вільного місця.',
    vals: { auto: 'за вмістом чи width', '100px': '100px', '200px': '200px', '30%': '30% від контейнера' },
    tip: 'Скорочення flex: 1 1 200px = grow, shrink, basis.',
  },
  'align-self': {
    what: 'Дозволяє ОДНОМУ елементу вирівнятись інакше, ніж задано в align-items контейнера.',
    vals: { auto: 'як у контейнера', 'flex-start': 'до початку', center: 'по центру', 'flex-end': 'до кінця', stretch: 'розтягнути', start: 'до початку', end: 'до кінця' },
    tip: 'Зручно для «винятків» — наприклад, притиснути одну кнопку донизу.',
  },
  order: {
    what: 'Змінює порядок елемента без зміни HTML. Менше число — ближче до початку.',
    vals: {},
    tip: 'Обережно: екранні читалки читають за порядком у HTML, тож order лише для візуальних змін.',
  },
  'grid-column': {
    what: 'Скільки колонок займає елемент: span 2 — «зайняти дві колонки».',
    vals: {},
    tip: 'Так роблять великі «герой»-картки в галереях.',
  },
  'grid-row': {
    what: 'Скільки рядків займає елемент: span 2 — «зайняти два рядки».',
    vals: {},
    tip: 'Разом із grid-column: span дає змогу складати мозаїки.',
  },
};

const FLEX = [
  { prop: 'flex-direction', values: ['row', 'row-reverse', 'column', 'column-reverse'], def: 'row' },
  { prop: 'flex-wrap', values: ['nowrap', 'wrap', 'wrap-reverse'], def: 'nowrap' },
  { prop: 'justify-content', values: ['flex-start', 'center', 'flex-end', 'space-between', 'space-around', 'space-evenly'], def: 'flex-start' },
  { prop: 'align-items', values: ['stretch', 'flex-start', 'center', 'flex-end', 'baseline'], def: 'stretch' },
  { prop: 'align-content', values: ['stretch', 'flex-start', 'center', 'flex-end', 'space-between', 'space-around'], def: 'stretch' },
];
const GRID = [
  { prop: 'grid-template-columns', options: ['repeat(3, 1fr)', 'repeat(2, 1fr)', 'repeat(4, 1fr)', '1fr 2fr', '200px 1fr', 'repeat(auto-fit, minmax(120px, 1fr))'], def: 'repeat(3, 1fr)', always: true },
  { prop: 'grid-template-rows', options: ['auto', 'repeat(2, 100px)', '100px auto', 'repeat(3, 1fr)'], def: 'auto' },
  { prop: 'justify-items', values: ['stretch', 'start', 'center', 'end'], def: 'stretch' },
  { prop: 'align-items', docKey: 'align-items-grid', values: ['stretch', 'start', 'center', 'end'], def: 'stretch' },
];

const PRESETS = {
  'Навігація': { mode: 'flex', n: 4, flex: { 'justify-content': 'space-between', 'align-items': 'center' }, gap: 12 },
  'Центрування': { mode: 'flex', n: 1, flex: { 'justify-content': 'center', 'align-items': 'center' }, gap: 0 },
  'Адаптивна галерея': { mode: 'grid', n: 8, grid: { 'grid-template-columns': 'repeat(auto-fit, minmax(120px, 1fr))' }, gap: 12 },
  'Колонки → стовпчик': { mode: 'flex', n: 3, flex: { 'justify-content': 'space-between' }, gap: 12, resp: { on: true, bp: 600, dir: 'column' } },
  'Мозаїка': { mode: 'grid', n: 6, grid: { 'grid-template-columns': 'repeat(3, 1fr)' }, gap: 10, items: { 1: { colSpan: 2 }, 4: { rowSpan: 2 } } },
};

const COLORS = ['#e4572e', '#f3a712', '#7bbf3f', '#29a0b1', '#6a5acd', '#d6489a'];

function defaults() {
  return {
    mode: 'flex', n: 5, sel: 1, gap: 12, width: 'full',
    flex: Object.fromEntries(FLEX.map((c) => [c.prop, c.def])),
    grid: Object.fromEntries(GRID.map((c) => [c.prop, c.def])),
    items: {},
    resp: { on: false, bp: 600, dir: 'column', cols: '1fr' },
  };
}

export function initBuilder(root, hooks = {}) {
  let S = defaults();
  let lastProp = null;
  let docProp = 'display';

  root.innerHTML = `
    <div class="builder">
      <section class="b-controls">
        <div class="b-block">
          <div class="b-label">Режим</div>
          <div class="seg b-mode">
            <button data-mode="flex">Flexbox</button>
            <button data-mode="grid">Grid</button>
          </div>
        </div>
        <div class="b-block b-presets-wrap">
          <div class="b-label">Приклади</div>
          <div class="b-presets"></div>
        </div>
        <div class="b-block"><div class="b-label">Контейнер <code>.container</code></div><div class="b-container"></div></div>
        <div class="b-block"><div class="b-label">Елементи</div>
          <label class="b-row">Кількість: <b class="b-n-val"></b><input type="range" class="b-n" min="1" max="12"></label>
          <div class="b-label small">Обраний елемент (клікни на блок у прев'ю або обери тут)</div>
          <div class="b-items-pick"></div>
          <div class="b-item-ctl"></div>
        </div>
        <div class="b-block"><div class="b-label">Адаптивність</div><div class="b-resp"></div></div>
      </section>

      <section class="b-center">
        <div class="b-preview-bar">
          <span class="b-label">Прев'ю</span>
          <div class="seg b-width">
            <button data-w="full">ПК</button>
            <button data-w="768">Планшет 768</button>
            <button data-w="375">Телефон 375</button>
          </div>
        </div>
        <div class="b-frame-wrap"><iframe class="b-frame" sandbox="allow-same-origin" title="Прев'ю"></iframe></div>
        <div class="b-code">
          <div class="b-code-tabs">
            <button class="active" data-c="css">CSS</button><button data-c="html">HTML</button>
            <span class="t-spacer"></span><button class="b-copy">Копіювати</button><button class="b-reset">↺ Скинути</button>
          </div>
          <pre class="b-pre"></pre>
        </div>
      </section>

      <aside class="b-doc"></aside>
    </div>`;

  const $ = (s) => root.querySelector(s);
  const $$ = (s) => [...root.querySelectorAll(s)];
  const frame = $('.b-frame');
  let codeTab = 'css';

  // ——— керування ———
  function renderControls() {
    $$('.b-mode button').forEach((b) => b.classList.toggle('active', b.dataset.mode === S.mode));
    $$('.b-width button').forEach((b) => b.classList.toggle('active', b.dataset.w === S.width));

    const box = $('.b-container');
    box.innerHTML = '';
    const list = S.mode === 'flex' ? FLEX : GRID;
    const vals = S[S.mode];
    for (const c of list) {
      const wrap = document.createElement('div');
      wrap.className = 'b-ctl';
      wrap.dataset.prop = c.docKey || c.prop;
      wrap.innerHTML = `<label class="b-ctl-name">${c.prop}</label>`;
      if (c.values) {
        const seg = document.createElement('div');
        seg.className = 'seg wrap';
        for (const v of c.values) {
          const b = document.createElement('button');
          b.textContent = v; b.className = vals[c.prop] === v ? 'active' : '';
          b.addEventListener('click', () => { vals[c.prop] = v; touch(c.docKey || c.prop, v); });
          seg.appendChild(b);
        }
        wrap.appendChild(seg);
      } else {
        const sel = document.createElement('select');
        for (const o of c.options) { const op = document.createElement('option'); op.value = op.textContent = o; sel.appendChild(op); }
        sel.value = vals[c.prop];
        sel.addEventListener('change', () => { vals[c.prop] = sel.value; touch(c.docKey || c.prop, sel.value); });
        wrap.appendChild(sel);
      }
      wrap.addEventListener('mouseenter', () => showDoc(c.docKey || c.prop, vals[c.prop]));
      box.appendChild(wrap);
    }
    const g = document.createElement('div');
    g.className = 'b-ctl'; g.dataset.prop = 'gap';
    g.innerHTML = `<label class="b-ctl-name">gap <b class="b-gap-val">${S.gap}px</b></label><input type="range" min="0" max="48" value="${S.gap}">`;
    g.querySelector('input').addEventListener('input', (e) => { S.gap = +e.target.value; g.querySelector('.b-gap-val').textContent = S.gap + 'px'; touch('gap', S.gap + 'px', true); });
    g.addEventListener('mouseenter', () => showDoc('gap', S.gap + 'px'));
    box.appendChild(g);

    $('.b-n').value = S.n;
    $('.b-n-val').textContent = S.n;
    const pick = $('.b-items-pick');
    pick.innerHTML = '';
    for (let i = 1; i <= S.n; i++) {
      const b = document.createElement('button');
      b.textContent = i; b.className = i === S.sel ? 'active' : '';
      b.style.setProperty('--c', COLORS[(i - 1) % COLORS.length]);
      b.addEventListener('click', () => { S.sel = i; renderControls(); });
      pick.appendChild(b);
    }
    renderItemCtl();
    renderResp();
  }

  function itemOf(i) { return (S.items[i] = S.items[i] || {}); }

  function renderItemCtl() {
    const box = $('.b-item-ctl');
    const it = itemOf(S.sel);
    box.innerHTML = '';
    const add = (label, key, html, onInput, docKey) => {
      const w = document.createElement('div');
      w.className = 'b-ctl'; w.innerHTML = `<label class="b-ctl-name">${label}</label>${html}`;
      const el = w.querySelector('input,select');
      el.addEventListener('input', () => { onInput(el.value); touch(docKey, el.value); });
      w.addEventListener('mouseenter', () => showDoc(docKey, el.value));
      box.appendChild(w);
    };
    const opts = (arr, cur) => arr.map((v) => `<option ${v === cur ? 'selected' : ''}>${v}</option>`).join('');
    if (S.mode === 'flex') {
      add(`flex-grow <b>${it.grow ?? 0}</b>`, 'grow', `<input type="range" min="0" max="5" value="${it.grow ?? 0}">`, (v) => { it.grow = +v; }, 'flex-grow');
      add('flex-basis', 'basis', `<select>${opts(['auto', '100px', '200px', '30%'], it.basis || 'auto')}</select>`, (v) => { it.basis = v; }, 'flex-basis');
      add('align-self', 'self', `<select>${opts(['auto', 'flex-start', 'center', 'flex-end', 'stretch'], it.self || 'auto')}</select>`, (v) => { it.self = v; }, 'align-self');
      add(`order <b>${it.order ?? 0}</b>`, 'order', `<input type="range" min="-3" max="5" value="${it.order ?? 0}">`, (v) => { it.order = +v; }, 'order');
    } else {
      add(`grid-column: span <b>${it.colSpan ?? 1}</b>`, 'colSpan', `<input type="range" min="1" max="4" value="${it.colSpan ?? 1}">`, (v) => { it.colSpan = +v; }, 'grid-column');
      add(`grid-row: span <b>${it.rowSpan ?? 1}</b>`, 'rowSpan', `<input type="range" min="1" max="3" value="${it.rowSpan ?? 1}">`, (v) => { it.rowSpan = +v; }, 'grid-row');
      add('align-self', 'self', `<select>${opts(['auto', 'start', 'center', 'end', 'stretch'], it.self || 'auto')}</select>`, (v) => { it.self = v; }, 'align-self');
    }
    // оновлюємо підписи повзунків без повного перемальовування
    box.querySelectorAll('input[type=range]').forEach((r) => r.addEventListener('input', () => {
      const b = r.closest('.b-ctl').querySelector('b'); if (b) b.textContent = r.value;
    }));
  }

  function renderResp() {
    const r = S.resp;
    const box = $('.b-resp');
    const opts = S.mode === 'flex'
      ? `<label class="b-row">На вузьких екранах flex-direction:
           <select class="r-dir">${['column', 'column-reverse', 'row-reverse'].map((v) => `<option ${v === r.dir ? 'selected' : ''}>${v}</option>`).join('')}</select></label>`
      : `<label class="b-row">На вузьких екранах колонок:
           <select class="r-cols">${['1fr', 'repeat(2, 1fr)'].map((v) => `<option ${v === r.cols ? 'selected' : ''}>${v}</option>`).join('')}</select></label>`;
    box.innerHTML = `
      <label class="b-row"><input type="checkbox" class="r-on" ${r.on ? 'checked' : ''}> Додати <code>@media</code> для вузьких екранів</label>
      <div class="r-more" ${r.on ? '' : 'hidden'}>
        <label class="b-row">Межа: <b class="r-bp-val">${r.bp}px</b><input type="range" class="r-bp" min="320" max="900" step="20" value="${r.bp}"></label>
        ${opts}
        <p class="b-note">Щоб побачити ефект — перемкни прев'ю на «Телефон 375».</p>
      </div>`;
    box.querySelector('.r-on').addEventListener('change', (e) => { r.on = e.target.checked; renderResp(); touch('@media', 'max-width'); showDoc('@media', ''); });
    box.querySelector('.r-bp').addEventListener('input', (e) => { r.bp = +e.target.value; box.querySelector('.r-bp-val').textContent = r.bp + 'px'; touch('@media', 'max-width'); });
    const d = box.querySelector('.r-dir'); if (d) d.addEventListener('change', () => { r.dir = d.value; touch('@media', 'max-width'); });
    const c = box.querySelector('.r-cols'); if (c) c.addEventListener('change', () => { r.cols = c.value; touch('@media', 'max-width'); });
  }

  // ——— генерація коду ———
  function containerDecls() {
    const out = [];
    const list = S.mode === 'flex' ? FLEX : GRID;
    const vals = S[S.mode];
    out.push(['display', S.mode === 'flex' ? 'flex' : 'grid']);
    for (const c of list) if (c.always || vals[c.prop] !== c.def) out.push([c.prop, vals[c.prop]]);
    if (S.gap > 0) out.push(['gap', S.gap + 'px']);
    return out;
  }
  function itemDecls(i) {
    const it = S.items[i] || {};
    const out = [];
    if (S.mode === 'flex') {
      const grow = it.grow ?? 0, basis = it.basis || 'auto';
      if (grow !== 0 || basis !== 'auto') out.push(['flex', `${grow} 1 ${basis}`]);
      if (it.self && it.self !== 'auto') out.push(['align-self', it.self]);
      if (it.order) out.push(['order', it.order]);
    } else {
      if ((it.colSpan ?? 1) > 1) out.push(['grid-column', `span ${it.colSpan}`]);
      if ((it.rowSpan ?? 1) > 1) out.push(['grid-row', `span ${it.rowSpan}`]);
      if (it.self && it.self !== 'auto') out.push(['align-self', it.self]);
    }
    return out;
  }
  function buildCSS(withMarks = false) {
    const mark = (p, v, ind = '  ') => (withMarks ? `<span class="ln" data-p="${esc(p)}">${ind}${esc(p)}: ${esc(v)};</span>\n` : `${ind}${p}: ${v};\n`);
    let css = withMarks ? '.container {\n' : '.container {\n';
    for (const [p, v] of containerDecls()) css += mark(p, v);
    css += '}\n';
    for (let i = 1; i <= S.n; i++) {
      const d = itemDecls(i);
      if (!d.length) continue;
      css += `\n.item-${i} {\n`;
      for (const [p, v] of d) css += mark(p, v);
      css += '}\n';
    }
    if (S.resp.on) {
      css += `\n@media (max-width: ${S.resp.bp}px) {\n  .container {\n`;
      const p = S.mode === 'flex' ? 'flex-direction' : 'grid-template-columns';
      const v = S.mode === 'flex' ? S.resp.dir : S.resp.cols;
      css += withMarks ? `    <span class="ln" data-p="@media">${p}: ${esc(v)};</span>\n` : `    ${p}: ${v};\n`;
      css += '  }\n}\n';
    }
    return withMarks ? css : css;
  }
  function buildHTML() {
    let h = '<div class="container">\n';
    for (let i = 1; i <= S.n; i++) h += `  <div class="item item-${i}">${i}</div>\n`;
    return h + '</div>';
  }

  function previewDoc() {
    const colors = COLORS.map((c, i) => `.item:nth-child(${COLORS.length}n+${i + 1}){background:${c}}`).join('');
    const sel = `.item-${S.sel}{outline:3px solid #111;outline-offset:2px}`;
    return `<!doctype html><html><head><meta charset="utf-8"><style>
      *{box-sizing:border-box}
      body{margin:0;padding:10px;font-family:system-ui,sans-serif}
      .container{background:#eaf5ff;border:2px dashed #7aa6d6;padding:8px;min-height:260px}
      .item{color:#fff;font-weight:800;font-size:18px;padding:16px 14px;border-radius:6px;min-width:52px;text-align:center;cursor:pointer;text-shadow:0 1px 0 rgba(0,0,0,.25)}
      ${colors}${sel}
    </style><style>${buildCSS()}</style></head><body>${buildHTML()}
</body></html>`;
  }

  // Вибір елемента по кліку обробляємо ззовні (iframe без скриптів)
  function wireFramePick() {
    try {
      const d = frame.contentDocument;
      d.addEventListener('click', (e) => {
        const t = e.target.closest('.item');
        if (t) { S.sel = +t.textContent; renderControls(); update(); }
      });
    } catch { /* ignore */ }
  }

  function update() {
    frame.onload = wireFramePick;
    frame.srcdoc = previewDoc();
    frame.style.width = S.width === 'full' ? '100%' : S.width + 'px';
    const pre = $('.b-pre');
    if (codeTab === 'css') pre.innerHTML = buildCSS(true);
    else pre.textContent = buildHTML();
    if (lastProp && codeTab === 'css') {
      const el = pre.querySelector(`.ln[data-p="${CSS.escape(lastProp)}"]`);
      if (el) { el.classList.add('flash'); }
    }
    hooks.onChange?.(S);
  }

  function touch(prop, value) {
    lastProp = prop === 'align-items-grid' ? 'align-items' : prop;
    if (prop === 'flex-grow' || prop === 'flex-basis' || prop === 'order') lastProp = null;
    showDoc(prop, value);
    update();
    hooks.onTouch?.(prop, value);
  }

  // ——— пояснення ———
  function showDoc(prop, value) {
    docProp = prop;
    const box = $('.b-doc');
    if (prop === 'display' || prop === '@media' || !DOCS[prop]) {
      box.innerHTML = prop === '@media'
        ? `<h3>@media</h3><p>Медіа-запит вмикає правила лише для певної ширини екрана. Так макет «перебудовується» для телефона.</p><p class="b-tip">Спробуй: увімкни @media, перемкни прев'ю на «Телефон 375» — і порівняй.</p>`
        : `<h3>Що це робить?</h3><p>Наведи курсор на будь-яку властивість ліворуч — тут з'явиться пояснення, а в коді внизу підсвітиться відповідний рядок.</p>
           <p><b>Flexbox</b> розкладає елементи в один ряд або стовпчик (одновимірний макет).<br><b>Grid</b> розкладає елементи по рядках і колонках одночасно (двовимірна сітка).</p>`;
      return;
    }
    const d = DOCS[prop];
    const shown = prop === 'align-items-grid' ? 'align-items' : prop;
    let h = `<h3>${shown}${value !== '' && value !== undefined ? `: <span class="b-cur">${esc(value)}</span>` : ''}</h3><p>${d.what}</p>`;
    if (prop === 'flex-direction') h += axisSvg(value);
    const entries = Object.entries(d.vals);
    if (entries.length) {
      h += '<ul class="b-vals">' + entries.map(([k, v]) => `<li class="${k === value ? 'cur' : ''}"><code>${esc(k)}</code> — ${v}</li>`).join('') + '</ul>';
    } else if (prop === 'gap') h += `<p>Зараз: <b>${esc(value)}</b>.</p>`;
    else if (value !== '') h += `<p>Зараз: <b>${esc(value)}</b>.</p>`;
    h += `<p class="b-tip">💡 ${d.tip}</p>`;
    box.innerHTML = h;
  }

  function axisSvg(dir) {
    const vertical = dir && dir.startsWith('column');
    const rev = dir && dir.endsWith('reverse');
    const main = vertical ? 'M20 15 L20 95' : 'M10 55 L150 55';
    const cross = vertical ? 'M10 55 L110 55' : 'M80 12 L80 100';
    const s = rev ? -1 : 1;
    return `<svg class="b-axis" viewBox="0 0 160 110" aria-label="Осі flexbox">
      <defs><marker id="ar" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0 0 L8 4 L0 8 z" fill="currentColor"/></marker></defs>
      <path d="${cross}" stroke="#2fa" stroke-width="2" stroke-dasharray="4 3" fill="none" marker-end="url(#ar)" style="color:#2fa"/>
      <path d="${main}" stroke="#e4572e" stroke-width="3" fill="none" marker-end="url(#ar)" style="color:#e4572e" ${rev ? 'transform="' + (vertical ? 'translate(0,110) scale(1,-1)' : 'translate(160,0) scale(-1,1)') + '"' : ''}/>
      <text x="${vertical ? 30 : 12}" y="${vertical ? 20 : 46}" fill="#e4572e" font-size="10" font-weight="700">головна вісь</text>
      <text x="${vertical ? 60 : 88}" y="${vertical ? 50 : 24}" fill="#1b9" font-size="10" font-weight="700">поперечна</text>
    </svg>`;
  }

  // ——— події ———
  $$('.b-mode button').forEach((b) => b.addEventListener('click', () => { S.mode = b.dataset.mode; lastProp = null; renderControls(); update(); showDoc('display', ''); }));
  $$('.b-width button').forEach((b) => b.addEventListener('click', () => { S.width = b.dataset.w; $$('.b-width button').forEach((x) => x.classList.toggle('active', x === b)); update(); }));
  $('.b-n').addEventListener('input', (e) => { S.n = +e.target.value; S.sel = Math.min(S.sel, S.n); renderControls(); lastProp = null; update(); });
  $$('.b-code-tabs button[data-c]').forEach((b) => b.addEventListener('click', () => { codeTab = b.dataset.c; $$('.b-code-tabs button[data-c]').forEach((x) => x.classList.toggle('active', x === b)); update(); }));
  $('.b-copy').addEventListener('click', async (e) => {
    const text = codeTab === 'css' ? buildCSS() : buildHTML();
    try { await navigator.clipboard.writeText(text); e.target.textContent = 'Скопійовано ✓'; } catch { e.target.textContent = 'Не вдалося'; }
    setTimeout(() => (e.target.textContent = 'Копіювати'), 1500);
  });
  $('.b-reset').addEventListener('click', () => { S = defaults(); lastProp = null; renderControls(); update(); showDoc('display', ''); });

  const presets = $('.b-presets');
  for (const [name, p] of Object.entries(PRESETS)) {
    const b = document.createElement('button');
    b.textContent = name;
    b.addEventListener('click', () => {
      S = defaults();
      S.mode = p.mode; S.n = p.n; S.gap = p.gap ?? 0;
      if (p.flex) Object.assign(S.flex, p.flex);
      if (p.grid) Object.assign(S.grid, p.grid);
      if (p.items) S.items = JSON.parse(JSON.stringify(p.items));
      if (p.resp) Object.assign(S.resp, p.resp);
      lastProp = null; renderControls(); update(); showDoc('display', '');
      hooks.onPreset?.(name);
    });
    presets.appendChild(b);
  }

  renderControls();
  update();
  showDoc('display', '');

  return {
    // Для помічника: оцінка поточного макета
    analyze() {
      const L = [];
      const f = S.flex, g = S.grid;
      const nm = S.mode === 'flex' ? 'Flexbox' : 'Grid';
      if (S.mode === 'flex') {
        if (f['align-content'] !== 'stretch' && f['flex-wrap'] === 'nowrap') L.push('align-content зараз нічого не робить: він діє лише коли елементи переносяться на кілька рядків (flex-wrap: wrap).');
        if (f['flex-wrap'] === 'nowrap' && S.n >= 6 && S.gap > 0) L.push('Елементів багато, а flex-wrap: nowrap — вони стискатимуться. Для галереї краще wrap.');
        if (f['justify-content'] === 'flex-start' && f['align-items'] === 'stretch') L.push('Зараз усе за замовчуванням. Спробуй justify-content: space-between — класика для навігації.');
        if (f['flex-direction'].startsWith('column') && f['justify-content'] !== 'flex-start') L.push('Ти в режимі column: тепер justify-content працює по вертикалі, а align-items — по горизонталі.');
      } else {
        if (g['grid-template-columns'].startsWith('repeat(auto-fit')) L.push('auto-fit + minmax — це вже адаптивність: колонок стільки, скільки влізе. @media тут майже не потрібен.');
        const cnt = (g['grid-template-columns'].match(/repeat\((\d+)/) || [])[1];
        if (cnt && S.n < +cnt) L.push(`Колонок ${cnt}, а елементів лише ${S.n} — частина сітки порожня.`);
      }
      if (S.gap === 0 && S.n > 1) L.push('Між елементами немає відстані. Додай gap — це чистіше, ніж margin.');
      if (!S.resp.on) L.push('Макет ще не адаптивний: увімкни @media і перевір «Телефон 375».');
      else L.push(`Адаптивність увімкнена: нижче ${S.resp.bp}px макет перебудується.`);
      return {
        title: `Макет на ${nm}: ${S.n} ${plural(S.n, 'елемент', 'елементи', 'елементів')}, gap ${S.gap}px`,
        lines: L.slice(0, 5),
        code: buildCSS() + '\n' + buildHTML(),
      };
    },
    get state() { return S; },
  };
}
