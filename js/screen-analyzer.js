// Аналіз тексту, розпізнаного зі знімка екрана. Працює без ключа й інтернету:
// це правила, а не «розуміння» ШІ — тому помічник чесно каже, що міг помилитись.
import { lintHTML, lintCSS, plural } from './analyzer.js';

const NONE = (title, lines = []) => ({ kind: 'none', title, lines, emotion: 'confused' });

// Прибираємо номери рядків редактора («12  <div>»), запам'ятовуючи їх
function splitLines(text) {
  const out = [];
  text.split(/\r?\n/).forEach((raw, i) => {
    const m = /^\s*(\d{1,4})[\s|:.]{1,4}(.*)$/.exec(raw);
    const body = (m ? m[2] : raw).replace(/\s+$/, '');
    if (body.trim()) out.push({ n: m ? +m[1] : null, idx: i + 1, text: body });
  });
  return out;
}
const where = (l) => (l.n ? `рядок ${l.n}` : `${l.idx}-й рядок на екрані`);

export function analyzeScreenText(text, conf = 0) {
  const compact = (text || '').replace(/\s+/g, '');
  if (conf < 35 || compact.length < 30) {
    return NONE('Я не можу це проаналізувати.', ['На екрані майже немає тексту або коду — схоже на картинку, відео чи гру.', 'Відкрий код (HTML, CSS чи JS) і клікни на мене ще раз.']);
  }
  const lines = splitLines(text);
  const codey = lines.filter((l) => /[{}<>;=()[\]]|^\s*(function|const|let|var|import|def|class|return|if|for)\b/.test(l.text));
  if (codey.length / Math.max(lines.length, 1) < 0.25) {
    return { kind: 'text', title: 'Тут більше схоже на звичайний текст, не на код.', lines: [`Я прочитав приблизно ${lines.length} ${plural(lines.length, 'рядок', 'рядки', 'рядків')}, але коду там небагато.`, 'Покажи мені файл із кодом — я пошукаю помилки.'], emotion: 'confused' };
  }

  // розкладаємо рядки за мовами
  const html = [], css = [], js = [];
  let inCss = false;
  for (const l of lines) {
    const t = l.text.trim();
    if (/<\/?[a-zA-Z!][^>]*/.test(t)) { html.push(l); if (/<style\b/i.test(t)) inCss = true; if (/<\/style>/i.test(t)) inCss = false; continue; }
    if (/^[^;:]*\{\s*$/.test(t) && !/\b(function|if|for|while|else|=>)\b/.test(t)) { css.push(l); inCss = true; continue; }
    if (inCss && /^\}/.test(t)) { css.push(l); inCss = false; continue; }
    if (inCss || /^[a-z-]{3,}\s*:\s*[^;]*;?$/i.test(t)) {
      if (/^[a-z-]{3,}\s*:/i.test(t) || inCss) { css.push(l); continue; }
    }
    if (/\b(function|const|let|var|console\.|=>|document\.|return)\b/.test(t)) js.push(l);
  }

  const found = [];
  if (html.length) found.push('HTML');
  if (css.length) found.push('CSS');
  if (js.length) found.push('JavaScript');
  if (!found.length) found.push('код');

  const problems = [];
  const hint = (arr, issueLine, msg) => problems.push(`${where(arr[issueLine - 1] || arr[0])}: ${msg}`);

  if (html.length) {
    const fullFile = /<html/i.test(text) && /<\/html>/i.test(text);
    for (const i of lintHTML(html.map((l) => l.text).join('\n'))) {
      if (!fullFile && /(не закритий|Зайвий закриваючий)/.test(i.msg)) continue;    // на екрані видно лише шматок
      if (/Невідомий тег/.test(i.msg) && !/Можливо/.test(i.msg)) continue;            // схоже на помилку розпізнавання
      hint(html, i.line, i.msg);
    }
  }
  if (css.length) {
    for (const i of lintCSS(css.map((l) => l.text).join('\n'))) {
      if (/дужка|дужку/i.test(i.msg)) continue;
      if (/немає двокрапки/.test(i.msg) && !/«[a-z-]{3,}/i.test(i.msg)) continue;       // сміття від розпізнавання                                        // видно не весь файл
      if (/Невідома властивість/.test(i.msg) && !/Можливо/.test(i.msg)) continue;
      hint(css, i.line, i.msg);
    }
  }
  for (const l of js) {
    if (/\bif\s*\([^)=!<>]*[^=!<>]=[^=][^)]*\)/.test(l.text)) problems.push(`${where(l)}: в умові if одна «=» — це присвоєння; для порівняння потрібно «===»`);
    if (/\bvar\s/.test(l.text)) problems.push(`${where(l)}: краще писати let або const замість var`);
  }
  const uniq = [...new Set(problems.filter(Boolean))].slice(0, 5);
  const seen = `Бачу ${found.join(' і ')} (${lines.length} ${plural(lines.length, 'рядок', 'рядки', 'рядків')}).`;
  const caveat = 'Я читаю текст зі знімка, тож можу помилитися — перевір самостійно.';

  if (uniq.length) {
    return { kind: 'code', title: `${seen} Знайшов ${uniq.length} ${plural(uniq.length, 'підозру', 'підозри', 'підозр')}:`, lines: [...uniq, caveat], emotion: 'sad' };
  }
  return { kind: 'code', title: `${seen} Помилок за моїми правилами не бачу!`, lines: ['Гарна робота. Але я перевіряю лише типові помилки, тож запусти код і подивись, як він працює.', caveat], emotion: 'happy' };
}
