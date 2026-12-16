/* Copyit Pro: spring engine + interactions (D3 Motion). Visual and motion only; no app logic is touched. */
(() => {
  'use strict';
  const root = document.documentElement;
  if (root.dataset.pro === 'off') return;
  root.classList.add('pro');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];

  /* ── 1. spring physics → CSS linear() easing, so every CSS transition is a real spring ── */
  const PRESETS = { follow: [900, 50], settle: [280, 22], soft: [260, 24], lead: [620, 36], trail: [190, 19], pop: [520, 16] };
  function springCurve(k, c) {
    const h = 1 / 240; let x = 0, v = 0, t = 0; const pts = []; let calm = 0;
    while (t < 3 && calm < 30) {
      const f = -k * (x - 1) - c * v; v += f * h; x += v * h; t += h;
      pts.push(x); calm = (Math.abs(x - 1) < 0.0015 && Math.abs(v) < 0.02) ? calm + 1 : 0;
    }
    const n = 36, out = [0];
    for (let i = 1; i <= n; i++) out.push(+(pts[Math.min(pts.length - 1, Math.round(i / n * (pts.length - 1)))]).toFixed(4));
    out[n] = 1;
    return { easing: 'linear(' + out.join(',') + ')', ms: Math.round(t * 1000) };
  }
  for (const [name, [k, c]] of Object.entries(PRESETS)) {
    const r = springCurve(k, c);
    root.style.setProperty('--sp-' + name, r.easing);
    root.style.setProperty('--d-' + name, Math.max(240, r.ms) + 'ms');
  }
  /* tiny interactive solver for pointer-driven things (magnetic, tilt) */
  function createSpring(preset, init = 0) {
    const [k, c] = PRESETS[preset] || PRESETS.settle; let x = init, v = 0, to = init;
    return { get x() { return x; }, set(t) { to = t; }, snap(t) { x = to = t; v = 0; },
      step(dt) { const n = Math.max(1, Math.ceil(dt / (1 / 120))), h = dt / n; for (let i = 0; i < n; i++) { v += (-k * (x - to) - c * v) * h; x += v * h; } return x; },
      rest() { return Math.abs(x - to) < 0.02 && Math.abs(v) < 0.02; } };
  }
  const loop = new Set(); let raf = 0, last = 0;
  function tick(ts) {
    const dt = Math.min(0.05, (ts - (last || ts)) / 1000); last = ts;
    for (const fn of [...loop]) if (fn(dt) === false) loop.delete(fn);
    raf = loop.size ? requestAnimationFrame(tick) : (last = 0);
  }
  const run = fn => { loop.add(fn); if (!raf || !loop.size) raf = requestAnimationFrame(tick); else if (!last) raf = requestAnimationFrame(tick); };

  /* ── 2. dashboard layout: rail (stats, chart, types, note) + main (search, filters, clips) ── */
  const wrap = $('.dashboard .wrap');
  if (wrap && !$('.rail', wrap)) {
    const rail = document.createElement('aside'), main = document.createElement('main');
    rail.className = 'rail'; main.className = 'main';
    ['.insights', '#typeBar', '.banner'].forEach(s => { const e = $(s, wrap); if (e) rail.appendChild(e); });
    ['.toolbar', '#tagBar', '#folderBar', '#list'].forEach(s => { const e = $(s, wrap); if (e) main.appendChild(e); });
    wrap.append(rail, main);
  }

  /* ── 3. cursor spotlight on cards ── */
  document.addEventListener('pointermove', e => {
    const t = e.target.closest && e.target.closest('.entry,.stat,.card,.sp-card');
    if (!t) return;
    const r = t.getBoundingClientRect();
    t.style.setProperty('--mx', (e.clientX - r.left) + 'px'); t.style.setProperty('--my', (e.clientY - r.top) + 'px');
  }, { passive: true });

  /* ── 4. magnetic buttons: spring-follow the pointer, settle back on leave ── */
  if (!reduce) {
    const mag = el => {
      if (el._mag) return; el._mag = 1;
      const sx = createSpring('follow'), sy = createSpring('follow'); const lab = el.querySelector('span:not(.spin),.i');
      let on = false;
      const draw = dt => { const x = sx.step(dt), y = sy.step(dt); el.style.translate = x.toFixed(2) + 'px ' + y.toFixed(2) + 'px'; if (lab && lab !== el) lab.style.translate = (x * .35).toFixed(2) + 'px ' + (y * .35).toFixed(2) + 'px'; if (!on && sx.rest() && sy.rest()) { el.style.translate = ''; if (lab) lab.style.translate = ''; return false; } };
      el.addEventListener('pointermove', e => { const r = el.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2); on = true; sx.set(dx * .22); sy.set(dy * .22); run(draw); });
      el.addEventListener('pointerleave', () => { on = false; sx.set(0); sy.set(0); const s = createSpring('settle'); run(draw); });
    };
    $$('.btn.primary,.fab,.ib.lg').forEach(mag);
  }

  /* ── 5. press ripple ── */
  document.addEventListener('pointerdown', e => {
    const b = e.target.closest && e.target.closest('.btn,.chips button,.seg button,.view button');
    if (!b || reduce) return;
    const r = b.getBoundingClientRect(); const d = Math.max(r.width, r.height) * 2.2;
    const s = document.createElement('i'); s.className = 'rip'; s.style.cssText = `left:${e.clientX - r.left}px;top:${e.clientY - r.top}px;width:${d}px;height:${d}px`;
    if (getComputedStyle(b).position === 'static') b.style.position = 'relative'; b.style.overflow = b.style.overflow || 'hidden';
    b.appendChild(s); setTimeout(() => s.remove(), 650);
  }, { passive: true });

  /* ── 6. odometer for the stat numbers: digits roll when a value changes ── */
  const rollEl = el => {
    if (el._roll) return; el._roll = 1;
    let cur = el.textContent.trim(), timer = 0;
    const strips = (from, to) => {
      const n = Math.max(from.length, to.length), f = from.padStart(n, ' '), t = to.padStart(n, ' ');
      el.textContent = ''; el.classList.add('odo');
      for (let i = 0; i < n; i++) {
        const col = document.createElement('span'), strip = document.createElement('i');
        const a = f[i] === ' ' ? 0 : +f[i], b = t[i] === ' ' ? 0 : +t[i];
        const seq = [a]; let d = a; while (d !== b && seq.length < 12) { d = (d + 1) % 10; seq.push(d); }
        strip.innerHTML = seq.map(x => '<span style="display:block;height:1.12em">' + x + '</span>').join('');
        strip.style.setProperty('--dl', (n - 1 - i) * 45 + 'ms'); col.appendChild(strip); el.appendChild(col);
        requestAnimationFrame(() => requestAnimationFrame(() => { strip.style.transform = 'translateY(' + (-(seq.length - 1) * 1.12) + 'em)'; }));
      }
    };
    const mo = new MutationObserver(() => {
      if (el.querySelector('i')) return;                       /* our own strips */
      const next = el.textContent.replace(/\s+/g, '');
      if (!/^\d+$/.test(next) || next === cur) return;
      const from = /^\d+$/.test(cur) ? cur : '0'; cur = next;
      if (reduce) return;
      strips(from, next); mo.takeRecords();
      clearTimeout(timer);
      timer = setTimeout(() => { if (el.querySelector('i')) { el.classList.remove('odo'); el.textContent = cur; mo.takeRecords(); } }, 1200);
    });
    mo.observe(el, { childList: true, characterData: true, subtree: true });
  };
  $$('.stat b').forEach(rollEl);

  /* ── 7. stagger the first paint of the list ── */
  const stagger = () => { $$('.entry.enter').forEach((e, i) => { if (!e.style.getPropertyValue('--d')) e.style.setProperty('--d', Math.min(i, 14) * 45 + 'ms'); }); };
  const lst = $('#list'); if (lst) new MutationObserver(stagger).observe(lst, { childList: true });

  /* ── 8. bar chart: index per bar so the grow animation staggers ── */
  const ch = $('#chart'); if (ch) new MutationObserver(() => $$('.bar', ch).forEach((b, i) => b.style.setProperty('--i', i))).observe(ch, { childList: true });

  /* ── 8a. sticky bars get their frosted veil only while stuck (no hard rectangle against the ambient glow) ── */
  const stick = (el, top) => {
    if (!el || !el.parentNode || typeof IntersectionObserver === 'undefined') return;
    const s = document.createElement('div'); s.style.cssText = 'height:1px;margin-bottom:-1px;pointer-events:none;visibility:hidden';
    el.parentNode.insertBefore(s, el);
    new IntersectionObserver(([e]) => el.classList.toggle('stuck', !e.isIntersecting), { rootMargin: '-' + (top + 1) + 'px 0px 0px 0px' }).observe(s);
  };
  stick($('.dashboard .toolbar'), 76); stick($('.sp-top'), 0);

  /* ── 8b. floating window: stagger quick actions and clips ── */
  const fa = $('.fl-actions'); if (fa) $$('button', fa).forEach((b, i) => b.style.setProperty('--k', i));
  const fl = $('.fl-list'); if (fl) { const kk = () => $$('.fl-item', fl).forEach((b, i) => { if (!b.style.getPropertyValue('--k')) b.style.setProperty('--k', Math.min(i, 12)); }); kk(); new MutationObserver(kk).observe(fl, { childList: true }); }

  /* ── 9. new magnetic targets that appear later (menus, dialogs) ── */
  if (!reduce) new MutationObserver(() => $$('.btn.primary:not([data-m]),.fab:not([data-m])').forEach(e => { e.dataset.m = 1; })).observe(document.body, { childList: true, subtree: true });
})();
