/* Copyit for Android · motion layer (D3 Motion spring physics). Visual only: no feature, id or handler is changed.
   - spring solver (follow / settle / lead / trail presets)  - stretchy dock indicator  - count-up stats
   - drag-to-dismiss bottom sheets  - tap ripples  - header glass on scroll  - tidy header layout */
(() => {
  'use strict';
  const root = document.documentElement, reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s, r = document) => r.querySelector(s);
  const PRESET = { follow: [900, 50], settle: [280, 22], lead: [620, 36], trail: [190, 19], pop: [520, 16] };
  function spring(init, preset) {
    let x = init, v = 0, t = init; const [k, c] = PRESET[preset] || PRESET.settle;
    return { get x() { return x; }, set(n) { t = n; }, snap(n) { x = t = n; v = 0; },
      step(dt) { const n = Math.max(1, Math.ceil(dt / (1 / 120))), h = dt / n; for (let i = 0; i < n; i++) { v += (-k * (x - t) - c * v) * h; x += v * h; } return x; },
      rest() { return Math.abs(x - t) < .05 && Math.abs(v) < .05; } };
  }
  const tick = ms => { try { navigator.vibrate && navigator.vibrate(ms || 6); } catch { } };
  root.classList.add('mo');

  /* ---------- header: brand + tools on one row, big actions below ---------- */
  function tidyHero() {
    const hero = $('.hero'), act = hero && $('.actions', hero), brand = hero && $('.brand', hero);
    if (!hero || !act || !brand || $('.hero-top', hero)) return;
    const top = document.createElement('div'); top.className = 'hero-top';
    const tools = document.createElement('div'); tools.className = 'ab-tools';
    ['#privBtn', '#openSettings', '.langwrap', '#themeBtn', '#donate'].forEach(s => { const n = $(s, act); if (n) tools.append(n); });
    hero.insertBefore(top, brand); top.append(brand, tools);
  }
  tidyHero();

  /* ---------- tap ripple + soft haptic tick ---------- */
  const RIP = '.btn,.fab,.ib,.chips button,.cp-chip,.cp-tabs button,.fl-actions button,#droidBar button';
  document.addEventListener('pointerdown', e => {
    const b = e.target.closest && e.target.closest(RIP); if (!b || b.disabled) return;
    const r = b.getBoundingClientRect(); b.classList.add('rip'); b.style.setProperty('--rx', (e.clientX - r.left) + 'px'); b.style.setProperty('--ry', (e.clientY - r.top) + 'px');
    b.classList.remove('rip-go'); void b.offsetWidth; b.classList.add('rip-go'); tick(5);
  }, { passive: true });

  /* ---------- segmented thumbs: keep them glued to the active button (fonts / rotation / resize) ---------- */
  function segs() {
    document.querySelectorAll('.seg').forEach(seg => {
      const fit = () => { const act = seg.querySelector('button.on,button[aria-selected=true],button[aria-pressed=true]'), th = seg.querySelector('.thumb'); if (!act || !th || !act.offsetWidth) return; th.style.width = act.offsetWidth + 'px'; th.style.transform = 'translateX(' + act.offsetLeft + 'px)'; };
      if (!seg.__fit) { seg.__fit = fit; try { new ResizeObserver(fit).observe(seg); } catch { } new MutationObserver(fit).observe(seg, { attributes: true, subtree: true, attributeFilter: ['class', 'aria-selected', 'aria-pressed'] }); }
      fit();
    });
  }
  segs(); addEventListener('load', segs); addEventListener('resize', segs); addEventListener('orientationchange', () => setTimeout(segs, 250));
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(segs);
  setTimeout(segs, 400); setTimeout(segs, 1500);

  /* ---------- header glass on scroll ---------- */
  let sc = false; addEventListener('scroll', () => { const s = scrollY > 24; if (s !== sc) { sc = s; document.body.classList.toggle('scrolled', s); } }, { passive: true });

  /* ---------- count-up for stat numbers ---------- */
  function countUp(el) {
    let shown = Number((el.textContent || '0').replace(/\D/g, '')) || 0, anim = null, mine = false;
    const sp = spring(shown, 'settle');
    const write = n => { mine = true; el.textContent = String(Math.round(n)); mine = false; };
    new MutationObserver(() => {
      if (mine) return; const to = Number((el.textContent || '0').replace(/\D/g, '')); if (!isFinite(to)) return;
      if (reduce || to === Math.round(sp.x)) { sp.snap(to); return; }
      write(sp.x); sp.set(to); cancelAnimationFrame(anim); let last = performance.now();
      const loop = now => { const dt = Math.min(.05, (now - last) / 1000); last = now; write(sp.step(dt)); if (!sp.rest()) anim = requestAnimationFrame(loop); else { sp.snap(to); write(to); } };
      anim = requestAnimationFrame(loop);
    }).observe(el, { childList: true, characterData: true, subtree: true });
  }
  ['statTotal', 'statPinned', 'statStarred', 'statCopies'].forEach(id => { const e = document.getElementById(id); if (e) countUp(e); });

  /* ---------- dock: stretchy spring indicator that follows the finger ---------- */
  function dock() {
    const bar = document.getElementById('droidBar'); if (!bar || $('.dk-ind', bar)) return;
    const ind = document.createElement('i'); ind.className = 'dk-ind'; bar.prepend(ind);
    const X = spring(0, 'lead'), Wd = spring(60, 'trail'); let raf = 0, last = 0, on = null, hide = 0;
    const loop = now => {
      const dt = Math.min(.05, (now - last) / 1000); last = now;
      const x = X.step(dt), w = Wd.step(dt); ind.style.transform = `translateX(${x}px)`; ind.style.width = Math.max(30, w) + 'px';
      if (!(X.rest() && Wd.rest())) raf = requestAnimationFrame(loop); else raf = 0;
    };
    const kick = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } };
    const aim = b => {
      const br = bar.getBoundingClientRect(), r = b.getBoundingClientRect(); const x = r.left - br.left + 3, w = r.width - 6;
      if (ind.style.opacity !== '1') { X.snap(x); Wd.snap(w); ind.style.transition = 'opacity .2s'; ind.style.opacity = '1'; }
      X.set(x); Wd.set(w); kick();
      if (on !== b) { on && on.classList.remove('dk-on'); on = b; b.classList.add('dk-on'); }
    };
    const off = () => { clearTimeout(hide); hide = setTimeout(() => { ind.style.opacity = '0'; on && on.classList.remove('dk-on'); on = null; }, 260); };
    bar.addEventListener('pointerdown', e => { const b = e.target.closest('button'); if (!b) return; clearTimeout(hide); aim(b); b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); });
    bar.addEventListener('pointermove', e => { if (e.buttons !== 1 && e.pointerType === 'mouse') return; const el = document.elementFromPoint(e.clientX, e.clientY), b = el && el.closest && el.closest('#droidBar button'); if (b && b !== on && e.pressure > 0) { aim(b); tick(4); } });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => bar.addEventListener(t, off));
  }
  dock(); new MutationObserver(dock).observe(document.body, { childList: true });

  /* ---------- bottom sheets: drag the top edge down to dismiss, spring back otherwise ---------- */
  function sheet(d) {
    if (d.__sheet) return; d.__sheet = true; let y0 = 0, dy = 0, vy = 0, lt = 0, drag = false, pid = 0;
    const sp = spring(0, 'settle');
    d.addEventListener('pointerdown', e => {
      const r = d.getBoundingClientRect(); if (e.clientY - r.top > 56 || (e.target.closest && e.target.closest('button,input,textarea,select'))) return;
      drag = true; pid = e.pointerId; y0 = e.clientY; dy = 0; vy = 0; lt = performance.now(); d.style.animation = 'none'; d.setPointerCapture(pid);
    });
    d.addEventListener('pointermove', e => { if (!drag) return; const n = Math.max(0, e.clientY - y0); const now = performance.now(); vy = (n - dy) / Math.max(1, now - lt); lt = now; dy = n; d.style.setProperty('--sy', dy + 'px'); });
    const end = () => {
      if (!drag) return; drag = false;
      if (dy > 110 || vy > .6) { d.style.transition = 'transform .25s ease-in'; d.style.setProperty('--sy', '110vh'); setTimeout(() => { d.close(); d.style.transition = ''; d.style.removeProperty('--sy'); d.style.animation = ''; }, 230); }
      else { sp.snap(dy); sp.set(0); let last = performance.now(); const loop = now => { const dt = Math.min(.05, (now - last) / 1000); last = now; d.style.setProperty('--sy', sp.step(dt) + 'px'); if (!sp.rest()) requestAnimationFrame(loop); else { d.style.removeProperty('--sy'); d.style.animation = ''; } }; requestAnimationFrame(loop); }
    };
    d.addEventListener('pointerup', end); d.addEventListener('pointercancel', end);
  }
  const wire = () => document.querySelectorAll('dialog').forEach(sheet);
  wire(); new MutationObserver(wire).observe(document.body, { childList: true });
})();
