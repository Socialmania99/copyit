/* Copyit "Select text": drag the cursor over the writing inside a picture, a video frame or a screenshot and it is copied.
   The bundled OCR engine (runs on this device, nothing is uploaded) finds each word and where it sits. This file puts
   an invisible layer of word boxes exactly over the picture, so the picture can be selected like a web page.

   CopyitLiveText.attach({ host, getMedia, btn, toast, label })
     host     scrolling element that holds the picture
     getMedia () => the <img>, <video> or <canvas> that is on show now (or null)
     btn      the toolbar button that turns the mode on and off (optional)
     toast    (message, isError) => void
   returns { toggle, on, off, reset, active } */
(function () {
  'use strict';
  const MAX_SIDE = 4096;

  const copyText = async t => {
    try { await navigator.clipboard.writeText(t); return true; } catch { }
    const ta = document.createElement('textarea'); ta.value = t; ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
    (document.querySelector('dialog[open]') || document.body).append(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch { } ta.remove(); return ok;
  };

  // the picture as pixels (canvas). Video: the frame on screen now.
  async function pixels(m) {
    let src = m, w, h;
    if (m.tagName === 'VIDEO') { w = m.videoWidth; h = m.videoHeight; }
    else if (m.tagName === 'IMG') {
      if (!m.complete) await m.decode().catch(() => { });
      w = m.naturalWidth; h = m.naturalHeight;
      if (/^https?:/i.test(m.currentSrc || '')) {          // a picture from a website: ask for its bytes so the canvas is not blocked
        try { const r = await fetch(m.currentSrc, { credentials: 'omit', referrerPolicy: 'no-referrer' }); if (r.ok) { src = await createImageBitmap(await r.blob()); w = src.width; h = src.height; } } catch { }
      }
    } else { w = m.width; h = m.height; }
    if (!w || !h) throw new Error('This picture is not ready yet.');
    let k = Math.min(1, MAX_SIDE / Math.max(w, h));
    if (m.tagName === 'IMG' && /svg/i.test((m.currentSrc || '').slice(0, 30)) && Math.max(w, h) < 1400) k = 1400 / Math.max(w, h);     // vectors have no pixels of their own: draw them big
    const cw = Math.max(1, Math.round(w * k)), ch = Math.max(1, Math.round(h * k));
    const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
    const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cw, ch); g.drawImage(src, 0, 0, cw, ch);
    src.close && src !== m && src.close();
    try { return cv.toDataURL('image/png'); } catch { throw new Error('The site does not let Copyit read this picture. Save it to Copyit first, then select its text.'); }
  }

  function attach(o) {
    const host = o.host, say = o.toast || (() => { });
    let layer = null, inner = null, chip = null, words = [], lines = [], size = null, media = null, key = '', ro = null, mo = null;
    let selA = -1, selB = -1, drag = false, busy = false, token = 0, cache = new Map();
    const api = { toggle, on, off, reset, get active() { return !!layer; } };

    const setBtn = v => { if (o.btn) { o.btn.classList.toggle('on', v); o.btn.setAttribute('aria-pressed', String(v)); } };
    const pos = () => {                                                       // keep the layer exactly over the picture (also while zooming or scrolling)
      if (!layer || !media || !media.isConnected) return;
      const hr = host.getBoundingClientRect(), r = media.getBoundingClientRect();
      let l = r.left, t = r.top, w = r.width, h = r.height;
      const nw = media.videoWidth || media.naturalWidth || 0, nh = media.videoHeight || media.naturalHeight || 0;
      if (nw && nh && (media.tagName === 'VIDEO' || getComputedStyle(media).objectFit === 'contain')) {
        const s = Math.min(w / nw, h / nh), cw = nw * s, ch = nh * s; l += (w - cw) / 2; t += (h - ch) / 2; w = cw; h = ch;
      }
      Object.assign(layer.style, { left: (l - hr.left + host.scrollLeft - host.clientLeft) + 'px', top: (t - hr.top + host.scrollTop - host.clientTop) + 'px', width: w + 'px', height: h + 'px' });
      if (size) inner.style.transform = `scale(${w / size.w},${h / size.h})`;
    };
    const mediaKey = m => (m.currentSrc || m.src || 'canvas') + '|' + (m.tagName === 'VIDEO' ? Math.round(m.currentTime * 10) : (m.tagName === 'CANVAS' ? m.width + 'x' + m.height + ':' + (api._rev || 0) : ''));

    function build(res) {
      size = res.size; lines = res.lines; words = [];
      inner.textContent = ''; inner.style.width = size.w + 'px'; inner.style.height = size.h + 'px';
      lines.forEach((ln, li) => ln.ws.forEach(w => {
        const d = document.createElement('div'); d.className = 'lt-w';
        const pad = Math.max(1, (w.y1 - w.y0) * 0.08);
        Object.assign(d.style, { left: (w.x0 - pad) + 'px', top: (w.y0 - pad) + 'px', width: (w.x1 - w.x0 + pad * 2) + 'px', height: (w.y1 - w.y0 + pad * 2) + 'px' });
        inner.append(d); words.push({ el: d, t: w.t, x0: w.x0, y0: w.y0, x1: w.x1, y1: w.y1, li, pi: ln.pi });
      }));
      selA = selB = -1; pos(); layer.classList.add('hint'); setTimeout(() => layer && layer.classList.remove('hint'), 1600);
    }
    function paint() {
      const a = Math.min(selA, selB), b = Math.max(selA, selB);
      words.forEach((w, i) => w.el.classList.toggle('sel', selA >= 0 && i >= a && i <= b));
      if (chip) chip.querySelector('[data-a=copy]').hidden = selA < 0;
    }
    function textOf(from, to) {
      let out = '', prev = null;
      for (let i = from; i <= to; i++) {
        const w = words[i]; if (!w) continue;
        if (prev) out += prev.li !== w.li ? (prev.pi !== w.pi ? '\n\n' : '\n') : ' ';
        out += w.t; prev = w;
      }
      return out;
    }
    const selText = () => selA < 0 ? '' : textOf(Math.min(selA, selB), Math.max(selA, selB));
    async function doCopy(all) {
      const t = all ? textOf(0, words.length - 1) : selText(); if (!t) return;
      const ok = await copyText(t);
      say(ok ? 'Copied: “' + (t.length > 46 ? t.replace(/\s+/g, ' ').slice(0, 46) + '…' : t.replace(/\s+/g, ' ')) + '”' : 'Could not copy. Press Ctrl+C.', !ok);
    }
    function nearest(px, py) {
      let best = -1, bd = 1e12;
      for (let i = 0; i < words.length; i++) {
        const w = words[i], dx = px < w.x0 ? w.x0 - px : px > w.x1 ? px - w.x1 : 0, dy = py < w.y0 ? w.y0 - py : py > w.y1 ? py - w.y1 : 0, d = dx + dy * 4;
        if (d < bd) { bd = d; best = i; }
      }
      return best;
    }
    const toPic = e => { const r = inner.getBoundingClientRect(); return [(e.clientX - r.left) * size.w / (r.width || 1), (e.clientY - r.top) * size.h / (r.height || 1)]; };
    function lineRange(i) { const li = words[i].li; let a = i, b = i; while (a > 0 && words[a - 1].li === li) a--; while (b < words.length - 1 && words[b + 1].li === li) b++; return [a, b]; }

    function down(e) {
      if (e.button !== 0 || !words.length) return; e.preventDefault();
      const [px, py] = toPic(e), i = nearest(px, py); if (i < 0) return;
      layer.setPointerCapture(e.pointerId);
      if (e.detail >= 3) { [selA, selB] = lineRange(i); paint(); drag = false; return; }
      if (e.detail === 2) { selA = selB = i; paint(); drag = false; return; }
      selA = selB = -1; drag = { i, x: e.clientX, y: e.clientY, moved: false }; paint();
    }
    function move(e) {
      if (!drag) return;
      if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 4) return;
      drag.moved = true; const [px, py] = toPic(e); selA = drag.i; selB = nearest(px, py); paint();
    }
    function up(e) {
      try { layer.releasePointerCapture(e.pointerId); } catch { }
      const d = drag; drag = false;
      if (d && !d.moved) { const [px, py] = toPic(e), w = words[d.i]; if (w && px >= w.x0 - 3 && px <= w.x1 + 3 && py >= w.y0 - 3 && py <= w.y1 + 3) { selA = selB = d.i; paint(); } }
      if (selA >= 0) doCopy(false);                                           // live copy: whatever was selected goes to the clipboard at once
    }
    function key_(e) {
      if (!layer) return;
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target.tagName || '')) || e.target.isContentEditable;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (selA >= 0) { selA = selB = -1; paint(); } else off(); return; }
      if (typing || !(e.ctrlKey || e.metaKey)) return;
      if (e.key.toLowerCase() === 'a' && words.length) { e.preventDefault(); selA = 0; selB = words.length - 1; paint(); doCopy(false); }
      else if (e.key.toLowerCase() === 'c' && selA >= 0) { e.preventDefault(); doCopy(false); }
    }

    function makeChip() {
      const c = document.createElement('div'); c.className = 'lt-chip'; c.setAttribute('role', 'toolbar');
      c.innerHTML = '<span class="lt-msg">Reading text…</span><button type="button" data-a="frame" hidden>Read this frame</button><button type="button" data-a="all" hidden>Copy all text</button><button type="button" data-a="copy" hidden>Copy selection</button><button type="button" data-a="close">Done</button>';
      c.addEventListener('click', e => {
        const b = e.target.closest('button[data-a]'); if (!b) return; const a = b.dataset.a;
        if (a === 'close') off(); else if (a === 'all') doCopy(true); else if (a === 'copy') doCopy(false); else if (a === 'frame') { key = ''; run(); }
      });
      (host.closest('dialog') || document.body).append(c); return c;
    }
    const msg = (t, busyNow) => { if (!chip) return; chip.querySelector('.lt-msg').textContent = t; chip.classList.toggle('busy', !!busyNow); };

    async function run() {
      if (!layer) return;
      const m = media = o.getMedia(); if (!m) { off(); return; }
      if (m.tagName === 'VIDEO') { m.pause(); chip.querySelector('[data-a=frame]').hidden = false; }
      const k = mediaKey(m), mine = ++token;
      if (cache.has(k)) { build(cache.get(k)); finish(); return; }
      busy = true; msg('Reading text…', true); inner.textContent = ''; words = []; size = null;
      let res;
      try {
        const image = await pixels(m);
        res = await chrome.runtime.sendMessage({ type: 'OCR_WORDS', image });
      } catch (e) { res = { ok: false, error: e && e.message || String(e) }; }
      if (mine !== token || !layer) return;
      busy = false;
      if (!res || !res.ok) { say(res && res.error || 'Could not read this picture.', true); off(); return; }
      if (!res.lines || !res.lines.length) { say('No text found in this picture.', false); off(); return; }
      cache.set(k, res); if (cache.size > 6) cache.delete(cache.keys().next().value);
      build(res); finish();
    }
    function finish() {
      key = mediaKey(media); chip.querySelector('[data-a=all]').hidden = false; paint();
      const n = words.length; msg(`${n} word${n === 1 ? '' : 's'} found. Drag over the text to copy it.`, false);
    }

    function on() {
      if (layer || !o.getMedia()) return;
      media = o.getMedia(); if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
      layer = document.createElement('div'); layer.className = 'lt-layer'; inner = document.createElement('div'); inner.className = 'lt-inner'; layer.append(inner); host.append(layer);
      chip = makeChip(); setBtn(true);
      layer.addEventListener('pointerdown', down); layer.addEventListener('pointermove', move); layer.addEventListener('pointerup', up); layer.addEventListener('pointercancel', up);
      layer.addEventListener('contextmenu', e => { if (selA >= 0) { e.preventDefault(); doCopy(false); } });
      document.addEventListener('keydown', key_, true);
      ro = new ResizeObserver(pos); ro.observe(host); ro.observe(media); addEventListener('resize', pos);
      mo = new MutationObserver(() => { if (!media || !media.isConnected || o.getMedia() !== media) reset(); });   // a different picture is on show: leave the mode
      mo.observe(host, { childList: true });
      if (media.tagName === 'VIDEO') media.addEventListener('play', off, { once: true });
      pos(); run();
    }
    function off() {
      token++; busy = false; drag = false;
      document.removeEventListener('keydown', key_, true); removeEventListener('resize', pos);
      ro && ro.disconnect(); mo && mo.disconnect(); ro = mo = null;
      layer && layer.remove(); chip && chip.remove(); layer = inner = chip = null; words = []; lines = []; selA = selB = -1; setBtn(false);
    }
    function reset() { off(); cache.clear(); media = null; key = ''; api._rev = (api._rev || 0) + 1; }
    function toggle() { if (layer) off(); else on(); }
    if (o.btn) o.btn.addEventListener('click', toggle);
    return api;
  }
  window.CopyitLiveText = { attach };
})();
