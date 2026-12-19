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
    if (q) issues.push({ line: i + 1, msg: `Не закрито лапки (${q}) — додай такі самі лапки в кінці тексту` });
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

export function checkPython(text, { partial = false, indent = false } = {}) {
  const raw = text.replace(/\t/g, '    ').split('\n');
  const { out: lines, issues } = maskPython(raw);
  const add = (line, msg) => issues.push({ line, msg });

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
        add(i + 1, `Не закрито дужку «${b.c}» — додай «${{ '(': ')', '[': ']', '{': '}' }[b.c]}» в кінці рядка`);
        stack.length = before;
      }
    }
  });
  if (!partial) for (const b of stack) add(b.line, `Не закрито дужку «${b.c}» — додай «${{ '(': ')', '[': ']', '{': '}' }[b.c]}»`);

  // двокрапки, = в умові, print без дужок, else if
  lines.forEach((s, i) => {
    const t = s.trim();
    if (!t) return;
    const m = /^(if|elif|else|for|while|def|class|try|except|finally|with)\b/.exec(t);
    if (m && !colonAtDepth0(t) && !issues.some((x) => x.line === i + 1 && /дужк/.test(x.msg))) add(i + 1, `У кінці рядка з «${m[1]}» не вистачає двокрапки «:». Додай «:» наприкінці`);
    if (/^(if|elif|while)\b/.test(t) && hasAssignAtDepth0(t)) add(i + 1, 'В умові одна «=» — це присвоєння. Для порівняння пиши «==», наприклад: if x == 5:');
    if (/^else\s+if\b/.test(t)) add(i + 1, 'У Python пишуть «elif», а не «else if»');
    if (/^print\s+[^(=\s]/.test(t) || /^print\s*"/.test(t)) add(i + 1, 'У Python 3 print пишуть з дужками: print(...)');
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
      if (sg) add(i + 1, `У «${recv}» немає методу «${name}». Можливо, ти мав на увазі «${sg}»? Заміни на ${recv}.${sg}(...)`);
    }
    for (const m of s.matchAll(/(?<![\w.])([A-Za-z_]\w*)/g)) {
      const name = m[1];
      if (declared.has(name) || (star && !suggest(name, PY_BUILTINS))) continue;
      if (/^__\w+__$/.test(name)) continue;
      const key = i + ':' + name;
      if (reported.has(key)) continue;
      reported.add(key);
      const called = /^\s*\(/.test(s.slice(m.index + name.length));
      if (PY_ALIAS[name]) { add(i + 1, PY_ALIAS[name]); continue; }
      if (/^[A-Z]/.test(name) && !suggest(name, PY_BUILTINS.filter((x) => /^[A-Z]/.test(x)))) continue;   // схоже на клас з іншого місця
      const sg = suggest(name, pool);
      if (sg) { add(i + 1, `«${name}» — такого ${called ? 'виклику' : 'імені'} немає. Можливо, ти мав на увазі «${sg}»? Заміни «${name}» на «${sg}»`); continue; }
      if (name.length < 3) continue;
      if (called) add(i + 1, `Функції «${name}» немає: її не створено через def${partial ? ' (на екрані)' : ''} і це не вбудована функція Python. Перевір назву`);
      else add(i + 1, `«${name}» — невідоме ім'я${partial ? ' (якщо її не оголошено вище на екрані)' : ''}. Якщо це текст, візьми його в лапки: "${name}". Якщо це змінна — спершу створи її: ${name} = ...`);
    }
  });

  issues.sort((a, b) => a.line - b.line);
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
  if (/Unterminated string/.test(m)) return 'Не закрито лапки в тексті — додай таку саму лапку в кінці';
  if (/Unexpected end of input/.test(m)) return 'Код закінчується раніше, ніж треба: десь не вистачає закриваючої дужки «)», «}» або «]»';
  if (/already been declared/.test(m)) return `${m.replace("Identifier '", 'Змінну «').replace("' has already been declared", '» уже оголошено вище — прибери зайве const/let/var')}`;
  if (/Unexpected token/.test(m) || /Unexpected character/.test(m)) {
    const prev = lineOf(text, e.pos) > 1;
    const first = !/\S/.test(text.slice(text.lastIndexOf('\n', e.pos - 1) + 1, e.pos));
    return `Неочікуваний символ «${tok}»: перевір, чи не пропущено кому, дужку «)» або крапку з комою перед ним${first && prev ? ' (часто помилка на рядку вище)' : ''}`;
  }
  if (/Missing catch or finally/.test(m)) return 'Після try потрібен catch або finally';
  if (/Unterminated template/.test(m)) return 'Не закрито зворотні лапки ` у шаблонному рядку';
  if (/Unterminated regular expression/.test(m)) return 'Не закрито регулярний вираз';
  return `Синтаксична помилка: ${m}`;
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

export function checkJS(text, { partial = false } = {}) {
  const issues = [];
  let ast = null;
  const opts = { ecmaVersion: 'latest', locations: true, allowReturnOutsideFunction: true, allowAwaitOutsideFunction: true, allowHashBang: true, preserveParens: true };
  for (const sourceType of ['module', 'script']) {
    try { ast = acorn.parse(text, { ...opts, sourceType }); break; }
    catch (e) {
      if (sourceType === 'module' && /import|export|already been declared/.test(e.message) === false && !/'import' and 'export'/.test(e.message)) { /* пробуємо ще як звичайний скрипт */ }
      if (sourceType === 'script') {
        if (!(partial && /end of input|Unterminated template/.test(e.message))) issues.push({ line: e.loc?.line || 1, msg: jsMessage(e, text) });
      }
    }
  }
  if (!ast) return dedupe(issues);

  const declared = new Set(JS_GLOBALS);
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
      issues.push({ line: n.test.loc.start.line, msg: 'В умові одна «=» — це присвоєння. Для порівняння пиши «===», наприклад: if (x === 5)' });
    if (n.type === 'Identifier') {
      if (p && p.type === 'MemberExpression' && p.property === n && !p.computed) return;
      if (p && (p.type === 'Property' || p.type === 'MethodDefinition' || p.type === 'PropertyDefinition') && p.key === n && !p.computed && !p.shorthand) return;
      if (p && /^(Labeled|Break|Continue|MetaProperty)/.test(p.type)) return;
      if (declared.has(n.name)) return;
      const key = n.name + n.loc.start.line;
      if (seen.has(key)) return; seen.add(key);
      const sg = suggest(n.name, pool);
      if (sg) issues.push({ line: n.loc.start.line, msg: `«${n.name}» — такого імені немає. Можливо, ти мав на увазі «${sg}»? Заміни «${n.name}» на «${sg}»` });
      else if (!/^[A-Z]/.test(n.name) && n.name.length > 2) issues.push({ line: n.loc.start.line, msg: `«${n.name}» ніде не оголошено${partial ? ' (на екрані)' : ''}. Якщо це текст, візьми в лапки: "${n.name}"; якщо змінна — спершу створи: const ${n.name} = ...` });
    }
    if (n.type === 'MemberExpression' && !n.computed && n.property.type === 'Identifier') {
      const name = n.property.name, line = n.property.loc.start.line;
      const obj = n.object.type === 'Identifier' ? n.object.name : null;
      if (obj && JS_MEMBERS[obj] && !JS_MEMBERS[obj].includes(name)) {
        const sg = suggest(name, JS_MEMBERS[obj]);
        if (sg) issues.push({ line, msg: `У «${obj}» немає «${name}». Можливо, ти мав на увазі «${sg}»? Заміни на ${obj}.${sg}` });
      } else if (!JS_PROPS.includes(name) && !userNames.includes(name) && !userProps.has(name) && propCount[name] < 2 && name.length >= 5) {
        const low = JS_PROPS.find((x) => x.toLowerCase() === name.toLowerCase());
        const near = suggest(name, JS_PROPS);
        const sg = low || (near && osa(name.toLowerCase(), near.toLowerCase()) <= 1 ? near : null);
        if (sg) issues.push({ line, msg: `«.${name}» — схоже на помилку. Можливо, ти мав на увазі «.${sg}»? Заміни на .${sg}` });
      }
    }
  });
  return dedupe(issues.sort((a, b) => a.line - b.line));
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
    if (m) msg = `Невідома властивість «${m[1]}». Заміни на «${m[2]}»`;
    if (/Не вистачає «;»/.test(msg)) msg = 'Не вистачає «;» в кінці рядка. Додай крапку з комою після значення';
    out.push({ line: i.line, msg });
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
    if (um && !/Можливо/.test(i.msg)) { const sg = suggest(um[1], [...TAGS]) || ({ dvi: 'div', dive: 'div', pragraph: 'p' }[um[1]]); issues.push({ line: i.line, msg: sg ? `Невідомий тег <${um[1]}>. Заміни на <${sg}>` : i.msg }); continue; }
    issues.push({ line: i.line, msg: i.msg.replace(/Невідомий тег <(\w+)>\. Можливо, <(\w+)>\?/, 'Невідомий тег <$1>. Заміни на <$2>') });
  }
  // помилки в назвах атрибутів
  for (const m of html.matchAll(/<([a-zA-Z][\w-]*)\b([^<>]*)>/g)) {
    for (const a of m[2].matchAll(/\s([a-zA-Z][\w:-]*)(?==|\s|$)/g)) {
      const name = a[1].toLowerCase();
      if (HTML_ATTRS.includes(name) || name.startsWith('data-') || name.startsWith('aria-') || name.startsWith('on') || name.startsWith('xml') || m[1].includes('-') || /^(svg|path|g|circle|rect|line|polygon)$/i.test(m[1])) continue;
      const sg = suggest(name, HTML_ATTRS);
      if (sg) issues.push({ line: lineOf(html, m.index), msg: `Атрибут «${name}» у <${m[1]}> написано з помилкою. Заміни на «${sg}»` });
    }
  }
  if (!partial || fullFile) {
    if (!/<!doctype html/i.test(text)) issues.push({ line: 1, msg: 'Немає <!DOCTYPE html> на початку файлу. Додай його першим рядком' });
    if (!/<html[^>]*\blang=/i.test(text)) issues.push({ line: Math.max(1, lineOf(text, text.search(/<html/i) < 0 ? 0 : text.search(/<html/i))), msg: 'У <html> немає атрибута lang. Напиши <html lang="uk">' });
    if (!/<title>/i.test(text)) issues.push({ line: 1, msg: 'Немає <title> у <head>. Додай <title>Назва сторінки</title>' });
    if (!/name=["']viewport["']/i.test(text)) issues.push({ line: 1, msg: 'Немає <meta name="viewport" content="width=device-width, initial-scale=1"> — на телефоні сторінка виглядатиме погано' });
  }
  for (const m of html.matchAll(/<img\b(?![^>]*\balt=)[^>]*>/gi)) issues.push({ line: lineOf(html, m.index), msg: 'У <img> немає alt. Додай alt="опис картинки"' });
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
