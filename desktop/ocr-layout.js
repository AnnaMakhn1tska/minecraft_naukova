// Знаходить на знімку сам редактор коду: колонку номерів рядків і текст праворуч від неї.
// Усе інше (провідник, вкладки, термінал) відкидається, щоб не вважати його кодом.
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };

function layoutCode(words) {
  const cw = median(words.filter((w) => w.t.length >= 3 && w.c > 60).map((w) => (w.x1 - w.x0) / w.t.length)) || 8;
  const nums = [];
  for (const w of words) {
    const m = /^(\d{1,4})([^\w\s]*)$/.exec(w.t.trim());
    if (m) nums.push({ ...w, n: +m[1], rest: m[2], x1: m[2] ? w.x0 + m[1].length * cw : w.x1 });   // «12)» — це номер 12 і символ «}»
  }
  if (nums.length < 3) return null;

  // колонки з номерами: вирівняні по правому краю
  nums.sort((a, b) => a.x1 - b.x1);
  const cols = [];
  for (const w of nums) {
    const c = cols.find((k) => Math.abs(k.x1 - w.x1) <= 10);
    if (c) c.items.push(w); else cols.push({ x1: w.x1, items: [w] });
  }
  let best = [];
  for (const c of cols) {
    const it = c.items.sort((a, b) => a.y0 - b.y0);
    // найдовша послідовність: номер росте, рядок рухається вниз
    let cur = [];
    for (const w of it) {
      const last = cur[cur.length - 1];
      if (last && w.n > last.n && w.n - last.n <= 4) cur.push(w);
      else { if (cur.length > best.length) best = cur; cur = [w]; }
    }
    if (cur.length > best.length) best = cur;
  }
  if (best.length < 3) return null;

  const gaps = [];
  for (let i = 1; i < best.length; i++) gaps.push((best[i].y0 - best[i - 1].y0) / (best[i].n - best[i - 1].n));
  const lineH = median(gaps) || 20;
  if (lineH < 8) return null;
  const used = new Set(best);
  const gutterRight = Math.max(...best.map((g) => g.x1));


  const rows = best.map((g) => {
    const cy = (g.y0 + g.y1) / 2;
    const ws = words.filter((w) => !used.has(w) && Math.abs((w.y0 + w.y1) / 2 - cy) <= lineH * 0.45 && w.x0 >= gutterRight + 2).sort((a, b) => a.x0 - b.x0);
    return { n: g.n, ws, rest: g.rest };
  });
  const codeLeft = Math.min(...rows.filter((r) => r.ws.length).map((r) => r.ws[0].x0), Infinity);
  const out = rows.map((r) => {
    let text = '', conf = 100;
    if (r.ws.length) {
      for (const w of r.ws) {
        const col = Math.max(0, Math.round((w.x0 - codeLeft) / cw));
        text += col - text.length >= 3 ? ' '.repeat(col - text.length) + w.t : (text ? ' ' : '') + w.t;   // відступ — лише коли він справді великий
      }
      conf = Math.round(r.ws.reduce((s, w) => s + w.c, 0) / r.ws.length);
    }
    if (r.rest) text += (text ? ' ' : '') + r.rest;
    return { n: r.n, text, conf };
  });
  return out;
}

module.exports = { layoutCode };
