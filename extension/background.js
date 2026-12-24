importScripts('lib.js');
const { KEY, BLOB_PREFIX, BLOB_KINDS, SETTINGS, DEFAULT_SETTINGS, norm, detectKind, languageOf, isRichHtml, applyRetention } = CopyitLib;
const MAX_TEXT = 2000000, MAX_HTML = 300000;

/* After the extension is uninstalled, Chrome opens this optional feedback form in a new tab.
   Nothing is sent: the address is fixed, with no user data attached. */
const FEEDBACK_FORM = 'https://forms.gle/5xosbUjjQCbYKNNR9';
try { chrome.runtime.setUninstallURL(FEEDBACK_FORM); } catch (e) { }

const SCHEMA_VERSION = 1, SCHEMA_KEY = 'copyitSchema';   // bump when the saved clip format changes, and add a step in migrate()
async function migrate() {
  try {
    const cur = (await chrome.storage.local.get(SCHEMA_KEY))[SCHEMA_KEY] || 0;
    if (cur >= SCHEMA_VERSION) return;
    // 0 -> 1: no data change, the version marker is new in 1.2.3
    await chrome.storage.local.set({ [SCHEMA_KEY]: SCHEMA_VERSION });
  } catch (e) { console.warn('Copyit migrate:', e && e.message); }
}
chrome.runtime.onInstalled.addListener(() => {
  migrate();
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: 'save-selected-text', title: 'Save selected text to Copyit', contexts: ['selection'] });
    chrome.contextMenus.create({ id: 'save-link', title: 'Save link address to Copyit', contexts: ['link'] });
    chrome.contextMenus.create({ id: 'save-image-url', title: 'Save image address to Copyit', contexts: ['image'] });
    chrome.contextMenus.create({ id: 'save-page-url', title: 'Save page address to Copyit', contexts: ['page'] });
    chrome.contextMenus.create({ id: 'copy-image', title: 'Copy image directly (Copyit)', contexts: ['image'] });
    chrome.contextMenus.create({ id: 'take-screenshot', title: 'Take a screenshot (Copyit)', contexts: ['page', 'frame'] });
    chrome.contextMenus.create({ id: 'copy-frame', title: 'Copy video frame as image (Copyit)', contexts: ['video'] });
    chrome.contextMenus.create({ id: 'preview-media', title: 'Preview in Copyit', contexts: ['image', 'video'] });
    chrome.contextMenus.create({ id: 'open-side-panel', title: 'Open Copyit in side panel', contexts: ['action'] });
    chrome.contextMenus.create({ id: 'ocr-media', title: 'Copy text from this image or video', contexts: ['image', 'video'] });
  });
  syncScripts();
});
chrome.runtime.onStartup.addListener(() => { syncScripts(); syncPanel(); });
syncPanel();


/* One window per feature: a second request focuses the open one instead of opening more. */
async function openPopupOnce(key, url, W, H, reuse) {
  try {
    const id = (await chrome.storage.session.get(key))[key];
    if (id != null) { const w = await chrome.windows.get(id, { populate: true }); const t = w.tabs && w.tabs[0]; if (t) { if (reuse && url) await chrome.tabs.update(t.id, { url }); await chrome.windows.update(id, { focused: true }); return w; } }
  } catch { }
  let left, top;
  try { const c = await chrome.windows.getLastFocused(); left = Math.max(0, Math.round((c.left || 0) + ((c.width || 1200) - W) / 2)); top = Math.max(0, Math.round((c.top || 0) + ((c.height || 800) - H) / 4)); } catch { }
  const w = await chrome.windows.create({ url, type: 'popup', width: W, height: H, left, top });
  try { await chrome.storage.session.set({ [key]: w.id }); } catch { }
  return w;
}
async function openScreenshot(tabId) {      // Screenshot lives in ONE popup window that stays until the shot is saved or discarded
  const base = chrome.runtime.getURL('screenshot.html');
  const found = (await chrome.tabs.query({ url: base + '*' }))[0];
  if (found) { try { if (tabId) chrome.runtime.sendMessage({ type: 'SHOT_TARGET', tabId }).catch(() => { }); await chrome.windows.update(found.windowId, { focused: true }); } catch { } return; }
  await openPopupOnce('shotWin', base + (tabId ? '?t=' + tabId : ''), 1120, 800, false);
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === 'open-side-panel') { try { await chrome.sidePanel.open({ windowId: tab?.windowId ?? (await chrome.windows.getCurrent()).id }); } catch { } return; }
  if (info.menuItemId === 'take-screenshot') { openScreenshot(tab?.id); return; }
  if (info.menuItemId === 'ocr-media') { ocrFromMenu(info, tab); return; }
  if (info.menuItemId === 'copy-image' || info.menuItemId === 'copy-frame') { mediaFromMenu(info, tab, info.menuItemId === 'copy-frame' ? 'frame' : 'image'); return; }
  if (info.menuItemId === 'preview-media') { previewFromMenu(info, tab); return; }
  const text = { 'save-selected-text': info.selectionText, 'save-link': info.linkUrl, 'save-image-url': info.srcUrl, 'save-page-url': info.pageUrl || tab?.url }[info.menuItemId];
  if (!text) return;
  await enqueue(() => saveEntry({ content: text, source: 'context-menu' }));
  flashBadge();
});

// Brief "saved" tick on the toolbar icon after a right-click save.
function flashBadge() {
  chrome.action.setBadgeBackgroundColor({ color: '#7c3aed' });
  chrome.action.setBadgeText({ text: '✓' });
  setTimeout(() => chrome.action.setBadgeText({ text: '' }), 1800);
}

// Saves run one at a time so two quick saves cannot overwrite each other.
let chain = Promise.resolve();
const enqueue = fn => (chain = chain.then(fn, fn));

async function saveEntry(input, blob) {
  const data = await chrome.storage.local.get([KEY, SETTINGS]);
  const items = Array.isArray(data[KEY]) ? data[KEY] : [];
  const settings = { ...DEFAULT_SETTINGS, ...(data[SETTINGS] || {}) };
  const now = new Date().toISOString();
  const isImg = BLOB_KINDS.includes(input.kind) && input.image && typeof blob === 'string' && blob.startsWith('data:');
  let content = String(input.content ?? '');
  if (!isImg) {
    content = content.trim();
    if (!content) return { ok: false, error: 'Nothing to save.' };
    if (content.length > MAX_TEXT) return { ok: false, error: 'That text is too large to save (over 2 MB).' };
  }
  const existing = isImg ? items.find(x => x.hash && x.hash === input.hash) : items.find(x => !BLOB_KINDS.includes(x.kind) && norm(x.content) === norm(content));
  let id, duplicate = false, pendingBlob = {};
  if (existing) {
    existing.copiedAt = now; existing.copies = (existing.copies || 1) + 1; existing.source = input.source || existing.source;
    id = existing.id; duplicate = true;
  } else {
    id = crypto.randomUUID();
    const e = { id, content, createdAt: now, copiedAt: now, updatedAt: null, favorite: false, pinned: false, copies: 1, source: input.source || 'manual' };
    if (isImg) {
      e.kind = input.kind; e.image = input.image; e.hash = input.hash || '';
      pendingBlob = { [BLOB_PREFIX + id]: blob };   // written in the same call as the list (no window where a blob has no clip)
    } else {
      let kind = detectKind(content);
      const html = typeof input.html === 'string' ? input.html : '';
      if (html && html.length <= MAX_HTML && isRichHtml(html, content)) { kind = 'rich'; e.html = html; }
      e.kind = kind;
      if (kind === 'code') e.lang = languageOf(content);
    }
    items.unshift(e);
  }
  const { kept, removed } = applyRetention(items, settings);
  await chrome.storage.local.set({ [KEY]: kept, ...pendingBlob });
  const gone = removed.filter(x => BLOB_KINDS.includes(x.kind)).map(x => BLOB_PREFIX + x.id);
  if (gone.length) await chrome.storage.local.remove(gone);
  return { ok: true, id, duplicate };
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id) return;          // only Copyit's own pages and scripts
  if (message?.target === 'offscreen') return;
  if (message?.type === 'OCR_CAPTURE') {
    runOcr(sender.tab, message.rect, message.viewW, message.viewH, message.image).then(sendResponse);
    return true;
  }
  if (message?.type === 'OCR_WORDS' && typeof message.image === 'string' && message.image.startsWith('data:image/')) {   // the preview and screenshot pages ask for word boxes
    (async () => { await ensureOffscreen(); return chrome.runtime.sendMessage({ target: 'offscreen', type: 'OCR_RUN', image: message.image, words: true }); })()
      .then(r => sendResponse(r || { ok: false, error: 'The text reader did not answer.' }), e => sendResponse({ ok: false, error: 'The text reader could not start: ' + (e && e.message || e) }));
    return true;
  }
  if (message?.type === 'SHOT_OPEN') { openScreenshot(message.tabId).then(() => sendResponse({ ok: true }), () => sendResponse({ ok: false })); return true; }
  if (message?.type === 'SYNC_SCRIPTS') { syncScripts().then(() => sendResponse({ ok: true })); return true; }
  if (message?.type === 'SAVE_ENTRY') {
    enqueue(() => saveEntry(message.entry || {}, message.blob)).then(sendResponse).catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  if (message?.type === 'SAVE_TEXT') {            // kept for older callers
    enqueue(() => saveEntry({ content: message.text, source: message.source || 'manual' })).then(r => sendResponse(r)).catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }
});


/* ───────────── v1.2.0: page helper (click to copy, copy text from images & videos) ───────────── */
const UL_ID = 'copyit-unlock', CS_ID = 'copyit-page-helper', ALL = { origins: ['<all_urls>'] };

// The page helper is only registered while a feature is switched on AND you have allowed Copyit on all sites.
async function syncScripts() {
  try {
    const data = await chrome.storage.local.get(SETTINGS);
    const s = { ...DEFAULT_SETTINGS, ...(data[SETTINGS] || {}) };
    const perm = await chrome.permissions.contains(ALL);
    const want = (s.clickCopy || s.imgText || s.unlock) && perm;
    const wantUnlock = !!s.unlock && perm;
    const haveUnlock = (await chrome.scripting.getRegisteredContentScripts({ ids: [UL_ID] })).length > 0;
    if (wantUnlock && !haveUnlock) { await chrome.scripting.registerContentScripts([{ id: UL_ID, matches: ['http://*/*', 'https://*/*'], js: ['unlock-main.js'], runAt: 'document_start', allFrames: true, world: 'MAIN', persistAcrossSessions: true }]); injectUnlock(); }
    else if (!wantUnlock && haveUnlock) await chrome.scripting.unregisterContentScripts({ ids: [UL_ID] });
    else if (wantUnlock) injectUnlock();
    const have = (await chrome.scripting.getRegisteredContentScripts({ ids: [CS_ID] })).length > 0;
    if (want && !have) {
      await chrome.scripting.registerContentScripts([{ id: CS_ID, matches: ['http://*/*', 'https://*/*'], js: ['content.js'], runAt: 'document_idle', allFrames: false, persistAcrossSessions: true }]);
      injectOpenTabs();
    } else if (!want && have) {
      await chrome.scripting.unregisterContentScripts({ ids: [CS_ID] });
    } else if (want && have) injectOpenTabs();
  } catch (e) { console.warn('Copyit page helper:', e && e.message); }
}
async function injectUnlock() {            // protected pages that are already open start working without a reload
  try {
    const tabs = await chrome.tabs.query({ url: ['http://*/*', 'https://*/*'] });
    await Promise.all(tabs.map(t => chrome.scripting.executeScript({ target: { tabId: t.id, allFrames: true }, files: ['unlock-main.js'], world: 'MAIN' }).catch(() => { })));
  } catch { }
}
async function injectOpenTabs() {            // so the switch works on pages that are already open, without a reload
  try {
    const tabs = await chrome.tabs.query({ url: ['http://*/*', 'https://*/*'] });
    await Promise.all(tabs.map(t => chrome.scripting.executeScript({ target: { tabId: t.id }, files: ['content.js'] }).catch(() => { })));
  } catch { }
}
async function syncPanel() {
  try {
    const s = ((await chrome.storage.local.get(SETTINGS))[SETTINGS]) || {};
    await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: !!s.sidePanel });
    await chrome.action.setPopup({ popup: s.sidePanel ? '' : 'popup.html' });
  } catch { }
}
chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch[SETTINGS]) { syncScripts(); syncPanel(); } });
chrome.permissions.onAdded.addListener(syncScripts);
chrome.permissions.onRemoved.addListener(syncScripts);

/* ----- reading text out of a screenshot of an image or video ----- */
let offscreenReady = null;
async function ensureOffscreen() {
  if (await chrome.offscreen.hasDocument()) return;
  if (!offscreenReady) offscreenReady = chrome.offscreen.createDocument({ url: 'offscreen.html', reasons: ['WORKERS'], justification: 'Reads text from images and videos on this device with a bundled OCR engine' }).finally(() => { offscreenReady = null; });
  await offscreenReady;
}
async function runOcr(tab, rect, viewW, viewH, image) {
  if (!tab || tab.id == null) return { ok: false, error: 'No tab to read.' };
  chrome.tabs.sendMessage(tab.id, { target: 'page', type: 'OCR_STATUS', text: 'Reading text…' }).catch(() => { });
  const ask = async payload => { await ensureOffscreen(); return chrome.runtime.sendMessage({ target: 'offscreen', type: 'OCR_RUN', ...payload }); };
  // 1) the original pixels of the image or video frame (sharpest); 2) what is on screen, if 1 found nothing or was not possible
  if (image) {
    try { const r = await ask({ image }); if (r && r.ok && r.text) return r; } catch { }
  }
  let shot;
  try { shot = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' }); }
  catch (e) { return { ok: false, error: /permission|activeTab|<all_urls>/i.test(String(e && e.message)) ? 'Copyit needs permission for this page. Use the right-click item or allow all sites in Copyit settings.' : 'Could not capture this page.' }; }
  try {
    const r = await ask({ shot, rect, viewW, viewH });
    return r || { ok: false, error: 'The text reader did not answer. Try again.' };
  } catch (e) { return { ok: false, error: 'The text reader could not start: ' + (e && e.message || e) }; }
}
async function ocrFromMenu(info, tab) {         // right-click on an image or video (works through activeTab, no extra permission)
  if (!tab || tab.id == null) return;
  try { await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] }); } catch { return; }
  let found; try { found = await chrome.tabs.sendMessage(tab.id, { target: 'page', type: 'OCR_FIND', srcUrl: info.srcUrl || '' }); } catch { }
  if (!found || !found.ok) return;
  const result = await runOcr(tab, found.rect, found.viewW, found.viewH, found.image);
  chrome.tabs.sendMessage(tab.id, { target: 'page', type: 'OCR_RESULT', result }).catch(() => { });
}

// Right-click on an image or video: copy it straight to the clipboard, or preview it in a small window.
async function pageMsg(tab, msg) { try { await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] }); await chrome.tabs.sendMessage(tab.id, { target: 'page', ...msg }); } catch { } }
async function mediaFromMenu(info, tab, mode) {
  if (!tab || tab.id == null) return;
  await pageMsg(tab, { type: 'MEDIA_COPY', srcUrl: info.srcUrl || '', mode });
}
async function previewFromMenu(info, tab) {
  const u = info.srcUrl || '';
  if (!/^(https?:|data:)/i.test(u)) { if (tab && tab.id != null) await pageMsg(tab, { type: 'MEDIA_MSG', text: 'This file cannot be previewed', note: 'It has no public address. Use Copy image instead.' }); return; }
  await openPopupOnce('viewWin', chrome.runtime.getURL('viewer.html?url=' + encodeURIComponent(u)), 560, 500, true);
}
const PRIVATE_HOST = /^(localhost|.*\.local|.*\.internal|0\.0\.0\.0|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|169\.254\.\d+\.\d+|\[?::1?\]?|\[?f[cd][0-9a-f:]*\]?|\[?fe80[0-9a-f:]*\]?)$/i;
const MAX_FETCH = 25 * 1048576;
async function fetchMedia(url) {                 // used when the page itself may not read a picture (other site, no CORS)
  if (!/^https?:/i.test(url)) throw new Error('not a web address');
  if (PRIVATE_HOST.test(new URL(url).hostname)) throw new Error('private addresses are not allowed');
  const r = await fetch(url, { credentials: 'omit' }); if (!r.ok) throw new Error('HTTP ' + r.status);
  if (Number(r.headers.get('content-length') || 0) > MAX_FETCH) throw new Error('too large');
  const rd = r.body.getReader(), parts = []; let size = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; size += value.length; if (size > MAX_FETCH) { rd.cancel(); throw new Error('too large'); } parts.push(value); }
  const a = new Uint8Array(size); let o = 0; for (const p of parts) { a.set(p, o); o += p.length; }
  let bin = ''; for (let i = 0; i < a.length; i += 0x8000) bin += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000));
  return 'data:' + (r.headers.get('content-type') || 'image/png').split(';')[0] + ';base64,' + btoa(bin);
}
chrome.runtime.onMessage.addListener((m, _s, send) => {
  if (_s.id !== chrome.runtime.id) return;
  if (m && m.type === 'SHOT') { const wid = _s.tab && _s.tab.windowId; chrome.tabs.captureVisibleTab(wid, { format: 'png' }).then(dataUrl => send({ ok: true, dataUrl })).catch(e => send({ ok: false, error: String(e && e.message || e) })); return true; }
  if (m && m.type === 'FETCH_MEDIA') {
    if (!_s.tab) { send({ ok: false, error: 'not allowed' }); return; } fetchMedia(m.url).then(dataUrl => send({ ok: true, dataUrl })).catch(e => send({ ok: false, error: String(e && e.message || e) })); return true; }
});
