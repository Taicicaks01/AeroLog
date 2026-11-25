const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('desktop', {
  isDesktop: true,
  openLog: (multi = false) => ipcRenderer.invoke('open-log', multi),
  readPath: (p) => ipcRenderer.invoke('read-path', p),
  saveFile: (opts) => ipcRenderer.invoke('save-file', opts),
  onMenu: (cb) => ipcRenderer.on('menu', (_e, cmd) => cb(cmd)),
  onOpenPath: (cb) => ipcRenderer.on('open-path', (_e, p) => cb(p)),
});
