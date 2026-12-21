'use strict';
/* Copyit Capture Studio (main process): screenshots, screen recording files and live streaming.
   The studio window (app/capture.html) does the recording with the browser engine and sends the data here in small chunks;
   this module saves files and, for live streaming, hands the data to ffmpeg. Nothing is uploaded except to the
   address the person types in for a live stream. */
const path = require('path');
const fs = require('fs');
const { spawn, spawnSync } = require('child_process');

const pad = n => String(n).padStart(2, '0');
const stamp = () => { const d = new Date(); return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`; };
const STREAM_URL = /^(rtmps?|srt):\/\/[^\s"'<>|&;`$]+$/i;

/* builds the ffmpeg command line for a live stream; exported so it can be tested without ffmpeg */
function streamArgs(url, opt = {}, test = false) {
  const h = [360, 480, 720, 1080].includes(+opt.height) ? +opt.height : 720;
  const fps = [15, 24, 30, 60].includes(+opt.fps) ? +opt.fps : 30;
  const kb = Math.min(12000, Math.max(500, Math.round(+opt.kbps || 2500)));
  const args = ['-hide_banner', '-loglevel', 'info', '-stats', '-probesize', '200000', '-analyzeduration', '1000000', '-i', 'pipe:0',
    '-vf', `scale=-2:${h},format=yuv420p`, '-r', String(fps),
    '-c:v', 'libx264', '-preset', 'veryfast', '-tune', 'zerolatency', '-b:v', kb + 'k', '-maxrate', kb + 'k', '-bufsize', (kb * 2) + 'k', '-g', String(fps * 2),
    '-c:a', 'aac', '-b:a', '128k', '-ar', '44100'];
  if (test) return args.concat(['-f', 'matroska', '-y', url]);
  return args.concat(/^srt:/i.test(url) ? ['-f', 'mpegts', url] : ['-f', 'flv', url]);
}
const safeUrlForLog = u => String(u).replace(/^(\w+:\/\/[^/]+\/[^/]*\/).+$/, '$1…');

function init(ctx) {
  const { app, BrowserWindow, ipcMain, desktopCapturer, screen, clipboard, dialog, shell, core, kinds, register, baseWebPrefs, APP_URL, notify, saveImage, hideAppWindows, TEST } = ctx;
  let studio = null, recBar = null;
  const recs = new Map();              // id -> { fd, file, bytes }
  let stream = null;                   // { proc, state, last, startedAt }
  let nextId = 1;

  const dirs = () => {
    const s = core.settings(), custom = s.capDir && String(s.capDir).trim();
    const pic = custom || path.join(app.getPath('pictures'), 'Copyit'), vid = custom || path.join(app.getPath('videos'), 'Copyit');
    return { pictures: pic, videos: vid };
  };
  const ensure = d => { fs.mkdirSync(d, { recursive: true }); return d; };
  const fromStudio = e => { const k = kinds.get(e.sender.id); return k === 'capture' || (TEST && k); };
  const say = (ch, ...a) => { if (studio && !studio.isDestroyed()) studio.webContents.send(ch, ...a); };

  /* ---------- studio window ---------- */
  function openStudio(tab) {
    if (studio && !studio.isDestroyed()) { if (studio.isMinimized()) studio.restore(); studio.show(); studio.focus(); if (tab) say('cap:cmd', 'tab', tab); return studio; }
    studio = new BrowserWindow({
      width: 560, height: 780, minWidth: 420, minHeight: 520, show: false, title: 'Copyit Capture Studio', icon: ctx.icon(), backgroundColor: ctx.bgColor(), autoHideMenuBar: true,
      webPreferences: { ...baseWebPrefs('capture'), backgroundThrottling: false }
    });
    studio.setMenuBarVisibility(false);
    register(studio, 'capture');
    studio.loadURL(APP_URL + 'capture.html' + (tab ? '#' + tab : ''));
    studio.once('ready-to-show', () => studio.show());
    studio.on('closed', () => { studio = null; bubbleClose(); stopStream('The studio was closed.'); for (const id of [...recs.keys()]) closeRec(id); });
    return studio;
  }
  const studioOpen = () => !!(studio && !studio.isDestroyed());

  /* the studio shrinks into a small bar while recording; Windows is told to leave that bar out of the recording */
  let saved = null;
  function recordingBar(on) {
    if (!studioOpen()) return;
    if (on) {
      if (saved) return;
      saved = { bounds: studio.getBounds(), min: studio.getMinimumSize(), top: studio.isAlwaysOnTop() };
      const disp = screen.getDisplayMatching(saved.bounds), wa = disp.workArea, W = 420, H = 84;
      studio.setMinimumSize(W, H); studio.setResizable(false);
      studio.setBounds({ x: Math.round(wa.x + wa.width / 2 - W / 2), y: wa.y + 12, width: W, height: H });
      studio.setAlwaysOnTop(true, 'screen-saver');
      try { studio.setContentProtection(true); } catch { }
    } else if (saved) {
      studio.setAlwaysOnTop(!!saved.top); studio.setResizable(true); studio.setMinimumSize(saved.min[0], saved.min[1]); studio.setBounds(saved.bounds);
      try { studio.setContentProtection(!!core.settings().hideFromCapture); } catch { }
      saved = null; studio.show(); studio.focus();
    }
  }

  /* ---------- sources ---------- */
  async function listSources() {
    const out = [], displays = screen.getAllDisplays();
    const scr = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 360, height: 220 } });
    scr.forEach((s, i) => {
      const d = displays.find(x => String(x.id) === String(s.display_id)) || displays[i] || displays[0];
      out.push({ id: s.id, kind: 'screen', name: displays.length > 1 ? `Screen ${i + 1}${d && d.id === screen.getPrimaryDisplay().id ? ' (main)' : ''}` : 'Entire screen', thumb: s.thumbnail.toDataURL(), displayId: d ? d.id : null, bounds: d ? d.bounds : null, scale: d ? d.scaleFactor : 1 });
    });
    let win = [];
    try { win = await desktopCapturer.getSources({ types: ['window'], thumbnailSize: { width: 360, height: 220 }, fetchWindowIcons: true }); } catch { }
    for (const s of win) {
      if (!s.name || s.thumbnail.isEmpty()) continue;
      out.push({ id: s.id, kind: 'window', name: s.name, thumb: s.thumbnail.toDataURL(), icon: s.appIcon && !s.appIcon.isEmpty() ? s.appIcon.toDataURL() : '' });
    }
    return out;
  }

  /* ---------- screenshots ---------- */
  async function saveShot(img, what) {
    const s = core.settings(), jpg = s.capFormat === 'jpg';
    const file = path.join(ensure(dirs().pictures), `Copyit-${stamp()}.${jpg ? 'jpg' : 'png'}`);
    fs.writeFileSync(file, jpg ? img.toJPEG(92) : img.toPNG());
    if (s.capClipboard !== false) { try { clipboard.writeImage(img); ctx.markClipboard(); } catch { } }
    if (s.capHistory !== false) { try { await saveImage(img, 'screenshot'); } catch { } }
    const sz = img.getSize();
    notify(`${what} saved: ${path.basename(file)} (${sz.width}×${sz.height})`);
    ctx.toast('Screenshot saved');
    return { ok: true, file, width: sz.width, height: sz.height, thumb: img.resize({ width: Math.min(420, sz.width) }).toDataURL() };
  }
  async function grab(hide, delay, fn) {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    if (delay > 0) await wait(Math.min(30, delay) * 1000);
    const restore = hide ? hideAppWindows() : null;
    if (hide) await wait(280);
    try { return await fn(); } finally { if (restore) restore(); }
  }
  async function shotScreen(displayId, delay, hide) {
    return grab(hide, delay, async () => {
      const d = screen.getAllDisplays().find(x => String(x.id) === String(displayId)) || screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
      const size = { width: Math.round(d.size.width * d.scaleFactor), height: Math.round(d.size.height * d.scaleFactor) };
      const srcs = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: size });
      const src = srcs.find(s => String(s.display_id) === String(d.id)) || srcs[0];
      if (!src || src.thumbnail.isEmpty()) return { ok: false, error: 'Could not capture the screen.' };
      return saveShot(src.thumbnail, 'Full-screen capture');
    });
  }
  async function shotWindow(id, delay, hide) {
    return grab(hide, delay, async () => {
      const srcs = await desktopCapturer.getSources({ types: ['window'], thumbnailSize: { width: 3840, height: 2160 } });
      const src = srcs.find(s => s.id === id);
      if (!src || src.thumbnail.isEmpty()) return { ok: false, error: 'That window cannot be captured right now. Is it minimised?' };
      return saveShot(src.thumbnail, 'Window capture');
    });
  }

  /* ---------- recording files ---------- */
  function recBegin(ext) {
    ext = ext === 'mp4' ? 'mp4' : 'webm';
    const file = path.join(ensure(dirs().videos), `Copyit-${stamp()}.${ext}`), id = nextId++;
    recs.set(id, { fd: fs.openSync(file, 'w'), file, bytes: 0 });
    return { ok: true, id, file };
  }
  function recChunk(id, buf) {
    const r = recs.get(id); if (!r) return false;
    const b = Buffer.from(buf); fs.writeSync(r.fd, b); r.bytes += b.length; return true;
  }
  function closeRec(id) {
    const r = recs.get(id); if (!r) return null;
    try { fs.closeSync(r.fd); } catch { }
    recs.delete(id); return r;
  }

  /* ---------- live stream through ffmpeg ---------- */
  function findFfmpeg() {
    const cands = [core.settings().ffmpegPath, process.env.COPYIT_FFMPEG, 'ffmpeg'].filter(Boolean);
    for (const c of cands) {
      try { const r = spawnSync(c, ['-version'], { timeout: 6000, windowsHide: true }); if (r.status === 0) return { ok: true, path: c, version: String(r.stdout).split('\n')[0].slice(0, 80) }; } catch { }
    }
    return { ok: false };
  }
  function startStream({ url, key, height, fps, kbps }) {
    if (stream) return { ok: false, error: 'A live stream is already running.' };
    const base = String(url || '').trim().replace(/\/+$/, ''), full = key ? `${base}/${String(key).trim()}` : base;
    const testOut = TEST && process.env.COPYIT_TEST_STREAM_OUT;
    if (!testOut && !STREAM_URL.test(full)) return { ok: false, error: 'Use an address that starts with rtmp://, rtmps:// or srt://' };
    const ff = findFfmpeg();
    if (!ff.ok) return { ok: false, error: 'ffmpeg was not found. Live streaming needs the free ffmpeg program. Install it, or choose where it is.', needFfmpeg: true };
    let proc;
    try { proc = spawn(ff.path, streamArgs(testOut || full, { height, fps, kbps }, !!testOut), { stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true }); }
    catch (e) { return { ok: false, error: 'Could not start ffmpeg: ' + e.message }; }
    stream = { proc, startedAt: Date.now(), last: '', bytes: 0 };
    const st = stream;
    proc.stdin.on('error', () => { });
    proc.stderr.on('data', d => {
      const t = String(d); st.last = t.trim().split(/\r|\n/).filter(Boolean).pop() || st.last;
      const m = /bitrate=\s*([\d.]+)kbits\/s/.exec(t); if (m) say('cap:streamState', { state: 'live', kbps: +m[1], line: '' });
      if (/Connection (refused|reset|timed out)|Input\/output error|Server returned|Failed to resolve|Network is unreachable|handshake|Invalid data/i.test(t)) say('cap:streamState', { state: 'error', line: safeUrlForLog(st.last) });
    });
    proc.on('error', e => { say('cap:streamState', { state: 'error', line: String(e.message) }); if (stream === st) stream = null; });
    proc.on('close', code => { if (stream === st) stream = null; say('cap:streamState', { state: 'ended', code, line: code ? safeUrlForLog(st.last) : '' }); });
    return { ok: true, ffmpeg: ff.version };
  }
  function stopStream(why) {
    if (!stream) return false;
    const { proc } = stream;
    try { proc.stdin.end(); } catch { }
    const t = setTimeout(() => { try { proc.kill(); } catch { } }, 2500); proc.once('close', () => clearTimeout(t));
    if (why) say('cap:streamState', { state: 'ended', line: why });
    return true;
  }

  /* ---------- IPC ---------- */
  const H = (ch, fn) => ipcMain.handle(ch, (e, ...a) => { if (!fromStudio(e)) return { ok: false, error: 'blocked' }; return fn(e, ...a); });
  ipcMain.handle('cap:openStudio', (_e, tab) => { openStudio(['shot', 'rec', 'live'].includes(tab) ? tab : undefined); return true; });
  ipcMain.handle('cap:dirs', () => dirs());
  ipcMain.handle('cap:openFolder', (_e, which) => shell.openPath(ensure(which === 'pictures' ? dirs().pictures : dirs().videos)));
  ipcMain.handle('cap:pickDir', async () => {
    const r = await dialog.showOpenDialog(studioOpen() ? studio : undefined, { title: 'Where should Copyit save screenshots and recordings?', properties: ['openDirectory', 'createDirectory'] });
    return r.canceled || !r.filePaths[0] ? { ok: false } : { ok: true, dir: r.filePaths[0] };
  });
  H('cap:sources', () => listSources());
  H('cap:shotScreen', (_e, o = {}) => shotScreen(o.displayId, +o.delay || 0, o.hide !== false));
  H('cap:shotWindow', (_e, o = {}) => shotWindow(String(o.id || ''), +o.delay || 0, o.hide !== false));
  H('cap:shotRegion', async (_e, o = {}) => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    if (+o.delay > 0) await wait(Math.min(30, +o.delay) * 1000);
    const restore = o.hide !== false ? hideAppWindows() : null;
    if (restore) await wait(280);
    try { return await ctx.pickRegion('shot'); } finally { if (restore) restore(); }
  });
  H('cap:pickRegion', async () => { const restore = hideAppWindows(); await new Promise(r => setTimeout(r, 280)); try { return await ctx.pickRegion('pick'); } finally { restore(); } });
  H('cap:recBegin', (_e, ext) => recBegin(ext));
  ipcMain.handle('cap:recChunk', (e, id, buf) => fromStudio(e) ? recChunk(id, buf) : false);
  H('cap:recEnd', (_e, id) => { const r = closeRec(id); return r ? { ok: true, file: r.file, bytes: r.bytes } : { ok: false }; });
  H('cap:recBar', (_e, on) => { recordingBar(!!on); return true; });
  H('cap:showFile', (_e, f) => { try { if (f && fs.existsSync(f)) shell.showItemInFolder(f); } catch { } return true; });
  H('cap:ffmpeg', () => findFfmpeg());
  H('cap:toMp4', (_e, file) => new Promise(res => {
    const f = String(file || ''), root = path.resolve(dirs().videos) + path.sep;
    if (!/\.webm$/i.test(f) || !path.resolve(f).startsWith(root) || !fs.existsSync(f)) return res({ ok: false, error: 'That file cannot be converted.' });
    const ff = findFfmpeg(); if (!ff.ok) return res({ ok: false, error: 'ffmpeg was not found. Install it first (winget install ffmpeg).' });
    const out = f.replace(/\.webm$/i, '.mp4');
    const p = spawn(ff.path, ['-y', '-hide_banner', '-loglevel', 'error', '-i', f, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', out], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
    let err = ''; p.stderr.on('data', d => { err += d; });
    p.on('error', e => res({ ok: false, error: e.message }));
    p.on('close', code => { if (code === 0 && fs.existsSync(out)) { try { fs.unlinkSync(f); } catch { } res({ ok: true, file: out }); } else res({ ok: false, error: 'Conversion failed. ' + err.trim().split('\n').pop() }); });
  }));
  H('cap:pickFfmpeg', async () => {
    const r = await dialog.showOpenDialog(studio, { title: 'Choose ffmpeg.exe', properties: ['openFile'], filters: [{ name: 'ffmpeg', extensions: ['exe'] }, { name: 'All files', extensions: ['*'] }] });
    if (r.canceled || !r.filePaths[0]) return { ok: false };
    core.patchSettings({ ffmpegPath: r.filePaths[0] }); return { ok: true, path: r.filePaths[0] };
  });

  /* ---------- camera bubble: a small always-on-top window with the webcam. It is part of the screen, so it appears in the recording
     or stream, and you can drag it anywhere with the mouse while recording. ---------- */
  let bub = null, bubDrag = null, bubSize = { w: 280, h: 320 };
  const BUB_BAR = 40;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  function bubbleClose() { if (bubDrag) { clearInterval(bubDrag); bubDrag = null; } if (bub && !bub.isDestroyed()) bub.destroy(); bub = null; }
  function bubbleOpen(opt = {}, width = 280, displayId, pos = {}) {
    bubbleClose();
    const disp = (displayId != null && screen.getAllDisplays().find(d => String(d.id) === String(displayId))) || screen.getPrimaryDisplay(), wa = disp.workArea;
    const asp = ({ circle: 1, squircle: 1, square: 1, hexagon: 1, portrait: 3 / 4, strip: 21 / 9 })[opt.shape] || 16 / 9;
    const w = Math.round(clamp(width, 140, Math.min(640, wa.width * .6))), h = Math.round(w / asp) + BUB_BAR;
    bubSize = { w, h };
    const fx = clamp(Number.isFinite(+pos.x) ? +pos.x : 1, 0, 1), fy = clamp(Number.isFinite(+pos.y) ? +pos.y : 1, 0, 1), m = 24;
    bub = new BrowserWindow({
      width: w, height: h, x: Math.round(wa.x + m + (wa.width - w - 2 * m) * fx), y: Math.round(wa.y + m + (wa.height - h - 2 * m) * fy),
      show: false, frame: false, transparent: true, hasShadow: false, resizable: false, maximizable: false, minimizable: false, fullscreenable: false, skipTaskbar: true,
      focusable: false, alwaysOnTop: true, title: 'Copyit camera', icon: ctx.icon(), backgroundColor: '#00000000',
      webPreferences: { ...baseWebPrefs('campip'), backgroundThrottling: false }
    });
    register(bub, 'campip');
    try { bub.setContentProtection(false); } catch { }              // the bubble must be seen by the recording
    bub.setAlwaysOnTop(true, 'screen-saver');
    bub.setMenuBarVisibility(false);
    bub.loadURL(APP_URL + 'campip.html');
    bub.webContents.once('did-finish-load', () => { if (bub && !bub.isDestroyed()) { bub.webContents.send('bub:init', { opt, w }); bub.showInactive(); } });
    bub.on('closed', () => { bub = null; if (bubDrag) { clearInterval(bubDrag); bubDrag = null; } });
    return true;
  }
  const fromBubble = e => kinds.get(e.sender.id) === 'campip';
  ipcMain.handle('bub:drag', (e, on) => {
    if (!fromBubble(e) || !bub || bub.isDestroyed()) return false;
    if (bubDrag) { clearInterval(bubDrag); bubDrag = null; }
    if (on) {
      const c = screen.getCursorScreenPoint(), b = bub.getBounds(), dx = c.x - b.x, dy = c.y - b.y, t0 = Date.now();
      bubDrag = setInterval(() => {
        if (!bub || bub.isDestroyed() || Date.now() - t0 > 120000) { clearInterval(bubDrag); bubDrag = null; return; }
        const p = screen.getCursorScreenPoint(); bub.setBounds({ x: p.x - dx, y: p.y - dy, width: bubSize.w, height: bubSize.h });
      }, 8);
    }
    return true;
  });
  ipcMain.handle('bub:size', (e, o = {}) => {
    if (!fromBubble(e) || !bub || bub.isDestroyed()) return false;
    const b = bub.getBounds(), wa = screen.getDisplayMatching(b).workArea;
    const w = Math.round(clamp(+o.w || bubSize.w, 120, Math.min(720, wa.width))), h = Math.round(clamp(+o.h || bubSize.h, 120 + BUB_BAR, wa.height));
    const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
    bubSize = { w, h }; bub.setBounds({ x: Math.round(cx - w / 2), y: Math.round(cy - h / 2), width: w, height: h });
    return true;
  });
  ipcMain.handle('bub:hide', e => { if (fromBubble(e)) bubbleClose(); return true; });
  ipcMain.handle('bub:ready', e => fromBubble(e));
  H('cap:bubbleOpen', (_e, opt, width, displayId, pos) => bubbleOpen(opt || {}, +width || 280, displayId, pos || {}));
  H('cap:bubbleClose', () => { bubbleClose(); return true; });
  H('cap:streamStart', (_e, o) => startStream(o || {}));
  ipcMain.handle('cap:streamChunk', (e, buf) => { if (!fromStudio(e) || !stream) return false; try { if (TEST && process.env.COPYIT_TEST_DUMP) fs.appendFileSync(process.env.COPYIT_TEST_DUMP, Buffer.from(buf)); stream.proc.stdin.write(Buffer.from(buf)); return true; } catch { return false; } });
  H('cap:streamStop', () => ({ ok: stopStream() }));

  return {
    openStudio, studioOpen, isRecording: () => !!saved,
    command: cmd => { if (studioOpen()) say('cap:cmd', cmd); else { openStudio(); studio.webContents.once('did-finish-load', () => setTimeout(() => say('cap:cmd', cmd), 500)); } },
    shotScreen, saveShotImage: saveShot, dirs, stopAll: () => { bubbleClose(); stopStream(); for (const id of [...recs.keys()]) closeRec(id); }
  };
}

module.exports = { init, streamArgs, STREAM_URL };
