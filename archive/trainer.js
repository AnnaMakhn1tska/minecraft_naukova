// Тренажер HTML/CSS з миттєвою автоматичною перевіркою.
import { LESSONS } from './lessons.js';
import { lintCSS, lintHTML, formatIssues } from './analyzer.js';

const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } },
};

const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

function buildDoc(html, css) {
  return `<!doctype html><html lang="uk"><head><meta charset="utf-8"><style>
body{font-family:system-ui,"Segoe UI",sans-serif;margin:16px;color:#222}
</style><style>${css}</style></head><body>${html}</body></html>`;
}

export function initTrainer(root, hooks = {}) {
  let idx = Math.min(store.get('bee.lesson', 0), LESSONS.length - 1);
  const done = new Set(store.get('bee.done', []));
  let tab = 'html';
  let runId = 0;
  let last = { results: [], issues: [], allOk: false };
  const attempts = {};

  root.innerHTML = `
    <div class="trainer">
      <aside class="t-side">
        <h3>Уроки</h3>
        <div class="t-progress"><div class="t-progress-bar"></div></div>
        <div class="t-progress-text"></div>
        <ol class="t-list"></ol>
      </aside>
      <section class="t-main">
        <header class="t-head">
          <span class="chip t-topic"></span>
          <h2 class="t-title"></h2>
        </header>
        <div class="t-theory"></div>
        <div class="t-task"><b>Завдання:</b> <span class="t-task-text"></span></div>
        <div class="t-cols">
          <div class="t-editor">
            <div class="t-tabs">
              <button data-tab="html" class="active">HTML</button>
              <button data-tab="css">CSS</button>
              <span class="t-spacer"></span>
              <button class="t-reset" title="Почати спочатку">↺ Скинути</button>
            </div>
            <textarea class="t-code" data-lang="html" spellcheck="false" autocomplete="off" autocapitalize="off"></textarea>
            <textarea class="t-code" data-lang="css" spellcheck="false" autocomplete="off" autocapitalize="off" hidden></textarea>
            <div class="t-lint" aria-live="polite"></div>
          </div>
          <div class="t-right">
            <div class="t-preview-wrap"><div class="t-label">Результат</div><iframe class="t-preview" sandbox="allow-same-origin" title="Результат"></iframe></div>
            <div class="t-checks">
              <div class="t-label">Автоперевірка</div>
              <ul class="t-check-list"></ul>
              <div class="t-actions">
                <button class="btn t-check">Перевірити</button>
                <button class="btn ghost t-solution" disabled>Розв'язок</button>
                <button class="btn t-next" hidden>Далі →</button>
              </div>
              <div class="t-banner" hidden></div>
            </div>
          </div>
        </div>
      </section>
      <iframe class="t-hidden" sandbox="allow-same-origin" title="" aria-hidden="true" tabindex="-1"></iframe>
    </div>`;

  const $ = (s) => root.querySelector(s);
  const $$ = (s) => [...root.querySelectorAll(s)];
  const areas = { html: $('.t-code[data-lang="html"]'), css: $('.t-code[data-lang="css"]') };
  const preview = $('.t-preview');
  const hidden = $('.t-hidden');
  const lesson = () => LESSONS[idx];
  const key = (l, lang) => `bee.code.${l.id}.${lang}`;

  function renderList() {
    const ol = $('.t-list');
    ol.innerHTML = '';
    LESSONS.forEach((l, i) => {
      const li = document.createElement('li');
      li.innerHTML = `<button class="${i === idx ? 'active' : ''} ${done.has(l.id) ? 'done' : ''}"><span class="t-num">${done.has(l.id) ? '✓' : i + 1}</span><span><small>${l.topic}</small>${esc(l.title)}</span></button>`;
      li.firstChild.addEventListener('click', () => openLesson(i));
      ol.appendChild(li);
    });
    const n = done.size;
    $('.t-progress-bar').style.width = (n / LESSONS.length) * 100 + '%';
    $('.t-progress-text').textContent = `Пройдено ${n} з ${LESSONS.length}`;
  }

  function openLesson(i) {
    idx = i;
    store.set('bee.lesson', i);
    const l = lesson();
    $('.t-topic').textContent = l.topic;
    $('.t-title').textContent = `${i + 1}. ${l.title}`;
    $('.t-theory').innerHTML = l.theory;
    $('.t-task-text').textContent = l.task;
    areas.html.value = store.get(key(l, 'html'), l.html);
    areas.css.value = store.get(key(l, 'css'), l.css);
    attempts[l.id] = attempts[l.id] || 0;
    setTab(l.css === '' && l.html === '' ? 'html' : (l.id.startsWith('h') || l.id === 'list-link' ? 'html' : 'css'));
    $('.t-banner').hidden = true;
    $('.t-next').hidden = true;
    updateSolutionBtn();
    renderList();
    schedule(0);
  }

  function setTab(t) {
    tab = t;
    $$('.t-tabs button[data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === t));
    areas.html.hidden = t !== 'html';
    areas.css.hidden = t !== 'css';
  }

  function updateSolutionBtn() {
    const b = $('.t-solution');
    const n = attempts[lesson().id] || 0;
    b.disabled = n < 3 && !done.has(lesson().id);
    b.title = b.disabled ? 'Розв\'язок відкриється після 3 спроб «Перевірити»' : '';
  }

  // ——— перевірка ———
  function renderIn(frame, doc, width) {
    return new Promise((res) => {
      frame.style.width = width + 'px';
      frame.onload = () => res(frame);
      frame.srcdoc = doc;
    });
  }
  function makeCtx(frame) {
    const doc = frame.contentDocument, win = frame.contentWindow;
    return {
      doc, win,
      q: (s) => doc.querySelector(s),
      qa: (s) => [...doc.querySelectorAll(s)],
      cs: (el, p) => (el ? win.getComputedStyle(el).getPropertyValue(p) : ''),
    };
  }

  async function runChecks() {
    const my = ++runId;
    const l = lesson();
    const html = areas.html.value, css = areas.css.value;
    store.set(key(l, 'html'), html);
    store.set(key(l, 'css'), css);

    const doc = buildDoc(html, css);
    preview.srcdoc = doc;

    const issues = [
      ...lintHTML(html).map((i) => ({ ...i, lang: 'HTML' })),
      ...lintCSS(css).map((i) => ({ ...i, lang: 'CSS' })),
    ];

    const results = l.checks.map(() => false);
    const widths = [...new Set(l.checks.map((c) => c.at || 800))];
    for (const w of widths) {
      await renderIn(hidden, doc, w);
      if (my !== runId) return null; // вже є новіший запуск
      const ctx = makeCtx(hidden);
      l.checks.forEach((c, i) => {
        if ((c.at || 800) !== w) return;
        try { results[i] = !!c.test(ctx); } catch { results[i] = false; }
      });
    }
    if (my !== runId) return null;
    const allOk = results.every(Boolean);
    last = { results, issues, allOk };
    renderResults();
    if (allOk && !done.has(l.id)) {
      done.add(l.id);
      store.set('bee.done', [...done]);
      renderList();
      updateSolutionBtn();
      hooks.onSolved?.(l, idx);
    }
    return last;
  }

  function renderResults() {
    const l = lesson();
    const ul = $('.t-check-list');
    ul.innerHTML = '';
    let firstFail = true;
    l.checks.forEach((c, i) => {
      const ok = last.results[i];
      const li = document.createElement('li');
      li.className = ok ? 'ok' : 'fail';
      let html = `<span class="t-mark">${ok ? '✓' : '✗'}</span><span>${esc(c.text)}`;
      if (!ok) {
        if (firstFail) { html += `<em class="t-hint">💡 ${esc(c.hint)}</em>`; firstFail = false; }
        else html += `<button class="t-hint-btn" type="button">підказка</button>`;
      }
      li.innerHTML = html + '</span>';
      const btn = li.querySelector('.t-hint-btn');
      if (btn) btn.addEventListener('click', () => { btn.outerHTML = `<em class="t-hint">💡 ${esc(c.hint)}</em>`; });
      ul.appendChild(li);
    });

    const lint = $('.t-lint');
    if (last.issues.length) {
      lint.hidden = false;
      lint.innerHTML = `<b>Знайдено помилки в коді:</b><ul>${last.issues.slice(0, 5).map((i) => `<li><span class="chip">${i.lang}</span> рядок ${i.line}: ${esc(i.msg)}</li>`).join('')}</ul>`;
    } else lint.hidden = true;

    const banner = $('.t-banner');
    if (last.allOk) {
      banner.hidden = false;
      banner.className = 't-banner ok';
      banner.textContent = '✓ Усе правильно! Урок пройдено.';
      $('.t-next').hidden = idx >= LESSONS.length - 1;
    } else {
      banner.hidden = true;
      $('.t-next').hidden = true;
    }
    hooks.onState?.({ lesson: l, ...last });
  }

  let timer = null;
  function schedule(ms = 350) { clearTimeout(timer); timer = setTimeout(runChecks, ms); }

  // ——— події ———
  Object.values(areas).forEach((a) => {
    a.addEventListener('input', () => schedule());
    a.addEventListener('keydown', (e) => {
      if (e.key === 'Tab') {
        e.preventDefault();
        const s = a.selectionStart;
        a.setRangeText('  ', s, a.selectionEnd, 'end');
        schedule();
      }
    });
  });
  $$('.t-tabs button[data-tab]').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab)));
  $('.t-reset').addEventListener('click', () => {
    if (!confirm('Почати цей урок спочатку? Твій код буде замінено початковим.')) return;
    const l = lesson();
    areas.html.value = l.html; areas.css.value = l.css;
    schedule(0);
  });
  $('.t-check').addEventListener('click', async () => {
    const l = lesson();
    attempts[l.id] = (attempts[l.id] || 0) + 1;
    updateSolutionBtn();
    const r = await runChecks();
    if (r && !r.allOk) hooks.onCheckFail?.(l, r);
    if (r && r.allOk) hooks.onCheckOk?.(l, r);
  });
  $('.t-solution').addEventListener('click', () => {
    if (!confirm('Показати розв\'язок? Твій код у цьому уроці буде замінено.')) return;
    const l = lesson();
    if (l.solution.html != null) areas.html.value = l.solution.html;
    areas.css.value = l.solution.css;
    schedule(0);
  });
  $('.t-next').addEventListener('click', () => openLesson(Math.min(idx + 1, LESSONS.length - 1)));

  openLesson(idx);

  return {
    // Для помічника: що не так у коді просто зараз
    async analyze() {
      const r = (await runChecks()) || last;
      const l = lesson();
      const lines = [];
      lines.push(...formatIssues(r.issues, 4).map((s) => '✗ ' + s));
      l.checks.forEach((c, i) => { if (!r.results[i]) lines.push(`Ще не виконано: ${c.text}`); });
      const firstFail = l.checks.find((c, i) => !r.results[i]);
      if (firstFail) lines.push('💡 ' + firstFail.hint);
      return {
        ok: r.allOk,
        title: r.allOk ? 'Усе правильно! Молодець!' : `Урок «${l.title}»: ще є над чим попрацювати`,
        lines: r.allOk ? [] : lines,
        code: `HTML:\n${areas.html.value}\n\nCSS:\n${areas.css.value}`,
        task: l.task,
      };
    },
    get current() { return lesson(); },
  };
}
