const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('dropdown', {
  init: () => ipcRenderer.invoke('init'),
  apply: (cfg) => ipcRenderer.send('apply', cfg),
  onShot: (cb) => ipcRenderer.on('shot', (_e, info) => cb(info)),
  overlayInit: () => ipcRenderer.invoke('overlay-init'),
});
