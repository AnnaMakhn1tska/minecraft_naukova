const $ = (s) => document.querySelector(s);
const status = (t) => { $('#status').textContent = t; };

async function load() {
  const s = await window.bee.settings.get();
  $('#model').value = s.model;
  $('#autostart').checked = s.autostart;
  $('#keystate').textContent = s.hasKey ? 'Ключ збережено' + (s.encrypted ? ' (зашифровано).' : '.') : 'Ключ не вказано: працює локальне розпізнавання тексту.';
}

$('#save').addEventListener('click', async () => {
  const r = await window.bee.settings.set({ key: $('#key').value, model: $('#model').value, autostart: $('#autostart').checked });
  $('#key').value = '';
  status(r.ok ? 'Збережено ✓' : 'Не вдалося зберегти');
  load();
});
$('#clear').addEventListener('click', async () => {
  await window.bee.settings.set({ clearKey: true });
  status('Ключ видалено');
  load();
});
load();
