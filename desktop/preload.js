const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('bee', {
  setIgnore: (v) => ipcRenderer.send('ignore', !!v),
  config: () => ipcRenderer.invoke('config'),
  askScreen: () => ipcRenderer.invoke('ask-screen'),
  askFile: (p) => ipcRenderer.invoke('ask-file', p),
  allGone: () => ipcRenderer.send('all-gone'),
  ready: () => ipcRenderer.send('overlay-ready'),
  fileModeDone: () => ipcRenderer.send('file-mode-done'),
  onCommand: (cb) => ipcRenderer.on('cmd', (_e, msg) => cb(msg)),
  settings: {
    get: () => ipcRenderer.invoke('settings-get'),
    set: (s) => ipcRenderer.invoke('settings-set', s),
  },
});
