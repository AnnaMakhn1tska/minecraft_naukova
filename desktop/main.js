// Minecraft Bee — програма для Windows: помічник літає поверх усіх вікон.
const {
  app, BrowserWindow, Tray, Menu, globalShortcut, screen, ipcMain, protocol, net,
  desktopCapturer, nativeImage, safeStorage, shell,
} = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

const ROOT = path.join(__dirname, '..');
const ALLOWED_DIRS = ['desktop', 'js', 'css', 'vendor', 'assets'];
const KINDS = { bee: 'Бджілка', axolotl: 'Аксолотль' };
const ocr = require('./ocr');
const SYSTEM = 'Ти — дружній Minecraft-помічник на екрані студента. Відповідай українською, дуже коротко (до 6 речень), простими словами і без Markdown. Якщо на екрані або у файлі є код — знайди помилки й підкажи, як виправити. Не вигадуй того, чого не бачиш.';

// Власний протокол app://, щоб модулі й .glb завантажувались як з сервера
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
]);

// ——— налаштування (ключ шифруємо засобами системи) ———
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');
function loadSettings() {
  const d = { pets: ['bee'], model: 'claude-sonnet-5-5', keyEnc: '', keyPlain: '', autostart: false, watch: false };
  let r = d;
  try { r = { ...d, ...JSON.parse(fs.readFileSync(settingsFile(), 'utf8')) }; } catch { /* перший запуск */ }
  r.pets = (Array.isArray(r.pets) ? r.pets : []).filter((k) => KINDS[k]).slice(0, 1);
  if (!r.pets.length) r.pets = ['bee'];
  return r;
}
function saveSettings(s) { fs.mkdirSync(path.dirname(settingsFile()), { recursive: true }); fs.writeFileSync(settingsFile(), JSON.stringify(s, null, 2)); }
function getKey(s) {
  try {
    if (s.keyEnc && safeStorage.isEncryptionAvailable()) return safeStorage.decryptString(Buffer.from(s.keyEnc, 'base64'));
  } catch { /* ignore */ }
  return s.keyPlain || '';
}
function setKey(s, key) {
  s.keyEnc = ''; s.keyPlain = '';
  if (!key) return;
  if (safeStorage.isEncryptionAvailable()) s.keyEnc = safeStorage.encryptString(key).toString('base64');
  else s.keyPlain = key;
}

let overlay = null;
let settingsWin = null;
let tray = null;
let visible = false;
let fileMode = false;
let settings;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let overlayReady = false;
const queue = [];
const send = (msg) => {
  if (!overlay || overlay.isDestroyed()) return;
  if (!overlayReady) { queue.push(msg); return; }   // сторінка ще завантажується
  overlay.webContents.send('cmd', msg);
};

// ——— вікна ———
function lockNavigation(win) {
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
}

function createOverlay() {
  const d = screen.getPrimaryDisplay();
  const { x, y, width, height } = d.bounds;
  overlay = new BrowserWindow({
    x, y, width, height,
    transparent: true, frame: false, resizable: false, movable: false, focusable: false,
    skipTaskbar: true, hasShadow: false, alwaysOnTop: true, show: false, fullscreenable: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  overlay.setAlwaysOnTop(true, 'screen-saver');
  overlay.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  overlay.setIgnoreMouseEvents(true, { forward: true });
  lockNavigation(overlay);
  overlayReady = false;
  overlay.loadURL('app://bee/desktop/overlay.html');
  overlay.on('closed', () => { overlay = null; overlayReady = false; });
}

function openSettings() {
  if (settingsWin && !settingsWin.isDestroyed()) { settingsWin.focus(); return; }
  settingsWin = new BrowserWindow({
    width: 480, height: 560, title: 'Налаштування — Minecraft Bee', autoHideMenuBar: true, resizable: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  lockNavigation(settingsWin);
  settingsWin.loadURL('app://bee/desktop/settings.html');
}

// ——— керування ———
async function start(pets) {
  if (!overlay) createOverlay();
  if (pets) { settings.pets = pets.filter((k) => KINDS[k]).slice(0, 1); if (!settings.pets.length) settings.pets = ['bee']; saveSettings(settings); }
  if (!overlay.isVisible()) overlay.showInactive();
  visible = true;
  send({ type: 'start', pets: settings.pets });
  if (settings.watch && !watchTimer) setWatch(true);
  rebuildTray();
}
function stop() {
  exitFileMode();
  send({ type: 'stop' });
  visible = false;
  setTimeout(() => { if (!visible && overlay && !overlay.isDestroyed()) overlay.hide(); }, 250);
  rebuildTray();
}
const toggle = () => (visible ? stop() : start());

function enterFileMode() {
  if (!visible) start();
  fileMode = true;
  overlay.setIgnoreMouseEvents(false);
  send({ type: 'file-mode', on: true });
  globalShortcut.register('Escape', exitFileMode);
}
function exitFileMode() {
  if (!fileMode) return;
  fileMode = false;
  globalShortcut.unregister('Escape');
  if (overlay && !overlay.isDestroyed()) { overlay.setIgnoreMouseEvents(true, { forward: true }); send({ type: 'file-mode', on: false }); }
}

function handleUrl(url) {
  // bee://start, bee://stop, bee://toggle, bee://pet/axolotl, bee://ask
  const m = /^bee:\/\/([^?#]*)/i.exec(url || '');
  if (!m) return;
  const parts = m[1].replace(/\/+$/, '').split('/');
  const cmd = (parts[0] || 'start').toLowerCase();
  if (cmd === 'start') start();
  else if (cmd === 'stop') stop();
  else if (cmd === 'toggle') toggle();
  else if (cmd === 'ask') send({ type: 'ask' });
  else if (cmd === 'pet') {
    const k = (parts[1] || '').toLowerCase();
    if (KINDS[k]) start([k]);
  }
}


// ——— стеження за екраном (вмикається лише вручну в треї) ———
// Кожні ~2 с робимо крихітний знімок і порівнюємо з попереднім. Коли на екрані щось змінилось і все заспокоїлось —
// просимо помічника зробити НОВИЙ знімок і перевірити його. Нічого нікуди не надсилається.
let watchTimer = null, lastSig = null, pendingChange = false, changedAt = 0, lastAnalysisAt = 0, watchBusy = false;
async function tinySig() {
  const d = screen.getPrimaryDisplay();
  const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 96, height: 54 } });
  const src = sources.find((x) => x.display_id === String(d.id)) || sources[0];
  if (!src) return null;
  const b = src.thumbnail.toBitmap(), out = new Uint8Array(b.length / 4);
  for (let i = 0; i < out.length; i++) out[i] = b[i * 4] * 0.114 + b[i * 4 + 1] * 0.587 + b[i * 4 + 2] * 0.299;
  return out;
}
async function watchTick() {
  if (watchBusy || !visible || fileMode || analyzing || !overlay || overlay.isDestroyed()) return;
  watchBusy = true;
  try {
    const cur = await tinySig();
    if (!cur) return;
    if (lastSig && lastSig.length === cur.length) {
      let n = 0; for (let i = 0; i < cur.length; i++) if (Math.abs(cur[i] - lastSig[i]) > 14) n++;
      if (n / cur.length > 0.004) { pendingChange = true; changedAt = Date.now(); }
    }
    lastSig = cur;
    if (pendingChange && Date.now() - changedAt >= 1500 && Date.now() - lastAnalysisAt >= 5000) {
      pendingChange = false;
      send({ type: 'ask', auto: true });
    }
  } catch { /* ігноруємо */ } finally { watchBusy = false; }
}
function setWatch(on) {
  settings.watch = !!on; saveSettings(settings);
  clearInterval(watchTimer); watchTimer = null;
  if (overlay && !overlay.isDestroyed()) overlay.setContentProtection(!!on);   // у режимі стеження помічник невидимий для знімків і запису екрана, щоб його рух не вважався «змінами»
  if (on) {
    if (!visible) start();
    lastSig = null; pendingChange = true; changedAt = Date.now() - 2000;
    watchTimer = setInterval(watchTick, 2000);
  }
  rebuildTray();
}

// ——— трей ———
function rebuildTray() {
  if (!tray) return;
  const cur = settings.pets[0];
  const menu = Menu.buildFromTemplate([
    { label: visible ? 'Сховати помічника (Ctrl+Alt+B)' : 'Показати помічника (Ctrl+Alt+B)', click: toggle },
    {
      label: 'Помічник',
      submenu: Object.entries(KINDS).map(([k, name]) => ({
        label: name, type: 'radio', checked: cur === k, click: () => start([k]),
      })),
    },
    { label: 'Запитати про екран (Ctrl+Alt+A)', click: () => { if (!visible) start(); setTimeout(() => send({ type: 'ask' }), 600); } },
    { label: 'Режим файлу (Ctrl+Alt+F)', click: enterFileMode },
    { label: 'Стежити за екраном і перевіряти код сама', type: 'checkbox', checked: !!settings.watch, click: (it) => setWatch(it.checked) },
    { type: 'separator' },
    { label: 'Налаштування…', click: openSettings },
    { label: 'Вийти (Ctrl+Alt+Q)', click: () => app.quit() },
  ]);
  tray.setContextMenu(menu);
}
function createTray() {
  const img = nativeImage.createFromPath(path.join(ROOT, 'assets', 'tray.png'));
  tray = new Tray(img);
  tray.setToolTip('Minecraft Bee');
  tray.on('click', toggle);
  rebuildTray();
}

// ——— знімок екрана й ШІ ———
async function grabScreen(maxW = 1568) {
  const d = screen.getPrimaryDisplay();
  const w = Math.round(d.size.width * d.scaleFactor), h = Math.round(d.size.height * d.scaleFactor);
  overlay.setOpacity(0);              // щоб улюбленець не потрапив у кадр
  await sleep(300);
  let sources;
  try { sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: w, height: h } }); }
  finally { overlay.setOpacity(1); }
  const src = sources.find((s) => s.display_id === String(d.id)) || sources[0];
  if (!src) throw new Error('немає доступу до екрана');
  let img = src.thumbnail;
  if (img.getSize().width > maxW) img = img.resize({ width: maxW, quality: 'best' });
  return img;
}

async function captureScreen() {
  const d = screen.getPrimaryDisplay();
  const w = Math.round(d.size.width * d.scaleFactor), h = Math.round(d.size.height * d.scaleFactor);
  overlay.setOpacity(0);              // щоб улюбленець не потрапив у кадр
  await sleep(300);
  let sources;
  try { sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: w, height: h } }); }
  finally { overlay.setOpacity(1); }
  const src = sources.find((s) => s.display_id === String(d.id)) || sources[0];
  if (!src) throw new Error('Не вдалося зробити знімок екрана');
  let img = src.thumbnail;
  const { width } = img.getSize();
  if (width > 1568) img = img.resize({ width: 1568, quality: 'good' });
  return { b64: img.toJPEG(80).toString('base64'), w, h };
}

async function callAI({ imageB64, text, prompt }) {
  const key = getKey(settings);
  if (!key) return { needKey: true };
  const content = [];
  if (imageB64) content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: imageB64 } });
  content.push({ type: 'text', text: text ? `${prompt}\n\n---\n${String(text).slice(0, 12000)}` : prompt });
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: settings.model || 'claude-sonnet-5-5', max_tokens: 600, system: SYSTEM, messages: [{ role: 'user', content }] }),
    });
    if (!r.ok) return { error: r.status === 401 ? 'ШІ-сервіс не прийняв ключ (401). Перевір його в налаштуваннях.' : `ШІ-сервіс відповів помилкою ${r.status}.` };
    const j = await r.json();
    return { text: (j.content || []).map((c) => c.text || '').join('').trim() };
  } catch (e) {
    return { error: 'Немає зв\'язку з ШІ-сервісом. Перевір інтернет.' };
  }
}

ipcMain.on('ignore', (e, v) => {
  if (!overlay || overlay.isDestroyed() || e.sender !== overlay.webContents) return;
  if (fileMode) overlay.setIgnoreMouseEvents(false);
  else if (v) overlay.setIgnoreMouseEvents(true, { forward: true });
  else overlay.setIgnoreMouseEvents(false);
});
ipcMain.handle('config', () => ({ pets: settings.pets, hasKey: !!getKey(settings) }));
let analyzing = false;
ipcMain.handle('ask-screen', async () => {
  analyzing = true;
  try {
    if (getKey(settings)) {                      // необов'язково: якщо ключ додано в налаштуваннях
      const { b64, w, h } = await captureScreen();
      const r = await callAI({ imageB64: b64, prompt: 'Це знімок екрана студента. Коротко скажи, що на ньому відбувається. Якщо видно код — знайди помилки й підкажи виправлення. Якщо видно щось приватне (паролі, листування), не переказуй це.' });
      if (r.text) return { mode: 'ai', text: r.text, screen: `${w}×${h}` };
      // ШІ не відповів — тихо переходимо на локальне розпізнавання
    }
    const img = await grabScreen(3840);
    const r = await ocr.recognize(img, nativeImage, app.getPath('userData'));
    return { mode: 'ocr', text: r.text, conf: r.conf, code: r.code, code2: r.code2, marks: r.marks || [] };
  } catch (e) { return { error: 'Не вдалося прочитати екран: ' + String(e.message || e) }; }
  finally { analyzing = false; lastAnalysisAt = Date.now(); }
});
ipcMain.on('all-gone', () => { if (visible) stop(); });
ipcMain.handle('ask-file', (e, { name, text }) => callAI({ text, prompt: `Файл «${name}». Коротко розкажи, що в ньому, і чи є помилки.` }));
ipcMain.on('file-mode-done', exitFileMode);
ipcMain.on('overlay-ready', (e) => {
  if (!overlay || e.sender !== overlay.webContents) return;
  overlayReady = true;
  while (queue.length) overlay.webContents.send('cmd', queue.shift());
});
ipcMain.handle('settings-get', () => ({ pets: settings.pets, model: settings.model, hasKey: !!getKey(settings), autostart: !!settings.autostart, encrypted: safeStorage.isEncryptionAvailable() }));
ipcMain.handle('settings-set', (e, s) => {
  if (typeof s.model === 'string' && s.model.trim()) settings.model = s.model.trim();
  if (s.clearKey) setKey(settings, '');
  else if (typeof s.key === 'string' && s.key.trim()) setKey(settings, s.key.trim());
  if (typeof s.autostart === 'boolean') { settings.autostart = s.autostart; app.setLoginItemSettings({ openAtLogin: s.autostart }); }
  saveSettings(settings);
  if (visible) send({ type: 'start', pets: settings.pets, silent: true });
  rebuildTray();
  return { ok: true, hasKey: !!getKey(settings) };
});

// ——— запуск ———
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();
else {
  app.on('second-instance', (e, argv) => {
    const url = argv.find((a) => /^bee:\/\//i.test(a));
    if (url) handleUrl(url); else start();
  });
  app.on('open-url', (e, url) => { e.preventDefault(); handleUrl(url); });

  app.whenReady().then(() => {
    // app://bee/<шлях> → файл у папці проєкту (лише дозволені каталоги)
    protocol.handle('app', (req) => {
      const u = new URL(req.url);
      const rel = decodeURIComponent(u.pathname).replace(/^\/+/, '');
      const full = path.normalize(path.join(ROOT, rel));
      const top = rel.split('/')[0];
      if (!full.startsWith(ROOT) || !ALLOWED_DIRS.includes(top)) return new Response('Not found', { status: 404 });
      return net.fetch(pathToFileURL(full).toString());
    });

    settings = loadSettings();
    if (process.defaultApp && process.argv.length >= 2) app.setAsDefaultProtocolClient('bee', process.execPath, [path.resolve(process.argv[1])]);
    else app.setAsDefaultProtocolClient('bee');

    createTray();
    const reg = (acc, fn) => { if (!globalShortcut.register(acc, fn)) console.warn('Не вдалося зареєструвати', acc); };
    reg('CommandOrControl+Alt+B', toggle);
    reg('CommandOrControl+Alt+A', () => { if (!visible) start(); setTimeout(() => send({ type: 'ask' }), visible ? 0 : 600); });
    reg('CommandOrControl+Alt+F', () => (fileMode ? exitFileMode() : enterFileMode()));
    reg('CommandOrControl+Alt+Q', () => app.quit());

    const url = process.argv.find((a) => /^bee:\/\//i.test(a));
    if (url) handleUrl(url); else start();
  });

  app.on('will-quit', () => { globalShortcut.unregisterAll(); ocr.shutdown(); });
  app.on('window-all-closed', (e) => e.preventDefault()); // живемо в треї
}
