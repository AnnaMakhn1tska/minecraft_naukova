// Сайт: Почати → обери помічника → «Повеселись». Сам помічник живе в програмі (поза браузером),
// а сайт лише керує нею через посилання bee://
import { PetPreview } from './pet-engine.js';

// Посилання на установник програми (GitHub Releases). Заміни на своє.
const RELEASES_URL = 'https://github.com/YOUR-NAME/naukova-project/releases/latest';

const NAMES = { bee: ['бджілкою', 'Вона'], axolotl: ['аксолотлем', 'Він'] };
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
let previews = [];

$('#dl-link').href = RELEASES_URL;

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
    pv.init().catch(console.error);
  }
}
function stopPreviews() { previews.forEach((p) => p.dispose()); previews = []; }

$('#btn-start').addEventListener('click', () => { show('screen-pick'); startPreviews(); });

$$('.pick-card').forEach((card) => card.addEventListener('click', () => {
  const kind = card.dataset.kind;
  const [who, she] = NAMES[kind];
  stopPreviews();
  $('#fun-title').textContent = `Повеселись з ${who}!`;
  $('#fun-lead').textContent = `${she} вже летить на твій екран. Якщо браузер спитає дозвіл відкрити програму, погодься.`;
  show('screen-fun');
  location.href = `bee://pet/${kind}`;    // програма на комп'ютері показує саме цього помічника
}));

$('#btn-change').addEventListener('click', () => { show('screen-pick'); startPreviews(); });
