// Розпізнавання тексту зі знімка екрана — повністю на цьому комп'ютері, без ключа й інтернету.
const path = require('path');
const { layoutCode } = require('./ocr-layout');
const fs = require('fs');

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
  let sum = 0;
  const step = 16;
  let cnt = 0;
  for (let i = 0; i < bmp.length; i += 4 * step) { sum += (bmp[i] + bmp[i + 1] + bmp[i + 2]) / 3; cnt++; }
  const dark = sum / cnt < 110;
  for (let i = 0; i < bmp.length; i += 4) {
    let g = (bmp[i] * 0.114 + bmp[i + 1] * 0.587 + bmp[i + 2] * 0.299);
    if (dark) g = 255 - g;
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

async function readOnce(w, img, nativeImage, factor) {
  const png = prepare(img, nativeImage, factor);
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
  const a = await readOnce(w, img, nativeImage, 1);
  if (!a.code || !a.code.region) return { ...a, code: null, code2: null };     // редактора з номерами рядків не знайдено — це не код
  // область у координатах оригіналу: перший прохід був у масштабі base/w0
  const w0 = img.getSize().width;
  const k = (w0 < 2400 ? Math.min(w0 * 2, 3200) : w0) / w0;
  const r = a.code.region;
  const region = { x0: r.x0 / k, y0: r.y0 / k, x1: r.x1 / k, y1: r.y1 / k };
  let c1 = null, c2 = null;
  try {
    await w.setParameters({ tessedit_pageseg_mode: '6' });
    c1 = await readRegion(w, img, nativeImage, region, 3);
    c2 = await readRegion(w, img, nativeImage, region, 2.4);
  } catch { /* лишимо перший прохід */ } finally {
    try { await w.setParameters({ tessedit_pageseg_mode: '3' }); } catch { /* ignore */ }
  }
  return { text: a.text, conf: a.conf, code: c1 || a.code, code2: c2 || (c1 ? a.code : null) };
}

async function shutdown() { if (worker) { try { await worker.terminate(); } catch { /* ignore */ } worker = null; } }

module.exports = { recognize, shutdown };
