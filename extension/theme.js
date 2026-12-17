/* Copyit colour theme. Loaded first on every extension page, so the colours are in place before anything is drawn.
   A theme only colours buttons, tabs and highlights. Page backgrounds stay plain white (light) or black (dark).
   The chosen theme id is kept in localStorage (shared by every Copyit page) and mirrored to chrome.storage.local. */
(() => {
  const KEY = 'copyitTheme', DEFAULT = 'ocean', root = document.documentElement;
  const THEMES = [
    { id: 'ruby',   name: 'Ruby',   g: ['#ff5a5a', '#d93c43', '#b3262e'], on: '#fff' },
    { id: 'sunset', name: 'Sunset', g: ['#ffd15c', '#ff8fa0', '#ff55d0'], on: '#2b1030' },
    { id: 'mint',   name: 'Mint',   g: ['#5ae8c3', '#36bfa8', '#1f9e91'], on: '#05302c' },
    { id: 'ocean',  name: 'Ocean',  g: ['#4aa5d6', '#2f6aa8', '#1f2a7a'], on: '#fff' },
    { id: 'sky',    name: 'Sky',    g: ['#a9d8ff', '#86aeff', '#6a8dff'], on: '#0e1b4d' },
    { id: 'orchid', name: 'Orchid', g: ['#9b45f5', '#c04fd0', '#f25aa8'], on: '#fff' },
    { id: 'lime',   name: 'Lime',   g: ['#3fb95f', '#9fd55a', '#f0f550'], on: '#10300f' },
    { id: 'honey',  name: 'Honey',  g: ['#ffd04d', '#fcb853', '#f9a15a'], on: '#3b2300' },
    { id: 'flame',  name: 'Flame',  g: ['#ffa63d', '#f56a22', '#e8190a'], on: '#fff' },
    { id: 'aqua',   name: 'Aqua',   g: ['#5af5ff', '#52d5ff', '#4ab8ff'], on: '#052b3a' },
    { id: 'mono',   name: 'Mono',   g: ['#5a5a5a', '#2b2b2b', '#0b0b0b'], on: '#fff' }
  ];
  const ok = id => THEMES.some(t => t.id === id);
  const get = () => { try { const v = localStorage.getItem(KEY); return ok(v) ? v : DEFAULT; } catch { return DEFAULT; } };
  function apply(id) { id = ok(id) ? id : get(); root.dataset.theme = id; return true; }
  function set(id) {
    if (!ok(id)) id = DEFAULT;
    try { localStorage.setItem(KEY, id); } catch { }
    try { chrome.storage.local.set({ [KEY]: id }); } catch { }
    apply(id);
  }
  window.CopyitTheme = { THEMES, get, set, apply };
  /* earlier versions kept a custom accent colour or gradient: those are retired, so clear them */
  try { localStorage.removeItem('copyitAccent'); localStorage.removeItem('copyitGrad'); } catch { }
  try { chrome.storage.local.remove(['copyitAccent', 'copyitGrad']); } catch { }
  apply(get());
  addEventListener('storage', e => { if (e.key === KEY) apply(get()); });
  try {
    chrome.storage.local.get(KEY).then(r => {
      const v = r[KEY];
      if (ok(v) && v !== get()) { try { localStorage.setItem(KEY, v); } catch { } apply(v); }
    });
  } catch { }
})();
