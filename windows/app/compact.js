/* Copyit floating window: the most useful features in a small always-on-top strip. */
(() => {
  'use strict';
  const B = window.copyitBridge, Lib = window.CopyitLib; if (!B || !Lib) return;
  const $ = id => document.getElementById(id);
  const { KEY, BLOB_PREFIX, SETTINGS, DEFAULT_SETTINGS, sensitiveOf, esc } = Lib;
  const EYE = '<svg class="i" viewBox="0 0 24 24"><path d="M2 12s3.600-7 10-7 10 7 10 7-3.600 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  const EYE_OFF = '<svg class="i" viewBox="0 0 24 24"><path d="M3 3l18 18M10.600 6.200A9.700 9.700 0 0 1 12 6c5 0 8.500 4.200 9.500 6-.4.700-1.200 1.900-2.400 3M6.300 7.800C4.400 9.200 3 11 2.500 12c1 1.800 4.500 6 9.500 6 1.600 0 3-.4 4.200-1M9.900 9.900a3 3 0 0 0 4.200 4.200"/></svg>';
  const PIN = '<svg class="i" viewBox="0 0 24 24"><path d="M9 4h6l-1 6 3 3H7l3-3-1-6zM12 13v7"/></svg>';
  let entries = [], S = { ...DEFAULT_SETTINGS }, q = '', revealed = new Set(), recording = false;
  const getS = async () => ({ ...DEFAULT_SETTINGS, ...((await chrome.storage.local.get(SETTINGS))[SETTINGS] || {}) });
  const patch = async p => { const s = await getS(); S = { ...s, ...p }; await chrome.storage.local.set({ [SETTINGS]: S }); };
  let tt = 0; const toast = t => { const el = $('flToast'); el.textContent = t; el.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => el.classList.remove('on'), 1700); };
  B.on('desk:toast', t => toast(t));
  const when = x => x.copiedAt || x.createdAt || 0;

  function paintFlags() {
    document.body.classList.toggle('priv-all', !!S.blurAll); document.body.classList.toggle('rev-hover', S.clickReveal === false);
    $('aPriv').classList.toggle('on', !!S.blurAll); $('aPriv').setAttribute('aria-pressed', !!S.blurAll);
  }
  function render() {
    const needle = q.trim().toLowerCase();
    let list = entries.filter(x => !needle || String(x.content || '').toLowerCase().includes(needle) || (x.tags || []).some(t => t.toLowerCase().includes(needle)));
    list.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || String(when(b)).localeCompare(String(when(a))));
    $('flCount').textContent = `${entries.length} clip${entries.length === 1 ? '' : 's'}`;
    list = list.slice(0, 40);
    if (!list.length) { $('flList').innerHTML = `<div class="fl-empty">${needle ? 'No clips match.' : 'Nothing saved yet. Copy something, then press Save.'}</div>`; return; }
    $('flList').innerHTML = list.map(x => {
      const img = x.kind === 'image' && x.image;
      const sens = img ? (x.sens || '') : sensitiveOf(String(x.content || ''));
      const blur = !!sens && S.blur && !revealed.has(x.id), canEye = !!sens && S.blur && S.clickReveal !== false;
      const body = img ? `<img class="th${blur ? ' tx blurred' : ''}" src="${esc(x.image.thumb || '')}" alt="Picture clip">` : `<div class="tx${blur ? ' blurred' : ''}">${esc(String(x.content || '').slice(0, 400))}</div>`;
      return `<div class="fl-item" role="listitem" tabindex="0" data-id="${esc(x.id)}" title="Click to copy">
        <div style="flex:1;min-width:0">${body}${sens ? `<span class="meta">Sensitive · ${esc(sens)}</span>` : ''}</div>
        <div class="sm">${canEye ? `<button type="button" class="fl-ib${revealed.has(x.id) ? ' on' : ''}" data-act="eye" aria-pressed="${revealed.has(x.id)}" title="${revealed.has(x.id) ? 'Hide again' : 'Show this clip'}" aria-label="Show or hide clip">${revealed.has(x.id) ? EYE : EYE_OFF}</button>` : ''}
        <button type="button" class="fl-ib${x.pinned ? ' on' : ''}" data-act="pin" title="${x.pinned ? 'Unpin' : 'Pin to top'}" aria-label="Pin">${PIN}</button></div></div>`;
    }).join('');
  }
  async function load() { entries = (await chrome.storage.local.get(KEY))[KEY] || []; S = await getS(); paintFlags(); render(); }

  async function copyEntry(x) {
    try {
      if (x.kind === 'image') {
        const url = (await chrome.storage.local.get(BLOB_PREFIX + x.id))[BLOB_PREFIX + x.id]; if (!url) { toast('Picture not found'); return; }
        const blob = await (await fetch(url)).blob(); await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })]);
      } else await navigator.clipboard.writeText(String(x.content || ''));
      toast('Copied');
    } catch { toast('Could not copy'); }
  }
  $('flList').addEventListener('click', async e => {
    const row = e.target.closest('.fl-item'); if (!row) return; const x = entries.find(v => v.id === row.dataset.id); if (!x) return;
    const act = e.target.closest('[data-act]');
    if (act && act.dataset.act === 'eye') { if (revealed.has(x.id)) revealed.delete(x.id); else revealed.add(x.id); render(); return; }
    if (act && act.dataset.act === 'pin') { x.pinned = !x.pinned; await chrome.storage.local.set({ [KEY]: entries }); render(); return; }
    copyEntry(x);
  });
  $('flList').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.classList.contains('fl-item')) e.target.click(); });
  $('flQ').addEventListener('input', e => { q = e.target.value; render(); });

  /* quick actions */
  $('aSave').addEventListener('click', async () => { const r = await B.invoke('desk:saveClipboardNow').catch(() => null); toast(r && r.ok ? (r.duplicate ? 'Already saved' : 'Saved') : (r && r.error) || 'Nothing to save'); });
  $('aText').addEventListener('click', () => B.invoke('desk:snipText'));
  $('aShot').addEventListener('click', () => B.invoke('desk:shotRegion'));
  $('aStudio').addEventListener('click', () => B.invoke('cap:openStudio'));
  $('aRec').addEventListener('click', () => B.invoke('desk:toggleRecord'));
  $('aPriv').addEventListener('click', () => patch({ blurAll: !S.blurAll }).then(paintFlags));

  /* window controls */
  $('flClose').addEventListener('click', () => B.invoke('win:closeSelf'));
  $('flDash').addEventListener('click', () => B.invoke('cmp:openDash'));
  $('flTopPin').addEventListener('click', async () => { const on = $('flTopPin').getAttribute('aria-pressed') !== 'true'; $('flTopPin').setAttribute('aria-pressed', on); $('flTopPin').classList.toggle('on', on); await B.invoke('cmp:top', on); toast(on ? 'Stays on top' : 'Normal window'); });
  const LEVELS = [100, 85, 70, 55]; let level = 0;
  $('flOp').addEventListener('click', async () => { level = (level + 1) % LEVELS.length; await B.invoke('cmp:opacity', LEVELS[level]); toast(LEVELS[level] === 100 ? 'Solid' : `See-through ${100 - LEVELS[level]}%`); });
  async function mini(on) { document.body.classList.toggle('mini', on); $('flMini').innerHTML = on ? '<svg class="i" viewBox="0 0 24 24"><path d="M5 9l7 7 7-7"/></svg>' : '<svg class="i" viewBox="0 0 24 24"><path d="M6 12h12"/></svg>'; $('flMini').title = on ? 'Expand' : 'Shrink to a small bar'; await B.invoke('cmp:mini', on); }
  $('flMini').addEventListener('click', () => mini(!document.body.classList.contains('mini')));
  $('flTop').addEventListener('dblclick', e => { if (!e.target.closest('button')) mini(!document.body.classList.contains('mini')); });
  addEventListener('keydown', e => { if (e.key === 'Escape') { if (document.activeElement === $('flQ') && $('flQ').value) { $('flQ').value = ''; q = ''; render(); } else B.invoke('win:closeSelf'); } });

  chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && (ch[KEY] || ch[SETTINGS])) load(); });
  (async () => {
    await load();
    const st = await B.invoke('cmp:state').catch(() => null);
    if (st) { $('flTopPin').classList.toggle('on', st.top); $('flTopPin').setAttribute('aria-pressed', st.top); level = Math.max(0, LEVELS.indexOf(st.opacity)); }
  })();
})();
