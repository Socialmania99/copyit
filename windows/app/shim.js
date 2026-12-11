/* Copyit for Windows: chrome.* compatibility layer.
   The extension UI is used unchanged. It talks to chrome.storage / runtime / tabs / windows; this file answers those calls
   from the desktop app. Runs first on every Copyit page (injected by the copyit:// protocol). */
(() => {
  'use strict';
  const B = window.copyitBridge;
  if (!B || (window.chrome && window.chrome.runtime && window.chrome.runtime.id)) return;
  const info = B.info || {};
  const ORIGIN = 'copyit://app/';

  /* sensitive-content settings are read synchronously by lib.js, so keep them in a global */
  const SETTINGS_KEY = 'copyitSettings';
  const applySens = s => { s = s || {}; window.__copyitSens = { enabled: s.sensDetect !== false, cats: s.sensCats || undefined, custom: s.sensCustom || [] }; };
  applySens(info.settings);

  const dual = impl => (...args) => {                    // callback style or promise style, like chrome.*
    const last = args[args.length - 1];
    if (typeof last === 'function') { const f = args.pop(); impl(...args).then(r => f(r), () => f()); return undefined; }
    return impl(...args);
  };
  const event = () => { const set = new Set(); return { addListener: f => set.add(f), removeListener: f => set.delete(f), hasListener: f => set.has(f), _set: set }; };

  /* ---- storage ---- */
  const area = name => ({
    get: dual(keys => B.invoke('st:get', name, keys == null ? null : keys)),
    set: dual(items => B.invoke('st:set', name, items)),
    remove: dual(keys => B.invoke('st:remove', name, keys)),
    clear: dual(() => B.invoke('st:clear', name)),
    getBytesInUse: dual(() => B.invoke('st:bytes'))
  });
  const onChanged = event();
  B.on('st:changed', (changes, areaName) => {
    if (areaName === 'local' && changes && changes[SETTINGS_KEY]) applySens(changes[SETTINGS_KEY].newValue);
    onChanged._set.forEach(f => { try { f(changes, areaName); } catch (e) { console.error(e); } });
  });

  /* ---- runtime messaging ---- */
  const onMessage = event();
  B.on('rt:msg', (id, msg, sender) => {
    let answered = false, wait = false;
    const respond = r => { if (answered) return; answered = true; B.invoke('rt:reply', id, r, false); };
    onMessage._set.forEach(f => { try { if (f(msg, sender, respond) === true) wait = true; } catch (e) { console.error(e); } });
    if (!wait && !answered) { answered = true; B.invoke('rt:reply', id, undefined, true); }
  });
  const runtime = {
    id: 'copyit-desktop',
    getURL: p => ORIGIN + String(p || '').replace(/^\/+/, ''),
    getManifest: () => ({ name: 'Copyit', version: info.version || '0.0.0', manifest_version: 3 }),
    sendMessage: dual(msg => B.invoke('rt:send', msg)),
    onMessage,
    lastError: undefined
  };

  /* ---- tabs / windows: the desktop app has one main window plus small helper windows ---- */
  const tabs = {
    create: dual(async opts => {
      const url = String((opts && opts.url) || '');
      if (/^blob:/i.test(url)) { window.open(url, '_blank'); return {}; }
      return B.invoke('tabs:create', { url });
    }),
    query: dual(q => B.invoke('tabs:query', q || {})),
    get: dual(id => B.invoke('tabs:get', id)),
    update: dual((id, props) => B.invoke('tabs:update', id, props || {})),
    getCurrent: dual(() => B.invoke('tabs:getCurrent'))
  };
  const windows = {
    create: dual(opts => B.invoke('win:create', opts || {})),
    getCurrent: dual(() => B.invoke('win:getCurrent')),
    update: dual((id, props) => B.invoke('win:update', id, props || {}))
  };
  const sidePanel = { open: dual(() => B.invoke('panel:open')), setPanelBehavior: dual(async () => { }) };
  const yes = dual(async () => true);
  const permissions = { contains: yes, request: yes, remove: yes, onAdded: event(), onRemoved: event() };
  const declarativeNetRequest = { updateSessionRules: dual(o => B.invoke('dnr:update', o || {})) };

  window.chrome = {
    storage: { local: area('local'), session: area('session'), onChanged },
    runtime, tabs, windows, sidePanel, permissions, declarativeNetRequest,
    action: { setBadgeText() { }, setBadgeBackgroundColor() { }, setPopup() { } }
  };
  // popup-style windows close themselves; the main window just stays (it hides to the tray only through the close button)
  window.close = () => { B.invoke('win:closeSelf').catch(() => { }); };
})();
