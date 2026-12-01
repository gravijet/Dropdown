const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('dropdown', {
  init: () => ipcRenderer.invoke('init'),
  apply: (cfg) => ipcRenderer.send('apply', cfg),
  onShot: (cb) => ipcRenderer.on('shot', (_e, info) => cb(info)),
  overlayInit: () => ipcRenderer.invoke('overlay-init'),
  autostart: () => ipcRenderer.invoke('autostart-get'),
  setAutostart: (mode, layers) => ipcRenderer.invoke('autostart-set', mode, layers),
  update: () => ipcRenderer.invoke('update-get'),
  onUpdate: (cb) => ipcRenderer.on('update', (_e, u) => cb(u)),
  checkUpdate: () => ipcRenderer.send('update-check'),
  installUpdate: () => ipcRenderer.send('update-install'),
});
