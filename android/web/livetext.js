/* Copyit for Android: "Select text" on pictures, paused video frames and screenshots.
   Reads the words on this phone (bundled reader, nothing is uploaded), lays an invisible layer of word boxes over the picture and lets you
   long-press, drag, use the two end handles, double-tap a word or triple-tap a line. Lifting your finger copies. No inline handlers, no remote code. */
(() => {
  'use strict';
  if (window.CopyitLiveText) return;
  const B = window.copyitBridge; if (!B) return;
  const LONG = 350, MOVE = 10, TAPGAP = 320, H = 24;
  const $ = (s, r = document) => r.querySelector(s);
  const tick = ms => { try { navigator.vibrate && navigator.vibrate(ms || 8); } catch { } };
  const say = (t, type) => { try { if (typeof toast === 'function') return toast(t, type); } catch { } flash(t); };
  let flashEl = null;
  function flash(t) {
    if (!flashEl) { flashEl = document.createElement('div'); flashEl.className = 'lt-flash'; flashEl.setAttribute('role', 'status'); document.body.append(flashEl); }
    flashEl.textContent = t; flashEl.classList.add('on'); clearTimeout(flash.t); flash.t = setTimeout(() => flashEl.classList.remove('on'), 1800);
  }
  const loadScript = src => new Promise(res => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = res; document.head.append(s); });

  /* ---------- getting the picture as a data URL ---------- */
  const blobToDataUrl = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(b); });
  async function dataUrlOf(src, hint) {
    if (hint && hint.uri) { const r = await B.invoke('cap:readImage', { uri: hint.uri, mime: hint.mime || 'image/png' }); if (r && r.ok) return r.dataUrl; throw new Error((r && r.error) || 'Could not read the picture.'); }   // the full-size file, not the small preview
    if (/^data:image\//i.test(src)) return src;
    if (/^https:/i.test(src) && new URL(src, location.href).origin !== location.origin) {           // another site: the phone downloads it with the private-address guard
      const r = await B.invoke('net:fetchImage', src); if (!r || !r.ok) throw new Error((r && r.error) || 'Could not download the picture.'); return r.dataUrl;
    }
    const res = await fetch(src); if (!res.ok) throw new Error('Could not read the picture.');
    const b = await res.blob(); if (!/^image\//.test(b.type)) throw new Error('That is not a picture.');
    return blobToDataUrl(b);
  }
  function frameOf(video) {
    const w = video.videoWidth, h = video.videoHeight; if (!w || !h) throw new Error('The video is not ready yet.');
    const k = Math.min(1, 2048 / Math.max(w, h)), cv = document.createElement('canvas'); cv.width = Math.round(w * k); cv.height = Math.round(h * k);
    cv.getContext('2d').drawImage(video, 0, 0, cv.width, cv.height);
    let u; try { u = cv.toDataURL('image/png'); } catch { throw new Error('This video cannot be read for text.'); } finally { cv.width = cv.height = 1; }   // free the canvas at once
    return u;
  }
  function blurred(el) {
    for (let n = el; n && n !== document.body; n = n.parentElement) { const f = getComputedStyle(n).filter || ''; if (/blur/.test(f)) return true; if (n.classList && n.classList.contains('blurred')) return true; }
    return false;
  }
  async function copyText(text) {
    let sens = false, clearAfter = 0;
    try {
      if (!window.CopyitSens) await loadScript(new URL('sensitive.js', location.href).href);
      const L = window.CopyitLib; sens = !!(L && L.sensitiveOf ? L.sensitiveOf(text) : (window.CopyitSens && CopyitSens.detect(text, window.__copyitSens || {})));
      const S = L && ((await chrome.storage.local.get(L.SETTINGS))[L.SETTINGS] || {}); clearAfter = (S && +S.clearAfter) || 0;
    } catch { }
    try { const r = await B.invoke('clip:write', { text, sensitive: sens, clearAfter }); if (r && r.ok) return true; } catch { }
    try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
  }

  /* ---------- the selection layer ---------- */
  let cur = null;
  function close() { if (!cur) return; const c = cur; cur = null; c.stop(); }
  window.__copyitBackHooks = window.__copyitBackHooks || [];
  window.__copyitBackHooks.push(() => { if (!cur) return false; if (cur.hasSel()) { cur.clear(); return true; } close(); return true; });

  /** el: <img> or <video>; host: the box the layer lives in (position the layer over el). */
  async function start(el, hint) {
    if (cur) close();
    if (blurred(el)) { say('Reveal the picture first.', 'err'); return false; }
    const isVideo = el.tagName === 'VIDEO';
    if (isVideo) { try { el.pause(); } catch { } }
    const note = document.createElement('div'); note.className = 'lt-note'; note.textContent = 'Reading text…'; (el.closest('dialog') || document.body).append(note);
    let r;
    try {
      const url = isVideo ? frameOf(el) : await dataUrlOf(el.currentSrc || el.src, hint);
      r = await B.invoke('desk:ocrWords', url);
    } catch (e) { note.remove(); say(e.message || 'Could not read the picture.', 'err'); return false; }
    note.remove();
    if (!r || !r.ok) { say((r && r.error) || 'Could not read the picture.', 'err'); return false; }
    if (!r.lines || !r.lines.length) { say('No text found in this picture.'); return false; }
    cur = layer(el, r); return true;
  }

  function layer(el, r) {
    const parent = el.closest('dialog') || document.body;
    const ov = document.createElement('div'); ov.className = 'lt-layer'; ov.dataset.idle = '1';
    const words = []; r.lines.forEach((ln, li) => ln.forEach(w => words.push({ ...w, li, el: null })));
    const boxes = document.createDocumentFragment();
    words.forEach((w, i) => { const d = document.createElement('i'); d.className = 'lt-w'; d.dataset.i = i; w.el = d; boxes.append(d); });
    ov.append(boxes);
    const hA = document.createElement('b'), hB = document.createElement('b'); hA.className = hB.className = 'lt-h'; hA.hidden = hB.hidden = true; hA.dataset.e = 'a'; hB.dataset.e = 'b';
    ov.append(hA, hB);
    const bar = document.createElement('div'); bar.className = 'lt-bar'; bar.hidden = false;
    bar.innerHTML = '<span class="lt-tip">Press and hold</span><button type="button" class="btn sm" data-a="copy" hidden>Copy</button><button type="button" class="btn sm" data-a="all">Select all</button><button type="button" class="btn primary sm" data-a="done">Done</button>';
    parent.append(ov, bar);
    let a = -1, b = -1, drag = null, down = null, lastTap = { t: 0, x: 0, y: 0, n: 0 }, timer = 0, dirty = false;
    let ox = 0, oy = 0, sx = 1, sy = 1, rx = 0, ry = 0;

    function geometry() {                                    // where the picture really is inside the element (object-fit: contain) and how big it is shown
      const q = el.getBoundingClientRect(), nw = el.tagName === 'VIDEO' ? el.videoWidth : el.naturalWidth, nh = el.tagName === 'VIDEO' ? el.videoHeight : el.naturalHeight;
      const W = r.size.w || nw, Hh = r.size.h || nh; let dw = q.width, dh = q.height;
      const fit = Math.min(q.width / nw, q.height / nh); if (isFinite(fit) && fit > 0 && getComputedStyle(el).objectFit !== 'fill') { dw = nw * fit; dh = nh * fit; }
      rx = q.left + (q.width - dw) / 2; ry = q.top + (q.height - dh) / 2; sx = dw / W; sy = dh / Hh;
      // the layer covers only the visible part of the picture, so the buttons around it stay tappable
      const sc = el.closest('.vw-body,.lb-body,.zm-box') || document.body, c = sc.getBoundingClientRect();
      const L = Math.max(rx, c.left), T = Math.max(ry, c.top), R = Math.min(rx + dw, c.right), Bm = Math.min(ry + dh, c.bottom);
      const s = ov.style; s.left = L + 'px'; s.top = T + 'px'; s.width = Math.max(0, R - L) + 'px'; s.height = Math.max(0, Bm - T) + 'px';
      let o = ov.getBoundingClientRect();
      if (Math.abs(o.left - L) > .5 || Math.abs(o.top - T) > .5) { s.left = (L - (o.left - L)) + 'px'; s.top = (T - (o.top - T)) + 'px'; o = ov.getBoundingClientRect(); }   // a sheet with a transform becomes the reference for fixed boxes
      ox = o.left; oy = o.top;
    }
    function layout() {
      geometry();
      words.forEach(w => { const s = w.el.style; s.left = (rx - ox + w.x0 * sx) + 'px'; s.top = (ry - oy + w.y0 * sy) + 'px'; s.width = Math.max(4, (w.x1 - w.x0) * sx) + 'px'; s.height = Math.max(8, (w.y1 - w.y0) * sy) + 'px'; });
      paint();
    }
    const lo = () => Math.min(a, b), hi = () => Math.max(a, b), has = () => a >= 0 && b >= 0;
    function paint() {
      words.forEach((w, i) => w.el.classList.toggle('sel', has() && i >= lo() && i <= hi()));
      hA.hidden = hB.hidden = !has();
      if (has()) {
        const f = words[lo()], l = words[hi()];
        hA.style.left = (rx - ox + f.x0 * sx - H / 2) + 'px'; hA.style.top = (ry - oy + f.y1 * sy) + 'px';
        hB.style.left = (rx - ox + l.x1 * sx - H / 2) + 'px'; hB.style.top = (ry - oy + l.y1 * sy) + 'px';
      }
      bar.querySelector('[data-a=copy]').hidden = !has(); bar.querySelector('.lt-tip').hidden = has();
      ov.style.touchAction = (drag || dirty) ? 'none' : 'pan-x pan-y pinch-zoom';
    }
    const textOf = () => { let out = '', li = -1; for (let i = lo(); i <= hi(); i++) { const w = words[i]; out += (li < 0 ? '' : w.li !== li ? '\n' : ' ') + w.t; li = w.li; } return out; };
    function wordAt(x, y, loose) {
      let best = -1, bd = 1e9;
      words.forEach((w, i) => {
        const l = rx + w.x0 * sx, t = ry + w.y0 * sy, rr = rx + w.x1 * sx, bt = ry + w.y1 * sy, pad = 6;
        const dx = x < l ? l - x : x > rr ? x - rr : 0, dy = y < t ? t - y : y > bt ? y - bt : 0, d = Math.hypot(dx, dy);
        if (d < bd) { bd = d; best = i; }
      });
      return bd <= (loose ? 42 : 14) ? best : -1;
    }
    const lineRange = i => { const li = words[i].li; let s = i, e = i; while (s > 0 && words[s - 1].li === li) s--; while (e < words.length - 1 && words[e + 1].li === li) e++; return [s, e]; };
    function select(s, e) { a = s; b = e; paint(); }
    async function doCopy(auto) {
      if (!has()) return; const ok = await copyText(textOf());
      if (!ok) say('Could not copy.', 'err');
      else if (!(auto && (B.info && +B.info.sdk) >= 33)) say('Copied');         // Android 13+ already shows its own "Copied" bubble after an automatic copy
    }
    const pt = e => { const t = (e.changedTouches && e.changedTouches[0]) || (e.touches && e.touches[0]) || e; return { x: t.clientX, y: t.clientY }; };

    function onDown(e, touch) {
      if (touch && e.touches && e.touches.length > 1) { clearTimeout(timer); down = null; drag = null; return; }      // two fingers = pinch zoom, not selecting
      if (e.target.closest('.lt-h')) { drag = { h: e.target.closest('.lt-h').dataset.e }; if (touch) e.preventDefault(); paint(); return; }
      const p = pt(e); down = { x: p.x, y: p.y, t: Date.now(), moved: false, started: false, w: wordAt(p.x, p.y, false) };
      clearTimeout(timer);
      if (!touch) { if (down.w >= 0) { drag = { anchor: down.w }; select(down.w, down.w); e.preventDefault(); } return; }   // mouse / pen: drag straight away
      timer = setTimeout(() => {
        if (!down || down.moved) return; const w = wordAt(down.x, down.y, true); if (w < 0) return;
        down.started = true; drag = { anchor: w }; dirty = true; select(w, w); tick(14);
      }, LONG);
    }
    function onMove(e, touch) {
      const p = pt(e);
      if (down && !down.started && Math.hypot(p.x - down.x, p.y - down.y) > MOVE) { down.moved = true; clearTimeout(timer); }
      if (!drag) return;
      if (e.cancelable) e.preventDefault();
      const w = wordAt(p.x, p.y, true); if (w < 0) return;
      if (drag.h === 'a') { const keep = hi(); select(w, keep); if (w > keep) { drag.h = 'b'; } }
      else if (drag.h === 'b') { const keep = lo(); select(keep, w); if (w < keep) { drag.h = 'a'; } }
      else select(drag.anchor, w);
    }
    function onUp(e, touch) {
      clearTimeout(timer); const p = pt(e), was = drag, d = down; drag = null; down = null; dirty = false;
      if (was) { paint(); if (has()) doCopy(true); return; }            // finger lifted after a drag: copy
      if (!d || d.moved || Date.now() - d.t > LONG) { paint(); return; }
      // a tap: double = word, triple = line, a single tap on empty space clears
      const near = Math.hypot(p.x - lastTap.x, p.y - lastTap.y) < 28, n = (Date.now() - lastTap.t < TAPGAP && near) ? lastTap.n + 1 : 1;
      lastTap = { t: Date.now(), x: p.x, y: p.y, n };
      const w = wordAt(p.x, p.y, true);
      if (n >= 3 && w >= 0) { const [s, en] = lineRange(w); select(s, en); tick(10); doCopy(true); }
      else if (n === 2 && w >= 0) { select(w, w); tick(10); doCopy(true); }
      else if (has()) { clear(); }
    }
    function clear() { a = b = -1; paint(); }
    ov.addEventListener('touchstart', e => onDown(e, true), { passive: false });
    ov.addEventListener('touchmove', e => onMove(e, true), { passive: false });
    ov.addEventListener('touchend', e => onUp(e, true), { passive: false });
    ov.addEventListener('touchcancel', () => { clearTimeout(timer); drag = null; down = null; dirty = false; paint(); });
    ov.addEventListener('mousedown', e => onDown(e, false));
    const mm = e => onMove(e, false), mu = e => { if (drag || down) onUp(e, false); };
    addEventListener('mousemove', mm); addEventListener('mouseup', mu);
    ov.addEventListener('contextmenu', e => e.preventDefault());
    bar.addEventListener('click', e => {
      const t = e.target.closest('button[data-a]'); if (!t) return;
      if (t.dataset.a === 'copy') doCopy(false);
      else if (t.dataset.a === 'all') { select(0, words.length - 1); doCopy(true); }
      else close();
    });
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(layout) : null; if (ro) { ro.observe(el); ro.observe(parent); }
    addEventListener('resize', layout); addEventListener('copyit-zoom', layout); parent.addEventListener('scroll', layout, true);
    const mo = new MutationObserver(() => { if (!el.isConnected) close(); }); mo.observe(document.body, { childList: true, subtree: true });
    if (el.tagName === 'VIDEO') el.addEventListener('play', close, { once: true });
    let alive = true, sig = '';
    const watch = () => {                                   // the sheet can move (animation, buttons wrapping): follow the picture
      if (!alive) return; const q = el.getBoundingClientRect(), g = [q.left, q.top, q.width, q.height].map(Math.round).join(',');
      if (g !== sig) { sig = g; layout(); } requestAnimationFrame(watch);
    };
    layout(); requestAnimationFrame(watch);
    return {
      hasSel: has, clear,
      stop() { alive = false; clearTimeout(timer); ro && ro.disconnect(); mo.disconnect(); removeEventListener('mousemove', mm); removeEventListener('mouseup', mu); removeEventListener('resize', layout); removeEventListener('copyit-zoom', layout); parent.removeEventListener('scroll', layout, true); ov.remove(); bar.remove(); words.length = 0; try { dispatchEvent(new Event('copyit-select-off')); } catch { } }
    };
  }

  /** Opens a stand-alone picker for a data URL (used after "Copy text from screen"): shows the picture in a full-screen sheet and starts selecting. */
  function pick(dataUrl, title) {
    const d = document.createElement('dialog'); d.className = 'lt-pick';
    d.innerHTML = '<div class="lt-pick-top"><b></b><span class="spacer"></span><button type="button" class="btn sm" data-x="1">Close</button></div><div class="lt-pick-body"><img alt=""></div>';
    d.querySelector('b').textContent = title || 'Select text'; const img = d.querySelector('img'); img.src = dataUrl;
    document.body.append(d); d.showModal();
    const end = () => { close(); d.close(); d.remove(); };
    d.addEventListener('click', e => { if (e.target.dataset && e.target.dataset.x) end(); });
    d.addEventListener('cancel', e => { e.preventDefault(); end(); });
    img.addEventListener('load', () => start(img), { once: true });
    window.__copyitBackHooks.push(function me() { if (!d.isConnected) { const i = window.__copyitBackHooks.indexOf(me); if (i >= 0) window.__copyitBackHooks.splice(i, 1); return false; } end(); return true; });
    return d;
  }

  window.CopyitLiveText = { start, close, pick, active: () => !!cur };
})();
