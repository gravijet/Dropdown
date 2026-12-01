const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('dropdown', {
  init: () => ipcRenderer.invoke('init'),
  apply: (cfg) => ipcRenderer.send('apply', cfg),
  onShot: (cb) => ipcRenderer.on('shot', (_e, info) => cb(info)),
  overlayInit: () => ipcRenderer.invoke('overlay-init'),
  autostart: () => ipcRenderer.invoke('autostart-get'),
  setAutostart: (mode, layers) => ipcRenderer.invoke('autostart-set', mode, layers),
});
