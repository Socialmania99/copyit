/* Copyit for Windows: quick tools (popup dropdown and Settings > Capture tools).
   Replaces the browser "page tools". Everything here is optional and can be switched off. */
(() => {
  const { SETTINGS, DEFAULT_SETTINGS } = CopyitLib;
  const B = window.copyitBridge;
  const load = async () => ({ ...DEFAULT_SETTINGS, ...((await chrome.storage.local.get(SETTINGS))[SETTINGS] || {}) });
  const patch = async p => { const s = await load(); await chrome.storage.local.set({ [SETTINGS]: { ...s, ...p } }); };
  const kbd = a => String(a || '').replace('CommandOrControl', 'Ctrl').replace(/\+/g, ' + ');

  function body() {
    return `
      <div class="pt-row"><span><b>Save what I copy automatically</b><small>Off by default. When on, Copyit keeps a history of everything you copy on this PC. Copies from password managers are skipped.</small></span><input type="checkbox" class="switch" id="tgMonitor" aria-label="Save what I copy automatically"></div>
      <div class="pt-sep"></div>
      <div class="pt-row"><span><b>Copy text from screen</b><small id="ocrHint">Drag a box over any text on screen, images and videos too. It is read on this PC.</small></span><button type="button" class="btn sm" id="btnOcr">Capture</button></div>
      <div class="pt-sep"></div>
      <div class="pt-row"><span><b>Privacy screen</b><small>Blur every clip until you hover over it. Handy when sharing your screen.</small></span><input type="checkbox" class="switch" id="tgBlurAll" aria-label="Privacy screen"></div>
      <p class="tool-note" id="toolNote" hidden></p>`;
  }
  function build(popup) {
    const el = document.createElement(popup ? 'div' : 'section');
    if (popup) {
      el.className = 'ptbar';
      el.innerHTML = `<button type="button" class="ptbtn" id="ptBtn" aria-haspopup="true" aria-expanded="false" title="Tools"><svg class="i" viewBox="0 0 24 24"><path d="M14.7 6.3a4 4 0 0 0-5 5L4 17l3 3 5.7-5.7a4 4 0 0 0 5-5l-2.4 2.4-2.2-.6-.6-2.2z"/></svg><span class="ptl">Tools</span><span class="pts" id="toolsCount">off</span></button><div class="ptpop" id="ptPop" hidden>${body()}</div>`;
    } else {
      el.className = 'tools';
      el.innerHTML = `<h3 class="tt">Capture tools</h3>${body()}`;
    }
    return el;
  }
  async function wire(el) {
    const q = s => el.querySelector(s), note = q('#toolNote');
    const say = t => { note.textContent = t || ''; note.hidden = !t; };
    const paint = s => {
      q('#tgMonitor').checked = !!s.monitor; q('#tgBlurAll').checked = !!s.blurAll;
      q('#ocrHint').textContent = `Drag a box over any text on screen (${kbd(s.ocrHotkey)}). Images and videos too. Read on this PC.`;
      const n = (s.monitor ? 1 : 0) + (s.blurAll ? 1 : 0), c = q('#toolsCount'); if (c) { c.textContent = n ? `${n} on` : 'off'; c.classList.toggle('on', !!n); }
    };
    paint(await load());
    q('#tgMonitor').addEventListener('change', async e => { say(''); await patch({ monitor: e.target.checked }); paint(await load()); });
    q('#tgBlurAll').addEventListener('change', async e => { await patch({ blurAll: e.target.checked }); paint(await load()); });
    q('#btnOcr').addEventListener('click', async () => { say(''); try { await B.invoke('desk:ocrScreen'); } catch (err) { say('Could not start the screen reader.'); } });
    const btn = q('#ptBtn'), pop = q('#ptPop');
    if (btn) {
      const shut = () => { pop.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
      btn.addEventListener('click', e => { e.stopPropagation(); pop.hidden = !pop.hidden; btn.setAttribute('aria-expanded', String(!pop.hidden)); });
      document.addEventListener('click', e => { if (!pop.hidden && !el.contains(e.target)) shut(); });
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && !pop.hidden) { shut(); btn.focus(); } });
    }
    chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch[SETTINGS]) load().then(paint); });
  }
  function mount() {
    const pop = document.body.classList.contains('popup');
    const host = document.getElementById('toolsHost');
    if (!host) return;
    const el = build(pop); host.append(el); wire(el);
  }
  mount();
})();
