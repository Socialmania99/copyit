/* Zoom (+ / -) for every Copyit preview: text, code, rich text, pictures, video, PDF and page frames.
   Used by the preview dialog in the dashboard and by the preview window (viewer.html). */
(() => {
  const STEPS = [0.5, 0.67, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3];
  function attach(body, ui) {                       // ui: { out, inn, val } buttons
    let z = 1;
    const near = v => STEPS.reduce((a, b) => Math.abs(b - v) < Math.abs(a - v) ? b : a);
    function paint() {
      body.style.setProperty('--vz', z);
      body.classList.toggle('zoomed', z !== 1);
      body.querySelectorAll('img,video').forEach(el => {
        if (z === 1) { ['width', 'height', 'maxWidth', 'maxHeight', 'flex'].forEach(p => el.style[p] = ''); delete el.dataset.bw; return; }
        if (!el.dataset.bw) { const w = el.getBoundingClientRect().width; if (w > 0) el.dataset.bw = w; else return; }   // not loaded yet: the load listener below retries
        el.style.maxWidth = 'none'; el.style.maxHeight = 'none'; el.style.flex = 'none'; el.style.height = 'auto'; el.style.width = (el.dataset.bw * z) + 'px';
      });
      body.querySelectorAll('iframe').forEach(f => { f.style.zoom = z === 1 ? '' : String(z); });
      if (ui.val) ui.val.textContent = Math.round(z * 100) + '%';
      if (ui.out) ui.out.disabled = z <= STEPS[0];
      if (ui.inn) ui.inn.disabled = z >= STEPS[STEPS.length - 1];
    }
    const set = v => { z = near(v); paint(); };
    const step = d => { const i = STEPS.indexOf(near(z)); z = STEPS[Math.max(0, Math.min(STEPS.length - 1, i + d))]; paint(); };
    ui.out && ui.out.addEventListener('click', () => step(-1));
    ui.inn && ui.inn.addEventListener('click', () => step(1));
    ui.val && ui.val.addEventListener('click', () => set(1));
    body.addEventListener('load', e => { if (z !== 1 && e.target && e.target.tagName) paint(); }, true);        // pictures that finish loading after the zoom was set
    body.addEventListener('wheel', e => { if (e.ctrlKey) { e.preventDefault(); step(e.deltaY < 0 ? 1 : -1); } }, { passive: false });   // Ctrl + wheel
    return { set, step, reset: () => set(1), refresh: paint, get: () => z };
  }
  window.CopyitZoom = { attach, STEPS };
})();
