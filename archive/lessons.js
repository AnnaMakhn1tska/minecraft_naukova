// Уроки тренажера. Перевірки виконуються над справжньою сторінкою учня (в iframe),
// тож учень може написати код по-своєму — головне, щоб результат був правильним.
//
// test({ doc, win, q, qa, cs }) -> true/false
//   q(sel)/qa(sel) — пошук елементів, cs(el, prop) — обчислене значення CSS-властивості
//   at — ширина вікна перегляду (px), для адаптивних перевірок

const rgb = (r, g, b) => `rgb(${r}, ${g}, ${b})`;
const px = (v) => parseFloat(v);
const cols = (el, cs) => cs(el, 'grid-template-columns').trim().split(/\s+/).filter((t) => t && t !== 'none');

export const LESSONS = [
  {
    id: 'h1-p',
    topic: 'HTML',
    title: 'Заголовок і абзац',
    theory: `Сторінка складається з <b>тегів</b>. Більшість тегів парні: відкриваючий <code>&lt;h1&gt;</code> і закриваючий <code>&lt;/h1&gt;</code>. Текст пишемо між ними.
      <pre>&lt;h1&gt;Мій сайт&lt;/h1&gt;
&lt;p&gt;Тут короткий опис.&lt;/p&gt;</pre>`,
    task: 'Створи заголовок першого рівня <h1> з назвою свого сайту, а під ним — абзац <p> з коротким описом.',
    html: '',
    css: '',
    solution: { html: '<h1>Мій сайт</h1>\n<p>Тут я вчу верстку.</p>', css: '' },
    checks: [
      { text: 'Є заголовок <h1> із текстом', hint: 'Напиши <h1>Назва</h1>. Не забудь закрити тег: </h1>.', test: ({ q }) => !!q('h1') && q('h1').textContent.trim().length >= 2 },
      { text: 'Є абзац <p> із текстом', hint: 'Додай <p>Опис</p> — абзац створює тег p.', test: ({ q }) => !!q('p') && q('p').textContent.trim().length >= 2 },
      { text: 'Абзац іде після заголовка', hint: 'Спочатку <h1>, а нижче <p>.', test: ({ q }) => !!q('h1') && !!q('p') && !!(q('h1').compareDocumentPosition(q('p')) & 4) },
    ],
  },
  {
    id: 'list-link',
    topic: 'HTML',
    title: 'Список і посилання',
    theory: `Маркований список — <code>&lt;ul&gt;</code>, кожен пункт — <code>&lt;li&gt;</code>. Посилання — <code>&lt;a href="адреса"&gt;текст&lt;/a&gt;</code>.
      <pre>&lt;ul&gt;
  &lt;li&gt;Перший&lt;/li&gt;
  &lt;li&gt;Другий&lt;/li&gt;
&lt;/ul&gt;
&lt;a href="https://example.com"&gt;Сайт&lt;/a&gt;</pre>`,
    task: 'Зроби список <ul> щонайменше з трьох пунктів <li> і додай посилання <a> з атрибутом href та текстом.',
    html: '<h1>Мої улюблені місця</h1>\n',
    css: '',
    solution: { html: '<h1>Мої улюблені місця</h1>\n<ul>\n  <li>Київ</li>\n  <li>Львів</li>\n  <li>Одеса</li>\n</ul>\n<a href="https://example.com">Детальніше</a>', css: '' },
    checks: [
      { text: 'Є список <ul>', hint: 'Обгорни пункти тегом <ul> ... </ul>.', test: ({ q }) => !!q('ul') },
      { text: 'У списку щонайменше 3 непорожні пункти <li>', hint: 'Кожен пункт — окремий <li>Текст</li> всередині <ul>.', test: ({ qa }) => qa('ul > li').filter((l) => l.textContent.trim()).length >= 3 },
      { text: 'Є посилання <a> з href і текстом', hint: 'Приклад: <a href="https://example.com">Текст посилання</a>.', test: ({ qa }) => qa('a[href]').some((a) => a.getAttribute('href').trim() && a.textContent.trim()) },
    ],
  },
  {
    id: 'color-font',
    topic: 'CSS',
    title: 'Колір і шрифт',
    theory: `CSS складається з <b>селектора</b> і блоку з <b>властивостями</b>. Кожна властивість закінчується крапкою з комою.
      <pre>h1 {
  color: red;
}
.note {
  font-size: 18px;
}</pre>Клас у CSS позначають крапкою: <code>.note</code> стосується елемента з <code>class="note"</code>.`,
    task: 'Зроби колір заголовка h1 помаранчевим (#ff6600). Для абзацу з класом .lead задай розмір шрифту 20px і вирівнювання тексту по центру.',
    html: '<h1>Привіт, світе!</h1>\n<p class="lead">Я вчу верстку.</p>',
    css: '/* Пиши CSS тут */\n',
    solution: { html: null, css: 'h1 {\n  color: #ff6600;\n}\n.lead {\n  font-size: 20px;\n  text-align: center;\n}' },
    checks: [
      { text: 'Колір h1 — #ff6600', hint: 'h1 { color: #ff6600; }', test: ({ q, cs }) => cs(q('h1'), 'color') === rgb(255, 102, 0) },
      { text: '.lead має font-size: 20px', hint: 'Додай до .lead властивість font-size: 20px;', test: ({ q, cs }) => cs(q('.lead'), 'font-size') === '20px' },
      { text: '.lead вирівняний по центру', hint: 'Для вирівнювання тексту є властивість text-align: center;', test: ({ q, cs }) => cs(q('.lead'), 'text-align') === 'center' },
    ],
  },
  {
    id: 'box-model',
    topic: 'CSS',
    title: 'Блочна модель',
    theory: `Кожен елемент — це прямокутник: вміст → <b>padding</b> (внутрішній відступ) → <b>border</b> (рамка) → <b>margin</b> (зовнішній відступ).
      <pre>.card {
  padding: 20px;
  border: 3px solid black;
  border-radius: 12px;
}</pre><code>border-radius</code> заокруглює кути.`,
    task: 'Для .card задай внутрішній відступ 20px, суцільну рамку завтовшки 3px і заокруглення кутів не менше 10px.',
    html: '<div class="card">\n  <h2>Картка</h2>\n  <p>Це блок із відступами та рамкою.</p>\n</div>',
    css: '.card {\n  background: #fff8dc;\n}\n',
    solution: { html: null, css: '.card {\n  background: #fff8dc;\n  padding: 20px;\n  border: 3px solid #5b3b1a;\n  border-radius: 12px;\n}' },
    checks: [
      { text: 'padding: 20px', hint: 'padding — відступ між вмістом і рамкою: padding: 20px;', test: ({ q, cs }) => cs(q('.card'), 'padding-top') === '20px' && cs(q('.card'), 'padding-left') === '20px' },
      { text: 'Суцільна рамка 3px', hint: 'Рамку задають так: border: 3px solid чорний;', test: ({ q, cs }) => cs(q('.card'), 'border-top-width') === '3px' && cs(q('.card'), 'border-top-style') === 'solid' },
      { text: 'Заокруглені кути (від 10px)', hint: 'border-radius: 12px;', test: ({ q, cs }) => px(cs(q('.card'), 'border-top-left-radius')) >= 10 },
    ],
  },
  {
    id: 'flex-row',
    topic: 'Flexbox',
    title: 'Flexbox: блоки в рядок',
    theory: `За замовчуванням блоки йдуть один під одним. Щоб розташувати їх у рядок, батьківському елементу (контейнеру) вмикають flexbox:
      <pre>.row {
  display: flex;
}</pre>Усі прямі діти контейнера стають <b>flex-елементами</b> і вишиковуються вздовж головної осі.`,
    task: 'Розташуй три блоки .box в один рядок. Для цього зроби контейнер .row flex-контейнером.',
    html: '<div class="row">\n  <div class="box">1</div>\n  <div class="box">2</div>\n  <div class="box">3</div>\n</div>',
    css: '.row {\n  \n}\n.box {\n  background: gold;\n  padding: 20px;\n}\n',
    solution: { html: null, css: '.row {\n  display: flex;\n}\n.box {\n  background: gold;\n  padding: 20px;\n}' },
    checks: [
      { text: '.row має display: flex', hint: 'У правилі .row напиши display: flex;', test: ({ q, cs }) => cs(q('.row'), 'display') === 'flex' },
      { text: 'Блоки стоять в один рядок', hint: 'Якщо блоки досі стовпчиком — перевір, що display: flex задано саме для .row (батька), а не для .box.', test: ({ qa }) => { const r = qa('.box').map((b) => b.getBoundingClientRect()); return r.length === 3 && r.every((x) => Math.abs(x.top - r[0].top) < 1) && r[1].left > r[0].left; } },
    ],
  },
  {
    id: 'flex-justify',
    topic: 'Flexbox',
    title: 'Розподіл і вирівнювання',
    theory: `<code>justify-content</code> розподіляє елементи вздовж <b>головної</b> осі, <code>align-items</code> — вздовж <b>поперечної</b>.
      <pre>.row {
  display: flex;
  justify-content: space-between;
  align-items: center;
}</pre>Значення: <code>flex-start</code>, <code>center</code>, <code>flex-end</code>, <code>space-between</code>, <code>space-around</code>.`,
    task: 'Розсунь блоки до країв контейнера (justify-content: space-between) і вирівняй їх по центру по висоті (align-items: center).',
    html: '<div class="row">\n  <div class="box">1</div>\n  <div class="box">2</div>\n  <div class="box">3</div>\n</div>',
    css: '.row {\n  display: flex;\n  height: 200px;\n  background: #e8f4ff;\n}\n.box {\n  background: gold;\n  padding: 20px;\n}\n',
    solution: { html: null, css: '.row {\n  display: flex;\n  justify-content: space-between;\n  align-items: center;\n  height: 200px;\n  background: #e8f4ff;\n}\n.box {\n  background: gold;\n  padding: 20px;\n}' },
    checks: [
      { text: 'justify-content: space-between', hint: 'space-between ставить перший і останній елемент по краях, решту рівномірно між ними.', test: ({ q, cs }) => cs(q('.row'), 'justify-content') === 'space-between' },
      { text: 'align-items: center', hint: 'align-items: center; — вирівнювання по центру поперечної осі.', test: ({ q, cs }) => cs(q('.row'), 'align-items') === 'center' },
    ],
  },
  {
    id: 'flex-column',
    topic: 'Flexbox',
    title: 'Напрям і відстань між елементами',
    theory: `<code>flex-direction</code> змінює головну вісь: <code>row</code> (рядок) або <code>column</code> (стовпчик). Відстань між елементами задає <code>gap</code> — без жодних margin.
      <pre>.menu {
  display: flex;
  flex-direction: column;
  gap: 16px;
}</pre>`,
    task: 'Розташуй пункти меню стовпчиком (flex-direction: column) із відстанню 16px між ними (gap).',
    html: '<div class="menu">\n  <a>Головна</a>\n  <a>Про нас</a>\n  <a>Контакти</a>\n</div>',
    css: '.menu {\n  display: flex;\n}\n.menu a {\n  background: #ffe08a;\n  padding: 10px;\n}\n',
    solution: { html: null, css: '.menu {\n  display: flex;\n  flex-direction: column;\n  gap: 16px;\n}\n.menu a {\n  background: #ffe08a;\n  padding: 10px;\n}' },
    checks: [
      { text: 'flex-direction: column', hint: 'Додай до .menu: flex-direction: column;', test: ({ q, cs }) => cs(q('.menu'), 'flex-direction') === 'column' },
      { text: 'gap: 16px', hint: 'Додай gap: 16px; — це відстань між елементами.', test: ({ q, cs }) => cs(q('.menu'), 'row-gap') === '16px' },
    ],
  },
  {
    id: 'grid-basic',
    topic: 'Grid',
    title: 'Grid: сітка з колонок',
    theory: `Grid — двовимірна сітка (рядки й колонки). Колонки задає <code>grid-template-columns</code>. Одиниця <code>fr</code> — частка вільного місця.
      <pre>.grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
}</pre><code>repeat(3, 1fr)</code> — це три рівні колонки.`,
    task: 'Зроби з .grid сітку з трьох рівних колонок (repeat(3, 1fr)) із проміжком 10px.',
    html: '<div class="grid">\n  <div class="cell">1</div>\n  <div class="cell">2</div>\n  <div class="cell">3</div>\n  <div class="cell">4</div>\n  <div class="cell">5</div>\n  <div class="cell">6</div>\n</div>',
    css: '.grid {\n  \n}\n.cell {\n  background: #9be58a;\n  padding: 20px;\n  text-align: center;\n}\n',
    solution: { html: null, css: '.grid {\n  display: grid;\n  grid-template-columns: repeat(3, 1fr);\n  gap: 10px;\n}\n.cell {\n  background: #9be58a;\n  padding: 20px;\n  text-align: center;\n}' },
    checks: [
      { text: '.grid має display: grid', hint: 'Спочатку увімкни сітку: display: grid;', test: ({ q, cs }) => cs(q('.grid'), 'display') === 'grid' },
      { text: 'Три колонки однакової ширини', hint: 'grid-template-columns: repeat(3, 1fr);', test: ({ q, cs }) => { const c = cols(q('.grid'), cs); if (c.length !== 3) return false; const w = c.map(px); return Math.abs(w[0] - w[2]) < 1; } },
      { text: 'Проміжок gap: 10px', hint: 'gap: 10px; задає відстань і між рядками, і між колонками.', test: ({ q, cs }) => cs(q('.grid'), 'column-gap') === '10px' && cs(q('.grid'), 'row-gap') === '10px' },
    ],
  },
  {
    id: 'grid-span',
    topic: 'Grid',
    title: 'Grid: елемент на кілька колонок',
    theory: `Елемент може займати кілька колонок: <code>grid-column: span 2;</code> — «зайняти 2 колонки».
      <pre>.wide {
  grid-column: span 2;
}</pre>Так роблять великі картки в галереях.`,
    task: 'Зроби так, щоб елемент .wide займав дві колонки сітки.',
    html: '<div class="grid">\n  <div class="cell wide">1</div>\n  <div class="cell">2</div>\n  <div class="cell">3</div>\n  <div class="cell">4</div>\n  <div class="cell">5</div>\n</div>',
    css: '.grid {\n  display: grid;\n  grid-template-columns: repeat(3, 1fr);\n  gap: 10px;\n}\n.cell {\n  background: #9be58a;\n  padding: 20px;\n  text-align: center;\n}\n',
    solution: { html: null, css: '.grid {\n  display: grid;\n  grid-template-columns: repeat(3, 1fr);\n  gap: 10px;\n}\n.cell {\n  background: #9be58a;\n  padding: 20px;\n  text-align: center;\n}\n.wide {\n  grid-column: span 2;\n}' },
    checks: [
      { text: '.wide ширший за звичайну клітинку', hint: 'Додай правило .wide { grid-column: span 2; }', test: ({ q, qa }) => { const w = q('.wide'); const o = qa('.cell:not(.wide)')[0]; return !!w && !!o && w.getBoundingClientRect().width > o.getBoundingClientRect().width * 1.8; } },
      { text: 'Сітка залишилась із трьох колонок', hint: 'Не змінюй grid-template-columns: у сітки лишаються 3 колонки.', test: ({ q, cs }) => cols(q('.grid'), cs).length === 3 },
    ],
  },
  {
    id: 'responsive',
    topic: 'Адаптивність',
    title: 'Адаптивний макет (@media)',
    theory: `Щоб сторінка виглядала добре і на ПК, і на телефоні, використовують <b>медіа-запити</b>: правила, що вмикаються лише за певної ширини екрана.
      <pre>@media (max-width: 600px) {
  .grid {
    grid-template-columns: 1fr;
  }
}</pre>Тут на екранах вужчих за 600px сітка стане однією колонкою.`,
    task: 'На екранах вужчих за 600px сітка має перебудовуватися в одну колонку, а на широких лишатися з трьох. Скористайся @media (max-width: 600px).',
    html: '<div class="grid">\n  <div class="cell">1</div>\n  <div class="cell">2</div>\n  <div class="cell">3</div>\n  <div class="cell">4</div>\n  <div class="cell">5</div>\n  <div class="cell">6</div>\n</div>',
    css: '.grid {\n  display: grid;\n  grid-template-columns: repeat(3, 1fr);\n  gap: 10px;\n}\n.cell {\n  background: #9be58a;\n  padding: 20px;\n  text-align: center;\n}\n\n/* Додай медіа-запит нижче */\n',
    solution: { html: null, css: '.grid {\n  display: grid;\n  grid-template-columns: repeat(3, 1fr);\n  gap: 10px;\n}\n.cell {\n  background: #9be58a;\n  padding: 20px;\n  text-align: center;\n}\n\n@media (max-width: 600px) {\n  .grid {\n    grid-template-columns: 1fr;\n  }\n}' },
    checks: [
      { text: 'На широкому екрані (900px) — 3 колонки', at: 900, hint: 'Не ламай десктопну версію: поза @media сітка лишається з трьох колонок.', test: ({ q, cs }) => cols(q('.grid'), cs).length === 3 },
      { text: 'На вузькому екрані (400px) — 1 колонка', at: 400, hint: 'Напиши @media (max-width: 600px) { .grid { grid-template-columns: 1fr; } }', test: ({ q, cs }) => cols(q('.grid'), cs).length === 1 },
    ],
  },
];
