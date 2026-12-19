// Сайт: Почати → обери помічника → «Повеселись». Сам помічник живе в програмі (поза браузером),
// а сайт лише керує нею через посилання bee://
import { PetPreview } from './pet-engine.js';

// Посилання на установник береться з адреси сайту автоматично: https://ВЛАСНИК.github.io/РЕПО/ → github.com/ВЛАСНИК/РЕПО.
// Якщо сайт відкрито не з GitHub Pages — впиши свій репозиторій сюди (наприклад 'AnnaMakhn1tska/minecraft_naukova').
const FALLBACK_REPO = '';
function repoSlug() {
  const m = /^([^.]+)\.github\.io$/i.exec(location.hostname);
  if (m) { const repo = location.pathname.split('/').filter(Boolean)[0]; if (repo) return `${m[1]}/${repo}`; }
  return FALLBACK_REPO;
}
const REPO = repoSlug();
const RELEASES_URL = REPO ? `https://github.com/${REPO}/releases/latest` : '';
// Стала назва файлу (див. package.json → artifactName), тому це пряме посилання на найновішу версію
const DOWNLOAD_URL = REPO ? `https://github.com/${REPO}/releases/latest/download/Minecraft-Bee-Setup.exe` : '';

const NAMES = { bee: ['бджілкою', 'Вона'], axolotl: ['аксолотлем', 'Він'] };
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
let previews = [];

$('#dl-link').href = DOWNLOAD_URL || '#';
$('#dlg-download').href = DOWNLOAD_URL || '#';
if (!DOWNLOAD_URL) { for (const a of [$('#dl-link'), $('#dlg-download')]) a.addEventListener('click', (e) => { e.preventDefault(); alert('Посилання на програму з’явиться, коли сайт буде опубліковано на GitHub Pages і випущено першу версію (Release).'); }); }

function show(id) {
  $$('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
  window.scrollTo(0, 0);
}

function startPreviews() {
  stopPreviews();
  for (const card of $$('.pick-card')) {
    const pv = new PetPreview($('canvas', card), card.dataset.kind);
    previews.push(pv);
    card.onmouseenter = card.onfocus = () => pv.setHover(true);
    card.onmouseleave = card.onblur = () => pv.setHover(false);
    pv.init().then(() => card.classList.add('live')).catch(() => { /* лишається картинка */ });
  }
}
function stopPreviews() { previews.forEach((p) => p.dispose()); previews = []; }

$('#btn-start').addEventListener('click', () => show('screen-mode'));
$('#mode-app').addEventListener('click', () => { show('screen-pick'); startPreviews(); });
if (new URLSearchParams(location.search).get('mode') === 'app') { show('screen-pick'); startPreviews(); }

$$('.pick-card').forEach((card) => card.addEventListener('click', () => {
  const kind = card.dataset.kind;
  const [who, she] = NAMES[kind];
  stopPreviews();
  try { localStorage.setItem('bee-kind', kind); } catch { /* ignore */ }
  $('#fun-title').textContent = `Повеселись з ${who}!`;
  $('#fun-lead').textContent = `${she} вже летить на твій екран. Якщо браузер спитає дозвіл відкрити програму, погодься.`;
  show('screen-fun');
  sendToApp(`bee://pet/${kind}`);          // програма на комп'ютері показує саме цього помічника
}));

// Відкриваємо програму через bee://. Якщо вона встановлена, браузер ставить діалог «Відкрити Minecraft Bee?» —
// сторінка втрачає фокус. Якщо за 2 с фокус не зникав, програми, найімовірніше, немає — пропонуємо завантажити.
function sendToApp(url) {
  const st = $('#fun-status');
  st.hidden = false;
  st.textContent = 'Намагаюсь відкрити програму…';
  let left = false;
  const mark = () => { left = true; };
  window.addEventListener('blur', mark, { once: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) mark(); }, { once: true });
  location.href = url;
  setTimeout(() => {
    window.removeEventListener('blur', mark);
    if (left) { try { localStorage.setItem('bee-app', '1'); } catch { /* ignore */ } st.textContent = 'Команду надіслано програмі. Якщо помічника не видно — запусти «Minecraft Bee» з меню «Пуск».'; return; }
    st.textContent = 'Програма не відповіла. Можливо, її ще не встановлено.';
    const d = $('#dlg-noapp'); if (d && d.showModal && !d.open) d.showModal();
  }, 2000);
}
$('#dlg-close').addEventListener('click', () => $('#dlg-noapp').close());
$$('.desk-actions a[href^="bee://"]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); sendToApp(a.getAttribute('href')); }));

$('#btn-change').addEventListener('click', () => { show('screen-pick'); startPreviews(); });
