/* Adds a Screenshot button to the dashboard, popup and side panel. Opens the Copyit Screenshot page. */
(() => {
  const ICON = '<svg class="i" viewBox="0 0 24 24"><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><circle cx="12" cy="12" r="3.2"/></svg>';
  async function open() {
    let q = '';
    try { const [t] = await chrome.tabs.query({ active: true, lastFocusedWindow: true }); if (t && t.id && !/dashboard\.html$|screenshot\.html$/.test(t.url || '')) q = '?t=' + t.id; } catch { }
    let tid = 0; try { tid = Number(new URLSearchParams(q).get('t')) || 0; } catch { }
    try { const r = await chrome.runtime.sendMessage({ type: 'SHOT_OPEN', tabId: tid }); if (!r || !r.ok) throw new Error('no'); } catch { location.href = 'screenshot.html' + q; }
    if (document.body.classList.contains('popup') && !document.body.classList.contains('panel')) window.close();
  }
  function add() {
    if (document.getElementById('shotOpen')) return;
    const acts = document.querySelector('.hero .actions'), tools = document.querySelector('.top .tools, .hero .tools');
    const b = document.createElement('button'); b.id = 'shotOpen'; b.type = 'button'; b.addEventListener('click', open);
    if (acts) { b.className = 'btn'; b.innerHTML = ICON + '<span>Screenshot</span>'; const add = document.getElementById('manualAdd'); add ? add.after(b) : acts.prepend(b); }
    else if (tools) { b.className = 'ib lg'; b.title = 'Screenshot'; b.setAttribute('aria-label', 'Screenshot'); b.innerHTML = ICON; tools.prepend(b); }
  }
  if (document.readyState !== 'loading') add(); else document.addEventListener('DOMContentLoaded', add);
})();
