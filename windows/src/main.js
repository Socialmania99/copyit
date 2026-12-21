'use strict';
const {
  app, BrowserWindow, Tray, Menu, nativeImage, nativeTheme, clipboard, globalShortcut, ipcMain, protocol, net,
  session, shell, screen, desktopCapturer, Notification, dialog
} = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const os = require('os');
const { Store } = require('./store');
const { Core } = require('./core');

const APP_DIR = path.join(__dirname, '..', 'app');
const BUILD_DIR = path.join(__dirname, '..', 'build');
const APP_URL = 'copyit://app/';
const PRELOAD = path.join(__dirname, 'preload.js');
const IS_STORE = !!process.windowsStore;      // running as a Microsoft Store (MSIX) package
const HIDDEN_ARG = process.argv.includes('--hidden');
const TEST = process.env.COPYIT_TEST === '1';

if (process.env.COPYIT_DATA) app.setPath('userData', process.env.COPYIT_DATA);
app.setAppUserModelId('Copyit.Desktop');
protocol.registerSchemesAsPrivileged([{ scheme: 'copyit', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }]);

if (!TEST && !app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

let store, core, capture = null, floatWin = null, popupPinned = false, mainWin = null, popupWin = null, panelWin = null, ocrWin = null, snipWin = null, tray = null;
let isQuitting = false, frameStrip = false, ocrIdle = null;
const kinds = new Map();                       // webContents id -> 'main' | 'popup' | 'panel' | 'viewer' | 'ocr' | 'snip' | 'web'

/* ───────────────────────────── helpers ───────────────────────────── */
const sha = buf => crypto.createHash('sha256').update(buf).digest('hex').slice(0, 24);
const appWebContents = () => [...kinds.entries()].filter(([, k]) => k !== 'web').map(([id]) => require('electron').webContents.fromId(id)).filter(w => w && !w.isDestroyed());
const notify = (body, title = 'Copyit') => { try { if (Notification.isSupported()) new Notification({ title, body, silent: true }).show(); } catch { } };
const toast = (text, type) => { for (const w of appWebContents()) w.send('desk:toast', text, type || ''); };
const isAppUrl = u => typeof u === 'string' && u.startsWith(APP_URL);

function winState() { try { return JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'window-state.json'), 'utf8')); } catch { return {}; } }
function saveWinState(p) { try { fs.writeFileSync(path.join(app.getPath('userData'), 'window-state.json'), JSON.stringify({ ...winState(), ...p })); } catch { } }

function baseWebPrefs(kind) {
  return { preload: PRELOAD, contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true, spellcheck: false, additionalArguments: ['--copyit-kind=' + kind], devTools: !app.isPackaged };
}
function register(win, kind) {
  const id = win.webContents.id;
  kinds.set(id, kind);
  win.on('closed', () => kinds.delete(id));
  const wc = win.webContents;
  wc.on('will-navigate', (e, url) => { if (!isAppUrl(url)) { e.preventDefault(); if (/^(https?:|mailto:)/i.test(url)) shell.openExternal(url); } });
  wc.setWindowOpenHandler(({ url }) => {
    if (/^(blob:|copyit:)/i.test(url)) return { action: 'allow', overrideBrowserWindowOptions: { width: 900, height: 700, autoHideMenuBar: true, webPreferences: { sandbox: true, contextIsolation: true } } };
    if (/^(https?:|mailto:)/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  wc.on('will-attach-webview', e => e.preventDefault());
  try { win.setContentProtection(!!core.settings().hideFromCapture); } catch { }
}
const bgColor = () => (nativeTheme.shouldUseDarkColors ? '#0b0d1a' : '#ffffff');
const icon = () => nativeImage.createFromPath(path.join(BUILD_DIR, 'icon.png'));

/* ───────────────────────────── custom protocol ───────────────────────────── */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.wasm': 'application/wasm', '.gz': 'application/gzip', '.txt': 'text/plain; charset=utf-8', '.mp4': 'video/mp4' };
const CSP = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https: http:; media-src 'self' data: blob: https: http:; frame-src *; connect-src 'self' blob: data: https: http:; worker-src 'self' blob:; font-src 'self' data:; object-src 'none'; base-uri 'self'";
const NO_UI_SCRIPT = new Set(['offscreen.html', 'snip.html', 'campip.html']);

function serveApp(request) {
  let rel;
  try { rel = decodeURIComponent(new URL(request.url).pathname); } catch { return new Response('Bad request', { status: 400 }); }
  rel = rel.replace(/^\/+/, '') || 'dashboard.html';
  const file = path.normalize(path.join(APP_DIR, rel));
  if (!file.startsWith(APP_DIR + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return new Response('Not found', { status: 404 });
  const ext = path.extname(file).toLowerCase();
  const headers = { 'content-type': MIME[ext] || 'application/octet-stream', 'content-security-policy': CSP, 'cache-control': 'no-cache' };
  if (ext === '.html') {
    let html = fs.readFileSync(file, 'utf8');
    const ui = !NO_UI_SCRIPT.has(rel);
    const headTag = '<script src="shim.js"></script>' + (ui ? '<link rel="stylesheet" href="desktop.css">' : '');
    html = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, m => m + headTag) : headTag + html;
    if (ui) html = /<\/head>/i.test(html) ? html.replace(/<\/head>/i, '<link rel="stylesheet" href="pro.css"></head>') : html;
    if (ui) html = /<\/body>/i.test(html) ? html.replace(/<\/body>/i, '<script src="desktop.js"></script><script src="pro.js"></script></body>') : html + '<script src="desktop.js"></script><script src="pro.js"></script>';
    return new Response(html, { headers });
  }
  return new Response(fs.readFileSync(file), { headers });
}

/* ───────────────────────────── windows ───────────────────────────── */
function createMain(show = true) {
  const st = winState();
  const b = st.bounds || {};
  mainWin = new BrowserWindow({
    width: b.width || 1280, height: b.height || 820, x: b.x, y: b.y, minWidth: 360, minHeight: 520,
    show: false, title: 'Copyit', icon: icon(), backgroundColor: bgColor(), autoHideMenuBar: true,
    webPreferences: baseWebPrefs('main')
  });
  mainWin.setMenuBarVisibility(false);
  register(mainWin, 'main');
  if (st.maximized) mainWin.maximize();
  mainWin.loadURL(APP_URL + 'dashboard.html');
  mainWin.once('ready-to-show', () => { if (show) mainWin.show(); });
  const keep = () => { if (!mainWin || mainWin.isDestroyed() || mainWin.isMinimized()) return; saveWinState({ maximized: mainWin.isMaximized(), ...(mainWin.isMaximized() ? {} : { bounds: mainWin.getBounds() }) }); };
  mainWin.on('resize', keep); mainWin.on('move', keep);
  mainWin.on('close', e => {
    if (isQuitting) return;
    if (core.settings().closeToTray && tray) {
      e.preventDefault(); mainWin.hide();
      if (!winState().trayTipShown) { saveWinState({ trayTipShown: true }); notify('Copyit is still running in the tray. Right-click the tray icon to quit.'); }
    }
  });
  mainWin.on('closed', () => { mainWin = null; });
}
function showMain() {
  if (!mainWin || mainWin.isDestroyed()) createMain(true);
  if (mainWin.isMinimized()) mainWin.restore();
  mainWin.show(); mainWin.focus();
}
function navigateMain(url) {
  showMain();
  if (mainWin.webContents.getURL() !== url) mainWin.loadURL(url);
}

function placeNear(win, anchor) {
  const disp = screen.getDisplayNearestPoint(anchor), wa = disp.workArea, [w, h] = win.getSize();
  let x = Math.round(anchor.x - w / 2), y = Math.round(anchor.y - h - 8);
  if (anchor.y < wa.y + wa.height / 2) y = Math.round(anchor.y + 8);
  x = Math.min(Math.max(x, wa.x + 8), wa.x + wa.width - w - 8);
  y = Math.min(Math.max(y, wa.y + 8), wa.y + wa.height - h - 8);
  win.setPosition(x, y);
}
function ensurePopup() {
  if (popupWin && !popupWin.isDestroyed()) return popupWin;
  popupWin = new BrowserWindow({
    width: 440, height: 680, show: false, frame: false, resizable: true, minWidth: 360, minHeight: 420, skipTaskbar: true, alwaysOnTop: true, fullscreenable: false,
    backgroundColor: bgColor(), icon: icon(), webPreferences: baseWebPrefs('popup')
  });
  register(popupWin, 'popup');
  popupWin.loadURL(APP_URL + 'popup.html');
  popupWin.on('blur', () => { if (popupWin && !popupPinned && !popupWin.webContents.isDevToolsOpened()) popupWin.hide(); });
  popupWin.on('closed', () => { popupWin = null; });
  return popupWin;
}
function togglePopup(anchor) {
  const w = ensurePopup();
  if (w.isVisible()) { w.hide(); return; }
  placeNear(w, anchor || screen.getCursorScreenPoint());
  w.show(); w.focus();
}
function openPanel() {
  if (panelWin && !panelWin.isDestroyed()) { panelWin.show(); panelWin.focus(); return; }
  const wa = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea, W = 400;
  panelWin = new BrowserWindow({
    width: W, height: wa.height, x: wa.x + wa.width - W, y: wa.y, minWidth: 340, minHeight: 420, show: false, title: 'Copyit panel', icon: icon(),
    backgroundColor: bgColor(), autoHideMenuBar: true, alwaysOnTop: !!core.settings().panelOnTop, webPreferences: baseWebPrefs('panel')
  });
  panelWin.setMenuBarVisibility(false);
  register(panelWin, 'panel');
  panelWin.loadURL(APP_URL + 'sidepanel.html');
  panelWin.once('ready-to-show', () => panelWin.show());
  panelWin.on('closed', () => { panelWin = null; });
}
function openViewer(opts) {
  const url = String(opts.url || '');
  const W = Math.max(320, Math.min(opts.width || 560, 1400)), H = Math.max(240, Math.min(opts.height || 500, 1000));
  const common = { width: W, height: H, x: opts.left, y: opts.top, show: false, icon: icon(), backgroundColor: bgColor(), autoHideMenuBar: true, title: 'Copyit preview' };
  let win;
  if (isAppUrl(url)) {
    win = new BrowserWindow({ ...common, webPreferences: baseWebPrefs('viewer') });
    register(win, 'viewer');
  } else if (/^https?:/i.test(url)) {                          // a website preview: plain, locked-down window with no access to Copyit
    win = new BrowserWindow({ ...common, title: 'Preview', webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, partition: 'persist:preview', devTools: false } });
    win.webContents.setWindowOpenHandler(({ url: u }) => { if (/^https?:/i.test(u)) shell.openExternal(u); return { action: 'deny' }; });
    win.webContents.session.setPermissionRequestHandler((_wc, _p, cb) => cb(false));
    try { win.setContentProtection(!!core.settings().hideFromCapture); } catch { }
  } else return null;
  win.setMenuBarVisibility(false);
  win.loadURL(url);
  win.once('ready-to-show', () => win.show());
  return win;
}

/* hides every visible Copyit window for a moment (used for screenshots); the returned function brings them back */
function hideAppWindows() {
  const hidden = BrowserWindow.getAllWindows().filter(w => !w.isDestroyed() && w.isVisible() && [...kinds.entries()].some(([id, k]) => k !== 'web' && k !== 'snip' && w.webContents.id === id));
  hidden.forEach(w => w.hide());
  return () => hidden.forEach(w => { if (!w.isDestroyed()) w.showInactive(); });
}

/* ───────────────────────────── floating compact window ───────────────────────────── */
const FLOAT_FULL = { width: 360, height: 540 }, FLOAT_MINI = { width: 230, height: 46 };
let floatMini = false;
function ensureFloat() {
  if (floatWin && !floatWin.isDestroyed()) return floatWin;
  const ws = winState().float || {}, wa = screen.getPrimaryDisplay().workArea;
  const b = { x: Number.isFinite(ws.x) ? ws.x : wa.x + wa.width - FLOAT_FULL.width - 24, y: Number.isFinite(ws.y) ? ws.y : wa.y + 80 };
  floatMini = false;
  floatWin = new BrowserWindow({
    ...FLOAT_FULL, x: b.x, y: b.y, minWidth: 300, minHeight: 300, show: false, frame: false, transparent: false, resizable: true, skipTaskbar: true, alwaysOnTop: ws.top !== false, fullscreenable: false,
    maximizable: false, title: 'Copyit floating', icon: icon(), backgroundColor: bgColor(), thickFrame: true, webPreferences: baseWebPrefs('compact')
  });
  register(floatWin, 'compact');
  floatWin.setAlwaysOnTop(ws.top !== false, 'floating');
  floatWin.setOpacity(Math.min(1, Math.max(.4, (ws.opacity || 100) / 100)));
  floatWin.loadURL(APP_URL + 'compact.html');
  floatWin.once('ready-to-show', () => floatWin.show());
  floatWin.on('moved', () => { if (!floatWin.isDestroyed()) { const [x, y] = floatWin.getPosition(); saveWinState({ float: { ...(winState().float || {}), x, y } }); } });
  floatWin.on('closed', () => { floatWin = null; });
  return floatWin;
}
function toggleFloat(forceShow) {
  if (floatWin && !floatWin.isDestroyed() && floatWin.isVisible() && !forceShow) { floatWin.hide(); return; }
  const w = ensureFloat(); w.show(); w.focus();
}

/* ───────────────────────────── tray + shortcuts ───────────────────────────── */
function buildTray() {
  if (tray) return;
  const img = nativeImage.createFromPath(path.join(BUILD_DIR, 'tray.png'));
  tray = new Tray(img.isEmpty() ? icon() : img);
  tray.setToolTip('Copyit');
  tray.on('click', () => togglePopup(tray.getBounds ? (() => { const b = tray.getBounds(); return { x: b.x + b.width / 2, y: b.y }; })() : undefined));
  tray.on('double-click', () => showMain());
  refreshTrayMenu();
}
function refreshTrayMenu() {
  if (!tray) return;
  const s = core.settings();
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open Copyit', click: showMain },
    { label: 'Quick panel', click: () => togglePopup() },
    { label: 'Floating Copyit (compact)', click: () => toggleFloat(true) },
    { label: 'Side panel', click: openPanel },
    { type: 'separator' },
    { label: 'Save clipboard now', click: () => saveClipboardNow('clipboard-button') },
    { label: 'Copy text from screen', click: () => startSnip() },
    { type: 'separator' },
    { label: 'Capture Studio…', click: () => capture.openStudio() },
    { label: 'Screenshot: whole screen', click: () => capture.shotScreen(screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).id, 0, true) },
    { label: 'Screenshot: drag a box', click: () => pickRegion('shot') },
    { label: 'Start or stop recording', click: () => capture.command('toggleRecord') },
    { type: 'separator' },
    { label: 'Save what I copy automatically', type: 'checkbox', checked: !!s.monitor, click: i => core.patchSettings({ monitor: i.checked }) },
    { label: 'Privacy screen (blur all clips)', type: 'checkbox', checked: !!s.blurAll, click: i => core.patchSettings({ blurAll: i.checked }) },
    { type: 'separator' },
    { label: 'Settings', click: () => navigateMain(APP_URL + 'settings.html#desktop') },
    { label: 'Quit Copyit', click: () => { isQuitting = true; app.quit(); } }
  ]));
}
const hotkeyState = { popup: false, ocr: false, float: false, shot: false, rec: false };
function updateShortcuts(s) {
  globalShortcut.unregisterAll();
  hotkeyState.popup = hotkeyState.ocr = hotkeyState.float = hotkeyState.shot = hotkeyState.rec = false;
  const reg = (acc, fn) => { try { return !!acc && globalShortcut.register(acc, fn); } catch { return false; } };
  hotkeyState.popup = reg(s.hotkey, () => togglePopup());
  hotkeyState.ocr = reg(s.ocrHotkey, () => startSnip());
  hotkeyState.float = reg(s.floatHotkey, () => toggleFloat());
  hotkeyState.shot = reg(s.shotHotkey, () => pickRegion('shot'));
  hotkeyState.rec = reg(s.recHotkey, () => capture.command('toggleRecord'));
}

/* ───────────────────────────── clipboard watcher ───────────────────────────── */
let lastSig = '', monTimer = null, clearTimer = null;
const sigText = t => 't:' + crypto.createHash('sha1').update(t).digest('hex');
function sigImage(img) {
  const bmp = img.toBitmap(), n = Math.min(8192, bmp.length), step = Math.max(1, Math.floor(bmp.length / n)), sample = Buffer.alloc(n);
  for (let i = 0, j = 0; j < n && i < bmp.length; i += step, j++) sample[j] = bmp[i];
  const s = img.getSize();
  return 'i:' + s.width + 'x' + s.height + ':' + crypto.createHash('sha1').update(sample).digest('hex');
}
function currentSig() {
  let t = ''; try { t = clipboard.readText(); } catch { }
  if (t && t.trim()) return sigText(t);
  try { const img = clipboard.readImage(); if (!img.isEmpty()) return sigImage(img); } catch { }
  return '';
}
function excludedByApp() {
  for (const f of ['ExcludeClipboardContentFromMonitorProcessing', 'Clipboard Viewer Ignore']) { try { if (clipboard.readBuffer(f).length) return true; } catch { } }
  for (const f of ['CanIncludeInClipboardHistory', 'CanUploadToCloudClipboard']) { try { const b = clipboard.readBuffer(f); if (b.length >= 4 && b.readUInt32LE(0) === 0) return true; } catch { } }
  return false;
}
async function saveImage(img, source) {
  const { MAX_IMAGE_BYTES } = core.lib;
  let buf = img.toPNG(), mime = 'image/png', ext = 'PNG';
  if (buf.length > MAX_IMAGE_BYTES) { buf = img.toJPEG(88); mime = 'image/jpeg'; ext = 'JPG'; if (buf.length > MAX_IMAGE_BYTES) return { ok: false, error: 'Image too large' }; }
  const { width: w, height: h } = img.getSize();
  const th = (w > 280 || h > 280) ? img.resize(w >= h ? { width: 280, quality: 'good' } : { height: 280, quality: 'good' }) : img;
  const dataUrl = `data:${mime};base64,${buf.toString('base64')}`;
  const res = core.saveEntry({ content: `Image ${w}×${h} ${ext}`, kind: 'image', source, hash: sha(buf), image: { mime, w, h, size: buf.length, thumb: th.toDataURL() } }, dataUrl);
  if (res.ok && !res.duplicate) scanImage(res.id, dataUrl);
  return res;
}
async function saveClipboardNow(source = 'clipboard-monitor') {
  let text = ''; try { text = clipboard.readText(); } catch { }
  const s = core.settings();
  if (text && text.trim()) {
    let html = ''; try { html = clipboard.readHTML(); } catch { }
    if (source === 'clipboard-monitor' && s.skipSensitive && core.detect(text, s)) return { ok: false, skipped: true };
    return core.saveEntry({ content: text, html: html || undefined, source });
  }
  try { const img = clipboard.readImage(); if (!img.isEmpty()) return saveImage(img, source); } catch { }
  return { ok: false, error: 'The clipboard is empty.' };
}
function tick() {
  const s = core.settings();
  if (!s.monitor) return;
  let sig = ''; try { sig = currentSig(); } catch { }
  if (!sig || sig === lastSig) return;
  lastSig = sig;
  if (s.skipPM && excludedByApp()) return;
  saveClipboardNow('clipboard-monitor').catch(() => { });
}
function setMonitor(on) {
  if (on && !monTimer) { try { lastSig = currentSig(); } catch { lastSig = ''; } monTimer = setInterval(tick, 800); }
  else if (!on && monTimer) { clearInterval(monTimer); monTimer = null; }
}
function scheduleClear(text) {
  const s = core.settings();
  if (!(s.clearAfter > 0) || !text) return;
  if (!core.detect(text, s)) return;
  clearTimeout(clearTimer);
  clearTimer = setTimeout(() => { try { if (clipboard.readText() === text) { clipboard.clear(); lastSig = ''; } } catch { } }, s.clearAfter * 1000);
}

/* ───────────────────────────── text reader (OCR) ───────────────────────────── */
const pending = new Map(); let rid = 1;
function requestTo(wc, msg, ms = 8000, sender = {}) {
  return new Promise(resolve => {
    const id = rid++, t = setTimeout(() => { pending.delete(id); resolve({ none: true }); }, ms);
    pending.set(id, r => { clearTimeout(t); resolve(r); });
    try { wc.send('rt:msg', id, msg, sender); } catch { clearTimeout(t); pending.delete(id); resolve({ none: true }); }
  });
}
ipcMain.handle('rt:reply', (_e, id, response, none) => { const p = pending.get(id); if (p) { pending.delete(id); p({ none: !!none, response }); } });

async function ensureOcr() {
  clearTimeout(ocrIdle);
  ocrIdle = setTimeout(() => { if (ocrWin && !ocrWin.isDestroyed()) ocrWin.destroy(); ocrWin = null; }, 180000);
  if (ocrWin && !ocrWin.isDestroyed()) return ocrWin;
  ocrWin = new BrowserWindow({ show: false, width: 400, height: 300, webPreferences: { ...baseWebPrefs('ocr'), backgroundThrottling: false } });
  register(ocrWin, 'ocr');
  await ocrWin.loadURL(APP_URL + 'offscreen.html');
  return ocrWin;
}
async function runOcr(dataUrl) {
  try {
    const w = await ensureOcr();
    const r = await requestTo(w.webContents, { target: 'offscreen', type: 'OCR_RUN', image: dataUrl }, 180000);
    return r.response || { ok: false, error: 'The text reader did not answer.' };
  } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
}
async function scanImage(id, dataUrl) {
  if (!core.settings().scanImages || core.settings().sensDetect === false) return;
  const r = await runOcr(dataUrl);
  if (r && r.ok && r.text) { const label = core.detect(r.text); if (label) core.markSensitive(id, label); }
}

/* ───────────────────────────── screen text capture ───────────────────────────── */
let snipState = null, snipResolve = null;
const pickRegion = mode => new Promise(res => { if (snipWin) return res({ ok: false }); snipResolve = res; startSnip(mode).then(() => { if (!snipWin && snipResolve) { snipResolve({ ok: false }); snipResolve = null; } }); });
async function startSnip(mode = 'text') {
  if (snipWin) return;
  try {
    if (popupWin && popupWin.isVisible()) { popupWin.hide(); await new Promise(r => setTimeout(r, 180)); }
    const disp = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()), sf = disp.scaleFactor;
    const size = { width: Math.round(disp.size.width * sf), height: Math.round(disp.size.height * sf) };
    const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: size });
    const src = sources.find(s => String(s.display_id) === String(disp.id)) || sources[0];
    if (!src || src.thumbnail.isEmpty()) { notify('Could not capture the screen.'); return; }
    snipState = { image: src.thumbnail, display: disp, mode };
    snipWin = new BrowserWindow({
      x: disp.bounds.x, y: disp.bounds.y, width: disp.bounds.width, height: disp.bounds.height, frame: false, resizable: false, movable: false, minimizable: false,
      skipTaskbar: true, alwaysOnTop: true, show: false, hasShadow: false, backgroundColor: '#000000', webPreferences: baseWebPrefs('snip')
    });
    register(snipWin, 'snip');
    snipWin.setAlwaysOnTop(true, 'screen-saver');
    snipWin.setBounds(disp.bounds);
    snipWin.on('closed', () => { snipWin = null; snipState = null; if (snipResolve) { snipResolve({ ok: false }); snipResolve = null; } });
    await snipWin.loadURL(APP_URL + 'snip.html');
    snipWin.show(); snipWin.focus();
  } catch (e) { notify('Screen capture failed: ' + (e && e.message || e)); if (snipWin && !snipWin.isDestroyed()) snipWin.destroy(); snipWin = null; snipState = null; }
}
async function finishSnip(rect) {
  const st = snipState, done = snipResolve; snipResolve = null;
  if (snipWin && !snipWin.isDestroyed()) snipWin.destroy();
  snipWin = null; snipState = null;
  if (!st || !rect || rect.w < 6 || rect.h < 6) { if (done) done({ ok: false }); return { ok: false }; }
  if (st.mode === 'pick') { const r = { ok: true, rect: { x: Math.round(rect.x), y: Math.round(rect.y), w: Math.round(rect.w), h: Math.round(rect.h) }, displayId: st.display.id, bounds: st.display.bounds, scale: st.display.scaleFactor }; if (done) done(r); return r; }
  const full = st.image.getSize(), kx = full.width / st.display.bounds.width, ky = full.height / st.display.bounds.height;
  const crop = st.image.crop({ x: Math.max(0, Math.round(rect.x * kx)), y: Math.max(0, Math.round(rect.y * ky)), width: Math.max(8, Math.round(rect.w * kx)), height: Math.max(8, Math.round(rect.h * ky)) });
  if (st.mode === 'shot') {
    let r; try { r = await capture.saveShotImage(crop, 'Region capture'); } catch (e) { notify('Screenshot failed: ' + (e && e.message || e)); if (TEST) console.error('shot failed', e); r = { ok: false, error: String(e && e.message || e) }; }
    if (done) done(r); return r;
  }
  notify('Reading text…');
  const r = await runOcr(crop.toDataURL());
  const text = r && r.ok ? String(r.text || '').trim() : '';
  if (!text) { notify(r && r.error ? r.error : 'No text found in that area.'); return { ok: false }; }
  clipboard.writeText(text); lastSig = sigText(text);
  const s = core.settings();
  if (s.saveScreenText) core.saveEntry({ content: text, source: 'screen-text' });
  scheduleClear(text);
  notify(`Copied ${text.length} characters from the screen.`);
  toast('Copied text from screen');
  return { ok: true, text };
}

/* ───────────────────────────── settings applied to the system ───────────────────────────── */
let lastApplied = '';
function applySettings() {
  const s = core.settings();
  const key = JSON.stringify([s.hotkey, s.ocrHotkey, s.floatHotkey, s.shotHotkey, s.recHotkey, s.monitor, s.autostart, s.hideFromCapture, s.blurAll, s.panelOnTop]);
  if (key === lastApplied) return;
  lastApplied = key;
  updateShortcuts(s);
  setMonitor(!!s.monitor);
  if (!IS_STORE) { try { app.setLoginItemSettings({ openAtLogin: !!s.autostart, args: ['--hidden'] }); } catch { } }   // Store builds use the manifest StartupTask (Windows Settings > Startup apps)
  for (const [id, k] of kinds) { if (k === 'web') continue; const wc = require('electron').webContents.fromId(id); const w = wc && BrowserWindow.fromWebContents(wc); try { w && w.setContentProtection(!!s.hideFromCapture); } catch { } }
  if (panelWin && !panelWin.isDestroyed()) panelWin.setAlwaysOnTop(!!s.panelOnTop);
  refreshTrayMenu();
}

/* ───────────────────────────── IPC ───────────────────────────── */
const winOf = e => BrowserWindow.fromWebContents(e.sender);
function tabInfo(wc) { const w = BrowserWindow.fromWebContents(wc); return { id: wc.id, windowId: w ? w.id : -1, url: wc.getURL(), active: !!(w && w.isFocused()), title: wc.getTitle() }; }
function setupIpc() {
  ipcMain.on('app:info', e => {
    e.returnValue = { version: app.getVersion(), platform: process.platform, packaged: app.isPackaged, settings: core.settings(), store: IS_STORE };
  });
  ipcMain.handle('st:get', (_e, area, keys) => store.get(area, keys));
  ipcMain.handle('st:set', (_e, area, items) => { store.set(area, items); });
  ipcMain.handle('st:remove', (_e, area, keys) => { store.remove(area, keys); });
  ipcMain.handle('st:clear', (_e, area) => { store.clear(area); });
  ipcMain.handle('st:bytes', () => store.bytes());

  ipcMain.handle('rt:send', async (e, msg) => {
    switch (msg && msg.type) {
      case 'SAVE_ENTRY': { const r = core.saveEntry(msg.entry || {}, msg.blob); if (r.ok && !r.duplicate && msg.entry && msg.entry.kind === 'image') scanImage(r.id, msg.blob); return r; }
      case 'SAVE_TEXT': return core.saveEntry({ content: msg.text, source: msg.source || 'manual' });
      case 'SYNC_SCRIPTS': return { ok: true };
    }
    const targets = appWebContents().filter(w => w !== e.sender && ['main', 'popup', 'panel', 'viewer'].includes(kinds.get(w.id)));
    if (!targets.length) return undefined;
    return new Promise(resolve => {
      let left = targets.length;
      for (const wc of targets) requestTo(wc, msg, 8000, { tab: tabInfo(e.sender) }).then(r => { if (!r.none) resolve(r.response); if (--left === 0) resolve(undefined); });
    });
  });

  ipcMain.handle('tabs:create', (e, { url }) => {
    if (isAppUrl(url)) { navigateMain(url); return {}; }
    if (/^(https?:|mailto:)/i.test(url)) shell.openExternal(url);
    return {};
  });
  ipcMain.handle('tabs:query', (_e, q) => {
    const pats = [].concat(q.url || []).map(p => String(p).replace(/\*$/, ''));
    const out = [];
    if (mainWin && !mainWin.isDestroyed()) {
      const u = mainWin.webContents.getURL();
      if (!pats.length || pats.some(p => u.startsWith(p))) out.push(tabInfo(mainWin.webContents));
    }
    return out;
  });
  ipcMain.handle('tabs:get', (_e, id) => { const wc = require('electron').webContents.fromId(id); if (!wc) throw new Error('No tab'); return tabInfo(wc); });
  ipcMain.handle('tabs:getCurrent', e => tabInfo(e.sender));
  ipcMain.handle('tabs:update', (_e, id, props) => {
    const wc = require('electron').webContents.fromId(id); if (!wc) throw new Error('No tab');
    if (props.url && isAppUrl(props.url)) wc.loadURL(props.url);
    const w = BrowserWindow.fromWebContents(wc); if (w && props.active !== false) { w.show(); w.focus(); }
    return tabInfo(wc);
  });
  ipcMain.handle('win:create', (_e, opts) => { const w = openViewer(opts); return { id: w ? w.id : -1 }; });
  ipcMain.handle('win:getCurrent', e => { const w = winOf(e); const b = w ? w.getBounds() : {}; return { id: w ? w.id : -1, left: b.x, top: b.y, width: b.width, height: b.height, focused: !!(w && w.isFocused()) }; });
  ipcMain.handle('win:update', (_e, id, props) => { const w = BrowserWindow.fromId(id); if (w && props.focused) { w.show(); w.focus(); } return {}; });
  ipcMain.handle('win:closeSelf', e => {
    const w = winOf(e); if (!w) return;
    if (w === mainWin) return;                       // the main window is closed with its own button
    if (w === popupWin || w === floatWin) w.hide(); else w.close();
  });
  ipcMain.handle('panel:open', () => { openPanel(); if (popupWin && popupWin.isVisible()) popupWin.hide(); });
  ipcMain.handle('dnr:update', (_e, o) => { frameStrip = !!(o && o.addRules && o.addRules.length); return {}; });

  ipcMain.handle('desk:ocrScreen', () => { startSnip(); return true; });
  ipcMain.handle('desk:saveClipboardNow', () => saveClipboardNow('clipboard-button'));
  ipcMain.handle('desk:selfCopy', (_e, { text } = {}) => {
    setTimeout(() => { try { lastSig = currentSig(); } catch { } }, 60);
    if (typeof text === 'string') scheduleClear(text);
    return true;
  });
  ipcMain.handle('desk:status', () => ({ monitor: !!core.settings().monitor, hotkeys: { ...hotkeyState }, dataDir: app.getPath('userData'), version: app.getVersion(), packaged: app.isPackaged, store: store.bytes() }));
  ipcMain.handle('desk:openDataFolder', () => shell.openPath(app.getPath('userData')));
  ipcMain.handle('desk:ocrImage', async (_e, dataUrl) => (typeof dataUrl === 'string' && dataUrl.startsWith('data:image/')) ? runOcr(dataUrl) : { ok: false, error: 'Not an image.' });
  ipcMain.handle('desk:quit', () => { isQuitting = true; app.quit(); });
  ipcMain.handle('desk:version', () => app.getVersion());
  ipcMain.handle('desk:openStartupSettings', () => shell.openExternal('ms-settings:startupapps'));
  ipcMain.handle('desk:testHotkey', (_e, acc) => {
    const s = core.settings();
    if (acc === s.hotkey && hotkeyState.popup) return { ok: true };
    if (acc === s.ocrHotkey && hotkeyState.ocr) return { ok: true };
    try { const ok = globalShortcut.register(acc, () => { }); if (ok) globalShortcut.unregister(acc); return { ok }; } catch { return { ok: false }; }
  });
  ipcMain.handle('desk:wipeAll', () => {
    store.clear('local'); store.flush(); clipboard.clear();
    try { fs.rmSync(path.join(app.getPath('userData'), 'window-state.json'), { force: true }); } catch { }
    isQuitting = true; app.relaunch(); app.exit(0);
  });
  ipcMain.handle('desk:popupPin', e => { if (kinds.get(e.sender.id) !== 'popup') return { pinned: false }; popupPinned = !popupPinned; return { pinned: popupPinned }; });
  ipcMain.handle('cmp:open', () => { toggleFloat(true); if (popupWin && popupWin.isVisible() && !popupPinned) popupWin.hide(); return true; });
  const isFloat = e => kinds.get(e.sender.id) === 'compact';
  ipcMain.handle('cmp:mini', (e, on) => {
    if (!isFloat(e) || !floatWin) return false;
    if (on && !floatMini) { saveWinState({ float: { ...(winState().float || {}), fw: floatWin.getSize()[0], fh: floatWin.getSize()[1] } }); floatWin.setResizable(true); floatWin.setMinimumSize(FLOAT_MINI.width, FLOAT_MINI.height); floatWin.setSize(FLOAT_MINI.width, FLOAT_MINI.height); }
    if (!on && floatMini) { const f = winState().float || {}; floatWin.setMinimumSize(300, 300); floatWin.setSize(f.fw || FLOAT_FULL.width, f.fh || FLOAT_FULL.height); }
    floatMini = !!on; return true;
  });
  ipcMain.handle('cmp:top', (e, on) => { if (!isFloat(e) || !floatWin) return false; floatWin.setAlwaysOnTop(!!on, 'floating'); saveWinState({ float: { ...(winState().float || {}), top: !!on } }); return true; });
  ipcMain.handle('cmp:opacity', (e, pct) => { if (!isFloat(e) || !floatWin) return false; const v = Math.min(100, Math.max(40, +pct || 100)); floatWin.setOpacity(v / 100); saveWinState({ float: { ...(winState().float || {}), opacity: v } }); return v; });
  ipcMain.handle('cmp:state', e => { const f = winState().float || {}; return isFloat(e) ? { top: f.top !== false, opacity: f.opacity || 100, mini: floatMini } : null; });
  ipcMain.handle('cmp:openDash', e => { if (!isFloat(e)) return false; showMain(); return true; });
  ipcMain.handle('desk:snipText', e => { if (!isFloat(e)) return false; startSnip(); return true; });
  ipcMain.handle('desk:shotRegion', e => { if (!isFloat(e)) return false; pickRegion('shot'); return true; });
  ipcMain.handle('desk:shotFull', e => { if (!isFloat(e)) return false; capture.shotScreen(screen.getDisplayMatching(floatWin ? floatWin.getBounds() : screen.getPrimaryDisplay().bounds).id, 0, true); return true; });
  ipcMain.handle('desk:toggleRecord', e => { if (!isFloat(e)) return false; capture.command('toggleRecord'); return true; });
  ipcMain.handle('snip:init', e => {
    if (!snipState || kinds.get(e.sender.id) !== 'snip') return null;
    return { image: snipState.image.toDataURL(), w: snipState.display.bounds.width, h: snipState.display.bounds.height, mode: snipState.mode };
  });
  ipcMain.handle('snip:done', (e, rect) => { if (kinds.get(e.sender.id) !== 'snip') return { ok: false }; return finishSnip(rect); });
}

/* ───────────────────────────── start ───────────────────────────── */
app.on('second-instance', (_e, argv) => {
  if (argv.includes('--capture-text')) startSnip();
  else if (argv.includes('--popup')) togglePopup();
  else showMain();
});
app.on('before-quit', () => { isQuitting = true; if (store) store.flush(); });
app.on('will-quit', () => { globalShortcut.unregisterAll(); });
app.on('window-all-closed', () => { /* the tray keeps Copyit alive; Quit is in the tray menu */ if (!tray || isQuitting) app.quit(); });
app.on('activate', showMain);

app.whenReady().then(() => {
  store = new Store(app.getPath('userData'));
  core = new Core(store, APP_DIR);
  protocol.handle('copyit', serveApp);

  const ses = session.defaultSession;
  const okPerm = new Set(['clipboard-read', 'clipboard-sanitized-write', 'fullscreen']);
  const capOnly = new Set(['media', 'display-capture']);       // camera, microphone and screen: only the Capture Studio window may ask
  ses.setPermissionRequestHandler((wc, perm, cb, d) => cb(isAppUrl(d && d.requestingUrl) && (okPerm.has(perm) || (capOnly.has(perm) && ['capture', 'campip'].includes(kinds.get(wc.id))))));
  ses.setPermissionCheckHandler((wc, perm, origin) => isAppUrl(origin) && (okPerm.has(perm) || (capOnly.has(perm) && !!wc && kinds.get(wc.id) === 'capture')));
  ses.webRequest.onHeadersReceived((details, cb) => {      // link preview: lift frame blocks, only inside Copyit's own preview frames
    const parent = details.frame && details.frame.parent && details.frame.parent.url;
    if (frameStrip && details.resourceType === 'subFrame' && isAppUrl(parent)) {
      const h = { ...details.responseHeaders };
      for (const k of Object.keys(h)) if (/^(x-frame-options|content-security-policy(-report-only)?)$/i.test(k)) delete h[k];
      return cb({ responseHeaders: h });
    }
    cb({});
  });
  Menu.setApplicationMenu(null);
  setupIpc();
  capture = require('./capture').init({ app, BrowserWindow, ipcMain, desktopCapturer, screen, clipboard, dialog, shell, core, kinds, register, baseWebPrefs, APP_URL, notify, TEST,
    saveImage: (img, src) => saveImage(img, src), hideAppWindows, pickRegion, icon, bgColor, toast: t => toast(t), markClipboard: () => { try { lastSig = currentSig(); } catch { } } });
  store.on('changed', (changes, area) => {
    for (const w of appWebContents()) w.send('st:changed', changes, area);
    if (area === 'local' && changes.copyitSettings) { clearTimeout(applySettings._t); applySettings._t = setTimeout(applySettings, 120); }
  });

  if (TEST) global.__copyitTest = { togglePopup, toggleFloat, pickRegion, capture, popup: () => popupWin, float: () => floatWin };   // used by test/e2e-capture.js only
  if (!TEST) buildTray();
  // started by Windows at sign-in? (--hidden for the installer build; the Store StartupTask passes no arguments, so use uptime as a hint)
  const hidden = HIDDEN_ARG || (IS_STORE && core.settings().autostart && os.uptime() < 150);
  createMain(!hidden);
  applySettings();
  setInterval(() => { try { core.sweepSensitive(); } catch { } }, 60000);
  if (process.platform === 'win32') {
    try { app.setUserTasks([
      { program: process.execPath, arguments: '--capture-text', iconPath: process.execPath, iconIndex: 0, title: 'Copy text from screen', description: 'Drag a box over text on your screen' },
      { program: process.execPath, arguments: '--popup', iconPath: process.execPath, iconIndex: 0, title: 'Quick panel', description: 'Open the Copyit quick panel' }
    ]); } catch { }
  }
  if (process.argv.includes('--capture-text')) setTimeout(startSnip, 600);
});

module.exports = { saveClipboardNow };
