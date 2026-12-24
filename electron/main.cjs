// Proses utama Electron: membuat jendela, melayani file aplikasi lewat
// protokol app:// (supaya Web Worker & Cesium jalan normal), dan dialog file.
const { app, BrowserWindow, ipcMain, dialog, protocol, net, Menu, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const { pathToFileURL } = require('node:url');

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

const DIST = path.join(__dirname, '..', 'dist');
let win;

function fileFromArgv(argv) {
  return argv.slice(1).find((a) => /\.(bin|log)$/i.test(a) && !a.startsWith('-'));
}

function createWindow() {
  win = new BrowserWindow({
    width: 1600, height: 950, minWidth: 1100, minHeight: 700,
    backgroundColor: '#0b1220', title: 'AeroLog',
    icon: path.join(__dirname, '..', 'build', 'icon-256.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false },
  });
  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) { win.loadURL(devUrl); win.webContents.openDevTools({ mode: 'detach' }); }
  else win.loadURL('app://local/index.html');
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
}

const singleLock = app.requestSingleInstanceLock();
if (!singleLock) app.quit();
app.on('second-instance', (_e, argv) => {
  const f = fileFromArgv(argv);
  if (win) { if (win.isMinimized()) win.restore(); win.focus(); if (f) win.webContents.send('open-path', f); }
});

app.whenReady().then(() => {
  protocol.handle('app', (req) => {
    const { pathname } = new URL(req.url);
    const rel = decodeURIComponent(pathname).replace(/^\/+/, '');
    const full = path.normalize(path.join(DIST, rel || 'index.html'));
    if (full !== DIST && !full.startsWith(DIST + path.sep)) return new Response('forbidden', { status: 403 });
    return net.fetch(pathToFileURL(full).toString());
  });

  const menu = Menu.buildFromTemplate([
    { label: 'File', submenu: [
      { label: 'Buka Log…', accelerator: 'CmdOrCtrl+O', click: () => win.webContents.send('menu', 'open') },
      { label: 'Tambah Log untuk Perbandingan…', accelerator: 'CmdOrCtrl+Shift+O', click: () => win.webContents.send('menu', 'add') },
      { type: 'separator' },
      { label: 'Simpan Sesi Analisis…', accelerator: 'CmdOrCtrl+S', click: () => win.webContents.send('menu', 'save-session') },
      { label: 'Muat Sesi Analisis…', click: () => win.webContents.send('menu', 'load-session') },
      { type: 'separator' }, { role: 'quit', label: 'Keluar' } ] },
    { label: 'View', submenu: [ { role: 'reload' }, { role: 'toggleDevTools' }, { type: 'separator' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'togglefullscreen' } ] },
    { label: 'Help', submenu: [
      { label: 'Bantuan tab ini', accelerator: 'F1', click: () => win.webContents.send('menu', 'help-tab') },
      { label: 'Panduan analisis skripsi', click: () => win.webContents.send('menu', 'guide') },
      { type: 'separator' },
      { label: 'Tampilkan tour lagi', click: () => win.webContents.send('menu', 'tour') },
      { label: 'Pengaturan…', accelerator: 'CmdOrCtrl+,', click: () => win.webContents.send('menu', 'settings') },
      { type: 'separator' },
      { label: 'Format log ArduPilot', click: () => shell.openExternal('https://ardupilot.org/plane/docs/logmessages.html') } ] },
  ]);
  Menu.setApplicationMenu(menu);
  createWindow();
  const f = fileFromArgv(process.argv);
  if (f) win.webContents.once('did-finish-load', () => win.webContents.send('open-path', f));
});

app.on('window-all-closed', () => app.quit());

ipcMain.handle('open-log', async (_e, multi) => {
  const r = await dialog.showOpenDialog(win, {
    title: 'Buka log penerbangan', properties: multi ? ['openFile', 'multiSelections'] : ['openFile'],
    filters: [{ name: 'ArduPilot DataFlash', extensions: ['bin', 'BIN'] }, { name: 'Semua file', extensions: ['*'] }],
  });
  if (r.canceled) return [];
  return Promise.all(r.filePaths.map(async (p) => ({ name: path.basename(p), path: p, data: await fs.readFile(p) })));
});

ipcMain.handle('read-path', async (_e, p) => ({ name: path.basename(p), path: p, data: await fs.readFile(p) }));

ipcMain.handle('save-file', async (_e, { defaultName, data, filters }) => {
  const r = await dialog.showSaveDialog(win, { defaultPath: defaultName, filters });
  if (r.canceled || !r.filePath) return null;
  await fs.writeFile(r.filePath, typeof data === 'string' ? data : Buffer.from(data));
  return r.filePath;
});

ipcMain.handle('open-text', async (_e, { title, filters }) => {
  const r = await dialog.showOpenDialog(win, { title: title || 'Buka file', properties: ['openFile'], filters });
  if (r.canceled || !r.filePaths.length) return null;
  const p = r.filePaths[0];
  return { name: path.basename(p), path: p, text: await fs.readFile(p, 'utf8') };
});
