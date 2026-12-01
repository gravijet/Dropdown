const { app, BrowserWindow, globalShortcut, screen, desktopCapturer, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn, execFileSync } = require('child_process');

const HOTKEY = 'Control+Alt+Shift+E';
const PRELOAD = path.join(__dirname, 'src', 'preload.js');
const LIVE = new Set(require('./src/effects.js').DEFS.filter((d) => d.live).map((d) => d.id)); // effects that film the screen

let control = null;
let overlays = [];
let pending = null;
let keepTop = null;
let ending = false;
let lastInfo = null; // preview shot, always taken while Dropdown itself is hidden
const overlayData = new Map(); // webContents id -> what that overlay renders

// dev test runs (DROPDOWN_DEMO) get their own profile, so they do not collide with an installed Dropdown
if (!app.isPackaged && process.env.DROPDOWN_DEMO) app.setPath('userData', path.join(app.getPath('temp'), 'dropdown-demo'));
if (!app.requestSingleInstanceLock()) app.quit();

// ---------- lockdown while a full-screen scene runs ----------
// Ctrl+Alt+Del itself belongs to Windows and cannot be blocked; these policies empty what it offers
// (no Task Manager, no lock, no password change), Win+L does nothing and toasts stay off.
const SYS = String.raw`HKCU\Software\Microsoft\Windows\CurrentVersion\Policies\System`;
const POLICIES = [
  [SYS, 'DisableTaskMgr', 1],
  [SYS, 'DisableLockWorkstation', 1],
  [SYS, 'DisableChangePassword', 1],
  [String.raw`HKCU\Software\Microsoft\Windows\CurrentVersion\PushNotifications`, 'ToastEnabled', 0],
];
let guard = null;
const restoreFile = () => path.join(app.getPath('userData'), 'restore.json');
const reg = (...args) => execFileSync('reg', args, { windowsHide: true, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });

function readDword(key, name) {
  try { const m = /REG_DWORD\s+0x([0-9a-f]+)/i.exec(reg('query', key, '/v', name)); return m ? parseInt(m[1], 16) : null; } catch { return null; }
}
function writeDword(key, name, value) {
  try {
    if (value === null) reg('delete', key, '/v', name, '/f');
    else reg('add', key, '/v', name, '/t', 'REG_DWORD', '/d', String(value), '/f');
  } catch (e) { console.error('[Dropdown] registry', name, e.message); }
}

function restorePolicies() {
  let saved;
  try { saved = JSON.parse(fs.readFileSync(restoreFile(), 'utf8')); } catch { return; }
  for (const [key, name, prev] of saved) writeDword(key, name, prev);
  fs.rmSync(restoreFile(), { force: true });
}

const helperExe = () => (app.isPackaged ? path.join(process.resourcesPath, 'keyblock.exe') : path.join(__dirname, 'bin', 'keyblock.exe'));

// After a crash mid-scene: policies back to what they were, taskbar visible again.
function recover() {
  if (!fs.existsSync(restoreFile())) return;
  restorePolicies();
  spawn(helperExe(), ['restore'], { stdio: 'ignore', windowsHide: true }).on('error', () => {});
}

function lockdown() {
  restorePolicies();
  // remember the previous values on disk first, so even a crash is undone on the next start
  fs.mkdirSync(app.getPath('userData'), { recursive: true });
  fs.writeFileSync(restoreFile(), JSON.stringify(POLICIES.map(([k, n]) => [k, n, readDword(k, n)])));
  for (const [k, n, v] of POLICIES) writeDword(k, n, v);
  guard = spawn(helperExe(), [], { stdio: ['pipe', 'ignore', 'ignore'], windowsHide: true });
  guard.on('error', (e) => console.error('[Dropdown] key guard', e.message));
  guard.stdin.on('error', () => {});
}

// cover: pinned over the whole monitor including the taskbar; focus: also held in the foreground
function pin(win, focus) {
  if (!guard || win.isDestroyed()) return;
  const h = win.getNativeWindowHandle().readBigUInt64LE(0);
  guard.stdin.write(`cover ${h}\n`);
  if (focus) guard.stdin.write(`focus ${h}\n`);
}

function release() {
  if (guard) { guard.stdin.end(); guard = null; } // on stdin EOF the helper shows the taskbar and exits
  restorePolicies();
}

// ---------- autostart: a logon task, because Dropdown needs admin rights and Run keys cannot elevate ----------
const TASK = 'Dropdown';
const autoFile = () => path.join(app.getPath('userData'), 'autostart.json');
function readAuto() {
  try { return JSON.parse(fs.readFileSync(autoFile(), 'utf8')); } catch { return { mode: 'off', layers: [] }; }
}
function writeAuto(next) {
  fs.mkdirSync(app.getPath('userData'), { recursive: true });
  fs.writeFileSync(autoFile(), JSON.stringify(next));
}
function setAutostart(mode, layers) {
  const run = app.isPackaged ? `"${process.execPath}" --autostart` : `"${process.execPath}" "${app.getAppPath()}" --autostart`;
  const opts = { windowsHide: true, stdio: 'ignore' };
  try {
    if (mode === 'off') { try { execFileSync('schtasks', ['/delete', '/tn', TASK, '/f'], opts); } catch { /* was not set */ } }
    else execFileSync('schtasks', ['/create', '/tn', TASK, '/tr', run, '/sc', 'onlogon', '/rl', 'highest', '/delay', '0000:10', '/f'], opts);
  } catch (e) {
    console.error('[Dropdown] autostart', e.message);
    return { ok: false, mode: readAuto().mode };
  }
  writeAuto({ mode, layers: Array.isArray(layers) ? layers : [] });
  return { ok: true, mode };
}

// Screenshot of every display, keyed by display id. Physical resolution unless maxWidth is given.
async function captureAll(maxWidth) {
  const displays = screen.getAllDisplays();
  const biggest = displays.reduce((a, d) => Math.max(a, d.size.width * d.scaleFactor), 0);
  const tallest = displays.reduce((a, d) => Math.max(a, d.size.height * d.scaleFactor), 0);
  const k = maxWidth ? Math.min(1, maxWidth / biggest) : 1;
  try {
    const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: Math.round(biggest * k), height: Math.round(tallest * k) } });
    const out = {}, ids = {};
    displays.forEach((d, i) => {
      const src = sources.find((s) => s.display_id === String(d.id)) || sources[i];
      if (src) ids[d.id] = src.id;
      if (src && !src.thumbnail.isEmpty()) out[d.id] = src.thumbnail.toDataURL();
    });
    return { shots: out, ids };
  } catch (e) {
    console.error('[Dropdown] capture failed', e);
    return { shots: {}, ids: {} };
  }
}

async function previewInfo() {
  const p = screen.getPrimaryDisplay();
  const { shots } = await captureAll(1800);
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
  control.webContents.once('did-finish-load', () => sendUpdate());
  control.on('closed', () => { control = null; app.quit(); });
}

async function startOverlays(layers) {
  pending = null;
  const { shots, ids } = await captureAll();
  if (pending === false) return; // ended while capturing
  const primary = screen.getPrimaryDisplay();
  const screenLayer = layers.find((l) => l.kind === 'screen');
  // a blurred live desktop makes no sense over a full-screen scene
  const overlayLayers = layers.filter((l) => l.kind === 'overlay' && !(screenLayer && LIVE.has(l.id)));
  if (screenLayer) lockdown();

  for (const d of screen.getAllDisplays()) {
    const isPrimary = d.id === primary.id;
    if (!isPrimary && !screenLayer) continue; // panel defects live on one monitor, like real ones
    const blocking = Boolean(screenLayer);
    // a scene is a real full-screen window (covers the taskbar, Windows mutes notifications);
    // panel defects are a transparent click-through sheet on top of normal work
    const win = new BrowserWindow({
      ...d.bounds, frame: false, transparent: !blocking, resizable: false, movable: false, minimizable: false,
      maximizable: false, fullscreenable: blocking, fullscreen: blocking, skipTaskbar: true, hasShadow: false, show: false,
      focusable: blocking, alwaysOnTop: true, backgroundColor: blocking ? '#000000' : '#00000000',
      webPreferences: { preload: PRELOAD, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
    });
    win.setAlwaysOnTop(true, 'screen-saver');
    win.setIgnoreMouseEvents(!blocking);
    // the live blur films the display; the overlay must not film itself
    if (isPrimary && overlayLayers.some((l) => LIVE.has(l.id))) win.setContentProtection(true);
    win.setMenu(null);
    win.on('close', (e) => { if (!ending) e.preventDefault(); }); // Alt+F4 must not end it
    overlayData.set(win.webContents.id, {
      primary: isPrimary, screen: screenLayer || null, layers: isPrimary ? overlayLayers : [], shot: shots[d.id] || null, sourceId: ids[d.id] || null,
    });
    win.loadFile(path.join(__dirname, 'src', 'overlay.html'));
    win.once('ready-to-show', () => {
      if (!blocking) { win.setBounds(d.bounds); return win.showInactive(); }
      win.setBounds(d.bounds);
      win.show();
      win.setFullScreen(true);
      if (isPrimary) win.focus();
      pin(win, isPrimary);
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
  release();
  if (!control) { lastInfo = await previewInfo(); return createControl(); }
  if (control.isVisible()) return;
  await new Promise((r) => setTimeout(r, 250)); // let the overlay disappear before taking the new preview shot
  lastInfo = await previewInfo();
  control.webContents.send('shot', lastInfo);
  control.setSkipTaskbar(false);
  control.show();
  control.focus();
}

// ---------- auto-update from GitHub releases ----------
// Downloads new versions in the background; installs on the next quit or right away when asked.
let updater = null;
let upd = { state: app.isPackaged ? 'idle' : 'dev', version: app.getVersion() };
function sendUpdate(next) {
  if (next) upd = { ...upd, ...next };
  if (control && !control.isDestroyed()) control.webContents.send('update', upd);
}
function checkUpdates() {
  if (!updater || overlays.length || upd.state === 'downloading' || upd.state === 'ready') return;
  updater.checkForUpdates().catch((e) => sendUpdate({ state: 'error', error: e.message }));
}
function setupUpdates() {
  if (!app.isPackaged) return;
  ({ autoUpdater: updater } = require('electron-updater'));
  updater.autoDownload = true;
  updater.autoInstallOnAppQuit = true;
  updater.on('checking-for-update', () => sendUpdate({ state: 'checking' }));
  updater.on('update-not-available', () => sendUpdate({ state: 'current', checked: Date.now() }));
  updater.on('update-available', (i) => sendUpdate({ state: 'downloading', next: i.version, percent: 0 }));
  updater.on('download-progress', (p) => sendUpdate({ state: 'downloading', percent: Math.round(p.percent) }));
  updater.on('update-downloaded', (i) => sendUpdate({ state: 'ready', next: i.version }));
  updater.on('error', (e) => sendUpdate({ state: 'error', error: e?.message || String(e) }));
  setTimeout(checkUpdates, 4000);
  setInterval(checkUpdates, 3 * 60 * 60 * 1000);
}
ipcMain.handle('update-get', () => upd);
ipcMain.on('update-check', () => checkUpdates());
ipcMain.on('update-install', () => {
  if (upd.state !== 'ready' || overlays.length) return;
  release();
  setImmediate(() => updater.quitAndInstall(true, true)); // silent install, then start the new version
});

ipcMain.handle('init', () => lastInfo || previewInfo());
ipcMain.handle('autostart-get', () => readAuto().mode);
ipcMain.handle('autostart-set', (_e, mode, layers) => (['off', 'open', 'apply'].includes(mode) ? setAutostart(mode, layers) : { ok: false }));
ipcMain.handle('overlay-init', (e) => overlayData.get(e.sender.id) || null);
ipcMain.on('apply', (_e, cfg) => {
  if (!Array.isArray(cfg?.layers) || !cfg.layers.length) return;
  const delay = Math.max(0, Math.min(3600, Number(cfg.delay) || 0));
  const auto = readAuto();
  if (auto.mode === 'apply') writeAuto({ ...auto, layers: cfg.layers }); // autostart shows what was applied last
  control.setSkipTaskbar(true);
  control.hide();
  // 450 ms so the window is really gone before the screenshot for freeze and burn-in
  pending = setTimeout(() => startOverlays(cfg.layers), delay * 1000 + 450);
});

app.on('second-instance', () => end());

app.whenReady().then(async () => {
  recover(); // in case Dropdown was killed while a scene was running
  if (!globalShortcut.register(HOTKEY, end)) console.error('[Dropdown] hotkey already taken:', HOTKEY);
  lastInfo = await previewInfo();
  setupUpdates();
  let auto = process.argv.includes('--autostart') ? readAuto() : null;
  // dev only: DROPDOWN_DEMO='[{"id":"bsod","kind":"screen","opts":{}}]' starts a scene directly, for testing
  if (!app.isPackaged && process.env.DROPDOWN_DEMO) auto = { mode: 'apply', layers: JSON.parse(process.env.DROPDOWN_DEMO) };
  if (auto?.mode === 'apply' && auto.layers?.length) pending = setTimeout(() => startOverlays(auto.layers), 2500);
  else createControl();
});

app.on('will-quit', () => { globalShortcut.unregisterAll(); release(); });
app.on('window-all-closed', () => {}); // the app lives on while only overlays are open
