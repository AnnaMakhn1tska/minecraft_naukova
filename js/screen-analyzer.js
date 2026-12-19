// Аналіз тексту, розпізнаного зі знімка екрана. Працює без ключа й інтернету:
// це правила, а не «розуміння» ШІ — тому помічник чесно каже, що міг помилитись.
import { plural } from './analyzer.js';
import { checkCode, LANG_NAMES } from './code-check.js';

const NONE = (title, lines = []) => ({ kind: 'none', title, lines, emotion: 'confused' });
const CAVEAT = 'Я читаю текст зі знімка, тож можу помилитися — перевір самостійно.';

// Прибираємо номери рядків редактора («12  <div>»), запам'ятовуючи їх
function splitLines(text) {
  const out = [];
  text.split(/\r?\n/).forEach((raw, i) => {
    const m = /^\s*(\d{1,4})[\s|:.]{1,4}(.*)$/.exec(raw);
    const body = (m ? m[2] : raw).replace(/\s+$/, '');
    if (body.trim()) out.push({ n: m ? +m[1] : null, idx: i + 1, text: body });
  });
  // якщо є ряд послідовних номерів — це справжній код у редакторі; решту (провідник, вкладки) відкидаємо
  const numbered = out.filter((l) => l.n !== null);
  if (numbered.length >= 3) {
    let best = [], cur = [];
    for (const l of numbered) {
      if (cur.length && l.n > cur[cur.length - 1].n && l.n - cur[cur.length - 1].n <= 4) cur.push(l);   // пропуски — порожні рядки
      else { if (cur.length > best.length) best = cur; cur = [l]; }
    }
    if (cur.length > best.length) best = cur;
    if (best.length >= 3) { const set = new Set(best); return out.filter((l) => set.has(l)); }
  }
  return out;
}
const where = (l) => (l.n ? `Рядок ${l.n}` : `${l.idx}-й рядок на екрані`);

// Розпізнавання часто плутає ' і " наприкінці тексту: 'abc" → 'abc'
function fixQuotes(t) {
  const sq = (t.match(/'/g) || []).length, dq = (t.match(/"/g) || []).length;
  if (sq % 2 === 1 && dq % 2 === 1) {
    const first = t.search(/['"]/);
    const q1 = t[first], other = q1 === "'" ? '"' : "'";
    const k = t.lastIndexOf(other);
    if (k > first) return t.slice(0, k) + q1 + t.slice(k + 1);
  }
  return t;
}

// Мова кожного рядка
function classify(lines) {
  const groups = { html: [], css: [], script: [] };
  let inCss = false, last = 'script';
  for (const l of lines) {
    const t = l.text.trim();
    let k = null;
    if ((/^<[!/]?[a-zA-Z]/.test(t) || /<\/[a-zA-Z][\w-]*>/.test(t)) && />/.test(t)) { k = 'html'; if (/<style\b/i.test(t)) inCss = true; if (/<\/style>/i.test(t)) inCss = false; }
    else if (/^[^=();]*\{\s*$/.test(t) && !/\b(function|if|for|while|else|try|catch|switch|class|do)\b|=>/.test(t)) { k = 'css'; inCss = true; }
    else if (inCss && /^\}/.test(t)) { k = 'css'; inCss = false; }
    else if (inCss && /^[a-z-]{3,}\s*:\s*\S/i.test(t)) k = 'css';
    else if (/^[a-z-]{3,}\s*:\s*[^=(]+;\s*$/i.test(t) && !/\b(print|return|let|const|var)\b/.test(t) && !/^(http|https):/i.test(t)) k = 'css';
    l.k = k || last;
    if (k) last = k;
    groups[l.k].push(l);
  }
  return groups;
}

function scriptLang(lines) {
  let py = 0, js = 0;
  for (const l of lines) {
    const t = l.text.trim();
    if (/^(def|class|elif|import|from)\b|^\s*(if|for|while|else|try|except|with)\b.*:\s*$|\bprint\(|\binput\(|\b(int|str|float|len|range)\(|^#|\bNone\b|\bTrue\b|\bFalse\b|\bself\b/.test(t)) py++;
    if (/\b(const|let|var|function)\b|=>|console\.|document\.|===|!==|;\s*$|\bnull\b|\bundefined\b|\{\s*$/.test(t)) js++;
  }
  return py >= js ? 'python' : 'js';
}

const kindOf = (msg) => /не схожий на код/.test(msg) ? 'junk'
  : /випадкових літер/.test(msg) ? 'junk'
  : /ніде не оголошено|такого імені немає|невідоме ім/.test(msg) ? 'name'
  : /Очікується відступ|завжди (хибна|істинна)|Недосяжний|чекає .* аргумент/.test(msg) ? 'strict'
  : 'struct';      // лапки, дужки, двокапка, print без дужок, else if, «=» в умові тощо — помилки будови коду

const isGib = (t) => { const w = t.trim(); return /^[A-Za-z]{8,}$/.test(w) && ((w.match(/[aeiouyAEIOUY]/g) || []).length / w.length < 0.3 || /[a-z][A-Z][a-z]*[A-Z]/.test(w)); };   // слово з випадкових літер у рядку — це теж «код із помилкою», а не звичайний текст
const glyphQuote = (t) => { const sq = (t.match(/'/g) || []).length, dq = (t.match(/"/g) || []).length; return t.replace(/[®©™]/g, sq % 2 ? "'" : dq % 2 ? '"' : '$&'); };
// червона хвиля під текстом часто читається як «{» замість «(» — виправляємо лише очевидний випадок: слово{ ... ) без «}»
const fixParen = (t) => (/\w\{/.test(t) && /\)/.test(t) && !/\}/.test(t) ? t.replace(/(\w)\{\(?/, (m, a) => a + '(') : t);
const toRows = (codeRows) => codeRows.filter((r) => r.text.trim())
  .map((r) => ({ n: r.n, idx: r.n, conf: r.conf, text: fixParen(fixQuotes(glyphQuote(r.text.replace(/\s+[|¦]+\s*$/, '').replace(/^\s*[|¦]+\s+/, '').replace(/[‘’‛′`´]/g, "'").replace(/[“”„″‟]/g, '"')).replace(/™/g, '"'))).replace(/\b([A-Z][A-Z0-9]+) ([A-Z][A-Z0-9]+)\b/g, '$1_$2') }));   // розпізнавання часто губить «_» у константах

// Шукає помилки в рядках; повертає { found, problems }
function scan(lines, fromEditor) {
  // файл видно від першого рядка й він короткий (екран не заповнений) — значить, кінець коду теж на екрані, тож «не закрито дужку» можна перевіряти
  const eofOk = fromEditor && lines.length > 0 && lines[0].n === 1 && lines.length < 25;
  const g = classify(lines);
  const found = [], problems = [];
  const run = (arr, lang) => {
    if (!arr.length || (arr.length < 2 && lang !== 'html' && !fromEditor)) return;
    found.push(LANG_NAMES[lang]);
    let res = [];
    try { res = checkCode(arr.map((l) => l.text).join('\n'), lang, { partial: true, eofOk }); } catch (e) { return; }
    if (!fromEditor) res = res.filter((i) => /випадкових літер|В умові одна/.test(i.msg));   // без редактора на знімку багато стороннього тексту (провідник, вкладки) — показуємо лише найпевніше
    for (const i of res) {
      if (/«\|»|«¦»/.test(i.msg)) continue;      // «|» розпізнавання плутає з «[», «l», «1» — такі помилки не показуємо
      const l = arr[Math.min(Math.max(i.line, 1), arr.length) - 1];
      let kind = kindOf(i.msg);
      if (kind === 'name' && /^\s*[A-Za-z_$][\w$]*\s*;?\s*$/.test(l.text)) kind = 'junk';     // рядок із єдиного невідомого слова — це майже завжди помилка
      problems.push({ order: l.idx, kind, msg: i.msg, conf: l.conf, rowText: l.text, shaky: /\S {3,}\S/.test(l.text) || /[|¦]/.test(l.text) || (l.conf !== undefined && l.conf < 85), where: where(l), detail: i.detail ? `${where(l)}.\n\n${i.detail}` : undefined });
    }
  };
  run(g.html, 'html');
  run(g.css, 'css');
  run(g.script, g.script.length ? scriptLang(g.script) : 'js');
  return { found, problems };
}

export function analyzeScreenText(text, conf = 0, codeRows = null, codeRows2 = null, marks = []) {
  // головним беремо те прочитання, де розпізнано більше коду
  const size = (r) => (r ? r.reduce((n, x) => n + x.text.trim().length, 0) : 0);
  if (codeRows2 && size(codeRows2) > size(codeRows)) [codeRows, codeRows2] = [codeRows2, codeRows];
  const hasEditor = !!(codeRows && codeRows.filter((r) => r.text.trim()).length >= 1);
  const NOT_CODE = (why) => ({ kind: 'text', title: 'Це не код — я з таким не працюю.', lines: [why, 'Відкрий файл із кодом (HTML, CSS, JavaScript чи Python), щоб у редакторі були видні номери рядків, і клікни на мене ще раз.'], emotion: 'confused' });
  if (conf < 35) return NONE('Я не можу це проаналізувати.', ['Текст на екрані майже не розпізнається — схоже на картинку, відео чи гру.', 'Відкрий код і клікни на мене ще раз.']);
  if (!codeRows) return NOT_CODE('Я не бачу на екрані редактора коду (колонки з номерами рядків). Імена файлів, термінал, переписку чи звичайний текст я не перевіряю.');
  if (!hasEditor) return { kind: 'code', title: 'Редактор бачу, але файл порожній — перевіряти нічого.', lines: ['Напиши трохи коду й клікни на мене ще раз.'], emotion: 'neutral' };
  // беремо лише редактор: без провідника, вкладок, назви документа й термінала
  const lines = toRows(codeRows);
  const fromEditor = true;
  const codey = lines.filter((l) => /[{}<>;=()[\]:"']|^\s*(function|const|let|var|import|def|class|return|if|for|else|elif|while|print|console)\b/.test(l.text) || isGib(l.text));
  if (!codey.length || (lines.length >= 3 && codey.length / lines.length < 0.25) || (lines.length < 3 && lines.length && codey.length / lines.length < 0.5)) {
    return NOT_CODE('У відкритому файлі я бачу звичайний текст, а не код.');
  }

  let { found, problems } = scan(lines, fromEditor);
  // Друге прочитання: помилка має бути в обох — інакше це, скоріш за все, вигадка розпізнавання
  let confirmed = false;
  if (fromEditor && codeRows2 && codeRows2.filter((r) => r.text.trim()).length >= 1) {
    const rowsB = toRows(codeRows2);
    const b = scan(rowsB, true).problems;
    const kA = new Set(problems.map((p) => p.order + ':' + p.kind)), kB = new Set(b.map((p) => p.order + ':' + p.kind));
    const seenA = new Set(lines.map((r) => r.n)), seenB = new Set(rowsB.map((r) => r.n));
    // «сміття» і помилки будови коду (лапки, дужки, двокрапка…): достатньо одного прочитання, якщо друге або теж їх бачить, або цей рядок не розпізнало.
    // Вигадані імена («не оголошено») — лише коли їх бачать обидва прочитання: саме так виникають хибні помилки.
    const strong = (k) => /:(prose|junk|struct)$/.test(k);
    const ok = (p) => { const k = p.order + ':' + p.kind; return kA.has(k) && kB.has(k) && !(p.kind === 'struct' && /\S {3,}\S/.test(p.rowText || '')); };
    const okOne = (p, mine, other, seenOther) => { const k = p.order + ':' + p.kind; return strong(k) && mine.has(k) && (other.has(k) || !seenOther.has(p.order)) && !(p.kind === 'struct' && p.shaky); };
    const fromA = problems.filter((p) => ok(p) || okOne(p, kA, kB, seenB)).map((p) => ({ ...p, single: !ok(p) && p.kind === 'struct' }));
    const have = new Set(fromA.map((p) => p.order + ':' + p.kind));
    const fromB = b.filter((p) => !have.has(p.order + ':' + p.kind) && okOne(p, kB, kA, seenA)).map((p) => ({ ...p, single: p.kind === 'struct' }));
    problems = [...fromA, ...fromB];
    confirmed = true;
  }
  const withText = problems.map((p) => ({
    ...p,
    text: `${p.where}: ${p.msg}${!confirmed && p.conf !== undefined && p.conf < 75 ? ' (рядок розпізнано нечітко — можливо, там написано інакше)' : ''}${(!confirmed || p.single) && fromEditor && p.kind === 'struct' && /^(Неочікуваний символ|Не закрито лапки|Синтаксична помилка|Код закінчується|Після числа)/.test(p.msg) ? ' Якщо в тебе тут усе правильно — я могла неточно розпізнати якийсь символ (лапку, крапку, дужку)' : ''}`,
  }));
  // підкреслення VS Code (за кольором): додаємо ті, що не збігаються з уже знайденими помилками
  const rowText = new Map(lines.map((r) => [r.n, r.text.trim()]));
  const haveRows = new Set(withText.map((p) => p.where && (/\d+/.exec(p.where) || [])[0]));
  const seenVs = new Set();
  for (const m of marks || []) {
    const key = m.n + m.color; if (seenVs.has(key)) continue; seenVs.add(key);
    if (haveRows.has(String(m.n))) continue;
    const t = rowText.get(m.n);
    const red = m.color === 'red';
    withText.push({ order: m.n, kind: 'vs', where: `Рядок ${m.n}`, text: `Рядок ${m.n}: VS Code ${red ? 'підкреслив це червоним — там помилка' : 'підкреслив це жовтим — там попередження'}${t ? ` («${t.length > 40 ? t.slice(0, 40) + '…' : t}»)` : ''}.`, detail: `Рядок ${m.n}.\n\nЦе не моє здогадування, а підказка самого редактора: хвиляста лінія ${red ? 'червона — це помилка' : 'жовта — це попередження'}. Наведи курсор на підкреслене місце, і VS Code покаже точну причину.` });
  }
  const uniq = [...new Map(withText.sort((a, b) => a.order - b.order).map((p) => [p.text, p])).values()].slice(0, 12);
  const items = uniq.map((p) => ({ text: p.text, detail: p.detail }));
  const seen = found.length ? `Бачу ${found.join(' і ')}.` : 'Бачу код, але не можу визначити мову.';
  const noEditor = !fromEditor ? 'Я не бачу номерів рядків редактора, тому можу пропустити помилки. Відкрий файл у редакторі з номерами рядків.' : null;
  if (uniq.length) {
    return { kind: 'code', title: `${seen} Знайшов ${uniq.length} ${plural(uniq.length, 'помилку', 'помилки', 'помилок')}:`, lines: [...uniq.map((p) => p.text), CAVEAT], items: [...items, { text: CAVEAT }], emotion: 'sad' };
  }
  return { kind: 'code', title: `${seen} Помилок за моїми правилами не бачу!`, lines: [...(noEditor ? [noEditor] : []), 'Але я перевіряю лише типові помилки, тож запусти код і подивись, як він працює.', CAVEAT], emotion: noEditor ? 'confused' : 'happy' };
}
