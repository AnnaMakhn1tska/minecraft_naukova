// Розпізнавання тексту зі знімка екрана — повністю на цьому комп'ютері, без ключа й інтернету.
const path = require('path');
const { layoutCode } = require('./ocr-layout');
const fs = require('fs');
const { detect } = require('./squiggles');

let worker = null;
let loading = null;
const unpack = (p) => p.replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep);

function dataDir(lang) {
  const base = path.dirname(require.resolve(`@tesseract.js-data/${lang}/package.json`));
  return unpack(path.join(base, '4.0.0_best_int'));
}

async function getWorker(cacheDir) {
  if (worker) return worker;
  if (loading) return loading;
  loading = (async () => {
    const { createWorker } = require('tesseract.js');
    const eng = dataDir('eng');
    const ukr = dataDir('ukr');
    const langDir = path.join(cacheDir, 'lang');
    fs.mkdirSync(langDir, { recursive: true });
    for (const [code, dir] of [['eng', eng], ['ukr', ukr]]) {
      const dst = path.join(langDir, `${code}.traineddata.gz`);
      if (!fs.existsSync(dst)) fs.copyFileSync(path.join(dir, `${code}.traineddata.gz`), dst);
    }
    const w = await createWorker(['eng', 'ukr'], 1, {
      langPath: langDir, gzip: true, cachePath: langDir,
      workerPath: unpack(require.resolve('tesseract.js/src/worker-script/node/index.js')),
      corePath: unpack(path.dirname(require.resolve('tesseract.js-core/package.json'))),
    });
    worker = w;
    return w;
  })();
  try { return await loading; } finally { loading = null; }
}

// bitmap: BGRA з nativeImage.toBitmap(); готуємо сірий PNG-буфер (темні теми інвертуємо)
function prepare(img, nativeImage, factor = 1, absWidth = 0) {
  // дрібний текст коду краще читається, якщо збільшити знімок (так, наприклад, «$» не плутається з «5»)
  const w0 = img.getSize().width;
  const base = w0 < 2400 ? Math.min(w0 * 2, 3200) : w0;
  const target = absWidth || Math.round(base * factor);
  if (target !== w0) img = img.resize({ width: target, quality: 'best' });
  const { width, height } = img.getSize();
  const bmp = img.toBitmap();
  const out = Buffer.alloc(width * height * 4);
  // Кольоровий текст редактора (фіолетові «if/else», зелені коментарі) у звичайних відтінках сірого виходить блідим і читається погано.
  // Тому беремо найяскравіший канал (темна тема) або найтемніший (світла), розтягуємо контраст між фоном і текстом і робимо текст насиченим.
  const n = width * height;
  let sum = 0;
  for (let i = 0; i < bmp.length; i += 4 * 16) sum += (bmp[i] + bmp[i + 1] + bmp[i + 2]) / 3;
  const dark = sum / (bmp.length / 64) < 110;
  const v = new Uint8Array(n), hist = new Uint32Array(256);
  for (let i = 0, j = 0; j < n; i += 4, j++) {
    const m = dark ? Math.max(bmp[i], bmp[i + 1], bmp[i + 2]) : 255 - Math.min(bmp[i], bmp[i + 1], bmp[i + 2]);
    v[j] = m; hist[m]++;
  }
  // виділений рядок редактора (світла смуга на всю ширину) тримає фон вище звичайного — вирівнюємо фон кожного рядка пікселів за його медіаною
  const base0 = (() => { const h = new Uint32Array(256); for (let j = 0; j < n; j += 7) h[v[j]]++; let c = 0; const t = n / 7 * 0.3; for (let k = 0; k < 256; k++) { c += h[k]; if (c >= t) return k; } return 0; })();
  for (let y = 0; y < height; y++) {
    const h = new Uint32Array(256); const o = y * width;
    for (let x = 0; x < width; x += 2) h[v[o + x]]++;
    let c = 0, med = 0; for (let k = 0; k < 256; k++) { c += h[k]; if (c >= width / 4) { med = k; break; } }
    const lift = med - base0;
    if (lift > 6) for (let x = 0; x < width; x++) v[o + x] = Math.max(base0, v[o + x] - lift);
  }
  for (let j = 0; j < n; j++) { hist[v[j]] = 0; }
  hist.fill(0); for (let j = 0; j < n; j++) hist[v[j]]++;
  const pct = (q) => { let c = 0; const t = n * q; for (let k = 0; k < 256; k++) { c += hist[k]; if (c >= t) return k; } return 255; };
  const bg = pct(0.3), hi = Math.max(pct(0.997), bg + 1);
  for (let i = 0, j = 0; j < n; i += 4, j++) {
    const st = Math.min(1, Math.max(0, (v[j] - bg) / (hi - bg)));
    const g = 255 - Math.pow(st, 0.6) * 255;      // темний текст на світлому тлі
    out[i] = out[i + 1] = out[i + 2] = g; out[i + 3] = 255;
  }
  return nativeImage.createFromBitmap(out, { width, height }).toPNG();
}

function toWords(data) {
  const words = [];
  for (const b of data.blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || []) for (const wd of l.words || []) {
    if (wd.text && wd.text.trim()) words.push({ t: wd.text, x0: wd.bbox.x0, y0: wd.bbox.y0, x1: wd.bbox.x1, y1: wd.bbox.y1, c: wd.confidence });
  }
  return words;
}

async function readOnce(w, img, nativeImage, factor, absWidth = 0) {
  const png = prepare(img, nativeImage, factor, absWidth);
  const { data } = await w.recognize(png, {}, { blocks: true, text: true });
  let code = null;
  try { code = layoutCode(toWords(data)); } catch { code = null; }
  return { text: data.text || '', conf: Math.round(data.confidence || 0), code };
}

// Читає лише ділянку редактора (її знайшов перший прохід) у більшому масштабі й режимі «суцільний блок тексту» — так код читається набагато точніше
async function readRegion(w, img, nativeImage, region, scale) {
  const { width, height } = img.getSize();
  const x = Math.max(0, Math.floor(region.x0)), y = Math.max(0, Math.floor(region.y0));
  const rect = { x, y, width: Math.min(width - x, Math.ceil(region.x1 - region.x0)), height: Math.min(height - y, Math.ceil(region.y1 - region.y0)) };
  if (rect.width < 40 || rect.height < 10) return null;
  const crop = img.crop(rect);
  const target = Math.min(Math.round(rect.width * scale), 3600);
  const png = prepare(crop, nativeImage, 1, target);
  const { data } = await w.recognize(png, {}, { blocks: true, text: true });
  try { return layoutCode(toWords(data)); } catch { return null; }
}

// 1) читаємо весь екран, щоб знайти редактор (колонку номерів рядків);
// 2) двічі перечитуємо саме ділянку коду в різному масштабі. Це довше, зате точніше; код і code2 — два незалежні прочитання.
async function recognize(img, nativeImage, cacheDir) {
  const w = await getWorker(cacheDir);
  const w0 = img.getSize().width;
  // 1) пошук редактора: на великому екрані достатньо рідного розміру, на малому збільшуємо; якщо не знайшли — пробуємо ще раз удвічі більшим
  let a = null, k = 1;
  for (const target of [w0 >= 1600 ? w0 : Math.min(w0 * 1.6, 2800), Math.min(w0 * 2, 3200)]) {
    const t = Math.round(target);
    const cur = await readOnce(w, img, nativeImage, 1, t);
    const n = cur.code && cur.code.region ? cur.code.length : 0;
    if (!a || n > (a.code && a.code.region ? a.code.length : 0)) { a = cur; k = t / w0; }
    if (n >= 3) break;                      // знайшли редактор із кількома рядками — досить; інакше (немає або лише 1–2 рядки) пробуємо більший масштаб
  }
  if (!a.code || !a.code.region) return { ...a, code: null, code2: null };     // редактора з номерами рядків не знайдено — це не код
  const r = a.code.region;
  const region = { x0: r.x0 / k, y0: r.y0 / k, x1: r.x1 / k, y1: r.y1 / k };
  // на першому проході знайшовся лише 1–2 рядки (дрібний шрифт, номери не розпізнались) — розширюємо ділянку вниз: решту рядків знайде точніший прохід
  // перший прохід часто бачить лише верх файлу (бліді номери нижче не розпізнались) — тож завжди читаємо ділянку до низу екрана й на 60 % ширини, щоб не втратити рядки внизу й довгі рядки
  { const H0 = img.getSize().height, W0 = img.getSize().width; region.y1 = Math.max(region.y1, H0); region.x1 = Math.max(region.x1, region.x0 + (W0 - region.x0) * 0.6); }
  let c1 = null, c2 = null;
  try {
    await w.setParameters({ tessedit_pageseg_mode: '6' });
    c1 = await readRegion(w, img, nativeImage, region, 3);
    c2 = await readRegion(w, img, nativeImage, region, 2.4);
  } catch { /* лишимо перший прохід */ } finally {
    try { await w.setParameters({ tessedit_pageseg_mode: '3' }); } catch { /* ignore */ }
  }
  let marks = [];
  try {
    const ref = a.code.find((r) => r.cy !== undefined);
    const lh = (ref && ref.lh ? ref.lh : 20 * k) / k;
    const ns = [...a.code, ...(c1 || []), ...(c2 || [])].map((r) => r.n);
    const nmin = Math.min(...ns), nmax = Math.max(...ns);
    const rows = [];
    if (ref) for (let n = nmin; n <= nmax; n++) rows.push({ n, cy: ref.cy / k + (n - ref.n) * lh });     // номери рядків підряд, крок — висота рядка
    if (rows.length) marks = detect(img, rows, lh, region);
  } catch { marks = []; }
  return { text: a.text, conf: a.conf, code: c1 || a.code, code2: c2 || (c1 ? a.code : null), marks };
}

async function shutdown() { if (worker) { try { await worker.terminate(); } catch { /* ignore */ } worker = null; } }

module.exports = { recognize, shutdown };
