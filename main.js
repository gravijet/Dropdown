const { app, BrowserWindow, globalShortcut, screen, desktopCapturer, ipcMain } = require('electron');
const path = require('path');

const HOTKEY = 'Control+Alt+Shift+E';
const PRELOAD = path.join(__dirname, 'src', 'preload.js');

let control = null;
let overlays = [];
let pending = null;
let keepTop = null;
let ending = false;
let lastInfo = null; // preview shot, always taken while Dropdown itself is hidden
const overlayData = new Map(); // webContents id -> what that overlay renders

if (!app.requestSingleInstanceLock()) app.quit();

// Screenshot of every display, keyed by display id. Physical resolution unless maxWidth is given.
async function captureAll(maxWidth) {
  const displays = screen.getAllDisplays();
  const biggest = displays.reduce((a, d) => Math.max(a, d.size.width * d.scaleFactor), 0);
  const tallest = displays.reduce((a, d) => Math.max(a, d.size.height * d.scaleFactor), 0);
  const k = maxWidth ? Math.min(1, maxWidth / biggest) : 1;
  try {
    const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: Math.round(biggest * k), height: Math.round(tallest * k) } });
    const out = {};
    displays.forEach((d, i) => {
      const src = sources.find((s) => s.display_id === String(d.id)) || sources[i];
      if (src && !src.thumbnail.isEmpty()) out[d.id] = src.thumbnail.toDataURL();
    });
    return out;
  } catch (e) {
    console.error('[Dropdown] capture failed', e);
    return {};
  }
}

async function previewInfo() {
  const p = screen.getPrimaryDisplay();
  const shots = await captureAll(1800);
  return { W: p.size.width, H: p.size.height, scale: p.scaleFactor, shot: shots[p.id] || null };
}

function createControl() {
  control = new BrowserWindow({
    width: 1280, height: 800, minWidth: 980, minHeight: 640, show: false,
    backgroundColor: '#eef0f4', autoHideMenuBar: true, title: 'Dropdown',
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { preload: PRELOAD, contextIsolation: true, nodeIntegration: false },
  });
  control.loadFile(path.join(__dirname, 'src', 'control.html'));
  control.once('ready-to-show', () => control.show());
  control.on('closed', () => { control = null; app.quit(); });
}

async function startOverlays(layers) {
  pending = null;
  const shots = await captureAll();
  if (pending === false) return; // ended while capturing
  const primary = screen.getPrimaryDisplay();
  const screenLayer = layers.find((l) => l.kind === 'screen');
  const overlayLayers = layers.filter((l) => l.kind === 'overlay');

  for (const d of screen.getAllDisplays()) {
    const isPrimary = d.id === primary.id;
    if (!isPrimary && !screenLayer) continue; // panel defects live on one monitor, like real ones
    const blocking = Boolean(screenLayer);
    const win = new BrowserWindow({
      ...d.bounds, frame: false, transparent: true, resizable: false, movable: false, minimizable: false,
      maximizable: false, fullscreenable: false, skipTaskbar: true, hasShadow: false, show: false,
      focusable: blocking, alwaysOnTop: true, backgroundColor: '#00000000',
      webPreferences: { preload: PRELOAD, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
    });
    win.setAlwaysOnTop(true, 'screen-saver');
    win.setIgnoreMouseEvents(!blocking);
    win.setMenu(null);
    win.on('close', (e) => { if (!ending) e.preventDefault(); }); // Alt+F4 must not end it
    overlayData.set(win.webContents.id, {
      primary: isPrimary, screen: screenLayer || null, layers: isPrimary ? overlayLayers : [], shot: shots[d.id] || null,
    });
    win.loadFile(path.join(__dirname, 'src', 'overlay.html'));
    win.once('ready-to-show', () => {
      win.setBounds(d.bounds);
      if (blocking) { win.show(); if (isPrimary) win.focus(); } else win.showInactive();
    });
    overlays.push(win);
  }
  keepTop = setInterval(() => overlays.forEach((w) => !w.isDestroyed() && w.moveTop()), 1500);
}

async function end() {
  if (pending) clearTimeout(pending);
  pending = false;
  if (keepTop) clearInterval(keepTop);
  keepTop = null;
  ending = true;
  overlays.forEach((w) => !w.isDestroyed() && w.destroy());
  overlays = [];
  overlayData.clear();
  ending = false;
  if (!control) { lastInfo = await previewInfo(); return createControl(); }
  if (control.isVisible()) return;
  await new Promise((r) => setTimeout(r, 250)); // let the overlay disappear before taking the new preview shot
  lastInfo = await previewInfo();
  control.webContents.send('shot', lastInfo);
  control.setSkipTaskbar(false);
  control.show();
  control.focus();
}

ipcMain.handle('init', () => lastInfo || previewInfo());
ipcMain.handle('overlay-init', (e) => overlayData.get(e.sender.id) || null);
ipcMain.on('apply', (_e, cfg) => {
  if (!Array.isArray(cfg?.layers) || !cfg.layers.length) return;
  const delay = Math.max(0, Math.min(3600, Number(cfg.delay) || 0));
  control.setSkipTaskbar(true);
  control.hide();
  // 450 ms so the window is really gone before the screenshot for freeze and burn-in
  pending = setTimeout(() => startOverlays(cfg.layers), delay * 1000 + 450);
});

app.on('second-instance', () => end());

app.whenReady().then(async () => {
  if (!globalShortcut.register(HOTKEY, end)) console.error('[Dropdown] hotkey already taken:', HOTKEY);
  lastInfo = await previewInfo();
  createControl();
});

app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', () => {}); // the app lives on while only overlays are open
