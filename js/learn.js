// Навчання на сайті: тест до → гра «Змійка» (бджілка перевіряє код) → тест після → результати.
import { checkCode } from './code-check.js';
import { PetPreview } from './pet-engine.js';
import { QUESTIONS, LIKERT, FEEDBACK_LIKERT, TOPICS, STEPS, STARTER, FULL_SOLUTION } from './learn-data.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const KEY = 'bee-learn-v1';
const PHASES = ['intro', 'pre', 'game', 'post', 'result'];

// ——— стан (зберігається в цьому браузері) ———
const blank = () => ({ id: 'P-' + Math.random().toString(36).slice(2, 7).toUpperCase(), code: '', exp: '0', consent: false, phase: 'intro', pet: 'bee',
  startedAt: Date.now(), pre: null, post: null, game: { step: 0, done: [], stats: [], source: STARTER, ms: 0, checks: 0, runs: 0, issuesSeen: 0, kinds: {}, events: [] }, feedback: null });
let S;
try { S = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { S = null; }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* приватний режим — працюємо без збереження */ } };
let hasSaved = !!(S && S.consent && S.phase !== 'intro');
if (!S) S = blank();
try { S.pet = localStorage.getItem('bee-kind') || S.pet || 'bee'; } catch { /* ignore */ }

// ——— етапи ———
function go(ph) {
  S.phase = ph; save();
  const page = ph === 'pre' || ph === 'post' ? 'test' : ph;
  $$('.phase').forEach((m) => { m.hidden = m.id !== 'ph-' + page; });
  const idx = PHASES.indexOf(ph);
  $$('#phases li').forEach((li) => { const i = PHASES.indexOf(li.dataset.ph); li.classList.toggle('on', i === idx); li.classList.toggle('done', i < idx); });
  window.scrollTo(0, 0);
  if (ph === 'pre' || ph === 'post') renderTest(ph);
  if (ph === 'game') startGame();
  if (ph === 'result') renderResult();
}

// ——— вступ ———
const consent = $('#in-consent'), begin = $('#btn-begin');
consent.addEventListener('change', () => { begin.disabled = !consent.checked; });
begin.addEventListener('click', () => { if (hasSaved) S = { ...blank(), pet: S.pet }; S.code = $('#in-code').value.trim(); S.exp = $('#in-exp').value; S.consent = true; S.startedAt = Date.now(); go('pre'); });
if (hasSaved) { const r = $('#btn-resume'); r.hidden = false; r.addEventListener('click', () => go(S.phase)); }

// ——— тест ———
const seeded = (str) => { let h = 2166136261; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 10000) / 10000; }; };
const shuffled = (arr, seed) => { const r = seeded(seed), a = arr.map((x, i) => [x, i]); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
let curTest = 'pre', testStart = 0;

function likertHTML(items, name) {
  return items.map((it) => `<div class="likert"><span>${esc(it.text)}</span><span class="scale" role="radiogroup" aria-label="${esc(it.text)}">${[1, 2, 3, 4, 5].map((v) => `<label><input type="radio" name="${name}-${it.id}" value="${v}"><span>${v}</span></label>`).join('')}</span><span class="scale-cap"><span>1 — зовсім ні</span><span>5 — так, цілком</span></span></div>`).join('');
}
function renderTest(ph) {
  curTest = ph; testStart = Date.now();
  $('#test-title').textContent = ph === 'pre' ? 'Тест перед навчанням' : 'Тест після навчання';
  $('#test-lead').textContent = ph === 'pre'
    ? 'Відповідай чесно й не підглядай — нічого страшного, якщо чогось не знаєш. Обери «Не знаю», якщо не впевнена(-ий). Це не оцінка, а точка відліку.'
    : 'Це ті самі питання, що й на початку (варіанти відповідей перемішано). Відповідай без підказок.';
  const qs = QUESTIONS.map((q, n) => {
    const opts = shuffled([...q.options, 'Не знаю'], q.id + ph).map(([text, orig]) => ({ text, orig }));
    const idk = opts.filter((o) => o.orig === q.options.length), rest = opts.filter((o) => o.orig !== q.options.length);
    return `<div class="q" data-q="${q.id}"><fieldset><legend><span class="qn">Питання ${n + 1} з ${QUESTIONS.length}</span>${esc(q.q)}</legend>${q.code ? `<pre>${esc(q.code)}</pre>` : ''}${[...rest, ...idk].map((o) => `<label class="opt"><input type="radio" name="${q.id}" value="${o.orig}"><span>${esc(o.text)}</span></label>`).join('')}</fieldset></div>`;
  }).join('');
  $('#test-form').innerHTML = qs;
  let extra = `<h3>Самооцінка</h3>${likertHTML(LIKERT, 'lk')}`;
  if (ph === 'post') extra += `<h3>Твій відгук</h3>${likertHTML(FEEDBACK_LIKERT, 'fb')}
    <label class="field">Що ти зрозуміла(-в) з цього навчання? Своїми словами.<textarea id="fb-open1" rows="3"></textarea></label>
    <label class="field">Що було найскладніше або незрозуміле? Що б ти змінила(-в)?<textarea id="fb-open2" rows="3"></textarea></label>`;
  $('#test-extra').innerHTML = extra;
  $('#test-status').hidden = true;
  $('#btn-test-done').textContent = ph === 'pre' ? 'Далі → гра' : 'Показати результат';
}
$('#btn-test-done').addEventListener('click', () => {
  const ph = curTest, ans = {}, miss = [];
  $$('.q').forEach((el) => { const v = el.querySelector('input:checked'); el.classList.toggle('missing', !v); if (v) ans[el.dataset.q] = +v.value; else miss.push(el.dataset.q); });
  const lk = {}; const lkItems = ph === 'post' ? [...LIKERT.map((l) => ['lk', l]), ...FEEDBACK_LIKERT.map((l) => ['fb', l])] : LIKERT.map((l) => ['lk', l]);
  lkItems.forEach(([p, it]) => { const v = document.querySelector(`input[name="${p}-${it.id}"]:checked`); if (v) lk[it.id] = +v.value; });
  const st = $('#test-status');
  if (miss.length || Object.keys(lk).length < lkItems.length) {
    st.hidden = false; st.textContent = miss.length ? `Ще не відповіла(-в) на питань: ${miss.length}. Вони підсвічені червоним.` : 'Заповни, будь ласка, і шкали самооцінки (1–5).';
    ($('.q.missing') || $('.likert')).scrollIntoView({ block: 'center' }); return;
  }
  const score = QUESTIONS.filter((q) => ans[q.id] === q.correct).length;
  const rec = { ans, lk, score, ms: Date.now() - testStart, at: Date.now() };
  if (ph === 'pre') { S.pre = rec; save(); go('game'); }
  else { S.post = rec; S.feedback = { open1: ($('#fb-open1') || {}).value || '', open2: ($('#fb-open2') || {}).value || '' }; save(); go('result'); }
});

// ——— гра ———
const ta = $('#code'), gutter = $('#gutter'), bubble = $('#bubble');
let pet = null, gameInit = false, stepStarted = 0, hintsUsed = {}, errLines = new Set(), liveT = 0;

function startGame() {
  const G = S.game;
  ta.value = G.source || STARTER;
  stepStarted = Date.now();
  renderStep(); drawGutter(); liveCheck();
  if (!gameInit) { gameInit = true; initMascot(); setInterval(() => { if (S.phase === 'game') { S.game.ms += 1000; if (S.game.ms % 10000 === 0) save(); } }, 1000); }
  $('#btn-finish').hidden = G.done.length < STEPS.length;
  runGame(true);
  if (!G.welcome) { G.welcome = 1; say({ title: 'Привіт! Я перевірю твій код 🐝', items: [{ text: 'Читай завдання зліва, пиши код у редакторі посередині.' }, { text: 'Натисни «Перевірити» або клікни на мене — я покажу ВСІ помилки одразу й поясню кожну.' }] }, 'happy'); }
}
function initMascot() {
  const cv = $('#mascot-cv'); bubble.classList.add(S.pet === 'axolotl' ? 'axolotl' : 'bee'); bubble.classList.remove(S.pet === 'axolotl' ? 'bee' : 'axolotl');
  try { pet = new PetPreview(cv, S.pet === 'axolotl' ? 'axolotl' : 'bee'); pet.init().catch(() => fallbackMascot()); } catch { fallbackMascot(); }
  $('#mascot').addEventListener('mouseenter', () => { try { pet.setHover(true); } catch { /* ignore */ } });
  $('#mascot').addEventListener('mouseleave', () => { try { pet.setHover(false); } catch { /* ignore */ } });
  $('#mascot').addEventListener('click', () => check(true));
}
function fallbackMascot() { const b = $('#mascot'); b.innerHTML = `<img alt="" src="assets/thumb-${S.pet === 'axolotl' ? 'axolotl' : 'bee'}.png" style="width:100%;height:100%;object-fit:contain">`; }
function emote(e) { try { pet.pet.emote(e, 3); } catch { /* ignore */ } }

function say({ title, items = [], dots = false }, emotion) {
  bubble.hidden = false; bubble.classList.toggle('dots', dots);
  const li = items.map((it, i) => `<li>${esc(it.text)}${it.detail ? `<button class="more-btn" data-i="${i}" aria-expanded="false">Докладніше ▾</button><div class="more" id="more-${i}" hidden>${esc(it.detail)}</div>` : ''}</li>`).join('');
  bubble.innerHTML = `<button class="x" aria-label="Закрити">✕</button><strong>${esc(title)}</strong>${li ? `<ul>${li}</ul>` : ''}`;
  $('.x', bubble).onclick = () => { bubble.hidden = true; };
  $$('.more-btn', bubble).forEach((b) => b.onclick = () => { const m = $('#more-' + b.dataset.i, bubble); m.hidden = !m.hidden; b.textContent = m.hidden ? 'Докладніше ▾' : 'Менше ▴'; b.setAttribute('aria-expanded', String(!m.hidden)); });
  if (emotion) emote(emotion);
  bubble.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function renderStep() {
  const G = S.game, st = STEPS[Math.min(G.step, STEPS.length - 1)];
  $('#steps').innerHTML = STEPS.map((_, i) => `<span class="${G.done.includes(i) ? 'ok' : ''} ${i === G.step ? 'cur' : ''}" data-i="${i}" role="button" tabindex="0" aria-label="Крок ${i + 1}">${i + 1}</span>`).join('');
  $$('#steps span').forEach((sp) => { const go1 = () => { const i = +sp.dataset.i; if (i <= Math.max(G.step, ...G.done.map((d) => d + 1))) { G.step = i; stepStarted = Date.now(); renderStep(); } }; sp.onclick = go1; sp.onkeydown = (e) => { if (e.key === 'Enter') go1(); }; });
  $('#st-title').textContent = `Крок ${G.step + 1}. ${st.title}`;
  $('#st-goal').textContent = st.goal; $('#st-task').textContent = st.task;
  $('#st-hint').hidden = true; $('#st-sol').hidden = true; $('#btn-insert').hidden = true;
}
const stat = () => { const G = S.game; return (G.stats[G.step] ||= { ms: 0, checks: 0, hints: 0, sols: 0, issues: 0 }); };
$('#btn-h1').onclick = () => { stat().hints++; hintBox(STEPS[S.game.step].hint1); };
$('#btn-h2').onclick = () => { stat().hints++; hintBox(STEPS[S.game.step].hint2); };
$('#btn-sol').onclick = () => { stat().sols++; const s = $('#st-sol'); s.textContent = STEPS[S.game.step].example; s.hidden = false; $('#btn-insert').hidden = false; save(); };
$('#btn-insert').onclick = () => { const s = STEPS[S.game.step].example; const marker = new RegExp(`(// КРОК ${S.game.step + 1}[^\\n]*\\n)`); ta.value = marker.test(ta.value) ? ta.value.replace(marker, `$1${s}\n`) : ta.value + '\n' + s + '\n'; onEdit(); };
function hintBox(t) { const h = $('#st-hint'); h.hidden = false; h.textContent = '💡 ' + t; save(); }
$('#btn-reset').onclick = () => { if (confirm('Стерти весь код і почати заново?')) { ta.value = STARTER; onEdit(); } };

// відео вантажимо лише коли людина розгорне блок (так сторінка швидша й без зайвих запитів)
$('#video-box').addEventListener('toggle', (e) => { const f = $('#video'); if (e.target.open && !f.src) f.src = f.dataset.src; });

// редактор: номери рядків, Tab, жива перевірка
function drawGutter() {
  const n = ta.value.split('\n').length;
  gutter.innerHTML = Array.from({ length: n }, (_, i) => (errLines.has(i + 1) ? `<span class="err">${i + 1}</span>` : i + 1)).join('\n');
  gutter.scrollTop = ta.scrollTop;
}
ta.addEventListener('scroll', () => { gutter.scrollTop = ta.scrollTop; });
ta.addEventListener('keydown', (e) => { if (e.key === 'Tab') { e.preventDefault(); const s = ta.selectionStart; ta.setRangeText('  ', s, ta.selectionEnd, 'end'); onEdit(); } });
function onEdit() { S.game.source = ta.value; save(); errLines = new Set(); drawGutter(); clearTimeout(liveT); liveT = setTimeout(liveCheck, 1200); }
ta.addEventListener('input', onEdit);
function analyze(code) { let r = []; try { r = checkCode(code, 'js', {}); } catch { r = []; } const seen = new Set(); return r.filter((i) => { const k = i.line + '|' + i.msg; if (seen.has(k)) return false; seen.add(k); return true; }).sort((a, b) => a.line - b.line); }
function liveCheck() {
  const r = analyze(ta.value), lv = $('#live');
  const code = ta.value.replace(/\/\/.*$/gm, '').trim();
  const empty = code.length < 5 || ta.value === STARTER;
  lv.className = 'live ' + (empty ? '' : r.length ? 'bad' : 'good');
  lv.textContent = empty ? '🐝 жду твого коду' : r.length ? `🐝 бачу помилок: ${r.length} — натисни «Перевірити»` : '🐝 помилок поки не бачу';
}

const kindOfMsg = (m) => /дужк|лапк|двокрап|«;»|Неочікуваний|Синтаксична|закінчується|крапк/i.test(m) ? 'синтаксис' : /ніде не оголошено|немає імені|такого імені|випадкових/i.test(m) ? 'імена' : /const|завжди|Недосяжний|ділення|«=»|умов/i.test(m) ? 'логіка' : 'інше';

async function check(fromClick) {
  const G = S.game, code = ta.value;
  G.checks++; stat().checks++;
  say({ title: 'читаю твій код…', dots: true });
  emote('confused');
  await new Promise((r) => setTimeout(r, 700));
  const issues = analyze(code);
  errLines = new Set(issues.map((i) => i.line)); drawGutter();
  G.issuesSeen += issues.length; stat().issues += issues.length;
  issues.forEach((i) => { const k = kindOfMsg(i.msg); G.kinds[k] = (G.kinds[k] || 0) + 1; });
  G.events.push({ t: Date.now(), step: G.step + 1, type: 'check', n: issues.length, click: !!fromClick });
  const live = $('#live'); void live;
  if (issues.length) {
    const n = issues.length, w = n % 10 === 1 && n % 100 !== 11 ? 'помилку' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'помилки' : 'помилок';
    say({ title: `Знайшла ${n} ${w}:`, items: [...issues.slice(0, 12).map((i) => ({ text: `Рядок ${i.line}: ${i.msg}`, detail: i.detail ? `Рядок ${i.line}.\n\n${i.detail}` : undefined })), { text: 'Виправ їх і натисни «Перевірити» ще раз. Я бачу не все, тож і сама пробуй запустити гру.' }] }, 'sad');
    save(); liveCheck(); return;
  }
  const st = STEPS[G.step], miss = st.check(code);
  if (miss.length) {
    say({ title: `Помилок у коді не бачу, але в кроці ${G.step + 1} ще бракує:`, items: miss.map((m) => ({ text: m })) }, 'confused');
    save(); liveCheck(); return;
  }
  // крок виконано
  if (!G.done.includes(G.step)) { G.done.push(G.step); stat().ms += Date.now() - stepStarted; }
  G.events.push({ t: Date.now(), step: G.step + 1, type: 'step-done' });
  runGame();
  if (G.done.length >= STEPS.length) {
    $('#btn-finish').hidden = false;
    say({ title: 'Ура, гра готова! 🎉', items: [{ text: 'Усі 6 кроків виконано й помилок я не бачу. Пограй у свою змійку праворуч.' }, { text: 'Коли награєшся — натисни «Я закінчила гру» під полем, і ми пройдемо тест ще раз.' }] }, 'happy');
  } else {
    const next = Math.min(STEPS.length - 1, STEPS.findIndex((_, i) => !G.done.includes(i)));
    say({ title: `Крок ${G.step + 1} виконано! 🎉`, items: [{ text: `Помилок не бачу. Переходимо до кроку ${next + 1}: «${STEPS[next].title}».` }] }, 'happy');
    G.step = next; stepStarted = Date.now(); renderStep();
  }
  save(); liveCheck();
}
$('#btn-check').onclick = () => check(false);

// запуск гри в ізольованому iframe, помилки виконання ловимо й пояснюємо
function explainRuntime(msg, line) {
  let m;
  const where = line > 0 ? `Рядок ${line}: ` : '';
  if ((m = /^(?:Uncaught )?ReferenceError: (\w+) is not defined/.exec(msg))) return { text: `${where}Змінну «${m[1]}» не оголошено`, detail: `Що тут не так. Під час запуску JavaScript дійшов до «${m[1]}» і не знайшов такої змінної чи функції.\n\nЧому це ламає код. Виконання зупиняється на цьому рядку — усе, що нижче, не спрацює.\n\nЩо змінити. Перевір написання (великі й малі літери мають значення) або оголоси: let ${m[1]} = …;` };
  if (/Assignment to constant/.test(msg)) return { text: `${where}Змінну, оголошену через const, змінювати не можна`, detail: 'Заміни const на let там, де оголошуєш цю змінну.' };
  if (/Cannot read properties of null/.test(msg)) return { text: `${where}Елемент не знайдено на сторінці (null)`, detail: 'Схоже, getElementById шукає елемент із неправильним id. Для гри id має бути "game": document.getElementById("game").' };
  if (/is not a function/.test(msg)) return { text: `${where}Це не функція: ${msg.replace(/^(Uncaught )?TypeError: /, '')}`, detail: 'Перевір назву методу — найчастіше це друкарська помилка (регістр літер, наприклад getElementByID замість getElementById) або зайві/пропущені дужки.' };
  if (/Unexpected|Invalid or unexpected|missing \)|SyntaxError/.test(msg)) return { text: `${where}Синтаксична помилка: ${msg.replace(/^(Uncaught )?SyntaxError: /, '')}`, detail: 'Схоже на незакриті дужки чи лапки, зайвий символ або пропущену кому. Подивись на цей рядок і на рядок вище.' };
  return { text: `${where}${msg}`, detail: 'Це повідомлення видав браузер під час запуску гри.' };
}
const frame = $('#game');
function runGame(silent) {
  const code = ta.value, G = S.game; G.runs++;
  const head = '<!doctype html><meta charset="utf-8"><body style="margin:0;background:#1b2a1b"><canvas id="game" width="400" height="400" style="width:100%;height:100%;display:block;background:#1b2a1b"></canvas><script>\nwindow.alert=function(m){parent.postMessage({t:"alert",m:String(m)},"*")};\nwindow.addEventListener("error",function(e){parent.postMessage({t:"err",m:e.message,l:e.lineno},"*")});\nwindow.addEventListener("message",function(e){if(e.data&&e.data.t==="key")document.dispatchEvent(new KeyboardEvent("keydown",{key:e.data.key}))});\n<\/script><script>\n';
  const off = head.split('\n').length - 1;
  frame.dataset.off = off;
  frame.srcdoc = head + code.replace(/<\/script/gi, '<\\/script') + '\n<\/script>';
  $('#gscore').textContent = 'Гра запущена — клікни на поле й тисни стрілки';
  if (!silent) G.events.push({ t: Date.now(), type: 'run' });
}
$('#btn-run').onclick = () => { runGame(); frame.focus(); };
window.addEventListener('message', (e) => {
  if (e.source !== frame.contentWindow || !e.data) return;
  if (e.data.t === 'alert') { $('#gscore').textContent = e.data.m; }
  if (e.data.t === 'err') {
    const line = e.data.l - (+frame.dataset.off || 0), ex = explainRuntime(e.data.m, line);
    S.game.events.push({ t: Date.now(), type: 'runtime-error', msg: e.data.m.slice(0, 80) }); S.game.kinds['виконання'] = (S.game.kinds['виконання'] || 0) + 1; save();
    say({ title: 'Гра зупинилась із помилкою:', items: [ex] }, 'sad');
  }
});
window.addEventListener('keydown', (e) => {
  if (S.phase !== 'game' || !/^Arrow/.test(e.key) || /TEXTAREA|INPUT|SELECT/.test((document.activeElement || {}).tagName || '')) return;
  e.preventDefault(); try { frame.contentWindow.postMessage({ t: 'key', key: e.key }, '*'); } catch { /* ignore */ }
});

$('#btn-finish').onclick = () => { stat().ms += Date.now() - stepStarted; save(); go('post'); };
$('#btn-skip').onclick = () => { if (confirm('Перейти до тесту, не закінчивши гру? Це теж буде враховано в результатах.')) go('post'); };

// ——— результати ———
const pct = (n) => Math.round((n / QUESTIONS.length) * 100);
const fmtMs = (ms) => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)} хв ${s % 60} с`; };
function metrics() {
  const pre = S.pre, post = S.post, G = S.game;
  const gain = post.score - pre.score, norm = pre.score < QUESTIONS.length ? gain / (QUESTIONS.length - pre.score) : null;
  const byTopic = Object.keys(TOPICS).map((t) => { const qs = QUESTIONS.filter((q) => q.topic === t); return { t, name: TOPICS[t], n: qs.length, pre: qs.filter((q) => pre.ans[q.id] === q.correct).length, post: qs.filter((q) => post.ans[q.id] === q.correct).length }; });
  return { gain, norm, byTopic, hints: G.stats.reduce((a, s) => a + (s ? s.hints : 0), 0), sols: G.stats.reduce((a, s) => a + (s ? s.sols : 0), 0) };
}
function renderResult() {
  const el = $('#result');
  if (!S.pre || !S.post) { el.innerHTML = '<h2>Результатів ще немає</h2><p>Спершу пройди тест до й після гри.</p><button class="btn" id="r-restart">Почати спочатку</button>'; $('#r-restart').onclick = restart; return; }
  const m = metrics(), pre = S.pre, post = S.post, G = S.game;
  const cls = m.gain > 0 ? 'up' : m.gain < 0 ? 'down' : '';
  const lkRows = LIKERT.map((l) => `<tr><td>${esc(l.text)}</td><td>${pre.lk[l.id]}</td><td>${post.lk[l.id]}</td><td>${post.lk[l.id] - pre.lk[l.id] > 0 ? '+' : ''}${post.lk[l.id] - pre.lk[l.id]}</td></tr>`).join('');
  const topicRows = m.byTopic.map((t) => `<tr><td>${esc(t.name)}</td><td>${t.pre} / ${t.n}</td><td>${t.post} / ${t.n}</td><td>${t.post - t.pre > 0 ? '+' : ''}${t.post - t.pre}</td></tr>`).join('');
  const qRows = QUESTIONS.map((q, i) => { const a = pre.ans[q.id] === q.correct, b = post.ans[q.id] === q.correct; return `<tr><td>${i + 1}. ${esc(q.q)}</td><td>${a ? '✓' : '✗'}</td><td>${b ? '✓' : '✗'}</td></tr>`; }).join('');
  const kinds = Object.entries(G.kinds).map(([k, v]) => `${esc(k)}: ${v}`).join(', ') || '—';
  const msg = m.gain > 0 ? `Ти покращила(-в) результат на ${m.gain} ${m.gain === 1 ? 'питання' : 'питань'}. Молодець!` : m.gain === 0 ? 'Результат той самий. Спробуй пройти гру ще раз і придивитись до пояснень бджілки.' : 'Цього разу результат трохи нижчий — таке буває. Пройди гру ще раз: пояснення бджілки допоможуть.';
  $('#phases').scrollIntoView();
  el.innerHTML = `<h1>Твій результат</h1><p class="lead">${msg}</p>
  <div class="res-grid">
    <div class="stat">Тест до<b>${pre.score}/${QUESTIONS.length}</b>${pct(pre.score)}%<div class="bar"><i class="pre" style="width:${pct(pre.score)}%"></i></div></div>
    <div class="stat">Тест після<b>${post.score}/${QUESTIONS.length}</b>${pct(post.score)}%<div class="bar"><i style="width:${pct(post.score)}%"></i></div></div>
    <div class="stat ${cls}">Зміна<b>${m.gain > 0 ? '+' : ''}${m.gain}</b>${m.norm === null ? 'максимум був уже на початку' : 'нормалізований приріст: ' + m.norm.toFixed(2)}</div>
    <div class="stat">Гра<b>${G.done.length}/${STEPS.length}</b>кроків виконано, ${fmtMs(G.ms)}</div>
  </div>
  <h3>За темами</h3><table class="res"><tr><th>Тема</th><th>До</th><th>Після</th><th>Зміна</th></tr>${topicRows}</table>
  <h3>За питаннями</h3><table class="res"><tr><th>Питання</th><th>До</th><th>Після</th></tr>${qRows}</table>
  <h3>Самооцінка (1–5)</h3><table class="res"><tr><th>Твердження</th><th>До</th><th>Після</th><th>Зміна</th></tr>${lkRows}</table>
  <h3>Як минула гра</h3><p>Перевірок бджілкою: <b>${G.checks}</b> · знайдено помилок: <b>${G.issuesSeen}</b> (${kinds}) · підказок: <b>${m.hints}</b> · переглядів прикладу: <b>${m.sols}</b> · запусків гри: <b>${G.runs}</b>.</p>
  <h3>Твій відгук</h3><p><b>Що зрозуміла:</b> ${esc(S.feedback.open1 || '—')}</p><p><b>Що було складним:</b> ${esc(S.feedback.open2 || '—')}</p>
  <h3>Що далі?</h3>
  <div class="row"><button class="btn" id="r-csv">Скачати результати (CSV)</button><button class="btn ghost" id="r-json">Повні дані (JSON)</button><button class="btn ghost" id="r-print">Друк / PDF</button></div>
  <p class="small-note">Файли створюються на твоєму пристрої — на сервер нічого не надсилалось. Якщо тебе просили надіслати результати, відправ скачаний файл організаторам.</p>
  <h3>Бджілка на твоєму комп’ютері</h3>
  <p>Хочеш, щоб бджілка літала поверх Visual Studio Code та інших програм і перевіряла код усюди? Скачай програму на головній сторінці.</p>
  <div class="row"><a class="btn" href="index.html?mode=app">Завантажити програму (.exe)</a><button class="btn ghost" id="r-restart">Пройти ще раз</button></div>`;
  $('#r-csv').onclick = () => download(`bee-learning-${S.id}.csv`, 'text/csv;charset=utf-8', '\ufeff' + toCSV());
  $('#r-json').onclick = () => download(`bee-learning-${S.id}.json`, 'application/json', JSON.stringify(S, null, 2));
  $('#r-print').onclick = () => window.print();
  $('#r-restart').onclick = restart;
}
function toCSV() {
  const m = metrics(), pre = S.pre, post = S.post, G = S.game;
  const cols = { participant: S.id, group_code: S.code, experience: S.exp, pet: S.pet, pre_score: pre.score, post_score: post.score, gain: m.gain, norm_gain: m.norm === null ? '' : m.norm.toFixed(3), pre_ms: pre.ms, post_ms: post.ms };
  LIKERT.forEach((l) => { cols['pre_' + l.id] = pre.lk[l.id]; cols['post_' + l.id] = post.lk[l.id]; });
  FEEDBACK_LIKERT.forEach((l) => { cols['fb_' + l.id] = post.lk[l.id]; });
  QUESTIONS.forEach((q) => { cols['pre_' + q.id] = pre.ans[q.id] === q.correct ? 1 : 0; });
  QUESTIONS.forEach((q) => { cols['post_' + q.id] = post.ans[q.id] === q.correct ? 1 : 0; });
  Object.assign(cols, { steps_done: G.done.length, game_ms: G.ms, checks: G.checks, issues_seen: G.issuesSeen, hints: m.hints, solutions_viewed: m.sols, runs: G.runs, open_understood: (S.feedback.open1 || '').replace(/\s+/g, ' '), open_hard: (S.feedback.open2 || '').replace(/\s+/g, ' ') });
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  return Object.keys(cols).map(q).join(',') + '\n' + Object.values(cols).map(q).join(',') + '\n';
}
function download(name, type, data) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
function restart() { if (!confirm('Почати спочатку? Поточні відповіді зникнуть (скачай результати, якщо вони потрібні).')) return; const pet0 = S.pet; S = blank(); S.pet = pet0; hasSaved = false; save(); location.reload(); }

// старт
go(hasSaved && S.phase !== 'intro' ? 'intro' : 'intro');
if (hasSaved) $('#btn-begin').textContent = 'Почати спочатку';
window.__learn = { get S() { return S; }, go, check, analyze };
