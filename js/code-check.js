// Перевірка коду: Python, JavaScript, HTML, CSS. Працює без інтернету й без ШІ.
// Повертає список {line, msg}: у якому рядку помилка, яка саме і на що змінити.
import * as acorn from '../vendor/acorn/acorn.mjs';
import { lintHTML, lintCSS, levenshtein, TAGS } from './analyzer.js';

// ——— допоміжне ———
function osa(a, b) {      // відстань між словами; обмін двох сусідніх літер = 1 помилка
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    const c = a[i - 1] === b[j - 1] ? 0 : 1;
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
const isUp = (c) => c !== c.toLowerCase();
function suggest(word, list) {
  if (word.length < 3) return null;
  const w = word.toLowerCase();
  let best = null, d = 99;
  for (const x of list) {
    if (Math.abs(x.length - word.length) > 2) continue;
    const k = osa(w, x.toLowerCase());
    if (k > 0 && isUp(word[0]) !== isUp(x[0])) continue;     // «CSS» і «iss» — різні речі
    if (k < d) { d = k; best = x; }
  }
  return d <= (word.length <= 6 ? 1 : 2) ? best : null;
}
// Набір випадкових літер на кшталт «whjekjbvnfgkuw4evg» чи «bgtfhgfhgg»
const vowelRatio = (w) => { const l = w.replace(/[^a-z]/gi, ''); return l ? (l.match(/[aeiouy]/gi) || []).length / l.length : 1; };
const isGibberish = (w) => w.length >= 6 && (
  w.length >= 10 && !/[A-Z_]/.test(w) && vowelRatio(w) < 0.34 ||
  /[bcdfghjklmnpqrstvwxz]{5,}/i.test(w) ||
  /[a-z]\d+[a-z]/i.test(w) && !/[aeiou]/i.test(w.replace(/\d/g, '')) ||
  w.length >= 10 && /[a-z][A-Z]{3,}[a-z\d]/.test(w) ||                 // fdgqtfwFUIOBDR3weq…
  w.length >= 10 && /[a-z]/.test(w) && /[A-Z]/.test(w) && /\d/.test(w) && vowelRatio(w) < 0.4 && !/[_]/.test(w) && !/^[a-z]+([A-Z][a-z]+)+$/.test(w)
);
const JS_STARTERS = new Set('const let var function return if else for while do class import export new throw typeof delete async await yield break continue switch case default try catch finally void in of extends static get set'.split(' '));
const PY_STARTERS = new Set('def class import from return raise del global nonlocal assert pass async await yield lambda not is in and or if for while with else elif try except finally match case print break continue'.split(' '));
// Рядок із кількох простих слів поспіль без жодного знака («hi amigo ...»): у коді такого не буває
function proseIssue(rawLine, line, lang, skip) {
  if (skip) return null;
  const t = rawLine.replace(/\/\/.*$|#.*$/, '').trim();
  if (!t) return null;
  const ascii = /^([A-Za-z_]\w*)(\s+[A-Za-z_]\w*)+\s*;?$/.exec(t);
  // звичайний текст: лише літери (будь-якої мови), дефіси, пробіли, кома/крапка/!/? — і хоч одна не-латинська літера, або ланцюжок через дефіс
  const text = /^[\p{L}\p{N}_\-\s,.!?…]+$/u.test(t) && (/[^\u0000-\u007f]/.test(t) && (t.match(/\p{L}/gu) || []).length >= 6 && !/^[\p{Lu}\s]+$/u.test(t) && (/\p{L}{4,}/u.test(t) || /\p{L}+(-\p{L}+){2,}/u.test(t)) || /^[A-Za-z]+(-[A-Za-z]+){2,}[.!?]*$/.test(t));
  if (!ascii && !text) return null;
  const first = t.split(/[\s-]/)[0];
  if ((lang === 'js' ? JS_STARTERS : PY_STARTERS).has(first)) return null;
  const words = t.replace(/;$/, '').split(/[\s-]+/);
  const junk = words.filter(isGibberish);
  const t1 = t.replace(/\s+/g, ' ');
  const shown = t1.length > 40 ? t1.slice(0, 40) + '…' : t1;
  const where = lang === 'js' ? 'JavaScript' : 'Python';
  const kind = ascii ? 'слова через пробіл' : 'звичайний текст';
  return {
    line, prose: true,
    msg: `Цей рядок не схожий на код: «${shown}». ${where} не знає такої команди${junk.length ? `, а «${junk[0]}» — це набір випадкових літер` : ''}. Видали рядок або зроби його коментарем`,
    detail: `Що тут не так. ${where} читає код рядок за рядком і чекає або команду (${lang === 'js' ? 'const, let, function, console.log(...)' : 'print(...), def, if, for'}), або дію зі змінною (x = 5). Рядок «${shown}» — це ${kind}: ${where} не розуміє, що з ним робити.${junk.length ? ` Слово «${junk[0]}» взагалі не схоже на справжню назву — схоже, що це випадково набрані літери.` : ''}\n\nЧому це ламає код. ${lang === 'js' ? 'Це синтаксична помилка або ReferenceError. Браузер зупиняється на ній і НЕ запускає наступні рядки файлу.' : 'Це SyntaxError: invalid syntax. Python не запустить програму взагалі, доки цей рядок на місці.'}\n\nЩо змінити. 1) Якщо рядок випадковий — просто видали його. 2) Якщо це нотатка для себе — зроби коментарем: ${lang === 'js' ? '// ' : '# '}${shown}. 3) Якщо хотіла вивести текст на екран — візьми його в лапки: ${lang === 'js' ? `console.log("${shown}")` : `print("${shown}")`}.`,
  };
}
// чи рядок усередині багаторядкового тексту (шаблонний `...` у JS, """...""" у Python)
function multilineFlags(lines, lang) {
  const out = []; let inside = false;
  for (const l of lines) {
    out.push(inside);
    const n = lang === 'js' ? (l.match(/(?<!\\)`/g) || []).length : (l.match(/"""|\'\'\'/g) || []).length;
    if (n % 2) inside = !inside;
  }
  return out;
}
const lineOf = (text, pos) => text.slice(0, pos).split('\n').length;
const blank = (s) => s.replace(/[^\n]/g, ' ');

// ——————————————————— Python ———————————————————
const PY_KW = 'False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case self cls'.split(' ');
const PY_BUILTINS = ('abs all any ascii bin bool bytearray bytes callable chr classmethod compile complex delattr dict dir divmod enumerate eval exec filter float format frozenset getattr globals hasattr hash help hex id input int isinstance issubclass iter len list locals map max memoryview min next object oct open ord pow print property range repr reversed round set setattr slice sorted staticmethod str sum super tuple type vars zip ' +
  'Exception BaseException ValueError TypeError KeyError IndexError ZeroDivisionError NameError AttributeError RuntimeError StopIteration OSError FileNotFoundError ImportError KeyboardInterrupt NotImplementedError ArithmeticError AssertionError __name__ __file__ __doc__').split(' ');
const PY_METHODS = ('append extend insert remove pop clear index count sort reverse copy join split rsplit strip lstrip rstrip replace format lower upper title capitalize startswith endswith find rfind isdigit isalpha isalnum isspace islower isupper zfill center ljust rjust encode decode splitlines keys values items get update setdefault popitem add discard union intersection difference issubset read readline readlines write writelines close seek tell flush').split(' ');
const PY_ALIAS = {
  prompt: 'У Python немає «prompt». Щоб спитати користувача, пиши input("текст"); щоб вивести на екран — print(...)',
  echo: 'У Python для виводу є print(...)', println: 'У Python для виводу є print(...)', cout: 'У Python для виводу є print(...)',
  puts: 'У Python для виводу є print(...)', alert: 'У Python немає alert. Для виводу використовуй print(...)', writeln: 'У Python для виводу є print(...)',
  null: 'У Python замість null пишуть None', nil: 'У Python замість nil пишуть None', length: 'Довжину в Python дає len(x), наприклад len(список)',
  readline: 'Щоб прочитати рядок від користувача, пиши input()', scanf: 'Для введення в Python є input()', cin: 'Для введення в Python є input()',
  integer: 'У Python ціле число перетворює int(...)', string: 'У Python текст перетворює str(...)', double: 'У Python дробове число перетворює float(...)',
};

function maskPython(lines) {
  const out = [], issues = [];
  let tri = null;
  lines.forEach((raw, i) => {
    let s = '', k = 0, q = null, qStart = -1;
    while (k < raw.length) {
      const c = raw[k];
      if (tri) { if (raw.startsWith(tri, k)) { s += '   '; k += 3; tri = null; } else { s += ' '; k++; } continue; }
      if (q) {
        if (c === '\\') { s += '  '; k += 2; continue; }
        if (c === q) { q = null; s += '"'; k++; continue; }
        s += ' '; k++; continue;
      }
      if (c === '#') break;
      if (c === '"' || c === "'") {
        if (raw.startsWith(c.repeat(3), k)) { tri = c.repeat(3); s += '   '; k += 3; continue; }
        q = c; qStart = k; s += '"'; k++; continue;
      }
      s += c; k++;
    }
    if (q) issues.push({ line: i + 1, msg: `Не закрито лапки (${q}) — додай такі самі лапки в кінці тексту`, detail: `Що тут не так. У цьому рядку є відкриваюча лапка ${q}, але закриваючої немає. Python читає все після лапки як текст, доки не зустріне таку саму лапку, тому «з'їдає» решту рядка (а іноді й наступні).\n\nЧому це ламає код. Програма зупиниться з помилкою SyntaxError: unterminated string literal і не запуститься.\n\nЩо змінити. Додай ${q} у кінці тексту, наприклад: print(${q}привіт${q}). Лапки завжди йдуть парою.` });
    out.push(s);
  });
  return { out, issues };
}

const colonAtDepth0 = (t) => { let d = 0; for (const c of t) { if ('([{'.includes(c)) d++; else if (')]}'.includes(c)) d--; else if (c === ':' && d === 0) return true; } return false; };
const hasAssignAtDepth0 = (t) => {
  const s = t.replace(/==|!=|<=|>=|:=/g, '  ');
  let d = 0;
  for (let i = 0; i < s.length; i++) { const c = s[i]; if ('([{'.includes(c)) d++; else if (')]}'.includes(c)) d--; else if (c === '=' && d === 0) return true; }
  return false;
};

const CLOSE = { '(': ')', '[': ']', '{': '}' };
const unclosedDetail = (c) => `Що тут не так. Ти відкрила дужку «${c}», але не закрила її «${CLOSE[c]}». Кожна відкрита дужка має мати пару.\n\nЧому це ламає код. Python (і JavaScript теж) після незакритої дужки чекає продовження виразу, тому «втягує» в неї наступні рядки і зрештою видає SyntaxError: '${c}' was never closed. Програма не запуститься.\n\nЩо змінити. Допиши «${CLOSE[c]}» там, де вираз закінчується. Наприклад: print("привіт") — одна «(» і одна «)». Якщо дужок кілька, порахуй: скільки відкрито, стільки й має бути закрито.`;


// ——— «розумні» перевірки: код правильний за синтаксисом, але робить не те, що треба ———
const evalConst = (expr) => {
  const e = expr.trim();
  if (!/^[\d\s.<>=!()+\-*/%]+$|^(?:[\d\s.<>=!()+\-*/%]|True|False|None|and|or|not)+$/.test(e) || !/[<>=]|True|False|None/.test(e)) return undefined;
  if (/^(True|False)$/.test(e)) return undefined;
  try {
    const js = e.replace(/\bTrue\b/g, 'true').replace(/\bFalse\b/g, 'false').replace(/\bNone\b/g, 'null').replace(/\band\b/g, '&&').replace(/\bor\b/g, '||').replace(/\bnot\b/g, '!');
    const v = Function('"use strict"; return (' + js + ');')();
    return typeof v === 'boolean' ? v : undefined;
  } catch { return undefined; }
};
function pySemantic(raw, lines, partial, add) {
  const indentOf = (l) => l.match(/^ */)[0].length;
  const idx = lines.map((l, i) => i).filter((i) => lines[i].trim());
  // 1) умова, яка завжди істинна чи хибна
  lines.forEach((s, i) => {
    const m = /^\s*(if|elif|while)\s+(.+?)\s*:\s*$/.exec(s);
    if (!m) return;
    const v = evalConst(raw[i].replace(/^\s*(if|elif|while)\s+/, '').replace(/\s*:\s*$/, ''));
    if (v === undefined) return;
    const cond = raw[i].replace(/^\s*(if|elif|while)\s+/, '').replace(/\s*:\s*$/, '').trim();
    if (v === false) add(i + 1, `Умова «${cond}» завжди хибна — код усередині ${m[1]} ніколи не виконається`, `Що тут не так. Умова «${cond}» складається лише з чисел, тож її результат відомий наперед — він завжди False («ні»). Python ніколи не зайде в блок під «${m[1]}».\n\nЧому це проблема. Код у цьому блоці — мертвий: ти його напишеш, а він ніколи не спрацює. Зазвичай так буває, коли замість змінної залишили число (наприклад, «1 < 0» замість «x < 0»).\n\nЩо змінити. Заміни числа на змінну, яку хочеш перевірити: if x < 0:. Якщо це навмисний тест — залиш, але пам'ятай, що блок не запуститься.`);
    else if (m[1] !== 'while') add(i + 1, `Умова «${cond}» завжди істинна — гілка else (чи наступні elif) ніколи не виконається`, `Що тут не так. Умова «${cond}» складається лише з чисел, тож вона завжди True («так»). Усе, що нижче в else/elif, ніколи не виконається.\n\nЩо змінити. Перевіряй змінну, а не число: if x > 0:.`);
  });
  // 2) ділення на нуль
  lines.forEach((s, i) => { if (/(?:[/%]|\/\/)\s*0(?![\d.])/.test(s)) add(i + 1, 'Ділення на нуль — Python зупиниться з помилкою ZeroDivisionError', 'Що тут не так. У цьому рядку щось ділиться на 0 (або береться залишок від ділення на 0). У математиці й у Python це заборонено.\n\nЩо змінити. Заміни 0 на інше число або перед діленням перевір: if b != 0:.'); });
  // 3) рядок + число
  raw.forEach((l, i) => {
    if (/^\s*#/.test(l)) return;
    if (/(["'])(?:(?!\1).)*\1\s*\+\s*\d+(\.\d+)?\s*(?:[)\],]|$)/.test(l) || /(?:^|[(=,\s])\d+(\.\d+)?\s*\+\s*(["'])(?:(?!\3).)*\3/.test(l))
      add(i + 1, 'Не можна додавати текст і число через «+» — буде TypeError', 'Що тут не так. Python не склеює текст у лапках із числом: "Вік: " + 5 дає помилку «can only concatenate str (not "int") to str».\n\nЩо змінити. 1) Перетвори число на текст: "Вік: " + str(5). 2) Або зручніше: print("Вік:", 5) чи f-рядок: f"Вік: {5}".');
  });
  // 4) недосяжний код після return / break / continue / raise
  for (let k = 0; k + 1 < idx.length; k++) {
    const i = idx[k], j = idx[k + 1];
    if (/^\s*(return\b.*|break|continue|raise\b.*)\s*$/.test(lines[i]) && Math.abs(indentOf(raw[j]) - indentOf(raw[i])) <= 1 && !/^\s*(else|elif|except|finally|case)\b/.test(lines[j]) && !/^\s*#/.test(raw[j]))
      add(j + 1, `Недосяжний код: після «${lines[i].trim().split(/\s/)[0]}» (рядок ${i + 1}) цей рядок ніколи не виконається`, `Що тут не так. «${lines[i].trim().split(/\s/)[0]}» завершує роботу цього блоку чи функції, тому все, що стоїть після нього на тому ж рівні відступу, Python ніколи не побачить.\n\nЩо змінити. Перенеси цей рядок вище за «${lines[i].trim().split(/\s/)[0]}» або видали його.`);
  }
  // 5) кількість аргументів у викликах власних функцій
  const defs = {};
  lines.forEach((s) => { const m = /^\s*def\s+([A-Za-z_]\w*)\s*\((.*)\)\s*(?:->.*)?:\s*$/.exec(s); if (m) {
    const ps = m[2].split(',').map((x) => x.trim()).filter(Boolean);
    if (ps.some((x) => x.startsWith('*'))) { defs[m[1]] = null; return; }
    defs[m[1]] = { min: ps.filter((x) => !x.includes('=')).length, max: ps.length };
  } });
  lines.forEach((s, i) => {
    if (/^\s*def\s/.test(s)) return;
    for (const m of s.matchAll(/(?<![\w.])([A-Za-z_]\w*)\s*\(/g)) {
      const d = defs[m[1]]; if (!d) continue;
      let depth = 0, n = 0, any = false, j = m.index + m[0].length;
      for (; j < s.length; j++) { const c = s[j]; if ('([{'.includes(c)) depth++; else if (')]}'.includes(c)) { if (depth === 0) break; depth--; } else if (c === ',' && depth === 0) n++; else if (!/\s/.test(c)) any = true; }
      if (j >= s.length) continue;                       // дужка не закрита в цьому рядку
      const args = any ? n + 1 : 0;
      if (/\*\s*\w|=/.test(s.slice(m.index + m[0].length, j)) && /\*/.test(s.slice(m.index + m[0].length, j))) continue;
      if (args < d.min || args > d.max) add(i + 1, `Функція «${m[1]}» чекає ${d.min === d.max ? d.min : `від ${d.min} до ${d.max}`} ${((d.min === d.max ? d.min : d.max) === 1) ? 'аргумент' : ((d.min === d.max ? d.min : d.max) < 5 && (d.min === d.max ? d.min : d.max) > 1) ? 'аргументи' : 'аргументів'}, а передано ${args}`, `Що тут не так. У def ти описала функцію «${m[1]}» з ${d.min === d.max ? d.min : `${d.min}–${d.max}`} параметрами, а тут її викликано з ${args}. Python зупиниться з TypeError: ${m[1]}() takes ... positional arguments but ${args} were given.\n\nЩо змінити. Передай стільки аргументів, скільки вказано в def (або зміни def).`);
    }
  });
  // 6) відступ: після рядка з «:» наступний рядок має бути зсунутий праворуч
  for (let k = 0; k + 1 < idx.length; k++) {
    const i = idx[k], j = idx[k + 1];
    if (/:\s*$/.test(lines[i]) && /^\s*(if|elif|else|for|while|def|class|try|except|finally|with)\b/.test(lines[i]) && indentOf(raw[j]) <= indentOf(raw[i]) && !/^\s*#/.test(raw[j]) && !/^\s*(else|elif|except|finally)\b/.test(lines[j]))
      add(j + 1, `Очікується відступ: після рядка ${i + 1} з «:» цей рядок має бути зсунутий праворуч (відступ)`, `Що тут не так. Рядок ${i + 1} закінчується двокрапкою — Python чекає, що далі піде блок коду, зсунутий праворуч на 4 пробіли. А цей рядок стоїть на тому ж рівні.\n\nЩо змінити. Додай 4 пробіли (або Tab) на початку цього рядка — і так усім рядкам блоку. Якщо блок має бути порожнім, напиши в ньому pass.`);
  }
}

export function checkPython(text, { partial = false, indent = false } = {}) {
  const raw = text.replace(/\t/g, '    ').split('\n');
  const { out: lines, issues } = maskPython(raw);
  const add = (line, msg, detail) => issues.push({ line, msg, detail });

  // дужки
  const stack = [];
  const pair = { ')': '(', ']': '[', '}': '{' };
  lines.forEach((s, i) => {
    const before = stack.length;
    for (const c of s) {
      if ('([{'.includes(c)) stack.push({ c, line: i + 1 });
      else if (')]}'.includes(c)) {
        const top = stack.pop();
        if (!top) add(i + 1, `Зайва закриваюча дужка «${c}» — прибери її або додай відкриваючу «${Object.keys(pair).find((k) => pair[k] === pair[c]) ? pair[c] : '('}» раніше`);
        else if (top.c !== pair[c]) add(i + 1, `Дужка «${c}» не пасує до «${top.c}» з рядка ${top.line}. Потрібна «${{ '(': ')', '[': ']', '{': '}' }[top.c]}»`);
      }
    }
    const t = s.trim();
    const mine = stack.filter((b) => b.line === i + 1);
    if (mine.length && !/[,\\([{+\-*/|&]\s*$/.test(t)) {
      let j = i + 1; while (j < lines.length && !lines[j].trim()) j++;
      const nx = (lines[j] || '').trim();
      if (!nx || !/^[)\]}.+\-*/|&]/.test(nx)) {
        const b = mine[mine.length - 1];
        add(i + 1, `Не закрито дужку «${b.c}» — додай «${{ '(': ')', '[': ']', '{': '}' }[b.c]}» в кінці рядка`, unclosedDetail(b.c));
        stack.length = before;
      }
    }
  });
  if (!partial) for (const b of stack) add(b.line, `Не закрито дужку «${b.c}» — додай «${{ '(': ')', '[': ']', '{': '}' }[b.c]}»`, unclosedDetail(b.c));

  // двокрапки, = в умові, print без дужок, else if
  lines.forEach((s, i) => {
    const t = s.trim();
    if (!t) return;
    const m = /^(if|elif|else|for|while|def|class|try|except|finally|with)\b/.exec(t);
    if (m && !colonAtDepth0(t) && !issues.some((x) => x.line === i + 1 && /дужк/.test(x.msg))) add(i + 1, `У кінці рядка з «${m[1]}» не вистачає двокрапки «:». Додай «:» наприкінці`, `Що тут не так. Після «${m[1]}» Python чекає двокрапку: вона означає «далі йде блок команд, які виконаються в цьому випадку».\n\nЧому це ламає код. Без «:» буде SyntaxError: expected ':' — програма не запуститься.\n\nЩо змінити. Допиши «:» в кінець рядка, а команди під ним зсунь на 4 пробіли вправо. Приклад:\nif x > 5:\n    print("багато")`);
    if (/^(if|elif|while)\b/.test(t) && hasAssignAtDepth0(t)) add(i + 1, 'В умові одна «=» — це присвоєння. Для порівняння пиши «==», наприклад: if x == 5:', 'Що тут не так. Один знак «=» ЗАПИСУЄ значення у змінну (x = 5 — «поклади 5 в x»). А умова має ПЕРЕВІРЯТИ, чи рівні значення, — для цього треба два знаки «==».\n\nЧому це ламає код. Python видасть SyntaxError і не запустить програму.\n\nЩо змінити. Заміни «=» на «==»: if x == 5:');
    if (/^else\s+if\b/.test(t)) add(i + 1, 'У Python пишуть «elif», а не «else if»', 'Що тут не так. У деяких мовах (JavaScript, C) пишуть «else if», але в Python для «інакше, якщо» є одне слово — elif.\n\nЧому це ламає код. «else if x > 2:» — SyntaxError, програма не запуститься.\n\nЩо змінити. Напиши: elif x > 2:');
    if (/^print\s+[^(=\s]/.test(t) || /^print\s*"/.test(t)) add(i + 1, 'У Python 3 print пишуть з дужками: print(...)', 'Що тут не так. У старому Python 2 можна було писати print "текст", але в Python 3 print — це функція, і її викликають з дужками.\n\nЩо змінити. Напиши: print("текст")');
    if (/^(def|class)\s+\d/.test(t)) add(i + 1, 'Назва не може починатись із цифри');
  });

  // відступи (лише для файлів: після розпізнавання з екрана пробіли губляться)
  if (indent) {
    let prevIndent = 0, prevColon = false, depthOpen = 0;
    lines.forEach((s, i) => {
      if (!s.trim()) return;
      const ind = s.match(/^ */)[0].length;
      if (depthOpen === 0) {
        if (prevColon && ind <= prevIndent) add(i + 1, 'Після рядка з «:» потрібен відступ (4 пробіли) — тіло блоку має бути зсунуте вправо');
        else if (!prevColon && ind > prevIndent) add(i + 1, 'Зайвий відступ — цей рядок зсунуто вправо без причини. Прибери пробіли на початку');
      }
      for (const c of s) { if ('([{'.includes(c)) depthOpen++; else if (')]}'.includes(c)) depthOpen = Math.max(0, depthOpen - 1); }
      prevIndent = ind; prevColon = /:\s*$/.test(s.trim()) || /^(if|elif|else|for|while|def|class|try|except|finally|with)\b/.test(s.trim());
    });
  }

  // імена
  const declared = new Set([...PY_KW, ...PY_BUILTINS]);
  const imported = new Set();
  const userDefs = new Set();
  let star = false;
  const body = lines.join('\n');
  const addNames = (str) => (str.match(/[A-Za-z_]\w*/g) || []).forEach((n) => declared.add(n));
  for (const s of lines) {
    for (const m of s.matchAll(/([A-Za-z_]\w*)\s*(?:[-+*/%&|^@]|\/\/|\*\*|<<|>>)?=(?!=)/g)) declared.add(m[1]);
    const tup = /^\s*([A-Za-z_][\w\s,*()[\]]*?)\s*=(?!=)/.exec(s); if (tup) addNames(tup[1]);
    for (const m of s.matchAll(/\bfor\s+(.+?)\s+in\b/g)) addNames(m[1]);
    for (const m of s.matchAll(/\bdef\s+(\w+)\s*\(([^)]*)/g)) { declared.add(m[1]); userDefs.add(m[1]); addNames(m[2].replace(/=[^,]*/g, '').replace(/:[^,=]*/g, '')); }
    for (const m of s.matchAll(/\bclass\s+(\w+)/g)) declared.add(m[1]);
    for (const m of s.matchAll(/\blambda\s*([^:]*):/g)) addNames(m[1].replace(/=[^,]*/g, ''));
    for (const m of s.matchAll(/([A-Za-z_]\w*)\s*:=/g)) declared.add(m[1]);
    for (const m of s.matchAll(/\bas\s+(\w+)/g)) { declared.add(m[1]); imported.add(m[1]); }
    const im = /^\s*import\s+(.+)/.exec(s);
    if (im) for (const part of im[1].split(',')) { const n = part.trim().split(/\s+as\s+/); const nm = (n[1] || n[0].split('.')[0]).trim(); if (nm) { declared.add(nm); imported.add(nm); } }
    const fr = /^\s*from\s+\S+\s+import\s+(.+)/.exec(s);
    if (fr) { if (/\*/.test(fr[1])) star = true; for (const part of fr[1].replace(/[()]/g, '').split(',')) { const n = part.trim().split(/\s+as\s+/); const nm = (n[1] || n[0]).trim(); if (nm) { declared.add(nm); imported.add(nm); } } }
    for (const m of s.matchAll(/\.(\w+)\s*=(?!=)/g)) declared.add(m[1]);
  }
  void body;
  const pool = [...declared].filter((n) => !PY_KW.includes(n) || ['print'].includes(n));
  const reported = new Set();
  lines.forEach((s, i) => {
    const t = s.trim();
    if (!t || /^(import|from)\b/.test(t) || t.startsWith('@')) return;
    // методи після крапки
    for (const m of s.matchAll(/([A-Za-z_]\w*)\s*\.\s*([A-Za-z_]\w*)\s*\(/g)) {
      const [, recv, name] = m;
      if (imported.has(recv) || !declared.has(recv) || /^class\s/m.test(lines.join('\n')) || PY_METHODS.includes(name) || userDefs.has(name) || declared.has(name)) continue;
      const sg = osa(name.toLowerCase(), (suggest(name, PY_METHODS) || '~~~~~~~~~~').toLowerCase()) <= 1 ? suggest(name, PY_METHODS) : null;
      if (sg) add(i + 1, `У «${recv}» немає методу «${name}». Можливо, ти мав на увазі «${sg}»? Заміни на ${recv}.${sg}(...)`, `Що тут не так. У списків, рядків і словників Python є готові методи. Назви «${name}» серед них немає, найближча — «${sg}».\n\nЧому це ламає код. Програма зупиниться з AttributeError: object has no attribute '${name}'.\n\nЩо змінити. Напиши ${recv}.${sg}(...). Великі й малі літери теж мають значення.`);
    }
    for (const m of s.matchAll(/(?<![\w.])([A-Za-z_]\w*)/g)) {
      const name = m[1];
      if (declared.has(name) || (star && !suggest(name, PY_BUILTINS))) continue;
      if (/^__\w+__$/.test(name)) continue;
      const key = i + ':' + name;
      if (reported.has(key)) continue;
      reported.add(key);
      const called = /^\s*\(/.test(s.slice(m.index + name.length));
      if (PY_ALIAS[name]) { add(i + 1, PY_ALIAS[name], `Що тут не так. «${name}» — слово з іншої мови програмування, у Python його немає.\n\nЧому це ламає код. Python не знає такого імені й зупиниться з NameError: name '${name}' is not defined.\n\nЩо змінити. ${PY_ALIAS[name]}.`); continue; }
      if (isGibberish(name)) { add(i + 1, `«${name}» — це набір випадкових літер, такої змінної чи команди немає. Видали або заміни на справжню назву`, `Що тут не так. «${name}» не схоже ні на команду Python, ні на розумну назву змінної — виглядає як випадково набрані літери.\n\nЧому це ламає код. Python зупиниться з NameError: name '${name}' is not defined, і всі рядки нижче не виконаються.\n\nЩо змінити. Видали це слово. Якщо хотіла щось вивести, візьми в лапки: print("текст").`); continue; }
      if (/^[A-Z]/.test(name) && !suggest(name, PY_BUILTINS.filter((x) => /^[A-Z]/.test(x)))) continue;   // схоже на клас з іншого місця
      const sg = suggest(name, pool);
      if (sg) { add(i + 1, `«${name}» — такого ${called ? 'виклику' : 'імені'} немає. Можливо, ти мав на увазі «${sg}»? Заміни «${name}» на «${sg}»`, `Що тут не так. Python не знає слова «${name}». Найімовірніше, це друкарська помилка у «${sg}».\n\nЧому це ламає код. Програма зупиниться з NameError: name '${name}' is not defined, і всі рядки нижче не виконаються.\n\nЩо змінити. Заміни «${name}» на «${sg}». Звертай увагу на кожну літеру та на великі/малі літери: print і Print — різні слова.`); continue; }
      if (name.length < 3) continue;
      if (called) add(i + 1, `Функції «${name}» немає: її не створено через def${partial ? ' (на екрані)' : ''} і це не вбудована функція Python. Перевір назву`, `Що тут не так. Ти викликаєш «${name}(...)», але Python не знає такої функції: її не створено через def і вона не вбудована.\n\nЧому це ламає код. NameError: name '${name}' is not defined — програма зупиниться на цьому рядку.\n\nЩо змінити. Перевір назву (можливо, друкарська помилка) або створи функцію: def ${name}(): ...`);
      else add(i + 1, `«${name}» — невідоме ім'я${partial ? ' (якщо її не оголошено вище на екрані)' : ''}. Якщо це текст, візьми його в лапки: "${name}". Якщо це змінна — спершу створи її: ${name} = ...`, `Що тут не так. Без лапок Python вважає «${name}» назвою змінної чи функції й шукає її. Такої немає.\n\nЧому це ламає код. NameError: name '${name}' is not defined — програма зупиниться на цьому рядку. Так буває, коли слово хотіли вивести як текст, але забули лапки.\n\nЩо змінити. Якщо це текст: print("${name}"). Якщо це змінна: спершу створи її вище: ${name} = 5, і лише потім використовуй.`);
    }
  });

  const mlPy = multilineFlags(raw, 'python');
  raw.forEach((l, i) => { const pi = proseIssue(l, i + 1, 'python', mlPy[i]); if (pi) { for (let k = issues.length - 1; k >= 0; k--) if (issues[k].line === i + 1) issues.splice(k, 1); issues.push(pi); } });
  issues.sort((a, b) => a.line - b.line);
  pySemantic(raw, lines, partial, add);
  return dedupe(issues);
}

function dedupe(list) { const seen = new Set(); return list.filter((x) => { const k = x.line + x.msg; if (seen.has(k)) return false; seen.add(k); return true; }); }

// ——————————————————— JavaScript ———————————————————
const JS_GLOBALS = ('CSS Node Element HTMLElement Worker WebSocket Notification MutationObserver ResizeObserver IntersectionObserver DOMParser NodeList KeyboardEvent MouseEvent PointerEvent Path2D OffscreenCanvas indexedDB caches speechSynthesis DocumentFragment HTMLCanvasElement SVGElement getSelection visualViewport scrollTo scrollBy open close print focus blur stop name status event undefined NaN Infinity globalThis window document console Math JSON Object Array String Number Boolean Date RegExp Map Set WeakMap WeakSet Promise Symbol Error TypeError RangeError SyntaxError parseInt parseFloat isNaN isFinite setTimeout setInterval clearTimeout clearInterval requestAnimationFrame cancelAnimationFrame fetch alert confirm prompt localStorage sessionStorage navigator location history URL URLSearchParams FormData Event CustomEvent Image Audio Blob File FileReader XMLHttpRequest performance structuredClone queueMicrotask atob btoa encodeURIComponent decodeURIComponent encodeURI decodeURI require module exports process Buffer __dirname __filename arguments this super import eval Proxy Reflect Intl BigInt Uint8Array Float32Array Int32Array ArrayBuffer DataView TextEncoder TextDecoder AbortController getComputedStyle matchMedia innerWidth innerHeight screen self top parent frames crypto').split(' ');
const JS_MEMBERS = {
  console: 'log error warn info debug table dir time timeEnd group groupEnd clear assert count trace'.split(' '),
  document: 'getElementById querySelector querySelectorAll createElement createTextNode addEventListener removeEventListener body head title getElementsByClassName getElementsByTagName getElementsByName documentElement cookie forms images links write readyState activeElement createDocumentFragment'.split(' '),
  Math: 'round floor ceil random max min abs sqrt pow PI E sin cos tan atan atan2 log exp trunc sign hypot cbrt'.split(' '),
  JSON: ['parse', 'stringify'],
  Object: 'keys values entries assign freeze create defineProperty fromEntries getPrototypeOf is'.split(' '),
  Array: ['isArray', 'from', 'of'],
};
const JS_PROPS = ('scrollTo scrollBy scrollIntoView types files items dataTransfer clientX clientY pageX pageY key code button offsetX offsetY width height length push pop shift unshift splice slice concat join reverse sort indexOf lastIndexOf includes find findIndex findLast filter map reduce reduceRight forEach some every flat flatMap fill keys values entries at toString toFixed toUpperCase toLowerCase trim trimStart trimEnd split replace replaceAll match matchAll startsWith endsWith padStart padEnd repeat charAt charCodeAt substring substr localeCompare ' +
  'innerHTML outerHTML innerText textContent value checked disabled className classList style dataset id href src alt title type name parentNode parentElement children childNodes firstChild lastChild firstElementChild lastElementChild nextSibling nextElementSibling previousElementSibling appendChild append prepend removeChild remove insertBefore replaceWith cloneNode setAttribute getAttribute removeAttribute hasAttribute addEventListener removeEventListener querySelector querySelectorAll closest matches contains focus blur click submit preventDefault stopPropagation target currentTarget offsetWidth offsetHeight clientWidth clientHeight scrollTop scrollLeft getBoundingClientRect then catch finally toggle add').split(' ');

function jsMessage(e, text) {
  const m = e.message.replace(/\s*\(\d+:\d+\)$/, '');
  const tok = (/^[\w$]+|^\S/.exec(text.slice(e.pos)) || [''])[0];
  const tail = '\n\nЧому це ламає код. Це синтаксична помилка: браузер зупиняється на ній і НЕ запускає жоден рядок цього файлу — навіть правильні.';
  if (/Unexpected token/.test(m) && !text.slice(e.pos).trim()) { const r = jsMessage({ message: 'Unexpected end of input', pos: e.pos }, text); return r; }
  if (/Unexpected token/.test(m) && tok === '}') return { msg: 'Зайва закриваюча дужка «}» — до неї немає відкриваючої «{». Видали її або додай «{» вище', detail: 'Що тут не так. Закриваюча фігурна дужка «}» зустрілась, а відкритих блоків «{» перед нею вже немає — тобто «}» зайва (або десь вище не вистачає «{», наприклад після if, else чи function).' + tail + '\n\nЩо змінити. Порахуй дужки: скільки «{», стільки й «}». Якщо після else чи if немає «{», додай її: } else {' };
  if (/Unterminated string/.test(m)) return { msg: 'Не закрито лапки в тексті — додай таку саму лапку в кінці', detail: 'Що тут не так. Текст у лапках відкрито, але не закрито: після відкриваючої лапки « \' » або « " » має бути така сама закриваюча.' + tail + '\n\nЩо змінити. Допиши закриваючу лапку в кінці тексту: console.log("привіт");' };
  if (/Unexpected end of input/.test(m)) return { msg: 'Код закінчується раніше, ніж треба: десь не вистачає закриваючої дужки «)», «}» або «]»', detail: 'Що тут не так. Десь відкрито дужку (круглу, фігурну або квадратну), але не закрито — тому код «обривається» посеред думки.' + tail + '\n\nЩо змінити. Порахуй дужки: скільки «(», «{», «[» відкрито — стільки ж «)», «}», «]» має бути закрито. VS Code підсвічує парну дужку, коли ставиш курсор поруч.' };
  if (/already been declared/.test(m)) { const n = /Identifier '([^']+)'/.exec(m)?.[1]; return { msg: `Змінну «${n}» уже оголошено вище — прибери зайве const/let/var`, detail: `Що тут не так. Слова const, let і var СТВОРЮЮТЬ змінну. Змінна «${n}» уже створена вище, а тут ти створюєш її вдруге.${tail}\n\nЩо змінити. Видали слово const/let/var і просто присвой нове значення: ${n} = ...` }; }
  if (/Unexpected token/.test(m) && /^[;}\]]$/.test(tok)) {
    const seg = text.slice(text.lastIndexOf('\n', e.pos - 1) + 1, e.pos).replace(/(['"`])(?:\\.|(?!\1).)*\1/g, '""');
    const open = (seg.match(/\(/g) || []).length - (seg.match(/\)/g) || []).length;
    if (open > 0) return { msg: `Не закрито дужку «(» — додай «)» перед «${tok}»`, detail: `Що тут не так. У цьому рядку відкрито дужку «(», але закриваючої «)» немає — на «${tok}» браузер зрозумів, що вираз обірвано.` + tail + `\n\nЩо змінити. Додай «)» наприкінці виразу, перед «${tok}», наприклад: console.log("привіт");` };
  }
  if (/Unexpected token|Unexpected character/.test(m)) {
    const first = !/\S/.test(text.slice(text.lastIndexOf('\n', e.pos - 1) + 1, e.pos));
    return { msg: `Неочікуваний символ «${tok}»: JavaScript не розуміє, що це. Перевір цей рядок і рядок над ним (кома, дужка «)», крапка з комою)${first ? ' — часто помилка саме на рядку вище' : ''}`,
      detail: `Що тут не так. Браузер читає код по одному слову й на «${tok}» зупинився: за правилами мови тут не може бути такого символу чи слова. Найчастіші причини: 1) пропущено кому між елементами або аргументами; 2) не закрито «)» чи «}» на попередньому рядку; 3) у код потрапив звичайний текст чи випадкові символи.${tail}\n\nЩо змінити. Подивись на цей рядок і на попередній. Закрий дужки, поклади коми, а сторонній текст видали або зроби коментарем: // текст.` };
  }
  if (/Unexpected identifier/.test(m) || /Identifier directly after number/.test(m)) return { msg: `Після числа чи слова одразу йде «${tok}» — між ними не вистачає знака (+, кома, крапка з комою)`, detail: 'Що тут не так. Два слова чи число й слово стоять поруч без знака між ними.' + tail };
  if (/Missing catch or finally/.test(m)) return { msg: 'Після try потрібен catch або finally', detail: 'Що тут не так. Блок try без catch чи finally не має сенсу: JavaScript не знає, що робити при помилці.' + tail + '\n\nЩо змінити. try { ... } catch (e) { console.log(e); }' };
  if (/Unterminated template/.test(m)) return { msg: 'Не закрито зворотні лапки ` у шаблонному рядку', detail: 'Що тут не так. Текст, який починається зі зворотної лапки `, має нею й закінчитися.' + tail };
  if (/Unterminated regular expression/.test(m)) return { msg: 'Не закрито регулярний вираз', detail: 'Що тут не так. Регулярний вираз /.../ відкрито, але не закрито косою рискою.' + tail };
  return { msg: `Синтаксична помилка: ${m}`, detail: 'Що тут не так. Браузер не зміг прочитати цей рядок за правилами JavaScript.' + tail };
}

function walk(node, parent, cb) {
  if (!node || typeof node.type !== 'string') return;
  cb(node, parent);
  for (const k in node) {
    if (k === 'loc') continue;
    const v = node[k];
    if (Array.isArray(v)) v.forEach((c) => c && typeof c.type === 'string' && walk(c, node, cb));
    else if (v && typeof v.type === 'string') walk(v, node, cb);
  }
}
function patNames(p, set) {
  if (!p) return;
  if (p.type === 'Identifier') set.add(p.name);
  else if (p.type === 'ObjectPattern') p.properties.forEach((x) => patNames(x.type === 'RestElement' ? x.argument : x.value, set));
  else if (p.type === 'ArrayPattern') p.elements.forEach((x) => patNames(x, set));
  else if (p.type === 'AssignmentPattern') patNames(p.left, set);
  else if (p.type === 'RestElement') patNames(p.argument, set);
}

function junkIssue(n, line) {
  return { line, msg: `«${n}» — це набір випадкових літер, такої змінної чи команди немає. Видали або заміни на справжню назву`, detail: `Що тут не так. «${n}» не схоже ні на команду JavaScript, ні на розумну назву змінної — виглядає як випадково набрані літери.\n\nЧому це ламає код. У консолі буде ReferenceError: ${n} is not defined, і код зупиниться на цьому рядку — наступні рядки не виконаються.\n\nЩо змінити. Видали цей рядок. Якщо це нотатка — зроби коментарем: // ${n}.` };
}
export function checkJS(text, { partial = false, eofOk = false } = {}) {
  const issues = [];
  let ast = null;
  const opts = { ecmaVersion: 'latest', locations: true, allowReturnOutsideFunction: true, allowAwaitOutsideFunction: true, allowHashBang: true, preserveParens: true };
  const tryParse = (src) => {
    let modErr = null, scrErr = null;
    for (const sourceType of ['module', 'script']) {
      try { return { ast: acorn.parse(src, { ...opts, sourceType }) }; }
      catch (e) { if (sourceType === 'module') modErr = e; else scrErr = e; }
    }
    // звичайний скрипт, у якому є import/export, дає плутану помилку — тоді показуємо помилку модуля
    return { err: scrErr && !/'import' and 'export'|sourceType/.test(scrErr.message) ? scrErr : modErr || scrErr };
  };
  const isEOF = (e, src) => /end of input|Unterminated template/.test(e.message) || e.pos >= src.trimEnd().length - 1;
  const lines0 = text.split('\n');
  const extraDeclared = new Set();
  let src = text, first = true;
  // Якщо рядок зламаний — запам'ятовуємо помилку, «вимикаємо» рядок і читаємо далі, щоб решту коду теж перевірити
  for (let attempt = 0; attempt < 8; attempt++) {
    const r = tryParse(src);
    if (r.ast) { ast = r.ast; break; }
    const e = r.err;
    if (partial && !eofOk && isEOF(e, src)) break;
    const ln = e.loc?.line || 1;
    if (first) { issues.push({ line: ln, syntax: true, ...jsMessage(e, text) }); first = false; }
    const bad = src.split('\n')[ln - 1] || '';
    (bad.match(/[A-Za-z_$][\w$]*/g) || []).forEach((w) => extraDeclared.add(w));
    const jw = (bad.match(/[A-Za-z_$][\w$]*/g) || []).find(isGibberish);
    if (jw && !/['"`]/.test(bad)) { for (let k = issues.length - 1; k >= 0; k--) if (issues[k].line === ln) issues.splice(k, 1); issues.push(junkIssue(jw, ln)); if (first) first = false; }
    const arr = src.split('\n'); arr[ln - 1] = ''; src = arr.join('\n');
    if (src === text) break;
  }
  const prose = [];
  const ml = multilineFlags(lines0, 'js');
  lines0.forEach((l, i) => { const pi = proseIssue(l, i + 1, 'js', ml[i]); if (pi) prose.push(pi); });
  const proseLines = new Set(prose.map((x) => x.line));
  if (prose.length) { for (let k = issues.length - 1; k >= 0; k--) if (proseLines.has(issues[k].line) || proseLines.has(issues[k].line - 1)) issues.splice(k, 1); issues.push(...prose); }
  if (!ast) {
    // код не вдалося розібрати цілком — все одно шукаємо слова з випадкових літер поза лапками й коментарями
    lines0.forEach((l, i) => {
      if (ml[i] || proseLines.has(i + 1)) return;
      const t = l.replace(/\/\/.*$/, '').replace(/(['"`])(?:\\.|(?!\1).)*\1?/g, '""');
      const jw = (t.match(/[A-Za-z_$][\w$]*/g) || []).find(isGibberish);
      if (jw && !issues.some((x) => x.line === i + 1 && /випадкових літер/.test(x.msg))) { for (let k = issues.length - 1; k >= 0; k--) if (issues[k].line === i + 1) issues.splice(k, 1); issues.push(junkIssue(jw, i + 1)); }
    });
    return dedupe(issues.sort((a, b) => a.line - b.line));
  }
  const astStart = issues.length;

  const declared = new Set([...JS_GLOBALS, ...extraDeclared]);
  walk(ast, null, (n) => {
    if (n.type === 'VariableDeclarator') patNames(n.id, declared);
    else if (n.type === 'FunctionDeclaration' || n.type === 'ClassDeclaration') { if (n.id) declared.add(n.id.name); if (n.params) n.params.forEach((p) => patNames(p, declared)); }
    else if (n.type === 'FunctionExpression' || n.type === 'ArrowFunctionExpression') { if (n.id) declared.add(n.id.name); n.params.forEach((p) => patNames(p, declared)); }
    else if (n.type === 'ClassExpression' && n.id) declared.add(n.id.name);
    else if (n.type === 'CatchClause') patNames(n.param, declared);
    else if (/^Import(Default|Namespace)?Specifier$/.test(n.type)) declared.add(n.local.name);
  });
  const userNames = [...declared].filter((x) => !JS_GLOBALS.includes(x));
  const propCount = {};
  const userProps = new Set();
  walk(ast, null, (n, p) => {
    if ((n.type === 'Property' || n.type === 'MethodDefinition' || n.type === 'PropertyDefinition') && n.key && n.key.type === 'Identifier') userProps.add(n.key.name);
    if (n.type === 'MemberExpression' && !n.computed && n.property.type === 'Identifier') {
      propCount[n.property.name] = (propCount[n.property.name] || 0) + 1;
      if (p && p.type === 'AssignmentExpression' && p.left === n) userProps.add(n.property.name);
    }
  });
  const pool = [...JS_GLOBALS, ...userNames];
  const seen = new Set();
  walk(ast, null, (n, p) => {
    if ((n.type === 'IfStatement' || n.type === 'WhileStatement') && n.test.type === 'AssignmentExpression' && n.test.operator === '=')
      issues.push({ line: n.test.loc.start.line, msg: 'В умові одна «=» — це присвоєння. Для порівняння пиши «===», наприклад: if (x === 5)', detail: 'Що тут не так. Один знак «=» ЗАПИСУЄ значення у змінну, а умова в дужках має ПЕРЕВІРЯТИ. Тому тут потрібне порівняння «===».\n\nЧому це ламає код. Помилки в консолі не буде, але код поводиться не так, як задумано: умова завжди «правдива» (або завжди «хибна») і змінна ще й змінюється.\n\nЩо змінити. Заміни «=» на «===»: if (x === 5).' });
    if (n.type === 'Identifier') {
      if (p && p.type === 'MemberExpression' && p.property === n && !p.computed) return;
      if (p && (p.type === 'Property' || p.type === 'MethodDefinition' || p.type === 'PropertyDefinition') && p.key === n && !p.computed && !p.shorthand) return;
      if (p && /^(Labeled|Break|Continue|MetaProperty)/.test(p.type)) return;
      if (declared.has(n.name)) return;
      const key = n.name + n.loc.start.line;
      if (seen.has(key)) return; seen.add(key);
      const sg = suggest(n.name, pool);
      if (sg) issues.push({ line: n.loc.start.line, msg: `«${n.name}» — такого імені немає. Можливо, ти мав на увазі «${sg}»? Заміни «${n.name}» на «${sg}»`, detail: `Що тут не так. JavaScript не знає слова «${n.name}». Найімовірніше, це друкарська помилка у «${sg}».\n\nЧому це ламає код. У консолі браузера буде ReferenceError: ${n.name} is not defined, і виконання зупиниться на цьому рядку — все, що нижче, не спрацює.\n\nЩо змінити. Заміни «${n.name}» на «${sg}». Великі й малі літери мають значення: document і Document — різні слова.` });
      else if (isGibberish(n.name)) issues.push({ line: n.loc.start.line, msg: `«${n.name}» — це набір випадкових літер, такої змінної чи команди немає. Видали або заміни на справжню назву`, detail: `Що тут не так. «${n.name}» не схоже ні на команду JavaScript, ні на розумну назву змінної — виглядає як випадково набрані літери.\n\nЧому це ламає код. У консолі буде ReferenceError: ${n.name} is not defined, і код зупиниться на цьому рядку — наступні рядки не виконаються.\n\nЩо змінити. Видали цей рядок. Якщо це нотатка — зроби коментарем: // ${n.name}.` });
      else if (!/^[A-Z]/.test(n.name) && n.name.length > 2) issues.push({ line: n.loc.start.line, msg: `«${n.name}» ніде не оголошено${partial ? ' (на екрані)' : ''}. Якщо це текст, візьми в лапки: "${n.name}"; якщо змінна — спершу створи: const ${n.name} = ...`, detail: `Що тут не так. Без лапок JavaScript вважає «${n.name}» назвою змінної чи функції й шукає її. Такої не створено.\n\nЧому це ламає код. ReferenceError: ${n.name} is not defined — виконання зупиняється на цьому рядку.\n\nЩо змінити. Якщо це текст: console.log("${n.name}"). Якщо змінна — спершу створи її вище: const ${n.name} = 5;` });
    }
    if (n.type === 'MemberExpression' && !n.computed && n.property.type === 'Identifier') {
      const name = n.property.name, line = n.property.loc.start.line;
      const obj = n.object.type === 'Identifier' ? n.object.name : null;
      if (obj && JS_MEMBERS[obj] && !JS_MEMBERS[obj].includes(name)) {
        const sg = suggest(name, JS_MEMBERS[obj]);
        if (sg) issues.push({ line, msg: `У «${obj}» немає «${name}». Можливо, ти мав на увазі «${sg}»? Заміни на ${obj}.${sg}`, detail: `Що тут не так. В об'єкта «${obj}» є готові функції, але «${name}» серед них немає — найближча «${sg}».\n\nЧому це ламає код. У консолі буде TypeError: ${obj}.${name} is not a function, і код зупиниться на цьому рядку.\n\nЩо змінити. Напиши ${obj}.${sg}. Звертай увагу на великі літери: getElementById, а не getElementByID.` });
      } else if (!JS_PROPS.includes(name) && !userNames.includes(name) && !userProps.has(name) && propCount[name] < 2 && name.length >= 5 && !/\d/.test(name)) {
        const low = JS_PROPS.find((x) => x.toLowerCase() === name.toLowerCase());
        const near = suggest(name, JS_PROPS);
        const sg = low || (near && osa(name.toLowerCase(), near.toLowerCase()) <= 1 ? near : null);
        if (sg) issues.push({ line, msg: `«.${name}» — схоже на помилку. Можливо, ти мав на увазі «.${sg}»? Заміни на .${sg}`, detail: `Що тут не так. Властивості «.${name}» не існує — схоже на друкарську помилку у «.${sg}».\n\nЧому це ламає код. JavaScript не видасть помилки: просто поверне undefined, тому код працюватиме неправильно, і знайти причину буде важко.\n\nЩо змінити. Напиши .${sg}. Наприклад, довжина масиву — .length (а не .lenght).` });
      }
    }
  });
  // ——— «розумні» перевірки: синтаксис правильний, але код робить не те ———
  const src0 = (n) => text.slice(n.start, n.end);
  const constVal = (n) => {
    if (n.type === 'Literal') return n.value;
    if (n.type === 'ParenthesizedExpression') return constVal(n.expression);
    if (n.type === 'UnaryExpression' && n.operator === '!') { const v = constVal(n.argument); return v === undefined ? undefined : !v; }
    if (n.type === 'BinaryExpression' && /^(<|>|<=|>=|==|===|!=|!==)$/.test(n.operator)) {
      const a = constVal(n.left), b = constVal(n.right);
      if (a === undefined || b === undefined || typeof a === 'object' || typeof b === 'object') return undefined;
      return Function('a', 'b', `return a ${n.operator} b`)(a, b);
    }
    return undefined;
  };
  // рахуємо всі оголошення імені (де завгодно); «const» без змін дозволено лише коли ім'я оголошено рівно один раз у всьому коді
  const declCount = new Map(), constSet = new Set();
  const decl = (pat, isConst) => { const st = new Set(); patNames(pat, st); st.forEach((nm) => { declCount.set(nm, (declCount.get(nm) || 0) + 1); if (isConst) constSet.add(nm); }); };
  walk(ast, null, (n) => {
    if ((n.type === 'IfStatement' || n.type === 'WhileStatement' || n.type === 'ConditionalExpression') && n.test.type !== 'Literal') {
      const v = constVal(n.test);
      if (v !== undefined) {
        const cond = src0(n.test).replace(/^\(|\)$/g, '');
        issues.push({ line: n.test.loc.start.line, msg: `Умова «${cond}» завжди ${v ? 'істинна — гілка else ніколи не виконається' : 'хибна — код усередині if ніколи не виконається'}`,
          detail: `Що тут не так. Умова «${cond}» складається лише з чисел чи значень, тож її результат відомий наперед: завжди ${v ? 'true' : 'false'}.\n\nЧому це проблема. ${v ? 'Гілка else' : 'Блок під if'} — мертвий код: ти його напишеш, а він ніколи не спрацює. Зазвичай так буває, коли замість змінної залишили число («1 < 0» замість «x < 0»).\n\nЩо змінити. Перевіряй змінну: if (x < 0) {…}.` });
      }
    }
    if (n.type === 'BlockStatement' || n.type === 'Program' || n.type === 'SwitchCase') {
      const body = n.body || n.consequent || [];
      for (let k = 0; k + 1 < body.length; k++) {
        if (/^(ReturnStatement|ThrowStatement|BreakStatement|ContinueStatement)$/.test(body[k].type) && body[k + 1].type !== 'FunctionDeclaration')
          issues.push({ line: body[k + 1].loc.start.line, msg: `Недосяжний код: після «${src0(body[k]).split(/[\s;(]/)[0]}» цей рядок ніколи не виконається`, detail: 'Що тут не так. «return», «throw», «break» і «continue» завершують цей блок, тож усе після них у тому ж блоці JavaScript ніколи не виконає.\n\nЩо змінити. Перенеси рядок вище або видали його.' });
      }
    }
    if (n.type === 'BinaryExpression' && /^[/%]$/.test(n.operator) && n.right.type === 'Literal' && n.right.value === 0)
      issues.push({ line: n.loc.start.line, msg: 'Ділення на нуль — результат буде Infinity або NaN', detail: 'Що тут не так. Ділення на 0 у JavaScript не дає помилки, але результат — Infinity чи NaN, і далі код працює неправильно.\n\nЩо змінити. Заміни 0 або перевір дільник: if (b !== 0) {…}.' });
    if (n.type === 'VariableDeclaration') n.declarations.forEach((d) => decl(d.id, n.kind === 'const'));
    if (/^(FunctionDeclaration|FunctionExpression|ArrowFunctionExpression)$/.test(n.type)) { (n.params || []).forEach((q) => decl(q, false)); if (n.id) decl(n.id, false); }
    if (n.type === 'ClassDeclaration' && n.id) decl(n.id, false);
    if (n.type === 'CatchClause' && n.param) decl(n.param, false);
    if (/^Import/.test(n.type) && n.local) decl(n.local, false);
  });
  walk(ast, null, (n) => {
    const t = n.type === 'AssignmentExpression' ? n.left : n.type === 'UpdateExpression' ? n.argument : null;
    if (t && t.type === 'Identifier' && constSet.has(t.name) && declCount.get(t.name) === 1)
      issues.push({ line: t.loc.start.line, msg: `«${t.name}» оголошено через const — змінити його значення не можна`, detail: `Що тут не так. Змінна «${t.name}» створена словом const, тобто «стала». JavaScript зупиниться з помилкою «Assignment to constant variable».\n\nЩо змінити. Якщо значення має змінюватись — заміни const на let там, де «${t.name}» оголошено.` });
  });
  const keep = issues.filter((x, i) => i < astStart || !proseLines.has(x.line));
  return dedupe(keep.sort((a, b) => a.line - b.line));
}

// ——————————————————— CSS ———————————————————
export function checkCSS(text, { partial = false } = {}) {
  const out = [];
  for (const i of lintCSS(text)) {
    if (partial && /дужка|дужку/i.test(i.msg)) continue;
    if (partial && /немає двокрапки/.test(i.msg) && !/«[a-z-]{3,}/i.test(i.msg)) continue;   // сміття від розпізнавання
    if (partial && /Невідома властивість/.test(i.msg) && !/Можливо/.test(i.msg)) continue;
    let msg = i.msg;
    const m = /Невідома властивість «([^»]+)»\. Можливо, ти мав на увазі «([^»]+)»/.exec(msg);
    let detail;
    if (m) { msg = `Невідома властивість «${m[1]}». Заміни на «${m[2]}»`; detail = `Що тут не так. Властивості «${m[1]}» у CSS немає. Схоже на друкарську помилку у «${m[2]}».\n\nЧому це ламає стиль. Браузер мовчки ігнорує невідомі властивості — стиль просто не застосується, і помилки ти не побачиш.\n\nЩо змінити. Напиши «${m[2]}».`; }
    if (/Не вистачає «;»/.test(msg)) { msg = 'Не вистачає «;» в кінці рядка. Додай крапку з комою після значення'; detail = 'Що тут не так. Кожне оголошення в CSS закінчується крапкою з комою. Тут її немає.\n\nЧому це ламає стиль. Браузер зліплює цей рядок із наступним в одне оголошення, не розуміє його, і ОБИДВА рядки можуть не спрацювати.\n\nЩо змінити. Допиши «;» після значення: color: red;'; }
    out.push({ line: i.line, msg, detail });
  }
  return out;
}

// ——————————————————— HTML ———————————————————
const HTML_ATTRS = ('href src alt class id style title type name value placeholder rel content charset lang width height target action method for min max step required disabled checked selected readonly colspan rowspan cols rows maxlength minlength pattern autofocus autocomplete multiple accept download role tabindex hidden draggable controls autoplay loop muted poster preload srcset sizes media async defer crossorigin integrity referrerpolicy loading viewport http-equiv label list form enctype novalidate open dir translate spellcheck contenteditable').split(' ');

export function checkHTML(text, { partial = false } = {}) {
  const issues = [];
  // вміст <script> і <style> не належить HTML: перевіряємо окремо
  const parts = [];
  const html = text.replace(/<(script|style)\b([^>]*)>([\s\S]*?)<\/\1>/gi, (all, tag, attrs, inner, off) => {
    const start = off + `<${tag}${attrs}>`.length;
    parts.push({ tag: tag.toLowerCase(), attrs, inner, startLine: lineOf(text, start) });
    return all.slice(0, `<${tag}${attrs}>`.length) + blank(inner) + `</${tag}>`;
  });
  const fullFile = /<html/i.test(text) && /<\/html>/i.test(text);
  for (const i of lintHTML(html)) {
    if (partial && !fullFile && /(не закритий|Зайвий закриваючий)/.test(i.msg)) continue;
    if (partial && /Невідомий тег/.test(i.msg) && !/Можливо/.test(i.msg)) continue;
    const um = /Невідомий тег <([\w-]+)>/.exec(i.msg);
    if (um && !/Можливо/.test(i.msg)) { const sg = suggest(um[1], [...TAGS]) || ({ dvi: 'div', dive: 'div', pragraph: 'p' }[um[1]]); issues.push({ line: i.line, msg: sg ? `Невідомий тег <${um[1]}>. Заміни на <${sg}>` : i.msg, detail: `Що тут не так. Тега <${um[1]}> у HTML не існує${sg ? ` — це друкарська помилка у <${sg}>` : ''}.\n\nЧому це ламає сторінку. Браузер не видасть помилки, а просто покаже невідомий тег як звичайний «пустий» елемент: без потрібних стилів і поведінки, а макет може поїхати.\n\nЩо змінити. ${sg ? `Заміни <${um[1]}> на <${sg}> (і закриваючий тег теж: </${sg}>).` : 'Перевір назву тега за списком на MDN.'}` }); continue; }
    const un = /Тег <(\w+)> не закритий/.exec(i.msg), ex = /Зайвий закриваючий тег <\/(\w+)>/.exec(i.msg);
    const detail = un ? `Що тут не так. Тег <${un[1]}> відкрито, але закриваючого </${un[1]}> немає.\n\nЧому це ламає сторінку. Браузер вирішить сам, де цей елемент закінчується, і наступні елементи можуть опинитись усередині нього — стилі й розташування блоків поїдуть.\n\nЩо змінити. Додай </${un[1]}> там, де елемент має закінчитись.`
      : ex ? `Що тут не так. Закриваючий тег </${ex[1]}> є, а відкриваючого <${ex[1]}> перед ним немає (або вони перемішані з іншими тегами).\n\nЩо змінити. Видали зайвий тег або додай відповідний відкриваючий. Теги мають закриватись у зворотному порядку: <b><i>текст</i></b>.` : undefined;
    issues.push({ line: i.line, msg: i.msg.replace(/Невідомий тег <(\w+)>\. Можливо, <(\w+)>\?/, 'Невідомий тег <$1>. Заміни на <$2>'), detail });
  }
  // помилки в назвах атрибутів
  for (const m of html.matchAll(/<([a-zA-Z][\w-]*)\b([^<>]*)>/g)) {
    for (const a of m[2].matchAll(/\s([a-zA-Z][\w:-]*)(?==|\s|$)/g)) {
      const name = a[1].toLowerCase();
      if (HTML_ATTRS.includes(name) || name.startsWith('data-') || name.startsWith('aria-') || name.startsWith('on') || name.startsWith('xml') || m[1].includes('-') || /^(svg|path|g|circle|rect|line|polygon)$/i.test(m[1])) continue;
      const sg = suggest(name, HTML_ATTRS);
      if (sg) issues.push({ line: lineOf(html, m.index), msg: `Атрибут «${name}» у <${m[1]}> написано з помилкою. Заміни на «${sg}»`, detail: `Що тут не так. Атрибута «${name}» не існує — схоже на друкарську помилку у «${sg}».\n\nЧому це ламає сторінку. Браузер мовчки ігнорує невідомі атрибути: наприклад, посилання з «hrf» замість «href» нікуди не веде, а картинка з «scr» не завантажиться.\n\nЩо змінити. Напиши «${sg}».` });
    }
  }
  if (!partial || fullFile) {
    if (!/<!doctype html/i.test(text)) issues.push({ line: 1, msg: 'Немає <!DOCTYPE html> на початку файлу. Додай його першим рядком' });
    if (!/<html[^>]*\blang=/i.test(text)) issues.push({ line: Math.max(1, lineOf(text, text.search(/<html/i) < 0 ? 0 : text.search(/<html/i))), msg: 'У <html> немає атрибута lang. Напиши <html lang="uk">' });
    if (!/<title>/i.test(text)) issues.push({ line: 1, msg: 'Немає <title> у <head>. Додай <title>Назва сторінки</title>' });
    if (!/name=["']viewport["']/i.test(text)) issues.push({ line: 1, msg: 'Немає <meta name="viewport" content="width=device-width, initial-scale=1"> — на телефоні сторінка виглядатиме погано' });
  }
  for (const m of html.matchAll(/<img\b(?![^>]*\balt=)[^>]*>/gi)) issues.push({ line: lineOf(html, m.index), msg: 'У <img> немає alt. Додай alt="опис картинки"', detail: 'Що тут не так. Атрибут alt — це текст замість картинки.\n\nНавіщо він. Якщо картинка не завантажиться, користувач побачить цей текст; людям із екранними читачами він розповідає, що на фото; пошуковики теж його читають.\n\nЩо змінити. <img src="a.png" alt="Бджілка у польоті">' });
  // вбудовані стилі та скрипти
  for (const p of parts) {
    if (p.tag === 'style') for (const i of checkCSS('\n'.repeat(p.startLine - 1) + p.inner, { partial })) issues.push(i);
    else if (!/\bsrc=/i.test(p.attrs) && !/type=["'](?!module|text\/javascript)/i.test(p.attrs)) for (const i of checkJS('\n'.repeat(p.startLine - 1) + p.inner, { partial })) issues.push(i);
  }
  return dedupe(issues.sort((a, b) => a.line - b.line));
}

// ——————————————————— загальне ———————————————————
export const LANG_NAMES = { python: 'Python', js: 'JavaScript', html: 'HTML', css: 'CSS' };

export function checkCode(text, lang, opts = {}) {
  if (lang === 'python') return checkPython(text, { indent: !opts.partial, ...opts });
  if (lang === 'js') return checkJS(text, opts);
  if (lang === 'html') return checkHTML(text, opts);
  if (lang === 'css') return checkCSS(text, opts);
  return [];
}
