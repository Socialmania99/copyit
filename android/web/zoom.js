/* Copyit for Android: − 100% + zoom on every preview (preview sheet, lightbox, viewer page, Capture Studio result).
   Two-finger pinch and double-tap to reset. 50% to 300%. Only the picture or text is scaled: the app itself (WebView) always stays at 100%. */
(() => {
  'use strict';
  if (window.CopyitZoom) return;
  const STEPS = [50, 67, 80, 90, 100, 110, 125, 150, 175, 200, 250, 300], MIN = 50, MAX = 300;
  const zs = [];
  const ARROWS = { '-': '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12"/></svg>', '+': '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6v12M6 12h12"/></svg>' };

  function make(box, host, before) {
    if (!box || !host || box._zoom) return box && box._zoom;
    const z = { box, pct: 100 };
    const grp = document.createElement('span'); grp.className = 'zm-grp'; grp.setAttribute('role', 'group'); grp.setAttribute('aria-label', 'Zoom');
    grp.innerHTML = `<button type="button" class="zm-b" data-z="-" title="Zoom out" aria-label="Zoom out">${ARROWS['-']}</button><button type="button" class="zm-p" data-z="0" title="Back to 100%" aria-label="Reset zoom">100%</button><button type="button" class="zm-b" data-z="+" title="Zoom in" aria-label="Zoom in">${ARROWS['+']}</button>`;
    before && before.parentNode === host ? host.insertBefore(grp, before) : host.append(grp);
    z.set = p => {
      p = Math.min(MAX, Math.max(MIN, Math.round(p))); z.pct = p;
      box.style.setProperty('--zm', p / 100); box.classList.toggle('zm-on', p !== 100);
      grp.querySelector('.zm-p').textContent = p + '%'; grp.querySelector('[data-z="-"]').disabled = p <= MIN; grp.querySelector('[data-z="+"]').disabled = p >= MAX;
      try { dispatchEvent(new Event('copyit-zoom')); } catch { }
    };
    z.step = dir => { const n = dir > 0 ? STEPS.find(v => v > z.pct + 0.5) : [...STEPS].reverse().find(v => v < z.pct - 0.5); z.set(n || (dir > 0 ? MAX : MIN)); };
    z.visible = () => !!(box.offsetParent || box.getClientRects().length) && !box.closest('[hidden]');
    grp.addEventListener('click', e => { const b = e.target.closest('button[data-z]'); if (!b) return; if (b.dataset.z === '0') z.set(100); else z.step(b.dataset.z === '+' ? 1 : -1); });
    z.set(100); box._zoom = z; zs.push(z); return z;
  }
  const active = () => { for (let i = zs.length - 1; i >= 0; i--) { const z = zs[i]; if (!z.box.isConnected) { zs.splice(i, 1); continue; } const d = z.box.closest('dialog'); if (z.visible() && (!d || d.open)) return z; } return null; };

  /* pinch: two fingers anywhere over the preview (works while the select-text layer is on) */
  let pin = null;
  const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  addEventListener('touchstart', e => {
    if (e.touches.length !== 2) { pin = null; return; }
    const z = active(); if (!z) return; const r = z.box.getBoundingClientRect(), t = e.touches;
    const cx = (t[0].clientX + t[1].clientX) / 2, cy = (t[0].clientY + t[1].clientY) / 2;
    if (cx < r.left || cx > r.right || cy < r.top || cy > r.bottom) return;
    pin = { z, d0: dist(t), p0: z.pct };
  }, { passive: true, capture: true });
  addEventListener('touchmove', e => {
    if (!pin || e.touches.length !== 2) return; if (e.cancelable) e.preventDefault();
    pin.z.set(pin.p0 * dist(e.touches) / (pin.d0 || 1));
  }, { passive: false, capture: true });
  addEventListener('touchend', e => { if (e.touches.length < 2) pin = null; }, { capture: true });

  /* double-tap resets (not while Select text is on: there a double-tap selects a word) */
  let last = { t: 0, x: 0, y: 0 };
  addEventListener('click', e => {
    const z = active(); if (!z || !z.box.contains(e.target) || (window.CopyitLiveText && CopyitLiveText.active())) return;
    if (e.target.closest('a,button,input,textarea,select,video,audio')) return;
    const now = Date.now(), near = Math.hypot(e.clientX - last.x, e.clientY - last.y) < 30;
    if (now - last.t < 320 && near && z.pct !== 100) { z.set(100); last.t = 0; } else last = { t: now, x: e.clientX, y: e.clientY };
  }, true);

  window.CopyitZoom = { make, reset: () => zs.forEach(z => z.set(100)), STEPS };
})();
