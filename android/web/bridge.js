/* Copyit for Android: window.copyitBridge.
   Same job as the Windows preload: gives the unchanged Copyit UI one small allow-listed door to the app.
   Native side: app.copyit.android.Bridge (addJavascriptInterface "CopyitNative"). Everything stays on the phone. */
(() => {
  'use strict';
  const N = window.CopyitNative;
  if (!N || window.copyitBridge) return;
  let seq = 0; const P = new Map(), L = {};
  window.__cb = (id, ok, json) => { const p = P.get(id); if (!p) return; P.delete(id); if (ok) { let v; try { v = json === '' ? undefined : JSON.parse(json); } catch { v = undefined; } p.res(v); } else p.rej(new Error(json)); };
  window.__emit = (ch, json) => { let a = []; try { a = JSON.parse(json); } catch { } (L[ch] || []).forEach(f => { try { f(...a); } catch (e) { console.error(e); } }); };
  const info = JSON.parse(N.info());
  const native = (ch, ...a) => new Promise((res, rej) => { const id = ++seq; P.set(id, { res, rej }); try { N.invoke(id, ch, JSON.stringify(a)); } catch (e) { P.delete(id); rej(e); } });
  const get = async k => (await native('st:get', 'local', k))[k];

  /* ---------- saving clips (same rules as the extension / Windows core) ---------- */
  const MAX_TEXT = 2000000, MAX_HTML = 300000;
  /* saves run one at a time, and the list is re-read right before writing so a clip deleted or added from another page in between is kept (merged by id) */
  let saveChain = Promise.resolve();
  const saveEntry = (input, blob) => { const r = saveChain.then(() => saveEntry0(input, blob)); saveChain = r.catch(() => { }); return r; };
  async function saveEntry0(input, blob) {
    const Lib = window.CopyitLib; if (!Lib) return { ok: false, error: 'Not ready.' };
    const { KEY, BLOB_PREFIX, BLOB_KINDS, SETTINGS, DEFAULT_SETTINGS, norm, detectKind, languageOf, isRichHtml, applyRetention } = Lib;
    let items = (await get(KEY)) || []; const n0 = items.length, id0 = items[0] && items[0].id;
    const settings = { ...DEFAULT_SETTINGS, ...((await get(SETTINGS)) || {}) };
    const now = new Date().toISOString();
    const isImg = BLOB_KINDS.includes(input.kind) && input.image && typeof blob === 'string' && blob.startsWith('data:');
    let content = String(input.content == null ? '' : input.content);
    if (!isImg) {
      content = content.trim();
      if (!content) return { ok: false, error: 'Nothing to save.' };
      if (content.length > MAX_TEXT) return { ok: false, error: 'That text is too large to save (over 2 MB).' };
    }
    const existing = isImg ? items.find(x => x.hash && x.hash === input.hash) : items.find(x => !BLOB_KINDS.includes(x.kind) && norm(x.content) === norm(content));
    let id, duplicate = false, made = null; const writes = {};
    if (existing) { existing.copiedAt = now; existing.copies = (existing.copies || 1) + 1; existing.source = input.source || existing.source; id = existing.id; duplicate = true; }
    else {
      id = crypto.randomUUID();
      const e = { id, content, createdAt: now, copiedAt: now, updatedAt: null, favorite: false, pinned: false, copies: 1, source: input.source || 'manual' };
      if (isImg) { e.kind = input.kind; e.image = input.image; e.hash = input.hash || ''; if (input.sens) e.sens = String(input.sens); writes[BLOB_PREFIX + id] = blob; }
      else {
        let kind = detectKind(content); const html = typeof input.html === 'string' ? input.html : '';
        if (html && html.length <= MAX_HTML && isRichHtml(html, content)) { kind = 'rich'; e.html = html.replace(/<script[\s\S]*?<\/script>/gi, ''); }
        e.kind = kind; if (kind === 'code') e.lang = languageOf(content);
      }
      items.unshift(e); made = e;
    }
    const fresh = (await get(KEY)) || [];
    if (fresh.length !== n0 || (fresh[0] && fresh[0].id) !== id0) {            // changed elsewhere meanwhile: keep that list, add only our change
      if (made) { if (!fresh.some(x => x.id === made.id)) fresh.unshift(made); }
      else { const f = fresh.find(x => x.id === id), m = items.find(x => x.id === id); if (f && m) { f.copiedAt = m.copiedAt; f.copies = m.copies; f.source = m.source; } }
      items = fresh;
    }
    const { kept, removed } = applyRetention(items, settings);
    await native('st:set', 'local', { ...writes, [KEY]: kept });
    const gone = removed.filter(x => BLOB_KINDS.includes(x.kind)).map(x => BLOB_PREFIX + x.id);
    if (gone.length) await native('st:remove', 'local', gone);
    return { ok: true, id, duplicate };
  }
  async function markSensitive(id, label) {
    const Lib = window.CopyitLib; const items = (await get(Lib.KEY)) || []; const x = items.find(i => i.id === id);
    if (!x || x.sens === label) return; x.sens = label; await native('st:set', 'local', { [Lib.KEY]: items });
  }

  /* ---------- offline text reader (Tesseract, bundled) ---------- */
  let ocr = null, ocrWorker = null, ocrIdle = 0;
  const loadScript = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('load ' + src)); document.head.append(s); });
  const abs = p => new URL(p, location.href).href;
  async function readImage(dataUrl, words) {
    try {
      if (!ocr) {
        await loadScript(abs('vendor/tesseract/tesseract.min.js')); await loadScript(abs('ocr-engine.js'));
        const getWorker = async () => ocrWorker || (ocrWorker = await Tesseract.createWorker('eng', 1, { workerPath: abs('vendor/tesseract/worker.min.js'), corePath: abs('vendor/tesseract/'), langPath: abs('vendor/tesseract/lang/'), workerBlobURL: false, cacheMethod: 'none', gzip: true }));
        ocr = CopyitOCR.create(getWorker);
      }
      let bmp = await createImageBitmap(await (await fetch(dataUrl)).blob());
      const ow = bmp.width, oh = bmp.height;
      // low-memory phones and very large pictures (> 12 MP): read a copy scaled to 2048 px on the long side, then map the boxes back
      let sc = 1; const big = ow * oh > 12e6, lowRam = !!info.lowRam;
      if (words && (big || lowRam) && Math.max(ow, oh) > 2048) {
        sc = 2048 / Math.max(ow, oh); const cv = document.createElement('canvas'); cv.width = Math.round(ow * sc); cv.height = Math.round(oh * sc);
        cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height); bmp.close && bmp.close(); bmp = await createImageBitmap(cv); cv.width = cv.height = 1;
      }
      try {
        const r = await ocr.read(bmp);
        if (!words) return { ok: true, text: r.text, confidence: r.confidence };
        const f = 1 / sc, lines = (r.lines || []).map(l => l.map(w => ({ t: w.t, x0: w.x0 * f, y0: w.y0 * f, x1: w.x1 * f, y1: w.y1 * f })));
        return { ok: true, text: r.text, confidence: r.confidence, lines, size: { w: ow, h: oh } };
      } finally { bmp.close && bmp.close(); clearTimeout(ocrIdle); ocrIdle = setTimeout(async () => { const w = ocrWorker; ocrWorker = null; ocr = null; try { await w?.terminate(); } catch { } }, 90000); }
    } catch (e) { return { ok: false, error: 'Could not read text: ' + (e && e.message || e) }; }
  }
  async function scanImage(id, dataUrl) {
    const Lib = window.CopyitLib; const s = { ...Lib.DEFAULT_SETTINGS, ...((await get(Lib.SETTINGS)) || {}) };
    if (!s.scanImages || s.sensDetect === false || !window.CopyitSens) return;
    const r = await readImage(dataUrl); if (!r.ok || !r.text) return;
    const lab = CopyitSens.detect(r.text, { enabled: true, cats: s.sensCats, custom: s.sensCustom || [] });
    if (lab) await markSensitive(id, lab);
  }

  /* ---------- clipboard + inbox (text shared into Copyit, floating-window saves, screenshots) ---------- */
  async function thumbOf(dataUrl) {
    const bmp = await createImageBitmap(await (await fetch(dataUrl)).blob());
    const w = bmp.width, h = bmp.height, k = Math.min(1, 360 / Math.max(w, h)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); bmp.close && bmp.close();
    return { w, h, thumb: c.toDataURL('image/jpeg', .7) };
  }
  async function saveImageDataUrl(dataUrl, source) {
    const Lib = window.CopyitLib; const blob = await (await fetch(dataUrl)).blob();
    const [hash, t] = await Promise.all([blob.arrayBuffer().then(Lib.sha), thumbOf(dataUrl)]);
    const ext = (blob.type.split('/')[1] || 'img').replace('jpeg', 'jpg').toUpperCase();
    const r = await saveEntry({ content: `Image ${t.w}×${t.h} ${ext}`, kind: 'image', source, hash, image: { mime: blob.type || 'image/png', w: t.w, h: t.h, size: blob.size, thumb: t.thumb } }, dataUrl);
    if (r.ok && !r.duplicate) scanImage(r.id, dataUrl);
    return r;
  }
  async function saveOcr(dataUrl) {
    const r = await readImage(dataUrl); if (!r.ok || !String(r.text).trim()) return { ok: false };
    const text = String(r.text).trim(); try { await navigator.clipboard.writeText(text); } catch { }
    return saveEntry({ content: text, source: 'screen-text' });
  }
  let draining = false;
  async function drainInbox() {
    if (draining || !window.CopyitLib) return; draining = true;
    try {
      let n = 0, items = [], pick = ''; try { items = JSON.parse(N.takeInbox() || '[]'); } catch { }
      for (const it of items) {
        try {
          const r = it.type === 'ocr' ? await saveOcr(it.dataUrl) : it.type === 'image' ? await saveImageDataUrl(it.dataUrl, it.source || 'screenshot') : await saveEntry({ content: it.text, html: it.html, source: it.source || 'share' });
          if (r && r.ok) { n++; if (it.type === 'ocr') pick = it.dataUrl; }
        } catch (e) { console.error(e); }
      }
      if (items.length) { try { if (typeof toast === 'function') toast(n ? (n > 1 ? n + ' clips saved' : 'Saved to Copyit') : 'Nothing new to save'); } catch { } emit('desk:toast', [n ? 'Saved' : 'Nothing new to save']); }
      if (pick && !document.hidden && window.CopyitLiveText) { try { CopyitLiveText.pick(pick, 'Text from screen'); } catch { } }   // show the captured picture so words can be selected by touch
    } finally { draining = false; }
  }
  const emit = (ch, args) => (L[ch] || []).forEach(f => { try { f(...args); } catch { } });
  async function readClipboardNow() {
    const r = await native('clip:read');
    if (!r) return { ok: false, error: 'The clipboard is empty.' };
    if (r.type === 'image') return saveImageDataUrl(r.dataUrl, 'clipboard');
    return saveEntry({ content: r.text, html: r.html, source: 'clipboard-button' });
  }

  const handlers = {
    'rt:send': async msg => {
      switch (msg && msg.type) {
        case 'SAVE_ENTRY': { const r = await saveEntry(msg.entry || {}, msg.blob); if (r.ok && !r.duplicate && msg.entry && msg.entry.kind === 'image') scanImage(r.id, msg.blob); return r; }
        case 'SAVE_TEXT': return saveEntry({ content: msg.text, source: msg.source || 'manual' });
        case 'SYNC_SCRIPTS': return { ok: true };
      }
      return undefined;
    },
    'rt:reply': async () => { },
    'desk:saveClipboardNow': async () => {
      if (info.kind === 'float') { await native('clip:viaActivity'); return { ok: true, pending: true }; }
      return readClipboardNow();
    },
    'desk:selfCopy': async () => { },
    'desk:ocrWords': async d => (typeof d === 'string' && d.startsWith('data:image/')) ? readImage(d, true) : { ok: false, error: 'Not an image.' },
    'desk:ocrImage': async d => (typeof d === 'string' && d.startsWith('data:image/')) ? readImage(d) : { ok: false, error: 'Not an image.' },
    'desk:ocrScreen': async () => native('cap:ocrScreen'),
    'desk:snipText': async () => native('cap:ocrScreen'),
    'desk:version': async () => info.version,
    'desk:openDataFolder': async () => { },
    'desk:openStartupSettings': async () => { },
    'desk:testHotkey': async () => ({ ok: true }),
    'desk:popupPin': async () => ({ pinned: false }),
    'cmp:open': async () => native('float:open'),
    'dnr:update': async () => ({}),
    'panel:open': async () => native('float:open')
  };
  /* stored-data version marker: copyitSchema = 1. migrate() only ever adds what is missing, never removes a clip or a setting */
  async function migrate() {
    try {
      const Lib = window.CopyitLib; if (!Lib) return;
      const v = (await get('copyitSchema')) | 0; if (v >= 1) return;
      const items = await get(Lib.KEY);
      if (Array.isArray(items)) { let ch = false; items.forEach(x => { if (x && !x.id) { x.id = crypto.randomUUID(); ch = true; } }); if (ch) await native('st:set', 'local', { [Lib.KEY]: items }); }
      await native('st:set', 'local', { copyitSchema: 1 });
    } catch (e) { console.error(e); }
  }
  addEventListener('DOMContentLoaded', () => setTimeout(migrate, 500));
  window.copyitBridge = {
    info,
    invoke: (ch, ...a) => handlers[ch] ? handlers[ch](...a) : native(ch, ...a),
    on: (ch, f) => { (L[ch] = L[ch] || []).push(f); }
  };
  window.__copyitSaveImage = (dataUrl, source) => saveImageDataUrl(dataUrl, source || 'screenshot');
  window.__copyitSaveText = (t, source) => saveEntry({ content: t, source: source || 'share' });
  addEventListener('DOMContentLoaded', () => setTimeout(drainInbox, 300));
  addEventListener('visibilitychange', () => { if (!document.hidden) drainInbox(); });
  addEventListener('focus', drainInbox);
  window.copyitBridge.on('inbox', drainInbox);
})();
