/* Copyit for Android: phone-only additions to the unchanged Copyit UI.
   Adds the "Privacy & phone tools" settings page, the first-run welcome, privacy screen, cover-on-leave,
   floating Copyit switch and "Copy text" for image clips. Every feature here can be switched off in Settings. */
(() => {
  'use strict';
  const B = window.copyitBridge, Lib = window.CopyitLib;
  if (!B || !Lib) return;
  const { SETTINGS, DEFAULT_SETTINGS } = Lib;
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = async () => ({ ...DEFAULT_SETTINGS, ...((await chrome.storage.local.get(SETTINGS))[SETTINGS] || {}) });
  const patch = async p => { const s = await load(); await chrome.storage.local.set({ [SETTINGS]: { ...s, ...p } }); return { ...s, ...p }; };
  const say = (t, type) => { try { if (typeof toast === 'function') toast(t, type); } catch { } };
  const isSet = document.body.classList.contains('settingspage');
  const isDash = document.body.classList.contains('dashboard');
  const kind = B.info.kind;
  B.on('desk:toast', (t, type) => say(t, type));
  document.documentElement.classList.add('android');

  /* ---------- live visual privacy: blur all, cover when Copyit goes to the background ---------- */
  let cover = null, S = {};
  function ensureCover() {
    if (cover) return cover;
    cover = document.createElement('div'); cover.id = 'privCover';
    cover.innerHTML = '<img src="icons/icon128.png" alt=""><span>Copyit is hidden. Tap to show.</span>';
    cover.addEventListener('click', () => cover.classList.remove('on'));
    document.body.append(cover); return cover;
  }
  const paintPrivacy = s => { S = s; document.body.classList.toggle('priv-all', !!s.blurAll); document.body.classList.toggle('rev-hover', s.clickReveal === false); };
  document.addEventListener('visibilitychange', () => { if (document.hidden && S.blurOnUnfocus) ensureCover().classList.add('on'); });
  load().then(paintPrivacy);
  chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch[SETTINGS]) load().then(paintPrivacy); });

  /* ---------- "Copy text" for image clips ---------- */
  const body = $('vwBody');
  if (body) {
    const addBtn = () => {
      const foot = $('vwViewFoot'), img = body.querySelector('img'); let b = $('vwOcr');
      if (!img || !foot) { if (b) b.hidden = true; return; }
      if (!b) {
        b = document.createElement('button'); b.type = 'button'; b.id = 'vwOcr'; b.className = 'btn sm'; b.textContent = 'Copy text from image';
        foot.insertBefore(b, foot.querySelector('.spacer') || foot.firstChild);
        b.addEventListener('click', async () => {
          const im = body.querySelector('img'); if (!im) return; b.disabled = true; const old = b.textContent; b.textContent = 'Reading…';
          try {
            const blob = await (await fetch(im.currentSrc || im.src)).blob();
            const url = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });
            const r = await B.invoke('desk:ocrImage', url);
            if (r && r.ok && String(r.text).trim()) { await navigator.clipboard.writeText(String(r.text).trim()); say('Text copied'); } else say((r && r.error) || 'No text found in this image', 'err');
          } catch { say('Could not read this image', 'err'); }
          b.disabled = false; b.textContent = old;
        });
      }
      b.hidden = false;
    };
    new MutationObserver(addBtn).observe(body, { childList: true, subtree: true });
  }

  /* ---------- settings: Privacy & phone tools ---------- */
  const row = (id, title, small) => `<label class="set-row"><span><b>${title}</b><small>${small}</small></span><input type="checkbox" id="${id}" class="switch"></label>`;
  const sel = (id, title, small, opts) => `<label class="set-row"><span><b>${title}</b><small>${small}</small></span><select id="${id}">${opts.map(o => `<option value="${o[0]}">${o[1]}</option>`).join('')}</select></label>`;
  const CATS = [['secrets', 'Passwords, API keys, tokens, private keys'], ['financial', 'Card numbers, bank accounts, IBAN, UPI'], ['identity', 'Aadhaar, PAN, social security, ID numbers'], ['recovery', 'Wallet recovery phrases'], ['otp', 'One-time codes'], ['contact', 'Email addresses and phone numbers']];
  async function buildPanel() {
    const host = $('desktopHost'); if (!host) return;
    const caps = await B.invoke('cap:caps').catch(() => ({}));
    host.innerHTML = `
      <div class="sp-card"><h2>Saving clips</h2><p class="sp-sub">Android only lets an app read the clipboard while you are using it, so Copyit saves when you ask. Nothing is uploaded. Everything stays on this phone.</p>
        ${row('dtOpenSave', 'Save the clipboard when I open Copyit', 'Off by default. When on, whatever you last copied is added to your list each time Copyit opens.')}
        ${row('dtSkipSens', 'Never auto-save sensitive clips', 'If a copy looks sensitive it is not saved by the switch above. You can still save it by hand.')}
        <div class="set-row nohover"><span><b>Quick Settings tile and Share menu</b><small>Add the “Save clipboard” tile to your quick settings, or choose Copyit in the Share and text-selection menus to save in one tap.</small></span></div>
      </div>
      <div class="sp-card"><h2>Sensitive content</h2><p class="sp-sub">Copyit checks each clip on this phone, blurs the ones that look sensitive and lets you reveal them with one tap.</p>
        ${row('dtSens', 'Detect sensitive content', 'Turn this off to stop all checking. Nothing is blurred then.')}
        ${row('dtBlur', 'Blur sensitive clips', 'Shows a Reveal button on top of anything detected.')}
        <div class="dt-grid" id="dtCats">${CATS.map(c => `<label><input type="checkbox" class="switch" data-cat="${c[0]}"><span>${c[1]}</span></label>`).join('')}</div>
        ${row('dtScan', 'Also check pictures (reads text in images)', 'Reads each saved picture on this phone and blurs ID cards, cards and screenshots with secrets. Uses more battery.')}
        ${row('dtClickRev', 'Eye icon: tap to reveal or hide a clip', 'Adds a Reveal button and an eye icon on every blurred clip, also in the floating window. Tap once to show, again to hide. Off = hold to peek.')}
        ${row('dtBlurAll', 'Privacy screen: blur every clip', 'Everything stays blurred until you tap it. Good when someone is looking.')}
        ${sel('dtClear', 'Clear the clipboard after copying a sensitive clip', 'Removes the copied secret from the Android clipboard after a short time.', [[0, 'Never'], [15, 'After 15 seconds'], [30, 'After 30 seconds'], [60, 'After 1 minute'], [120, 'After 2 minutes']])}
        ${sel('dtTtl', 'Delete sensitive clips automatically', 'Pinned and starred clips are kept.', [[0, 'Never'], [10, 'After 10 minutes'], [60, 'After 1 hour'], [1440, 'After 1 day'], [10080, 'After 7 days']])}
        <div class="set-row nohover" style="display:block"><span><b>My own words to blur</b><small>One per line. Any clip containing one of these is treated as sensitive.</small></span><textarea id="dtCustom" class="dt-custom" spellcheck="false" placeholder="project name&#10;client name"></textarea></div>
        <div class="dt-test" style="margin-top:10px"><b style="font-size:13px">Try it</b><textarea id="dtTry" placeholder="Type something to see if Copyit would blur it"></textarea><div id="dtTryOut"></div></div>
      </div>
      <div class="sp-card"><h2>Screen privacy</h2><p class="sp-sub">Keep Copyit out of sight when others can see your screen.</p>
        ${row('dtHide', 'Block screenshots and hide Copyit in recent apps', 'Copyit shows as a black box in screenshots, screen recordings, casts and the recent-apps list.')}
        ${row('dtCover', 'Cover Copyit when I leave the app', 'Blurs Copyit as soon as it goes to the background. Tap it to show again.')}
      </div>
      <div class="sp-card"><h2>Floating Copyit</h2><p class="sp-sub">A small bubble that floats over other apps. Tap it to open the full popup with clips, search and every shortcut. Turn on Minimal to get just the shortcut icons. Swipe it left or right to tuck it into the screen edge, or drag it to the cross at the bottom to close it. It hides itself while you capture.</p>
        <div class="set-row nohover"><span><b>Show the floating bubble</b><small id="dtFloatNote">Needs “Display over other apps”. Copyit asks once, only when you switch this on.</small></span><input type="checkbox" id="dtFloat" class="switch"></div>
        ${row('dtFloatMin', 'Minimal mode', 'Tapping the bubble shows only the shortcut icons (clips, screenshot, record, live, Studio). Off = the full popup opens. You can also flip this with the Minimal switch in the popup.')}
        ${row('dtFloatBoot', 'Bring the bubble back each time I open Copyit', 'Off = the bubble only runs when you start it.')}
        ${sel('dtFloatSize', 'Floating window size', 'How big the floating panel opens.', [['s', 'Small'], ['m', 'Medium'], ['l', 'Large']])}
      </div>
      <div class="sp-card"><h2>Capture studio</h2><p class="sp-sub">Screenshots, screen recording and live streaming. Open it from the bubble, the main menu or here.</p>
        ${row('dtShake', 'Shake the phone to stop recording', 'While recording or streaming Copyit draws nothing on screen, so nothing extra is in your video. Shake three times to stop, or use the notification or the Record tile in Quick Settings.')}
        ${row('dtCapHist', 'Add screenshots to my Copyit list', 'Every screenshot is also saved as a clip you can search and copy later.')}
        ${row('dtCapClip', 'Copy each screenshot to the clipboard', 'Ready to paste into chat, mail or a document.')}
        ${row('dtCapBlurSens', 'Warn me when a screenshot has sensitive text', 'Reads the screenshot on this phone and shows a notice if it finds cards, keys or ID numbers. Uses the picture reader.')}
        <div class="set-row nohover"><span><b>Where files are saved</b><small>Pictures/Copyit and Movies/Copyit in your gallery.</small></span></div>
        <div class="dt-btns" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><button type="button" class="btn sm" id="dtOpenStudio">Open Capture Studio</button><button type="button" class="btn sm" id="dtOpenFloat">Open floating Copyit</button></div>
      </div>
      <div class="sp-card"><h2>Your data</h2><p class="sp-sub">Copyit has no account, no server and no tracking. Your clips live in the app’s private storage on this phone.</p>
        <p class="dt-note" id="dtSize"></p>
        <div class="dt-btns" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><button type="button" class="btn danger-btn sm" id="dtWipe">Delete all Copyit data from this phone</button></div>
      </div>`;
    const s = await load(); S = s;
    const bind = (id, key, inv) => { const el = $(id); el.checked = inv ? !s[key] : !!s[key]; el.addEventListener('change', async () => { S = await patch({ [key]: inv ? !el.checked : el.checked }); reDisable(); }); };
    bind('dtOpenSave', 'droidOpenSave'); bind('dtSkipSens', 'skipSensitive'); bind('dtSens', 'sensDetect'); bind('dtBlur', 'blur'); bind('dtClickRev', 'clickReveal'); bind('dtScan', 'scanImages'); bind('dtBlurAll', 'blurAll');
    bind('dtFloatMin', 'floatMinimal'); bind('dtHide', 'hideFromCapture'); bind('dtCover', 'blurOnUnfocus'); bind('dtFloatBoot', 'droidFloatBoot');
    { const el = $('dtShake'); el.checked = s.capShakeStop !== false; el.addEventListener('change', async () => { S = await patch({ capShakeStop: el.checked }); }); }
    bind('dtCapHist', 'capHistory'); bind('dtCapClip', 'capClipboard'); bind('dtCapBlurSens', 'capWarnSens');
    $('dtClear').value = String(s.clearAfter || 0); $('dtClear').addEventListener('change', async e => { S = await patch({ clearAfter: +e.target.value }); });
    $('dtTtl').value = String(s.sensTtl || 0); $('dtTtl').addEventListener('change', async e => { S = await patch({ sensTtl: +e.target.value }); });
    $('dtFloatSize').value = s.droidFloatSize || 'm'; $('dtFloatSize').addEventListener('change', async e => { S = await patch({ droidFloatSize: e.target.value }); });
    document.querySelectorAll('#dtCats [data-cat]').forEach(c => {
      const cats = s.sensCats || DEFAULT_SETTINGS.sensCats; c.checked = !!cats[c.dataset.cat];
      c.addEventListener('change', async () => { const cur = (await load()).sensCats || DEFAULT_SETTINGS.sensCats; S = await patch({ sensCats: { ...cur, [c.dataset.cat]: c.checked } }); tryIt(); });
    });
    function reDisable() { const off = !$('dtSens').checked; document.querySelectorAll('#dtCats, #dtBlur, #dtScan, #dtClear, #dtTtl, #dtCustom').forEach(n => { const r = n.closest('.set-row') || n; r.style.opacity = off ? .45 : ''; r.style.pointerEvents = off ? 'none' : ''; }); }
    reDisable();
    const customEl = $('dtCustom'); customEl.value = (s.sensCustomRaw || []).join('\n');
    customEl.addEventListener('change', async () => { const raw = customEl.value.split('\n').map(x => x.trim()).filter(Boolean).slice(0, 50); S = await patch({ sensCustomRaw: raw, sensCustom: raw.map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }); tryIt(); });
    function tryIt() { const t = $('dtTry').value, out = $('dtTryOut'); if (!t.trim()) { out.innerHTML = ''; return; } const lab = Lib.sensitiveOf(t); out.innerHTML = lab ? `<span class="dt-result hit">Would be blurred: ${esc(lab)}</span>` : '<span class="dt-result ok">Looks safe. Would not be blurred.</span>'; }
    $('dtTry').addEventListener('input', tryIt);

    // floating bubble switch: asks for the overlay permission only now
    const fl = $('dtFloat'); const st = await B.invoke('float:state').catch(() => ({})); fl.checked = !!st.running;
    fl.addEventListener('change', async () => {
      if (fl.checked) { const r = await B.invoke('float:open').catch(() => ({ ok: false })); if (!r || !r.ok) { fl.checked = false; $('dtFloatNote').textContent = (r && r.error) || 'Allow “Display over other apps” for Copyit, then switch this on again.'; } }
      else await B.invoke('float:close').catch(() => { });
    });
    $('dtOpenStudio').addEventListener('click', () => { location.href = 'capture.html'; });
    $('dtOpenFloat').addEventListener('click', () => B.invoke('float:open').then(r => { if (r && r.ok === false) say(r.error || 'Allow “Display over other apps” first.', 'err'); }));
    const info = await B.invoke('desk:status').catch(() => null);
    if (info) $('dtSize').textContent = `Using ${(info.store / 1048576).toFixed(1)} MB. Version ${info.version}.`;
    $('dtWipe').addEventListener('click', async () => {
      if (!confirm('Delete every clip, image, setting and folder that Copyit stores on this phone? This cannot be undone.')) return;
      if (!confirm('Last check: really delete all Copyit data?')) return;
      await B.invoke('desk:wipeAll');
    });
  }
  if (isSet) buildPanel();

  /* ---------- dashboard: bottom action bar (Capture, Floating) + first run ---------- */
  if (isDash) {
    const bar = document.createElement('nav'); bar.id = 'droidBar'; bar.setAttribute('aria-label', 'Quick actions');
    const ic = d => `<svg class="i" viewBox="0 0 24 24">${d}</svg>`;
    bar.innerHTML = `
      <button type="button" data-a="save">${ic('<rect x="6" y="4" width="12" height="17" rx="3"/><path d="M9 4V3h6v1M12 9v6M9.5 12.5L12 15l2.5-2.5"/>')}<span>Save</span></button>
      <button type="button" data-a="shot">${ic('<rect x="3" y="6" width="18" height="13" rx="2.5"/><circle cx="12" cy="12.5" r="3.2"/><path d="M8 6l1.5-2h5L16 6"/>')}<span>Screenshot</span></button>
      <button type="button" data-a="rec">${ic('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3" fill="currentColor"/>')}<span>Record</span></button>
      <button type="button" data-a="float">${ic('<rect x="4" y="7" width="12" height="10" rx="2"/><path d="M19 5v4M17 7h4"/>')}<span>Floating</span></button>
      <button type="button" data-a="priv" aria-pressed="false">${ic('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>')}<span>Privacy</span></button>`;
    document.body.append(bar);
    const paint = () => bar.querySelector('[data-a=priv]').setAttribute('aria-pressed', !!S.blurAll);
    bar.addEventListener('click', async e => {
      const b = e.target.closest('button[data-a]'); if (!b) return;
      switch (b.dataset.a) {
        case 'save': { const r = await B.invoke('desk:saveClipboardNow').catch(() => null); say(r && r.ok ? (r.duplicate ? 'Already saved' : 'Saved') : (r && r.error) || 'Nothing to save', r && r.ok ? undefined : 'err'); break; }
        case 'shot': location.href = 'capture.html#shot'; break;
        case 'rec': location.href = 'capture.html#rec'; break;
        case 'float': { const r = await B.invoke('float:open').catch(() => null); if (r && r.ok === false) say(r.error || 'Allow “Display over other apps” first.', 'err'); break; }
        case 'priv': S = await patch({ blurAll: !S.blurAll }); paintPrivacy(S); paint(); break;
      }
    });
    load().then(paint);
    chrome.storage.onChanged.addListener(paint);
    setTimeout(async () => {
      const s = await load(); if (s.firstRunDone) return;
      const d = document.createElement('dialog'); d.id = 'welcomeDlg';
      d.innerHTML = `<h2>Welcome to Copyit</h2><p>Your private clipboard history for Android. Everything stays on this phone. Pick how you want to start. You can change all of this later in Settings.</p>
        <div class="pt-row"><span><b>Save the clipboard when I open Copyit</b><small>Off keeps Copyit manual: you press Save.</small></span><input type="checkbox" class="switch" id="wOpen"></div>
        <div class="pt-row"><span><b>Blur sensitive clips</b><small>Passwords, cards, IDs and keys are hidden until you tap the eye.</small></span><input type="checkbox" class="switch" id="wBlur" checked></div>
        <div class="pt-row"><span><b>Block screenshots of Copyit</b><small>Hides Copyit in screenshots and the recent-apps list.</small></span><input type="checkbox" class="switch" id="wHide"></div>
        <div class="dlg-foot"><span class="spacer"></span><button type="button" class="btn primary sm" id="wGo">Get started</button></div>`;
      document.body.append(d); d.showModal();
      $('wGo').addEventListener('click', async () => { await patch({ droidOpenSave: $('wOpen').checked, blur: $('wBlur').checked, sensDetect: true, hideFromCapture: $('wHide').checked, firstRunDone: true }); d.close(); });
      d.addEventListener('cancel', async () => { await patch({ firstRunDone: true }); });
    }, 900);
    // optional: save the clipboard each time Copyit comes to the front (skips sensitive copies when asked)
    const openSave = async () => { const s = await load(); if (!s.droidOpenSave || !s.firstRunDone) return; const r = await B.invoke('clip:peek').catch(() => null); if (!r || !r.text) return; if (s.skipSensitive && Lib.sensitiveOf(r.text)) return; B.invoke('desk:saveClipboardNow').catch(() => { }); };
    setTimeout(openSave, 1200); document.addEventListener('visibilitychange', () => { if (!document.hidden) openSave(); });
  }
})();

/* Backups and exports are blob downloads on the web. Android WebView can not save those itself, so hand them to the app (Downloads/Copyit). */
document.addEventListener('click', async e => {
  const a = e.target.closest && e.target.closest('a[download]'); const B = window.copyitBridge;
  if (!a || !B || !/^(blob:|data:)/.test(a.href)) return;
  e.preventDefault(); e.stopPropagation();
  try {
    const blob = await (await fetch(a.href)).blob();
    const url = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });
    await B.invoke('file:save', { name: a.download || 'copyit-file', dataUrl: url });
  } catch { try { if (typeof toast === 'function') toast('Could not save the file', 'err'); } catch { } }
}, true);
