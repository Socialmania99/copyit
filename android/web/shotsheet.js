/* Capture Studio: the screenshot result sheet.
   It stays until you press Save to Copyit or Discard, survives turning the phone and Android restarting the app, and Back asks "Discard this screenshot?".
   Also adds Select text and the − 100% + zoom to the picture. */
(() => {
  'use strict';
  const B = window.copyitBridge, $ = id => document.getElementById(id), out = $('shotOut'), img = $('shotImg'), row = out && out.querySelector('.cp-row'); if (!B || !out || !img || !row) return;
  const PK = 'copyitPendingShot';
  const say = (t, type) => { try { if (typeof toast === 'function') toast(t, type); } catch { } };
  let shot = null, saved = false, closing = 0;
  const store = v => { try { v ? localStorage.setItem(PK, JSON.stringify(v)) : localStorage.removeItem(PK); } catch { } };

  /* picture box (zoom) + buttons */
  const box = document.createElement('div'); box.className = 'zm-box'; img.parentNode.insertBefore(box, img); box.append(img);
  const head = out.querySelector('h2'); head.classList.add('zm-head');
  const zhost = document.createElement('span'); zhost.className = 'zm-host'; head.append(zhost);
  if (window.CopyitZoom) CopyitZoom.make(box, zhost);
  const mk = (id, cls, txt) => { const b = document.createElement('button'); b.type = 'button'; b.id = id; b.className = 'btn sm ' + cls; b.textContent = txt; return b; };
  const bSel = mk('shotSel', '', 'Select text'), bSave = mk('shotSave', 'primary', 'Save to Copyit'), bDel = mk('shotDel', 'danger-btn', 'Discard');
  row.prepend(bSave); row.append(bSel, bDel);

  function paint() {
    bSave.textContent = saved ? 'Saved to Copyit' : 'Save to Copyit'; bSave.disabled = saved;
  }
  function show(s, isSaved) {
    shot = s; saved = !!isSaved; window.__copyitLastShot = s; store({ ...s, saved });
    img.src = s.thumb || ''; $('shotPath').textContent = `${s.name || 'Screenshot'}  (${s.width} × ${s.height})`; out.hidden = false; paint();
  }
  function hide() {
    clearTimeout(closing); if (window.CopyitLiveText) CopyitLiveText.close(); if (window.CopyitZoom && box._zoom) box._zoom.set(100);
    out.hidden = true; shot = null; saved = false; store(null);
  }

  B.on('cap:state', s => { if (s && s.state === 'shot' && s.uri) show(s, s.history !== false); });      // new shot: if it was auto-added to the list the sheet says so and stays open
  try { const p = JSON.parse(localStorage.getItem(PK) || 'null'); if (p && p.uri && out.hidden) show(p, p.saved); } catch { }

  bSave.addEventListener('click', async () => {
    if (!shot || saved) return; bSave.disabled = true;
    try {
      const r = await B.invoke('cap:readImage', { uri: shot.uri, mime: shot.mime || 'image/png' });
      if (!r || !r.ok) throw new Error((r && r.error) || 'Could not read the screenshot.');
      const k = await window.__copyitSaveImage(r.dataUrl, 'screenshot'); if (!k || !k.ok) throw new Error((k && k.error) || 'Could not save it.');
      saved = true; store({ ...shot, saved }); paint(); say(k.duplicate ? 'Already in your list' : 'Saved to Copyit');
      closing = setTimeout(hide, 1000);                          // an explicit Save closes the sheet after a second
    } catch (e) { bSave.disabled = false; say(e.message || 'Could not save it.', 'err'); }
  });
  bSel.addEventListener('click', () => { if (!window.CopyitLiveText || !shot) return; if (CopyitLiveText.active()) CopyitLiveText.close(); else CopyitLiveText.start(img, { uri: shot.uri, mime: shot.mime }); });

  /* "Discard this screenshot?" */
  const dlg = document.createElement('dialog'); dlg.id = 'discardDlg'; dlg.className = 'up-dlg';
  dlg.innerHTML = '<h2>Discard this screenshot?</h2><p>The picture is deleted from Pictures/Copyit. A clip you already added to your Copyit list stays there.</p><div class="up-foot"><button type="button" class="btn sm" data-k="keep">Keep</button><button type="button" class="btn danger-btn sm" data-k="discard">Discard</button></div>';
  document.body.append(dlg);
  const ask = () => { if (!dlg.open) dlg.showModal(); };
  dlg.addEventListener('click', async e => {
    const k = e.target.closest('[data-k]'); if (!k) return;
    if (k.dataset.k === 'keep') { dlg.close(); return; }
    const s = shot; dlg.close(); hide(); if (s) { try { await B.invoke('cap:discard', { uri: s.uri }); } catch { } } say('Screenshot discarded');
  });
  bDel.addEventListener('click', ask);
  const back = $('cpBack'); if (back) back.addEventListener('click', e => { if (!out.hidden && shot) { e.preventDefault(); e.stopImmediatePropagation(); ask(); } }, true);
  window.__copyitBackHooks = window.__copyitBackHooks || [];
  window.__copyitBackHooks.push(() => { if (dlg.open) { dlg.close(); return true; } if (!out.hidden && shot) { ask(); return true; } return false; });
})();
