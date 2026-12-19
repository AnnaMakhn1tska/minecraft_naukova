// Дані експерименту: тест знань (однаковий до і після), самооцінка й кроки гри «Змійка».
export const TOPICS = { vars: 'Змінні й типи', cond: 'Умови', funcs: 'Функції й події', errs: 'Пошук помилок', syntax: 'Дужки й лапки' };

export const QUESTIONS = [
  { id: 'q1', topic: 'vars', q: 'Що виведе цей код?', code: 'let a = 5;\nlet b = "5";\nconsole.log(a + b);',
    options: ['10', '"55" (текст 55)', 'Помилку', '5'], correct: 1 },
  { id: 'q2', topic: 'vars', q: 'Що станеться, коли запустити цей код?', code: 'const x = 1;\nx = 2;',
    options: ['x стане 2', 'Помилка: const змінювати не можна', 'x стане 3', 'Нічого, код пропустить другий рядок'], correct: 1 },
  { id: 'q3', topic: 'cond', q: 'Що не так в умові?', code: 'let n = 3;\nif (n = 5) {\n  console.log("п\'ять");\n}',
    options: ['Нічого, усе правильно', 'Одне «=» — це присвоєння, для порівняння треба «===»', 'Не вистачає «else»', 'Число не можна ставити в умову'], correct: 1 },
  { id: 'q4', topic: 'syntax', q: 'Яка помилка в цьому рядку?', code: 'console.log("Привіт"',
    options: ['Не закрито дужку «)»', 'Слово console пишеться з великої літери', 'Не вистачає «;» посередині', 'Лапки треба замінити на апострофи'], correct: 0 },
  { id: 'q5', topic: 'funcs', q: 'Який рядок ВИКЛИКАЄ функцію (а не лише оголошує її)?', code: 'function hi() {\n  return "привіт";\n}\nhi;\nhi();\nhi(',
    options: ['function hi() {', 'hi;', 'hi();', 'return "привіт";'], correct: 2 },
  { id: 'q6', topic: 'errs', q: 'У консолі написано: «ReferenceError: score is not defined». Що це означає?', code: '',
    options: ['Змінну score не оголошено (або написано з помилкою)', 'У змінній score лежить текст', 'Функція score повернула число', 'Браузер не підтримує слово score'], correct: 0 },
  { id: 'q7', topic: 'funcs', q: 'Що робить цей код?', code: 'setInterval(tick, 1000);',
    options: ['Викликає tick один раз через 1000 секунд', 'Викликає tick кожну секунду', 'Викликає tick 1000 разів поспіль', 'Оголошує функцію tick'], correct: 1 },
  { id: 'q8', topic: 'funcs', q: 'Який код реагує на натискання клавіші?', code: '',
    options: ['document.addEventListener("keydown", f);', 'document.getElementById("keydown");', 'console.log(keydown);', 'let keydown = f();'], correct: 0 },
  { id: 'q9', topic: 'syntax', q: 'Чому цей рядок ламає код?', code: "let s = 'it's';",
    options: ['Апостроф усередині тексту закриває рядок раніше часу', 'let не можна писати з маленької літери', 'Не можна використовувати літеру s', 'Після = має стояти число'], correct: 0 },
  { id: 'q10', topic: 'errs', q: 'У коді є друкарська помилка. Яка?', code: 'const c = docment.getElementById("game");',
    options: ['docment замість document', 'const замість let', 'Лапки навколо game', 'Крапка після getElementById'], correct: 0 },
];

export const LIKERT = [
  { id: 'comfort', text: 'Мені комфортно писати код на JavaScript.' },
  { id: 'find', text: 'Я вмію знаходити помилки у власному коді.' },
  { id: 'read', text: 'Я розумію повідомлення про помилки.' },
];

export const FEEDBACK_LIKERT = [
  { id: 'helped', text: 'Бджілка допомагала мені знаходити й розуміти помилки.' },
  { id: 'clear', text: 'Пояснення помилок були зрозумілі.' },
  { id: 'fun', text: 'Мені було цікаво проходити навчання в такому форматі.' },
  { id: 'again', text: 'Я б скористалась(-вся) такою програмою ще раз.' },
];

export const STARTER = `// 🐝 Змійка. Пиши код крок за кроком — бджілка перевірятиме.
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const cell = 20; // розмір однієї клітинки

// КРОК 1: змінні гри — пиши під цим рядком


// КРОК 2: функція draw() малює змійку


// КРОК 3: функція tick() рухає змійку


// КРОК 4: керування стрілками


// КРОК 5: яблуко й рахунок


// КРОК 6: кінець гри біля краю поля

`;

const strip = (c) => c.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
const need = (code, list) => list.filter(([re]) => !re.test(code)).map(([, msg]) => msg);

export const STEPS = [
  { title: 'Змінні гри', goal: 'Створи чотири змінні: позицію змійки (x, y) і напрям руху (dx, dy).',
    task: 'Змійка стоїть у клітинці з координатами x і y. Напрям руху задають dx (вправо/вліво) та dy (вниз/вгору). Спочатку вона стоїть посередині поля й рухається вправо.',
    example: 'let x = 10;\nlet y = 10;\nlet dx = 1;\nlet dy = 0;',
    hint1: 'Змінна оголошується словом let: let назва = значення; Не забудь «;» у кінці.',
    hint2: 'Тобі треба чотири рядки: x = 10, y = 10, dx = 1, dy = 0.',
    check: (raw) => { const c = strip(raw); return need(c, ['x', 'y', 'dx', 'dy'].map((v) => [new RegExp(`\\b(let|var)\\s+${v}\\s*=\\s*-?\\d+`), `Не бачу змінної «${v}» — напиши let ${v} = число;`])); } },
  { title: 'Малюємо змійку', goal: 'Напиши функцію draw(), яка малює зелений квадрат у клітинці (x, y), і виклич її.',
    task: 'Полотно має метод fillRect(зліва, зверху, ширина, висота). Щоб потрапити в клітинку, множимо x та y на розмір клітинки cell. Колір задає ctx.fillStyle.',
    example: 'function draw() {\n  ctx.fillStyle = "lime";\n  ctx.fillRect(x * cell, y * cell, cell, cell);\n}\ndraw();',
    hint1: 'Функція оголошується так: function draw() { … }. Усередині — два рядки: колір і квадрат.',
    hint2: 'ctx.fillStyle = "lime"; а потім ctx.fillRect(x * cell, y * cell, cell, cell); Після функції напиши draw(); — це виклик.',
    check: (raw) => { const c = strip(raw); return need(c, [
      [/function\s+draw\s*\(\s*\)/, 'Не бачу функції draw — напиши function draw() { … }'],
      [/fillRect\s*\(/, 'У draw() не бачу малювання квадрата: ctx.fillRect(…)'],
      [/fillRect\s*\([^)]*\bx\b[^)]*\by\b/, 'Квадрат має малюватись у позиції змійки — використай x та y у fillRect']]).concat(/(^|[;}\n])\s*draw\s*\(\s*\)/.test(c.replace(/function\s+draw\s*\(\s*\)/, '')) ? [] : ['Функцію треба ще й викликати: напиши draw(); після неї (без слова function)']); } },
  { title: 'Рух', goal: 'Напиши функцію tick(), яка щоразу зсуває змійку, стирає екран і малює її заново. Запусти її таймером.',
    task: 'Кожен «тік» змінюємо x на dx і y на dy, стираємо старий малюнок методом clearRect і викликаємо draw(). Таймер setInterval(tick, 150) викликає tick кожні 150 мілісекунд.',
    example: 'function tick() {\n  x += dx;\n  y += dy;\n  ctx.clearRect(0, 0, canvas.width, canvas.height);\n  draw();\n}\nsetInterval(tick, 150);',
    hint1: 'x += dx означає «додай dx до x». Те саме для y та dy.',
    hint2: 'Рядки в tick: x += dx; y += dy; ctx.clearRect(0, 0, canvas.width, canvas.height); draw(); — а після функції: setInterval(tick, 150);',
    check: (raw) => need(strip(raw), [
      [/function\s+tick\s*\(\s*\)/, 'Не бачу функції tick — напиши function tick() { … }'],
      [/\bx\s*(\+=\s*dx|=\s*x\s*\+\s*dx)/, 'У tick() змійка має рухатись по x: x += dx;'],
      [/\by\s*(\+=\s*dy|=\s*y\s*\+\s*dy)/, 'У tick() змійка має рухатись по y: y += dy;'],
      [/clearRect\s*\(/, 'Перед малюванням треба стерти старий кадр: ctx.clearRect(0, 0, canvas.width, canvas.height);'],
      [/setInterval\s*\(\s*tick\s*,\s*\d+/, 'Запусти таймер: setInterval(tick, 150); — без дужок після tick']]) },
  { title: 'Керування', goal: 'Зроби так, щоб змійка повертала за стрілками клавіатури.',
    task: 'Подія "keydown" спрацьовує на кожне натискання клавіші. У функцію-обробник приходить e, а e.key каже, яка саме клавіша: "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight". Нагору: dx = 0, dy = -1.',
    example: 'document.addEventListener("keydown", function (e) {\n  if (e.key === "ArrowUp")    { dx = 0;  dy = -1; }\n  if (e.key === "ArrowDown")  { dx = 0;  dy = 1; }\n  if (e.key === "ArrowLeft")  { dx = -1; dy = 0; }\n  if (e.key === "ArrowRight") { dx = 1;  dy = 0; }\n});',
    hint1: 'document.addEventListener("keydown", function (e) { … }); — усередині чотири умови if, по одній на кожну стрілку.',
    hint2: 'Для порівняння використовуй «===», а не «=». Вгору: dx = 0; dy = -1; Вліво: dx = -1; dy = 0.',
    check: (raw) => need(strip(raw), [
      [/addEventListener\s*\(\s*["']keydown["']/, 'Не бачу слухача клавіатури: document.addEventListener("keydown", function (e) { … });'],
      [/ArrowUp/, 'Немає реакції на "ArrowUp" (стрілка вгору)'], [/ArrowDown/, 'Немає реакції на "ArrowDown" (стрілка вниз)'],
      [/ArrowLeft/, 'Немає реакції на "ArrowLeft" (стрілка вліво)'], [/ArrowRight/, 'Немає реакції на "ArrowRight" (стрілка вправо)'],
      [/\bdy\s*=\s*-1/, 'Для руху вгору потрібно dy = -1'], [/\bdx\s*=\s*-1/, 'Для руху вліво потрібно dx = -1']]) },
  { title: 'Яблуко й рахунок', goal: 'Додай яблуко та рахунок: коли змійка потрапляє на яблуко, рахунок росте, а яблуко з’являється деінде.',
    task: 'Яблуко теж має координати: foodX і foodY. Малюємо його червоним у draw(). У tick() перевіряємо: якщо x та y збіглися з foodX і foodY — збільшуємо score і ставимо яблуко у випадкове місце: Math.floor(Math.random() * 20) дає ціле число від 0 до 19.',
    example: 'let foodX = 5;\nlet foodY = 5;\nlet score = 0;\n\n// у draw():\nctx.fillStyle = "red";\nctx.fillRect(foodX * cell, foodY * cell, cell, cell);\n\n// у tick():\nif (x === foodX && y === foodY) {\n  score++;\n  foodX = Math.floor(Math.random() * 20);\n  foodY = Math.floor(Math.random() * 20);\n}',
    hint1: 'Додай три змінні (foodX, foodY, score) нагору, малювання яблука — у draw(), а перевірку if — у tick().',
    hint2: 'Умова «і»: x === foodX && y === foodY. Збільшити на 1: score++;',
    check: (raw) => need(strip(raw), [
      [/\b(let|var)\s+foodX\s*=/, 'Не бачу змінної foodX — let foodX = 5;'], [/\b(let|var)\s+foodY\s*=/, 'Не бачу змінної foodY — let foodY = 5;'],
      [/\b(let|var)\s+score\s*=\s*0/, 'Не бачу рахунку — let score = 0;'],
      [/fillRect\s*\([^)]*foodX/, 'Яблуко не намальоване — у draw() додай ctx.fillRect(foodX * cell, foodY * cell, cell, cell);'],
      [/\bx\s*===?\s*foodX/, 'У tick() перевір, чи змійка на яблуці: if (x === foodX && y === foodY) { … }'],
      [/score\s*(\+\+|\+=\s*1|=\s*score\s*\+\s*1)/, 'Коли яблуко з’їдено, збільш рахунок: score++;'],
      [/Math\.random\s*\(/, 'Нове яблуко має з’являтись випадково: Math.floor(Math.random() * 20)']]) },
  { title: 'Кінець гри', goal: 'Якщо змійка вилетіла за поле (менше 0 або 20 і більше) — покажи рахунок і почни спочатку.',
    task: 'Поле має 20×20 клітинок, тож координати від 0 до 19. Перевіряємо чотири межі через «або» (||). Повідомлення показує alert, а потім повертаємо x, y і score до початкових значень.',
    example: 'if (x < 0 || x >= 20 || y < 0 || y >= 20) {\n  alert("Гра закінчена! Рахунок: " + score);\n  x = 10;\n  y = 10;\n  score = 0;\n}',
    hint1: 'Умова з «або»: x < 0 || x >= 20 || y < 0 || y >= 20. Розташуй її в tick().',
    hint2: 'Усередині if: alert("Гра закінчена! Рахунок: " + score); а далі x = 10; y = 10; score = 0;',
    check: (raw) => need(strip(raw), [
      [/\bx\s*<\s*0/, 'Не перевіряється ліва межа: x < 0'], [/\by\s*<\s*0/, 'Не перевіряється верхня межа: y < 0'],
      [/\bx\s*>=?\s*\d+/, 'Не перевіряється права межа: x >= 20'], [/\by\s*>=?\s*\d+/, 'Не перевіряється нижня межа: y >= 20'],
      [/alert\s*\(/, 'Покажи повідомлення: alert("Гра закінчена! Рахунок: " + score);'],
      [/\bscore\s*=\s*0\s*;?[\s\S]*$/m, 'Після кінця гри обнули рахунок: score = 0;']]) },
];

export const FULL_SOLUTION = `const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const cell = 20;

let x = 10;
let y = 10;
let dx = 1;
let dy = 0;
let foodX = 5;
let foodY = 5;
let score = 0;

function draw() {
  ctx.fillStyle = "red";
  ctx.fillRect(foodX * cell, foodY * cell, cell, cell);
  ctx.fillStyle = "lime";
  ctx.fillRect(x * cell, y * cell, cell, cell);
}

function tick() {
  x += dx;
  y += dy;
  if (x === foodX && y === foodY) {
    score++;
    foodX = Math.floor(Math.random() * 20);
    foodY = Math.floor(Math.random() * 20);
  }
  if (x < 0 || x >= 20 || y < 0 || y >= 20) {
    alert("Гра закінчена! Рахунок: " + score);
    x = 10;
    y = 10;
    score = 0;
  }
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  draw();
}

document.addEventListener("keydown", function (e) {
  if (e.key === "ArrowUp") { dx = 0; dy = -1; }
  if (e.key === "ArrowDown") { dx = 0; dy = 1; }
  if (e.key === "ArrowLeft") { dx = -1; dy = 0; }
  if (e.key === "ArrowRight") { dx = 1; dy = 0; }
});

setInterval(tick, 150);
`;
