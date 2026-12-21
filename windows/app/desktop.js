/* Copyit for Windows: desktop-only additions to the original UI.
   Adds the "Desktop & privacy tools" settings page, the first-run welcome, the privacy screen, auto-clear of sensitive
   copies and "Copy text" for image clips. Every feature here can be switched off in Settings. */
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
  const kbd = a => String(a || '').replace('CommandOrControl', 'Ctrl').replace(/\+/g, ' + ');
  const isSet = document.body.classList.contains('settingspage');
  const isDash = document.body.classList.contains('dashboard');

  B.on('desk:toast', (t, type) => say(t, type));

  /* ---------- live visual privacy: blur all, cover on focus loss ---------- */
  let cover = null, S = {};
  function ensureCover() {
    if (cover) return cover;
    cover = document.createElement('div'); cover.id = 'privCover';
    cover.innerHTML = '<img src="icons/icon128.png" alt=""><span>Copyit is hidden. Click to show.</span>';
    cover.addEventListener('click', () => cover.classList.remove('on'));
    document.body.append(cover); return cover;
  }
  const paintPrivacy = s => { S = s; document.body.classList.toggle('priv-all', !!s.blurAll); document.body.classList.toggle('rev-hover', s.clickReveal === false); };
  addEventListener('blur', () => { if (S.blurOnUnfocus && document.hasFocus() === false) ensureCover().classList.add('on'); });
  addEventListener('focus', () => { if (cover) cover.classList.remove('on'); });
  load().then(paintPrivacy);
  chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch[SETTINGS]) load().then(s => { paintPrivacy(s); fillBanner(s); }); });

  /* ---------- copies made inside Copyit: don't re-save them, clear sensitive ones later ---------- */
  try {
    const cb = navigator.clipboard, w = cb.writeText.bind(cb), wr = cb.write ? cb.write.bind(cb) : null;
    cb.writeText = async t => { await w(t); B.invoke('desk:selfCopy', { text: String(t) }).catch(() => { }); };
    if (wr) cb.write = async items => { await wr(items); B.invoke('desk:selfCopy', {}).catch(() => { }); };
  } catch { }

  /* ---------- dashboard banner follows the auto-save switch ---------- */
  const BANNER_OFF = document.querySelector('.hint.banner span')?.textContent;
  function fillBanner(s) {
    const el = document.querySelector('.hint.banner span'); if (!el || BANNER_OFF == null) return;
    el.textContent = s.monitor ? 'Copyit is saving what you copy automatically. Copies from password managers are skipped and sensitive clips are blurred. Pause it any time in Settings or from the tray icon.' : BANNER_OFF;
  }
  load().then(fillBanner);

  $('openStudio')?.addEventListener('click', () => B.invoke('cap:openStudio'));

  /* ---------- "Copy text" for image clips ---------- */
  const body = $('vwBody');
  if (body) {
    const showOut = txt => {
      let p = $('vwOcrOut');
      if (!p) { p = document.createElement('section'); p.id = 'vwOcrOut'; p.className = 'vw-ocrout'; p.innerHTML = '<header><span>Text found in this picture</span><span class="spacer" style="flex:1"></span><button type="button" class="btn sm" id="vwOcrCopy">Copy text</button><button type="button" class="btn sm" id="vwOcrSave" title="Save the text as its own clip">Save as clip</button></header><textarea id="vwOcrText" spellcheck="false"></textarea>'; body.after(p);
        p.querySelector('#vwOcrCopy').addEventListener('click', async () => { await navigator.clipboard.writeText($('vwOcrText').value).catch(() => { }); say('Text copied'); });
        p.querySelector('#vwOcrSave').addEventListener('click', async () => { const v = $('vwOcrText').value.trim(); if (!v) return; try { await chrome.runtime.sendMessage({ type: 'SAVE_ENTRY', entry: { content: v, source: 'screen-text' } }); say('Saved as a clip'); } catch { say('Could not save', 'err'); } }); }
      $('vwOcrText').value = txt; p.hidden = false;
    };
    const hideOut = () => { const p = $('vwOcrOut'); if (p) p.hidden = true; };
    $('viewDialog')?.addEventListener('close', hideOut);
    const addBtn = () => {
      if (!body.querySelector('img') && $('vwOcrOut') && !$('vwOcrOut').hidden && !body.firstChild) hideOut();
      const foot = $('vwViewFoot'), img = body.querySelector('img');
      let b = $('vwOcr');
      if (!img || !foot) { if (b) b.hidden = true; return; }
      if (!b) {
        b = document.createElement('button'); b.type = 'button'; b.id = 'vwOcr'; b.className = 'btn sm'; b.textContent = 'Copy text from image'; b.title = 'Read the text in this picture on this PC';
        foot.insertBefore(b, foot.querySelector('.spacer') || foot.firstChild);
        b.addEventListener('click', async () => {
          const im = body.querySelector('img'); if (!im) return;
          b.disabled = true; const old = b.textContent; b.textContent = 'Reading…';
          try {
            const blob = await (await fetch(im.currentSrc || im.src)).blob();
            const url = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });
            const r = await B.invoke('desk:ocrImage', url);
            if (r && r.ok && String(r.text).trim()) { const txt = String(r.text).trim(); showOut(txt); await navigator.clipboard.writeText(txt).catch(() => { }); say('Text copied'); }
            else say((r && r.error) || 'No text found in this image', 'err');
          } catch { say('Could not read this image', 'err'); }
          b.disabled = false; b.textContent = old;
        });
      }
      b.hidden = false;
    };
    new MutationObserver(addBtn).observe(body, { childList: true, subtree: true });
  }

  /* ---------- hotkey capture ---------- */
  const KEYNAME = c => /^Key[A-Z]$/.test(c) ? c.slice(3) : /^Digit\d$/.test(c) ? c.slice(5) : /^F\d{1,2}$/.test(c) ? c : ({ Space: 'Space', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Enter: 'Return', Backquote: '`', Minus: '-', Equal: '=', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Backslash: '\\' }[c] || '');
  function hotkeyInput(el, key, status) {
    el.value = kbd(S[key]);
    el.addEventListener('keydown', async e => {
      if (e.key === 'Tab') return;
      e.preventDefault();
      if (e.key === 'Escape') { el.blur(); return; }
      if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return;
      const name = KEYNAME(e.code), mods = [];
      if (e.ctrlKey || e.metaKey) mods.push('CommandOrControl'); if (e.altKey) mods.push('Alt'); if (e.shiftKey) mods.push('Shift');
      if (!name || !mods.length) { status.textContent = 'Use Ctrl, Alt or Shift plus a key'; status.className = 'dt-badge bad'; return; }
      const acc = [...mods, name].join('+');
      const r = await B.invoke('desk:testHotkey', acc).catch(() => ({ ok: false }));
      if (!r || !r.ok) { status.textContent = 'In use by another app'; status.className = 'dt-badge bad'; return; }
      S = await patch({ [key]: acc }); el.value = kbd(acc); status.textContent = 'Saved'; status.className = 'dt-badge ok';
    });
  }

  /* ---------- settings page: Desktop & privacy tools ---------- */
  const row = (id, title, small) => `<label class="set-row"><span><b>${title}</b><small>${small}</small></span><input type="checkbox" id="${id}" class="switch"></label>`;
  const sel = (id, title, small, opts) => `<label class="set-row"><span><b>${title}</b><small>${small}</small></span><select id="${id}">${opts.map(o => `<option value="${o[0]}">${o[1]}</option>`).join('')}</select></label>`;
  const CATS = [['secrets', 'Passwords, API keys, tokens, private keys'], ['financial', 'Card numbers, bank accounts, IBAN, UPI'], ['identity', 'Aadhaar, PAN, social security, ID numbers'], ['recovery', 'Wallet recovery phrases'], ['otp', 'One-time codes'], ['contact', 'Email addresses and phone numbers']];
  async function buildDesktopPanel() {
    const host = $('desktopHost'); if (!host) return;
    host.innerHTML = `
      <div class="sp-card"><h2>Automatic saving</h2><p class="sp-sub">Choose whether Copyit saves what you copy. Nothing is uploaded anywhere. Everything stays on this PC.</p>
        ${row('dtMonitor', 'Save what I copy automatically', 'Off by default. When on, every text and picture you copy is added to your history.')}
        ${row('dtSkipPM', 'Skip copies from password managers', 'Respects the Windows “do not store” flag that password managers set.')}
        ${row('dtSkipSens', 'Never auto-save sensitive clips', 'If a copy looks sensitive it is not saved automatically. You can still save it by hand.')}
        ${row('dtScreenSave', 'Keep text read from the screen', 'Adds text captured with the screen reader to your list.')}
      </div>
      <div class="sp-card"><h2>Sensitive content</h2><p class="sp-sub">Copyit checks each clip on this PC, blurs the ones that look sensitive and lets you reveal them with one click.</p>
        ${row('dtSens', 'Detect sensitive content', 'Turn this off to stop all checking. Nothing is blurred then.')}
        ${row('dtBlur', 'Blur sensitive clips', 'Shows a Reveal button on top of anything detected.')}
        <div class="dt-grid" id="dtCats">${CATS.map(c => `<label><input type="checkbox" class="switch" data-cat="${c[0]}"><span>${c[1]}</span></label>`).join('')}</div>
        ${row('dtScan', 'Also check pictures (reads text in images)', 'Reads each saved picture on this PC and blurs ID cards, cards and screenshots with secrets. Uses more battery.')}
        ${row('dtClickRev', 'Eye icon: click to reveal or hide a clip', 'Adds a Reveal button and an eye icon on every blurred clip. Click once to show it, again to hide it. Switch off to reveal clips by pointing at them instead.')}
        ${row('dtBlurAll', 'Privacy screen: blur every clip', 'Everything stays blurred until you point at it. Good for screen sharing.')}
        ${sel('dtClear', 'Clear the clipboard after copying a sensitive clip', 'Removes the copied secret from the Windows clipboard after a short time.', [[0, 'Never'], [15, 'After 15 seconds'], [30, 'After 30 seconds'], [60, 'After 1 minute'], [120, 'After 2 minutes']])}
        ${sel('dtTtl', 'Delete sensitive clips automatically', 'Pinned and starred clips are kept.', [[0, 'Never'], [10, 'After 10 minutes'], [60, 'After 1 hour'], [1440, 'After 1 day'], [10080, 'After 7 days']])}
        <div class="set-row nohover" style="display:block"><span><b>My own words to blur</b><small>One per line. Any clip containing one of these is treated as sensitive.</small></span><textarea id="dtCustom" class="dt-custom" spellcheck="false" placeholder="project-falcon&#10;client name"></textarea></div>
        <div class="dt-test" style="margin-top:10px"><b style="font-size:13px">Try it</b><textarea id="dtTry" placeholder="Paste or type something to see if Copyit would blur it"></textarea><div id="dtTryOut"></div></div>
      </div>
      <div class="sp-card"><h2>Screen privacy</h2><p class="sp-sub">Keep Copyit out of sight when others can see your screen.</p>
        ${row('dtHide', 'Hide Copyit from screenshots and screen sharing', 'Copyit windows show as a black box in screen recordings, Teams and Zoom shares.')}
        ${row('dtCover', 'Cover the window when I switch to another app', 'Blurs Copyit as soon as it loses focus. Click it to show again.')}
      </div>
      <div class="sp-card"><h2>Windows</h2><p class="sp-sub">How Copyit lives on your PC.</p>
        ${B.info.store
          ? `<div class="set-row nohover"><span><b>Start Copyit when I sign in to Windows</b><small>Windows controls this for Store apps. Open Startup apps and switch Copyit on or off.</small></span><button type="button" class="btn sm" id="dtStartup">Open Startup apps</button></div>
             ${row('dtAuto', 'I turned Copyit on in Startup apps', 'Tells Copyit to start quietly in the tray instead of opening a window.')}`
          : row('dtAuto', 'Start Copyit when I sign in to Windows', 'Starts quietly in the tray. Off by default.')}
        ${row('dtTray', 'Keep running in the tray when I close the window', 'Needed for shortcuts and automatic saving to keep working.')}
        ${row('dtTop', 'Keep the side panel on top of other windows', 'The side panel docks to the right edge of your screen.')}
        <div class="set-row nohover"><span><b>Quick panel shortcut <span class="dt-badge" id="hk1s"></span></b><small>Opens the small Copyit panel from anywhere. Click the box and press a new shortcut.</small></span><input class="hk" id="hk1" readonly></div>
        <div class="set-row nohover"><span><b>Copy text from screen shortcut <span class="dt-badge" id="hk2s"></span></b><small>Drag a box over any text on screen to copy it.</small></span><input class="hk" id="hk2" readonly></div>
      </div>
      <div class="sp-card"><h2>Capture studio and floating window</h2><p class="sp-sub">Screenshots, screen recording and the small floating Copyit. Open them from the tray icon or with these shortcuts.</p>
        ${row('dtCapHist', 'Add screenshots to my Copyit list', 'Every screenshot is also saved as a clip you can search and copy later.')}
        ${row('dtCapClip', 'Copy each screenshot to the clipboard', 'Ready to paste into chat, mail or a document.')}
        ${row('dtCapHide', 'Hide Copyit while taking a screenshot', 'Copyit windows step out of the way for a moment so they are not in the picture.')}
        <div class="set-row nohover"><span><b>Save screenshots and recordings in</b><small id="dtCapDirTxt">…</small></span><span style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn sm" id="dtCapPick">Change folder</button><button type="button" class="btn sm" id="dtCapOpen">Open</button></span></div>
        <div class="set-row nohover"><span><b>Floating window shortcut <span class="dt-badge" id="hk3s"></span></b><small>Shows or hides the small floating Copyit.</small></span><input class="hk" id="hk3" readonly></div>
        <div class="set-row nohover"><span><b>Screenshot shortcut <span class="dt-badge" id="hk4s"></span></b><small>Drag a box to save a picture of that part of the screen.</small></span><input class="hk" id="hk4" readonly></div>
        <div class="set-row nohover"><span><b>Start or stop recording shortcut <span class="dt-badge" id="hk5s"></span></b><small>Records the screen with your last chosen settings.</small></span><input class="hk" id="hk5" readonly></div>
        <div class="dt-btns" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><button type="button" class="btn sm" id="dtOpenStudio">Open Capture Studio</button><button type="button" class="btn sm" id="dtOpenFloat">Open floating Copyit</button></div>
      </div>
      <div class="sp-card"><h2>Your data</h2><p class="sp-sub">Copyit has no account, no server and no tracking. Your clips live in this folder:</p>
        <p class="dt-path" id="dtPath">…</p><p class="dt-note" id="dtSize"></p>
        <div class="dt-btns" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><button type="button" class="btn sm" id="dtOpen">Open data folder</button><button type="button" class="btn danger-btn sm" id="dtWipe">Delete all Copyit data from this PC</button></div>
      </div>`;
    const s = await load(); S = s;
    const bind = (id, key, inv) => { const el = $(id); el.checked = inv ? !s[key] : !!s[key]; el.addEventListener('change', async () => { S = await patch({ [key]: inv ? !el.checked : el.checked }); sync(); }); };
    bind('dtMonitor', 'monitor'); bind('dtSkipPM', 'skipPM'); bind('dtSkipSens', 'skipSensitive'); bind('dtScreenSave', 'saveScreenText');
    bind('dtSens', 'sensDetect'); bind('dtBlur', 'blur'); bind('dtClickRev', 'clickReveal'); bind('dtCapHist', 'capHistory'); bind('dtCapClip', 'capClipboard'); bind('dtCapHide', 'capHideSelf'); bind('dtScan', 'scanImages'); bind('dtBlurAll', 'blurAll');
    bind('dtHide', 'hideFromCapture'); bind('dtCover', 'blurOnUnfocus'); bind('dtAuto', 'autostart'); bind('dtTray', 'closeToTray'); bind('dtTop', 'panelOnTop');
    $('dtClear').value = String(s.clearAfter); $('dtClear').addEventListener('change', async e => { S = await patch({ clearAfter: +e.target.value }); });
    $('dtTtl').value = String(s.sensTtl); $('dtTtl').addEventListener('change', async e => { S = await patch({ sensTtl: +e.target.value }); });
    document.querySelectorAll('#dtCats [data-cat]').forEach(c => { c.checked = (s.sensCats || DEFAULT_SETTINGS.sensCats)[c.dataset.cat] !== false && !!(s.sensCats || DEFAULT_SETTINGS.sensCats)[c.dataset.cat]; c.addEventListener('change', async () => { const cur = await load(); S = await patch({ sensCats: { ...DEFAULT_SETTINGS.sensCats, ...(cur.sensCats || {}), [c.dataset.cat]: c.checked } }); tryIt(); }); });
    const reDisable = () => { const off = !$('dtSens').checked; document.querySelectorAll('#dtCats, #dtBlur, #dtScan, #dtClear, #dtTtl, #dtCustom').forEach(n => { const r = n.closest('.set-row') || n; r.style.opacity = off ? .45 : ''; r.style.pointerEvents = off ? 'none' : ''; }); };
    $('dtSens').addEventListener('change', reDisable); reDisable();
    const customEl = $('dtCustom'); customEl.value = (s.sensCustomRaw || []).join('\n');
    customEl.addEventListener('change', async () => { const raw = customEl.value.split('\n').map(x => x.trim()).filter(Boolean).slice(0, 50); S = await patch({ sensCustomRaw: raw, sensCustom: raw.map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }); tryIt(); });
    function tryIt() { const t = $('dtTry').value, out = $('dtTryOut'); if (!t.trim()) { out.innerHTML = ''; return; } const lab = Lib.sensitiveOf(t); out.innerHTML = lab ? `<span class="dt-result hit">Would be blurred: ${esc(lab)}</span>` : '<span class="dt-result ok">Looks safe. Would not be blurred.</span>'; }
    $('dtTry').addEventListener('input', tryIt);
    hotkeyInput($('hk1'), 'hotkey', $('hk1s')); hotkeyInput($('hk2'), 'ocrHotkey', $('hk2s'));
    hotkeyInput($('hk3'), 'floatHotkey', $('hk3s')); hotkeyInput($('hk4'), 'shotHotkey', $('hk4s')); hotkeyInput($('hk5'), 'recHotkey', $('hk5s'));
    const dirTxt = async () => { const d = await B.invoke('cap:dirs').catch(() => null); $('dtCapDirTxt').textContent = d ? `Pictures: ${d.pictures}   Videos: ${d.videos}` : ''; };
    dirTxt();
    $('dtCapPick').addEventListener('click', async () => { const r = await B.invoke('cap:pickDir').catch(() => null); if (r && r.ok) { S = await patch({ capDir: r.dir }); dirTxt(); } });
    $('dtCapOpen').addEventListener('click', () => B.invoke('cap:openFolder'));
    $('dtOpenStudio').addEventListener('click', () => B.invoke('cap:openStudio'));
    $('dtOpenFloat').addEventListener('click', () => B.invoke('cmp:open'));
    const st = await B.invoke('desk:status').catch(() => null);
    if (st) {
      $('dtPath').textContent = st.dataDir; $('dtSize').textContent = `Using ${(st.store / 1048576).toFixed(1)} MB. Version ${st.version}.`;
      const b1 = $('hk1s'), b2 = $('hk2s');
      for (const [id, k] of [['hk3s', 'float'], ['hk4s', 'shot'], ['hk5s', 'rec']]) { const b = $(id); b.textContent = st.hotkeys[k] ? 'Active' : 'Not active'; b.className = 'dt-badge ' + (st.hotkeys[k] ? 'ok' : 'bad'); }
      b1.textContent = st.hotkeys.popup ? 'Active' : 'Not active'; b1.className = 'dt-badge ' + (st.hotkeys.popup ? 'ok' : 'bad');
      b2.textContent = st.hotkeys.ocr ? 'Active' : 'Not active'; b2.className = 'dt-badge ' + (st.hotkeys.ocr ? 'ok' : 'bad');
    }
    $('dtOpen').addEventListener('click', () => B.invoke('desk:openDataFolder'));
    $('dtStartup')?.addEventListener('click', () => B.invoke('desk:openStartupSettings'));
    $('dtWipe').addEventListener('click', async () => {
      if (!confirm('Delete every clip, image, setting and folder that Copyit stores on this PC? This cannot be undone.')) return;
      if (!confirm('Last check: really delete all Copyit data?')) return;
      await B.invoke('desk:wipeAll');
    });
    function sync() { reDisable(); }
  }
  if (isSet) buildDesktopPanel();

  /* ---------- tray quick panel: close button, keep-open pin, float button. The whole header drags the window. ---------- */
  if (B.info.kind === 'popup') {
    const mk = (id, title, svg, fn) => { const b = document.createElement('button'); b.id = id; b.type = 'button'; b.className = 'ib lg winbtn'; b.title = title; b.setAttribute('aria-label', title); b.innerHTML = `<svg class="i" viewBox="0 0 24 24">${svg}</svg>`; b.addEventListener('click', fn); return b; };
    const tools = document.querySelector('.top .tools');
    if (tools && !$('winClose')) {
      const pin = mk('winPin', 'Keep this panel open', '<path d="M9 4h6l-1 6 3 3H7l3-3-1-6zM12 13v7"/>', async () => { const r = await B.invoke('desk:popupPin').catch(() => null); pin.classList.toggle('on', !!(r && r.pinned)); pin.title = r && r.pinned ? 'Panel stays open (click to let it close on its own)' : 'Keep this panel open'; });
      const fl = mk('winFloat', 'Open the small floating Copyit', '<rect x="4" y="7" width="12" height="10" rx="2"/><path d="M19 5v4M17 7h4"/>', () => B.invoke('cmp:open'));
      const cl = mk('winClose', 'Close (Copyit keeps running in the tray)', '<path d="M6 6l12 12M18 6L6 18"/>', () => B.invoke('win:closeSelf'));
      cl.classList.add('winclose'); tools.append(fl, pin, cl);
    }
    addEventListener('keydown', e => { if (e.key === 'Escape') B.invoke('win:closeSelf'); });
  }

  /* ---------- first run ---------- */
  async function welcome() {
    const s = await load(); if (s.firstRunDone) return;
    const d = document.createElement('dialog'); d.id = 'welcomeDlg';
    d.innerHTML = `<h2>Welcome to Copyit</h2><p>Your private clipboard history for Windows. Everything stays on this PC. Pick how you want to start. You can change all of this later in Settings.</p>
      <div class="pt-row"><span><b>Save what I copy automatically</b><small>Off keeps Copyit manual: you press Save clipboard or Ctrl+V here.</small></span><input type="checkbox" class="switch" id="wMon"></div>
      <div class="pt-row"><span><b>Blur sensitive clips</b><small>Passwords, cards, IDs and keys are hidden until you press Reveal.</small></span><input type="checkbox" class="switch" id="wBlur" checked></div>
      <div class="pt-row"><span><b>Start with Windows</b><small>Opens quietly in the tray when you sign in.</small></span><input type="checkbox" class="switch" id="wAuto"></div>
      <div class="dlg-foot"><span class="spacer"></span><button type="button" class="btn primary sm" id="wGo">Get started</button></div>`;
    document.body.append(d); d.showModal();
    $('wGo').addEventListener('click', async () => { await patch({ monitor: $('wMon').checked, blur: $('wBlur').checked, sensDetect: true, autostart: $('wAuto').checked, firstRunDone: true }); d.close(); d.remove(); });
    d.addEventListener('cancel', async () => { await patch({ firstRunDone: true }); });
  }
  if (isDash) setTimeout(welcome, 900);
})();
