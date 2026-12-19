// Розпізнавання тексту зі знімка екрана — повністю на цьому комп'ютері, без ключа й інтернету.
const path = require('path');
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
function prepare(img, nativeImage) {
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

async function recognize(img, nativeImage, cacheDir) {
  const w = await getWorker(cacheDir);
  const png = prepare(img, nativeImage);
  const { data } = await w.recognize(png);
  return { text: data.text || '', conf: Math.round(data.confidence || 0) };
}

async function shutdown() { if (worker) { try { await worker.terminate(); } catch { /* ignore */ } worker = null; } }

module.exports = { recognize, shutdown };
