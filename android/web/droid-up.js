/* Copyit for Android: upgrade layer (1.2.3).
   - gradient angle slider (Settings > Appearance), saved as copyitAngle, applied as --ang
   - status bar / navigation bar follow Light / Dark / Auto
   - one Back chain: selection > select mode > dialogs (called by MainActivity)
   - Select text + zoom in the preview sheet, the lightbox and the viewer page
   - Send feedback row (About). All listeners are added in code: no inline handlers. */
(() => {
  'use strict';
  const B = window.copyitBridge, root = document.documentElement;
  const $ = (s, r = document) => r.querySelector(s);
  const tick = ms => { try { navigator.vibrate && navigator.vibrate(ms || 6); } catch { } };

  /* ---------- gradient angle ---------- */
  const AK = 'copyitAngle', DEF = 135;
  const aGet = () => { try { const v = parseInt(localStorage.getItem(AK), 10); return v >= 0 && v <= 180 ? v : DEF; } catch { return DEF; } };
  const aApply = v => root.style.setProperty('--ang', v + 'deg');
  const aSave = v => { try { v === DEF ? localStorage.removeItem(AK) : localStorage.setItem(AK, String(v)); } catch { } try { chrome.storage.local.set({ [AK]: v }); } catch { } };
  aApply(aGet());
  addEventListener('storage', e => { if (e.key === AK) aApply(aGet()); });

  function angleCard() {
    const row = document.getElementById('thmRow') || document.getElementById('themeSw'); if (!row || document.getElementById('angBox')) return;   // #thmRow: 12-swatch Appearance card; #themeSw: gradient swatch row
    const box = document.createElement('div'); box.id = 'angBox'; box.className = 'ang-box';
    box.innerHTML = '<h3 class="thm-h">Gradient angle</h3><p class="sp-sub ang-sub">Turns the colour on buttons, tabs and switches. Pages stay plain white or black.</p>' +
      '<div class="ang-bar" id="angBar" aria-hidden="true"></div>' +
      '<div class="ang-row"><input type="range" id="angR" min="0" max="180" step="1" aria-label="Gradient angle in degrees"><output id="angV" for="angR">135°</output><button type="button" class="btn sm" id="angReset">Reset 135°</button></div>';
    row.after(box);
    const r = $('#angR', box), o = $('#angV', box); r.value = aGet(); o.textContent = r.value + '°';
    let lastTick = -1;
    r.addEventListener('input', () => { const v = +r.value; o.textContent = v + '°'; aApply(v); if ([0, 90, 180].includes(v) && v !== lastTick) tick(10); lastTick = v; });
    r.addEventListener('change', () => aSave(+r.value));
    $('#angReset', box).addEventListener('click', () => { r.value = DEF; o.textContent = DEF + '°'; aApply(DEF); aSave(DEF); tick(8); });
  }

  /* ---------- status bar and navigation bar match the page (plain white or plain black) ---------- */
  let lastDark = null;
  function bars() {
    const m = root.getAttribute('data-mode'), dark = m === 'dark' || (m !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
    if (dark === lastDark) return; lastDark = dark; try { B && B.invoke('ui:bars', { dark }); } catch { }
  }
  new MutationObserver(bars).observe(root, { attributes: true, attributeFilter: ['data-mode', 'data-theme'] });
  try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', bars); } catch { }
  addEventListener('DOMContentLoaded', () => setTimeout(bars, 50)); document.addEventListener('visibilitychange', () => { if (!document.hidden) { lastDark = null; bars(); } });

  /* ---------- Back: selection, then select mode, then the open sheet ---------- */
  window.__copyitBackHooks = window.__copyitBackHooks || [];
  window.__copyitBack = () => {
    for (const h of window.__copyitBackHooks.slice()) { try { if (h()) return true; } catch { } }
    const ds = [...document.querySelectorAll('dialog[open]')], d = ds[ds.length - 1];
    if (d) { const ev = new Event('cancel', { cancelable: true }); d.dispatchEvent(ev); if (!ev.defaultPrevented) d.close(); return true; }
    return false;
  };

  /* ---------- Select text + zoom on every preview ---------- */
  const SEL_ICON = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M5 12h9M5 17h12"/><path d="M19 14l2 2-2 2" opacity=".0"/></svg>';
  function selBtn(cls) {
    const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.hidden = true; b.setAttribute('aria-pressed', 'false');
    b.innerHTML = SEL_ICON + '<span>Select text</span>'; return b;
  }
  const media = box => box && box.querySelector('img,video');
  function wire(box, tools, ref, cls) {
    if (!box || !tools || box._up) return; box._up = true;
    const z = window.CopyitZoom && CopyitZoom.make(box, tools, ref);
    const b = selBtn(cls); ref && ref.parentNode === tools ? tools.insertBefore(b, tools.firstChild) : tools.prepend(b);
    const sync = () => { b.hidden = !media(box); if (window.CopyitLiveText && CopyitLiveText.active() && b.hidden) CopyitLiveText.close(); };
    const paint = () => { const on = !!(window.CopyitLiveText && CopyitLiveText.active()); b.setAttribute('aria-pressed', String(on)); b.classList.toggle('on', on); b.querySelector('span').textContent = on ? 'Done' : 'Select text'; };
    b.addEventListener('click', async () => {
      if (!window.CopyitLiveText) return; if (CopyitLiveText.active()) { CopyitLiveText.close(); paint(); return; }
      const el = media(box); if (!el) return;
      b.disabled = true; try { await CopyitLiveText.start(el); } finally { b.disabled = false; paint(); }
    });
    addEventListener('copyit-select-off', paint);
    new MutationObserver(() => { sync(); if (z) z.set(100); }).observe(box, { childList: true });
    sync(); return { z, b };
  }

  function wirePreview() {
    const body = $('#vwBody'); if (!body) return;
    let bar = $('#vwUp'); if (!bar) { bar = document.createElement('div'); bar.id = 'vwUp'; bar.className = 'up-bar'; body.parentNode.insertBefore(bar, body); }
    const tools = document.createElement('div'); tools.className = 'up-tools'; bar.append(tools);
    wire(body, tools, null, 'btn sm up-sel');
    const dlg = $('#viewDialog'); dlg && dlg.addEventListener('close', () => { if (window.CopyitLiveText) CopyitLiveText.close(); if (body._zoom) body._zoom.set(100); });
    const sync = () => { bar.hidden = body.hidden; };
    new MutationObserver(sync).observe(body, { attributes: true, attributeFilter: ['hidden'] });
  }
  function wireLightbox() {
    const lb = document.getElementById('lightbox'); if (!lb || lb._up) return; lb._up = true;
    const bar = lb.querySelector('.lb-bar'), body = lb.querySelector('.lb-body'); if (!bar || !body) return;
    const tools = document.createElement('span'); tools.className = 'up-tools'; const sp = bar.querySelector('.spacer'); sp ? sp.after(tools) : bar.prepend(tools);
    wire(body, tools, null, 'btn sm up-sel');
    lb.addEventListener('close', () => { if (window.CopyitLiveText) CopyitLiveText.close(); if (body._zoom) body._zoom.set(100); });
  }
  function wireViewerPage() {
    const body = document.getElementById('vBody'), bar = $('.lb-bar'); if (!body || !bar) return;
    const tools = document.createElement('span'); tools.className = 'up-tools'; const sp = bar.querySelector('.spacer'); sp ? sp.after(tools) : bar.prepend(tools);
    wire(body, tools, null, 'btn sm up-sel');
  }
  function feedback() {
    const card = $('#cat-about .sp-card'); if (!card || $('#sendFeedback')) return;
    const r = document.createElement('div'); r.className = 'set-row nohover';
    r.innerHTML = '<span><b>Send feedback</b><small>Opens a short form in your browser. Optional: nothing is sent from this phone.</small></span><a class="btn sm" id="sendFeedback" href="https://forms.gle/5xosbUjjQCbYKNNR9" target="_blank" rel="noopener noreferrer">Send feedback</a>';
    const pol = [...card.querySelectorAll('.set-row')].find(x => /Privacy policy/.test(x.textContent)); pol ? pol.after(r) : card.append(r);
  }

  /* Studio button / link on the main page opens Capture Studio (it has no page of its own on Android) */
  document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('a,button'); if (!t) return;
    const label = (t.textContent || '').trim(), id = (t.id || '') + ' ' + (t.getAttribute('href') || '') + ' ' + (t.dataset ? Object.values(t.dataset).join(' ') : '');
    if (/^studio$/i.test(label) || /studio/i.test(id)) { if (/capture\.html/.test(id) && !/studio\.html/i.test(id)) return; e.preventDefault(); e.stopImmediatePropagation(); location.href = 'capture.html'; }
  }, true);

  const run = () => { wirePreview(); wireLightbox(); wireViewerPage(); angleCard(); feedback(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
  /* things the app builds later (the lightbox, the settings panels) */
  new MutationObserver(() => { wireLightbox(); angleCard(); feedback(); }).observe(document.body || root, { childList: true, subtree: true });
})();
