const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('desktop', {
  isDesktop: true,
  openLog: (multi = false) => ipcRenderer.invoke('open-log', multi),
  readPath: (p) => ipcRenderer.invoke('read-path', p),
  saveFile: (opts) => ipcRenderer.invoke('save-file', opts),
  openText: (opts) => ipcRenderer.invoke('open-text', opts),
  onMenu: (cb) => {
    const fn = (_e, cmd) => cb(cmd);
    ipcRenderer.on('menu', fn);
    return () => ipcRenderer.removeListener('menu', fn);
  },
  onOpenPath: (cb) => {
    const fn = (_e, p) => cb(p);
    ipcRenderer.on('open-path', fn);
    return () => ipcRenderer.removeListener('open-path', fn);
  },
});
