/* Copyit for Android: Visual | Plain text | Split switch in the preview of text, code, HTML, rich text, JSON, CSV and Markdown.
   Always opens on Visual. Hidden while editing. Split stacks top/bottom on phones (drag the bar between), side by side on wide screens. */
(() => {
  'use strict';
  const body = document.getElementById('vwBody'), dlg = document.getElementById('viewDialog'); if (!body || !dlg) return;
  const KINDS = ['text', 'code', 'rich', 'json', 'csv', 'markdown'];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const CSP = "default-src 'none'; img-src data: https:; style-src 'unsafe-inline'";
  const SK = 'copyitSplit';
  const rd = () => { try { const v = parseFloat(localStorage.getItem(SK)); return v >= 0.2 && v <= 0.8 ? v : 0.5; } catch { return 0.5; } };
  const wr = v => { try { localStorage.setItem(SK, String(v)); } catch { } };
  let mode = 'visual', orig = [], busy = false, ratio = rd();

  const pill = document.createElement('div'); pill.id = 'vsPill'; pill.className = 'vs-pill'; pill.setAttribute('role', 'radiogroup'); pill.setAttribute('aria-label', 'View'); pill.hidden = true;
  pill.innerHTML = [['visual', 'Visual'], ['plain', 'Plain text'], ['split', 'Split']].map(([k, n]) => `<button type="button" role="radio" data-m="${k}" aria-checked="false">${n}</button>`).join('');
  let bar = document.getElementById('vwUp'); if (!bar) { bar = document.createElement('div'); bar.id = 'vwUp'; bar.className = 'up-bar'; body.parentNode.insertBefore(bar, body); }
  bar.append(pill);

  const item = () => (typeof vwItem !== 'undefined' ? vwItem : null);
  const kind = x => { try { return typeof vwKind === 'function' ? vwKind(x) : x.kind; } catch { return x && x.kind; } };
  const supported = () => { const x = item(); return !!x && (typeof vwMedia === 'undefined' || !vwMedia) && KINDS.includes(kind(x)); };
  const looksHtml = t => /^\s*(<!doctype html|<html[\s>]|<body[\s>]|<(div|p|h[1-6]|table|ul|ol|section|article|span|img|a|style)\b)/i.test(t);
  const sourceOf = x => kind(x) === 'rich' && x.html ? String(x.html) : String(x.content || '');

  function frame(html) {
    const f = document.createElement('iframe'); f.className = 'vw-rich vs-frame'; f.setAttribute('sandbox', ''); f.setAttribute('referrerpolicy', 'no-referrer');
    f.srcdoc = `<meta http-equiv="Content-Security-Policy" content="${CSP}"><base target="_blank"><body style="font:14px/1.6 system-ui,sans-serif;color:#222;margin:12px;word-break:break-word">${html}`;
    return f;
  }
  /* what "Visual" shows when the normal preview is only the raw text (CSV table, HTML page) */
  function visualNodes(x) {
    const k = kind(x), c = String(x.content || '');
    if (k === 'csv') {
      const L = window.CopyitLib; const rows = (L && L.parseCsvRows ? L.parseCsvRows(c) : c.split(/\r?\n/).map(r => r.split(','))).slice(0, 500);
      const t = document.createElement('div'); t.className = 'vs-table';
      t.innerHTML = '<table>' + rows.map((r, i) => '<tr>' + r.map(v => i ? `<td>${esc(v)}</td>` : `<th>${esc(v)}</th>`).join('') + '</tr>').join('') + '</table>' + (c.split(/\r?\n/).length > 500 ? '<p class="vs-more">Showing the first 500 rows.</p>' : '');
      return [t];
    }
    if (k === 'code' && x.lang === 'html' || (k === 'code' && looksHtml(c))) return [frame(c.replace(/<script[\s\S]*?<\/script>/gi, ''))];
    return null;
  }
  const plainNode = x => { const p = document.createElement('pre'); p.className = 'vs-plain'; p.textContent = sourceOf(x); return p; };

  function show() {
    const x = item(); if (!x) return; busy = true;
    pill.querySelectorAll('button').forEach(b => b.setAttribute('aria-checked', String(b.dataset.m === mode)));
    body.classList.toggle('vs-on', mode === 'split'); body.classList.remove('vs-v');
    const vis = orig.length ? orig : [document.createTextNode('')];
    if (mode === 'visual') body.replaceChildren(...vis);
    else if (mode === 'plain') body.replaceChildren(plainNode(x));
    else {
      const a = document.createElement('div'); a.className = 'vs-pane vs-a'; a.append(...vis);
      const d = document.createElement('div'); d.className = 'vs-div'; d.setAttribute('role', 'separator'); d.setAttribute('aria-orientation', 'horizontal'); d.setAttribute('aria-label', 'Drag to resize'); d.tabIndex = 0;
      const p = document.createElement('div'); p.className = 'vs-pane vs-b'; p.append(plainNode(x));
      body.style.setProperty('--vs-r', ratio * 100 + '%'); body.replaceChildren(a, d, p);
    }
    mo.takeRecords(); busy = false;
  }
  /* the divider: drag it, or use the arrow keys */
  let dragging = false;
  const wide = () => body.clientWidth >= 720 && matchMedia('(min-width:720px)').matches;
  const setRatio = e => {
    const r = body.getBoundingClientRect(), v = wide() ? (e.clientX - r.left) / r.width : (e.clientY - r.top) / r.height;
    ratio = Math.min(0.8, Math.max(0.2, v)); body.style.setProperty('--vs-r', ratio * 100 + '%');
  };
  body.addEventListener('pointerdown', e => { if (!e.target.closest('.vs-div')) return; dragging = true; e.target.closest('.vs-div').setPointerCapture(e.pointerId); e.preventDefault(); });
  body.addEventListener('pointermove', e => { if (dragging) setRatio(e); });
  const up = () => { if (dragging) { dragging = false; wr(ratio); } };
  body.addEventListener('pointerup', up); body.addEventListener('pointercancel', up);
  body.addEventListener('keydown', e => { if (!e.target.closest('.vs-div')) return; const d = e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -0.05 : e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 0.05 : 0; if (!d) return; e.preventDefault(); ratio = Math.min(0.8, Math.max(0.2, ratio + d)); body.style.setProperty('--vs-r', ratio * 100 + '%'); wr(ratio); });
  pill.addEventListener('click', e => { const b = e.target.closest('button[data-m]'); if (!b || b.dataset.m === mode) return; mode = b.dataset.m; show(); });

  /* every time the app draws a preview: reset to Visual and (re)build */
  const mo = new MutationObserver(() => {
    if (busy) return;
    const x = item(); pill.hidden = !supported() || body.hidden;
    if (!supported()) { body.classList.remove('vs-on'); return; }
    mode = 'visual'; body.classList.remove('vs-on');
    const v = visualNodes(x); if (v) { busy = true; body.replaceChildren(...v); }        // CSV table / HTML page instead of raw text
    orig = [...body.childNodes]; show();
  });
  mo.observe(body, { childList: true });
  /* hidden while editing (the app hides the body) and when the dialog closes */
  new MutationObserver(() => { pill.hidden = !supported() || body.hidden; }).observe(body, { attributes: true, attributeFilter: ['hidden'] });
  dlg.addEventListener('close', () => { orig = []; mode = 'visual'; pill.hidden = true; });
})();
