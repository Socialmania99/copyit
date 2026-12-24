/* Copyit Screenshot: capture a page area, the visible part, a full page, or any screen / window / tab; edit; save; share. All local. */
(() => {
  const $ = id => document.getElementById(id), sleep = ms => new Promise(r => setTimeout(r, ms));
  const PREF = 'copyitShotPrefs';
  const { sha, MAX_IMAGE_BYTES } = CopyitLib;
  let cur = null, undo = [], tool = 'none', lastMode = 'area', own = null, running = false;

  function toast(msg, err) {
    const box = $('toasts'), t = document.createElement('div'); t.className = 'toast' + (err ? ' err' : '');
    t.innerHTML = '<span class="dot">' + (err ? '!' : '✓') + '</span><span></span>'; t.lastChild.textContent = msg; box.append(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 320); }, 3200);
  }
  const showMsg = m => { const e = $('msg'); e.hidden = !m; e.textContent = m || ''; };
  const store = { get: async () => { try { return (await chrome.storage.local.get(PREF))[PREF] || {}; } catch { return {}; } }, set: async p => { try { await chrome.storage.local.set({ [PREF]: p }); } catch { } } };

  /* ───────── helpers ───────── */
  const loadImg = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Could not read the picture')); i.src = src; });
  const mkCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  const blobOf = (c, type, q) => new Promise(res => c.toBlob(res, type, q));
  const toB64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
  const blobToDataUrl = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b); });
  const stamp = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; };

  async function countdown(sec, label) {
    for (let s = sec; s > 0; s--) {
      try { chrome.action.setBadgeBackgroundColor({ color: '#e11d48' }); chrome.action.setBadgeText({ text: String(s) }); } catch { }
      document.title = `${s}… ${label}`; await sleep(1000);
    }
    try { chrome.action.setBadgeText({ text: '' }); } catch { }
    document.title = 'Copyit Screenshot';
  }

  /* ───────── target tab ───────── */
  let wantTab = 0;
  chrome.runtime.onMessage.addListener(m => { if (m && m.type === 'SHOT_TARGET' && m.tabId && $('edit').hidden) wantTab = m.tabId; });   // a new request while still choosing: aim at that page
  async function targetTab() {
    const p = new URLSearchParams(location.search), want = wantTab || Number(p.get('t'));
    if (want) { try { return await chrome.tabs.get(want); } catch { } }
    const all = await chrome.tabs.query({});
    const ok = all.filter(t => t.id !== own && !/^(chrome|edge|about|chrome-extension|devtools):/.test(t.url || '') && !(t.url || '').startsWith('https://chromewebstore.google.com') && !(t.url || '').startsWith('https://chrome.google.com/webstore'));
    ok.sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
    return ok[0] || null;
  }
  async function needHost() {
    if (await chrome.permissions.contains({ origins: ['<all_urls>'] })) return true;
    return chrome.permissions.request({ origins: ['<all_urls>'] });
  }
  async function focusTab(t) { await chrome.tabs.update(t.id, { active: true }); await chrome.windows.update(t.windowId, { focused: true }); await sleep(450); }
  async function backHere() { try { const me = await chrome.tabs.getCurrent(); await chrome.tabs.update(me.id, { active: true }); await chrome.windows.update(me.windowId, { focused: true }); } catch { } }
  const cap = async winId => { const u = await chrome.tabs.captureVisibleTab(winId, { format: 'png' }); const i = await loadImg(u); const c = mkCanvas(i.naturalWidth, i.naturalHeight); c.getContext('2d').drawImage(i, 0, 0); return c; };
  const run = (tabId, func, args = []) => chrome.scripting.executeScript({ target: { tabId }, func, args }).then(r => r?.[0]?.result);

  /* page functions (run inside the page) */
  function pageArea() {
    return new Promise(res => {
      const d = document, o = d.createElement('div'), b = d.createElement('div'), tip = d.createElement('div');
      o.style.cssText = 'position:fixed;inset:0;z-index:2147483647;cursor:crosshair;background:rgba(0,0,0,.28);user-select:none';
      b.style.cssText = 'position:fixed;display:none;border:2px solid #4f7cff;background:rgba(79,124,255,.16);box-shadow:0 0 0 99999px rgba(0,0,0,.34)';
      tip.textContent = 'Drag to select an area. Esc to cancel.';
      tip.style.cssText = 'position:fixed;left:50%;top:14px;transform:translateX(-50%);padding:8px 14px;border-radius:99px;background:#14161d;color:#fff;font:600 13px system-ui,sans-serif';
      o.append(b, tip); d.documentElement.append(o);
      let sx = null, sy = null, r = null;
      const done = v => { o.remove(); removeEventListener('keydown', k, true); res(v); };
      const k = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(null); } };
      addEventListener('keydown', k, true);
      o.onmousedown = e => { sx = e.clientX; sy = e.clientY; b.style.display = 'block'; o.style.background = 'none'; e.preventDefault(); };
      o.onmousemove = e => { if (sx == null) return; const x = Math.min(sx, e.clientX), y = Math.min(sy, e.clientY), w = Math.abs(e.clientX - sx), h = Math.abs(e.clientY - sy); r = { x, y, w, h, vw: innerWidth }; Object.assign(b.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' }); };
      o.onmouseup = () => { if (r && r.w > 4 && r.h > 4) { o.style.display = 'none'; setTimeout(() => done(r), 120); } else done(null); };
    });
  }
  const pageInfo = () => ({ sh: Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0), vh: innerHeight, vw: innerWidth, sy: scrollY });
  const pageScroll = y => { document.documentElement.style.scrollBehavior = 'auto'; scrollTo(0, y); return scrollY; };
  function pageFreeze(on) {
    if (on) {
      const st = document.createElement('style'); st.id = '__cpshot'; st.textContent = 'html{scrollbar-width:none!important}html::-webkit-scrollbar{display:none!important}'; document.documentElement.append(st);
      window.__cpHid = []; document.querySelectorAll('body *').forEach(e => { const p = getComputedStyle(e).position; if (p === 'fixed' || p === 'sticky') { window.__cpHid.push([e, e.style.visibility]); e.style.setProperty('visibility', 'hidden', 'important'); } });
    } else {
      document.getElementById('__cpshot')?.remove(); (window.__cpHid || []).forEach(([e, v]) => { e.style.removeProperty('visibility'); if (v) e.style.visibility = v; }); window.__cpHid = [];
    }
  }

  /* ───────── capture modes ───────── */
  async function modeVisible(tab) { return cap(tab.windowId); }
  async function modeArea(tab) {
    const r = await run(tab.id, pageArea); if (!r) return null;
    await sleep(160); const c = await cap(tab.windowId), s = c.width / r.vw;
    const o = mkCanvas(r.w * s, r.h * s); o.getContext('2d').drawImage(c, r.x * s, r.y * s, r.w * s, r.h * s, 0, 0, o.width, o.height); return o;
  }
  async function modeFull(tab) {
    const info = await run(tab.id, pageInfo), start = info.sy, maxH = Math.min(info.sh, 24000);
    let out = null, scale = 1, first = true;
    try {
      for (let y = 0; y < maxH; y += info.vh) {
        const real = await run(tab.id, pageScroll, [y]); await sleep(first ? 120 : 560);
        const c = await cap(tab.windowId);
        if (!out) { scale = c.width / info.vw; out = mkCanvas(c.width, Math.min(maxH, info.sh) * scale); }
        out.getContext('2d').drawImage(c, 0, real * scale);
        if (first) { first = false; await run(tab.id, pageFreeze, [true]); await sleep(450); }   // after the top frame, hide fixed/sticky bars so they do not repeat
        if (real + info.vh >= info.sh) break;
      }
    } finally { try { await run(tab.id, pageFreeze, [false]); await run(tab.id, pageScroll, [start]); } catch { } }
    return out;
  }
  async function modeScreen(delay) {
    const stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: false });
    try {
      const v = document.createElement('video'); v.muted = true; v.srcObject = stream; await v.play();
      if (delay) { await backHere(); await countdown(delay, 'Taking screenshot'); } else await sleep(350);
      await new Promise(r => requestAnimationFrame(() => r()));
      const c = mkCanvas(v.videoWidth, v.videoHeight); c.getContext('2d').drawImage(v, 0, 0); return c;
    } finally { stream.getTracks().forEach(t => t.stop()); }
  }

  async function start(mode) {
    if (running) return; running = true; showMsg('');
    const prefs = { mode, delay: Number($('delay').value), fmt: $('fmt').value, autoSave: $('autoSave').checked }; store.set(prefs); lastMode = mode;
    let result = null;
    try {
      if (mode === 'screen') {
        result = await modeScreen(prefs.delay);
      } else {
        if (!(await needHost())) throw new Error('Copyit needs permission to see the page. Press the button again and choose Allow.');
        const tab = await targetTab(); if (!tab) throw new Error('Open the page you want to capture in another tab first, then come back here.');
        await focusTab(tab);
        if (prefs.delay && mode !== 'area') await countdown(prefs.delay, 'Taking screenshot');
        if (mode === 'area' && prefs.delay) await countdown(prefs.delay, 'Select area soon');
        try { result = mode === 'visible' ? await modeVisible(tab) : mode === 'full' ? await modeFull(tab) : await modeArea(tab); }
        finally { await backHere(); }
        if (!result && mode === 'area') { showMsg('Area selection cancelled.'); }
      }
    } catch (e) {
      const m = String(e && e.message || e);
      showMsg(/Permission denied|NotAllowed|denied/i.test(m) && mode === 'screen' ? 'You did not choose a screen, so nothing was captured.' : /cannot be scripted|Cannot access|chrome:\/\/|extensions gallery/i.test(m) ? 'Chrome does not allow screenshots of this page. Try another page, or use Any screen or app.' : m);
      await backHere();
    } finally { running = false; }
    if (!result) return;
    setImage(result);
    if (prefs.autoSave) saveToCopyit(true);
  }

  /* ───────── editor ───────── */
  const cv = $('cv'), sel = $('sel');
  const lt = CopyitLiveText.attach({ host: $('stage'), getMedia: () => cv, btn: $('selText'), toast });     // drag over the words in the screenshot to copy them
  function setImage(c) { lt.reset(); cur = c; cv.width = c.width; cv.height = c.height; cv.getContext('2d').drawImage(c, 0, 0); undo = []; $('undo').disabled = true; setTool('none'); $('pick').hidden = true; $('edit').hidden = false; $('dim').textContent = `${c.width} × ${c.height} px`; window.scrollTo(0, 0); }
  function snap() { lt.reset(); const c = mkCanvas(cv.width, cv.height); c.getContext('2d').drawImage(cv, 0, 0); undo.push(c); if (undo.length > 12) undo.shift(); $('undo').disabled = false; }
  $('undo').onclick = () => { const c = undo.pop(); if (!c) return; lt.reset(); cv.width = c.width; cv.height = c.height; cv.getContext('2d').drawImage(c, 0, 0); $('dim').textContent = `${c.width} × ${c.height} px`; $('undo').disabled = !undo.length; };
  function setTool(t) { tool = t; document.querySelectorAll('#tools button').forEach(b => b.classList.toggle('on', b.dataset.t === t)); cv.style.cursor = t === 'none' ? 'default' : 'crosshair'; sel.hidden = true; }
  $('tools').onclick = e => { const b = e.target.closest('button'); if (b) setTool(b.dataset.t); };
  let drag = null;
  cv.addEventListener('pointerdown', e => { if (tool === 'none') return; const r = cv.getBoundingClientRect(); drag = { x: e.clientX - r.left, y: e.clientY - r.top, r }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => {
    if (!drag) return; const x = Math.max(0, Math.min(drag.r.width, e.clientX - drag.r.left)), y = Math.max(0, Math.min(drag.r.height, e.clientY - drag.r.top));
    const st = cv.parentElement.getBoundingClientRect(), left = Math.min(drag.x, x), top = Math.min(drag.y, y);
    sel.hidden = false; Object.assign(sel.style, { left: (drag.r.left - st.left + cv.parentElement.scrollLeft + left) + 'px', top: (drag.r.top - st.top + cv.parentElement.scrollTop + top) + 'px', width: Math.abs(x - drag.x) + 'px', height: Math.abs(y - drag.y) + 'px' });
    drag.cx = x; drag.cy = y;
  });
  cv.addEventListener('pointerup', () => {
    if (!drag) return; const d = drag; drag = null; sel.hidden = true; if (d.cx == null) return;
    const k = cv.width / d.r.width, x = Math.min(d.x, d.cx) * k, y = Math.min(d.y, d.cy) * k, w = Math.abs(d.cx - d.x) * k, h = Math.abs(d.cy - d.y) * k;
    if (w < 4 || h < 4) return; snap(); const ctx = cv.getContext('2d');
    if (tool === 'crop') { const c = mkCanvas(w, h); c.getContext('2d').drawImage(cv, x, y, w, h, 0, 0, w, h); cv.width = c.width; cv.height = c.height; cv.getContext('2d').drawImage(c, 0, 0); $('dim').textContent = `${cv.width} × ${cv.height} px`; setTool('none'); }
    else if (tool === 'box') { ctx.fillStyle = '#111'; ctx.fillRect(x, y, w, h); }
    else if (tool === 'blur') { const f = Math.max(6, Math.round(Math.min(w, h) / 8)), t = mkCanvas(w / f, h / f), tc = t.getContext('2d'); tc.imageSmoothingEnabled = true; tc.drawImage(cv, x, y, w, h, 0, 0, t.width, t.height); ctx.imageSmoothingEnabled = false; ctx.drawImage(t, 0, 0, t.width, t.height, x, y, w, h); ctx.imageSmoothingEnabled = true; }
  });

  const outBlob = async (forceType) => { const jpg = ($('fmt').value === 'jpeg') && !forceType; return blobOf(cv, jpg ? 'image/jpeg' : 'image/png', .92); };
  $('copyImg').onclick = async () => {
    try { const png = await blobOf(cv, 'image/png'); await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]); toast('Image copied'); } catch (e) { toast('Could not copy: ' + (e.message || e), true); }
  };
  $('dl').onclick = async () => {
    const b = await outBlob(), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `copyit-screenshot-${stamp()}.${b.type === 'image/jpeg' ? 'jpg' : 'png'}`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast('Downloaded');
  };
  async function saveToCopyit(quiet) {
    try {
      let b = await outBlob(); if (b.size > MAX_IMAGE_BYTES) b = await blobOf(cv, 'image/jpeg', .85);
      if (b.size > MAX_IMAGE_BYTES) throw new Error('The picture is too large to keep in Copyit. Use Download.');
      const [hash, dataUrl] = await Promise.all([b.arrayBuffer().then(sha), blobToDataUrl(b)]);
      const s = Math.min(1, 280 / Math.max(cv.width, cv.height)), t = mkCanvas(cv.width * s, cv.height * s); t.getContext('2d').drawImage(cv, 0, 0, t.width, t.height);
      const ext = b.type === 'image/jpeg' ? 'JPG' : 'PNG';
      const res = await chrome.runtime.sendMessage({ type: 'SAVE_ENTRY', blob: dataUrl, entry: { content: `Image ${cv.width}×${cv.height} ${ext}`, kind: 'image', source: 'screenshot', hash, image: { mime: b.type, w: cv.width, h: cv.height, size: b.size, thumb: t.toDataURL('image/webp', .8) } } });
      if (res && res.ok === false) throw new Error(res.error || 'Could not save');
      toast(quiet ? 'Saved to Copyit' : 'Saved to Copyit. Find it in your dashboard.');
      if (!quiet) setTimeout(() => window.close(), 900);          // an explicit Save finishes the job: close the window
    } catch (e) { toast(e.message || String(e), true); }
  }
  $('saveClip').onclick = () => saveToCopyit(false);
  $('openDash').onclick = async () => {                           // focus the open dashboard (or open one); this window stays until the shot is saved or discarded
    const u = chrome.runtime.getURL('dashboard.html');
    try { const t = (await chrome.tabs.query({ url: u + '*' }))[0]; if (t) { await chrome.tabs.update(t.id, { active: true }); await chrome.windows.update(t.windowId, { focused: true }); } else await chrome.tabs.create({ url: u }); } catch { }
  };
  $('discard').onclick = () => window.close();                      // Discard: throw the picture away and close
  $('again').onclick = () => { $('edit').hidden = true; $('pick').hidden = false; cur = null; };

  /* ───────── share ───────── */
  const dlg = $('shareDlg');
  const genCode = () => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', r = crypto.getRandomValues(new Uint8Array(8)); return [...r].map(n => A[n % A.length]).join(''); };
  const mode = () => document.querySelector('input[name=acc]:checked').value;
  const syncRow = () => { $('codeRow').hidden = mode() !== 'private'; };
  $('shareBtn').onclick = () => { $('code').value = $('code').value || genCode(); $('shareMsg').textContent = ''; syncRow(); dlg.showModal(); };
  document.querySelectorAll('input[name=acc]').forEach(r => r.onchange = syncRow);
  $('newCode').onclick = () => { $('code').value = genCode(); };
  $('copyCode').onclick = async () => { try { await navigator.clipboard.writeText($('code').value); toast('Code copied'); } catch { } };
  $('closeShare').onclick = () => dlg.close();
  $('nativeShare').onclick = async () => {
    try { const b = await outBlob(), f = new File([b], `copyit-screenshot.${b.type === 'image/jpeg' ? 'jpg' : 'png'}`, { type: b.type }); if (navigator.canShare && navigator.canShare({ files: [f] })) await navigator.share({ files: [f], title: 'Screenshot' }); else $('shareMsg').textContent = 'This browser has no share sheet. Use Create share page, or Download.'; } catch { }
  };
  async function deriveKey(code, salt, it) { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveKey']); return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: it, hash: 'SHA-256' }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); }
  const SHARE_TPL = (title, payload, priv) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title><style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:20px;background:#0f1115;color:#eef0f4;font:15px/1.5 system-ui,-apple-system,Segoe UI,sans-serif}
.c{width:min(980px,100%);text-align:center}.logo{font-weight:700;opacity:.8;margin-bottom:14px}.box{background:#181b21;border:1px solid rgba(255,255,255,.1);border-radius:18px;padding:22px}
img{max-width:100%;height:auto;border-radius:12px;display:block;margin:0 auto}input{padding:12px 14px;border-radius:10px;border:1px solid rgba(255,255,255,.2);background:#1f232b;color:#fff;font:600 17px ui-monospace,Consolas,monospace;letter-spacing:.12em;text-align:center;width:min(260px,100%)}
button,a.b{display:inline-block;margin:12px 6px 0;padding:11px 20px;border-radius:10px;border:0;background:#4f7cff;color:#fff;font:600 14px system-ui;cursor:pointer;text-decoration:none}.m{color:#ff8a9a;min-height:22px;margin-top:8px;font-size:13px}.f{opacity:.5;font-size:12px;margin-top:14px}</style></head><body><div class="c"><div class="logo">Copyit · Shared screenshot</div><div class="box" id="b">${priv ? '<p>This screenshot is private.<br>Enter the code you were given.</p><input id="k" autocomplete="off" spellcheck="false" placeholder="CODE"><br><button id="go">Unlock</button><div class="m" id="m"></div>' : '<p>Loading…</p>'}</div><div class="f">Made with Copyit. The picture is inside this file.</div></div><script>
var P=${JSON.stringify(payload)};
function u8(s){var b=atob(s),a=new Uint8Array(b.length);for(var i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return a}
function show(url){document.getElementById('b').innerHTML='<img alt="Screenshot" src="'+url+'"><a class="b" download="screenshot.'+(url.indexOf('jpeg')>0?'jpg':'png')+'" href="'+url+'">Download</a>'}
if(!P.enc){show(P.d)}else{var go=function(){var m=document.getElementById('m');m.textContent='';if(!window.crypto||!crypto.subtle){m.textContent='Open this file from a secure page (https) or download it and open it from your computer.';return}
crypto.subtle.importKey('raw',new TextEncoder().encode(document.getElementById('k').value.trim()),'PBKDF2',false,['deriveKey']).then(function(k){return crypto.subtle.deriveKey({name:'PBKDF2',salt:u8(P.s),iterations:P.it,hash:'SHA-256'},k,{name:'AES-GCM',length:256},false,['decrypt'])}).then(function(k){return crypto.subtle.decrypt({name:'AES-GCM',iv:u8(P.i)},k,u8(P.d))}).then(function(b){show(new TextDecoder().decode(b))}).catch(function(){m.textContent='Wrong code. Try again.'})};
document.getElementById('go').onclick=go;document.getElementById('k').onkeydown=function(e){if(e.key==='Enter')go()}}
</scr` + `ipt></body></html>`;
  $('mkShare').onclick = async () => {
    try {
      const b = await outBlob(), dataUrl = await blobToDataUrl(b), priv = mode() === 'private', code = $('code').value.trim();
      if (priv && code.length < 4) { $('shareMsg').textContent = 'Use a code with at least 4 characters.'; return; }
      let payload;
      if (priv) {
        const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), it = 150000, key = await deriveKey(code, salt, it);
        const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(dataUrl)));
        payload = { enc: 1, s: toB64(salt), i: toB64(iv), it, d: toB64(ct) };
      } else payload = { enc: 0, d: dataUrl };
      const html = SHARE_TPL('Shared screenshot', payload, priv), blob = new Blob([html], { type: 'text/html' }), a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = `copyit-share-${stamp()}.html`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      $('shareMsg').textContent = priv ? `Share page saved. Send the file, and give people the code ${code} separately.` : 'Share page saved. Anyone who gets this file can open it.';
    } catch (e) { $('shareMsg').textContent = 'Could not create it: ' + (e.message || e); }
  };

  /* ───────── start ───────── */
  document.querySelectorAll('.sh-mode').forEach(b => b.onclick = () => start(b.dataset.mode));
  document.addEventListener('keydown', e => { if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 's' && !$('pick').hidden) { e.preventDefault(); start(lastMode); } });
  (async () => {
    own = (await chrome.tabs.getCurrent())?.id;
    const p = await store.get(); lastMode = p.mode || 'area';
    if (p.delay != null) $('delay').value = String(p.delay); if (p.fmt) $('fmt').value = p.fmt; if (p.autoSave === false) $('autoSave').checked = false;
    document.querySelector(`.sh-mode[data-mode="${lastMode}"]`)?.classList.add('last');
    const t = await targetTab().catch(() => null); $('target').textContent = t ? `Page and visible-part types capture: ${t.title || t.url || 'your last tab'}` : 'Open the page you want to capture in another tab first.';
    const qm = new URLSearchParams(location.search).get('mode'); if (qm && ['area', 'visible', 'full'].includes(qm)) $('target').textContent += ' · press a type to start (Chrome needs a click)';
  })();
})();
