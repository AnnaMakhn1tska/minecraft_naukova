// Шукає хвилясті підкреслення VS Code за кольором (червоні — помилки, жовті — попередження) у ділянці редактора.
// Це не залежить від розпізнавання тексту, тож працює навіть коли OCR помилився.
function classify(r, g, b) {
  if (r > 170 && g < 115 && b < 115 && r - g > 80) return 1;                    // червоний #f14c4c
  if (r > 140 && b < 100 && r - b > 90 && g > r * 0.75 && g < r * 1.05) return 2;          // жовтий #cca700
  return 0;
}

// rows: [{n, cy}] у координатах знімка; lineH — висота рядка; region — {x0,y0,x1,y1}
function detect(img, rows, lineH, region) {
  const { width, height } = img.getSize();
  const bmp = img.toBitmap();
  const x0 = Math.max(0, Math.floor(region.x0)), x1 = Math.min(width, Math.ceil(region.x1));
  const y0 = Math.max(0, Math.floor(region.y0)), y1 = Math.min(height, Math.ceil(region.y1));
  const out = [];
  const seen = new Set();
  for (const row of rows) {
    const ya = Math.max(y0, Math.floor(row.cy - lineH * 0.2)), yb = Math.min(y1, Math.ceil(row.cy + lineH * 0.62));
    for (const cls of [1, 2]) {
      // у кожному стовпчику рядка шукаємо піксель потрібного кольору в нижній частині рядка (там підкреслення)
      const cols = [];
      for (let x = x0; x < x1; x++) {
        let hit = false;
        for (let y = ya; y < yb && !hit; y++) { const i = (y * width + x) * 4; if (classify(bmp[i + 2], bmp[i + 1], bmp[i]) === cls) hit = true; }
        cols.push(hit);
      }
      // зв'язні відрізки (хвиля має дрібні розриви)
      let start = -1, gap = 0, cnt = 0;
      const flush = (end) => {
        if (start >= 0 && end - start >= 8 && cnt >= 6) {
          const key = row.n + ':' + cls + ':' + Math.round((x0 + start) / 6);
          if (!seen.has(key)) { seen.add(key); out.push({ n: row.n, color: cls === 1 ? 'red' : 'yellow', x0: x0 + start, x1: x0 + end }); }
        }
        start = -1; cnt = 0; gap = 0;
      };
      for (let i = 0; i < cols.length; i++) {
        if (cols[i]) { if (start < 0) start = i; cnt++; gap = 0; }
        else if (start >= 0 && ++gap > 3) flush(i - gap + 1);
      }
      flush(cols.length);
    }
  }
  return out;
}
module.exports = { detect };
