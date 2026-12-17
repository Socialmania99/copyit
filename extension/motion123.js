/* Copyit 1.2.3 · motion layer.
   Small, dependency-free helpers: press ripples, cursor spotlight, magnetic buttons,
   odometer counters, staggered list entrance, theme-button spin, scroll shadows.
   Everything is optional polish: if this file fails, Copyit works exactly the same.
   All effects switch off when the system asks for reduced motion. */
(function () {
  'use strict';
  const RM = matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => RM.matches;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  /* ── damped spring (stiffness k, damping c), semi-implicit Euler ── */
  function spring(k, c) {
    let x = 0, v = 0, target = 0;
    return {
      to(t) { target = t; },
      set(p) { x = p; v = 0; target = p; },
      step(dt) { const a = k * (target - x) - c * v; v += a * dt; x += v * dt; return x; },
      get rest() { return Math.abs(target - x) < 0.01 && Math.abs(v) < 0.02; },
      get x() { return x; }
    };
  }

  /* ── 1. press ripple ── */
  document.addEventListener('pointerdown', e => {
    if (reduced() || e.button) return;
    const el = e.target.closest && e.target.closest('.btn,.ib.lg,.chips button,.fab,.view button');
    if (!el || el.disabled) return;
    const r = el.getBoundingClientRect(), s = Math.max(r.width, r.height) * 2.2;
    const d = document.createElement('span');
    d.className = 'ripple';
    d.style.cssText = `width:${s}px;height:${s}px;left:${e.clientX - r.left - s / 2}px;top:${e.clientY - r.top - s / 2}px`;
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    el.style.overflow = el.style.overflow || 'hidden';
    el.appendChild(d);
    setTimeout(() => d.remove(), 700);
  }, { passive: true });

  /* ── 2. cursor spotlight on cards ── */
  let spotEl = null, spotX = 0, spotY = 0, spotRaf = 0;
  document.addEventListener('pointermove', e => {
    if (reduced()) return;
    const el = e.target.closest && e.target.closest('.entry,.stat');
    if (!el) return;
    spotEl = el; spotX = e.clientX; spotY = e.clientY;
    if (!spotRaf) spotRaf = requestAnimationFrame(() => {
      spotRaf = 0;
      const r = spotEl.getBoundingClientRect();
      spotEl.style.setProperty('--mx', (spotX - r.left) + 'px');
      spotEl.style.setProperty('--my', (spotY - r.top) + 'px');
    });
  }, { passive: true });

  /* ── 3. magnetic pull on the main buttons (uses the independent `translate` property) ── */
  const MAG = '.btn.primary,.fab';
  document.addEventListener('pointermove', e => {
    if (reduced()) return;
    const el = e.target.closest && e.target.closest(MAG);
    if (!el) return;
    const r = el.getBoundingClientRect();
    const dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2), dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
    el.style.translate = `${(dx * 3).toFixed(2)}px ${(dy * 3).toFixed(2)}px`;
  }, { passive: true });
  document.addEventListener('pointerout', e => {
    const el = e.target.closest && e.target.closest(MAG);
    if (el && !el.contains(e.relatedTarget)) el.style.translate = '';
  }, { passive: true });

  /* ── 4. odometer: counters glide to their new value ── */
  const COUNTERS = '#statTotal,#statPinned,#statStarred,#statCopies,.seg b';
  const state = new WeakMap();
  function tween(el) {
    const st = state.get(el); if (!st) return;
    const txt = (el.textContent || '').trim();
    if (!/^\d+$/.test(txt) || st.busy) return;
    const to = parseInt(txt, 10);
    if (to === st.shown && !st.running) return;
    if (reduced()) { st.shown = to; return; }
    st.to = to;
    if (st.running) return;
    st.running = true;
    const sp = spring(170, 20); sp.set(st.shown); sp.to(to);
    let last = performance.now();
    const frame = now => {
      const dt = Math.min(.032, (now - last) / 1000); last = now;
      sp.to(st.to);
      const v = sp.step(dt);
      st.shown = Math.round(v);
      st.busy = true; el.textContent = String(Math.max(0, st.shown)); st.busy = false;
      if (sp.rest) { st.shown = st.to; st.busy = true; el.textContent = String(st.to); st.busy = false; st.running = false; return; }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
  const counterObs = new MutationObserver(muts => {
    for (const m of muts) { const el = m.target.nodeType === 3 ? m.target.parentElement : m.target; if (el && state.has(el)) tween(el); }
  });
  function watchCounters(root = document) {
    $$(COUNTERS, root).forEach(el => {
      if (state.has(el)) return;
      const t = (el.textContent || '').trim();
      state.set(el, { shown: /^\d+$/.test(t) ? parseInt(t, 10) : 0, running: false, busy: false, to: 0 });
      counterObs.observe(el, { childList: true, characterData: true, subtree: true });
    });
  }

  /* ── 5. staggered entrance when the list changes because of a filter, search, sort or view switch ── */
  let navAt = performance.now(), firstUntil = performance.now() + 1800;
  const markNav = () => { navAt = performance.now(); };
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('[data-filter],[data-type],#viewToggle button,#folderBar button,#tagBar button')) markNav(); }, true);
  document.addEventListener('input', e => { if (e.target && (e.target.id === 'search')) markNav(); }, true);
  document.addEventListener('change', e => { if (e.target && e.target.id === 'sort') markNav(); }, true);
  function watchList() {
    const list = $('#list'); if (!list) return;
    new MutationObserver(muts => {
      if (reduced()) return;
      const now = performance.now();
      if (now - navAt > 600 && now > firstUntil) return;
      let i = 0;
      for (const m of muts) for (const n of m.addedNodes) {
        if (n.nodeType !== 1 || !n.classList.contains('entry') || n.classList.contains('enter')) continue;
        n.style.setProperty('--d', Math.min(i++, 14) * 34 + 'ms');
        n.classList.add('enter');
        setTimeout(() => n.classList.remove('enter'), 1100 + Math.min(i, 14) * 34);
      }
    }).observe(list, { childList: true });
  }

  /* ── 6. theme button: icon spins when you switch light and dark ── */
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('#themeBtn');
    if (!b || reduced()) return;
    b.classList.remove('spin-once'); void b.offsetWidth; b.classList.add('spin-once');
    setTimeout(() => b.classList.remove('spin-once'), 800);
  }, true);

  /* ── 7. scroll shadows (popup list, settings header) ── */
  function watchScroll() {
    const list = $('#list');
    if (list && document.body.classList.contains('popup')) {
      const f = () => document.body.classList.toggle('scrolled', list.scrollTop > 4);
      list.addEventListener('scroll', f, { passive: true }); f();
    }
    const top = $('.sp-top');
    if (top) { const f = () => top.classList.toggle('scrolled', scrollY > 4); addEventListener('scroll', f, { passive: true }); f(); }
  }

  /* ── 8. settings: sidebar items glide in once ── */
  function sidebarIn() {
    if (reduced()) return;
    $$('.sp-nav > a').forEach((a, i) => { a.style.animation = `panelIn .7s var(--spring-settle) ${60 + i * 35}ms both`; });
  }

  function init() {
    watchCounters(); watchList(); watchScroll(); sidebarIn();
    /* counters that appear later (dashboard stats are in the page already; segmented counts may be re-rendered) */
    new MutationObserver(() => watchCounters()).observe(document.body, { childList: true, subtree: true });
    document.documentElement.classList.add('m123');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
