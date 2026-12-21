/* Copyit settings page: category navigation, back button, small helpers. The settings themselves are wired in app.js. */
(() => {
  const $ = id => document.getElementById(id);
  const TITLES = { general: 'General', tools: 'Capture tools', privacy: 'Privacy & security', desktop: 'Desktop & privacy tools', storage: 'Storage & clean-up', backup: 'Import & export', danger: 'Danger zone', about: 'About Copyit' };
  const side = $('spSide'), scrim = $('spScrim'), menu = $('spMenu');
  const closeNav = () => { side.classList.remove('open'); scrim.hidden = true; menu.setAttribute('aria-expanded', 'false'); };
  const openNav = () => { side.classList.add('open'); scrim.hidden = false; menu.setAttribute('aria-expanded', 'true'); };
  function show(cat) {
    if (!TITLES[cat]) cat = 'general';
    document.querySelectorAll('.sp-panel').forEach(p => { p.hidden = p.dataset.panel !== cat; });
    document.querySelectorAll('.sp-nav a[data-cat]').forEach(a => { const on = a.dataset.cat === cat; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    $('spTitle').textContent = TITLES[cat];
    document.title = TITLES[cat] + ' · Copyit Settings';
    const m = document.querySelector('.sp-main'); if (m) m.scrollTop = 0; window.scrollTo(0, 0);
    closeNav();
  }
  addEventListener('hashchange', () => show(location.hash.slice(1)));
  menu.addEventListener('click', () => side.classList.contains('open') ? closeNav() : openNav());
  scrim.addEventListener('click', closeNav);
  addEventListener('keydown', e => { if (e.key === 'Escape') closeNav(); });
  try { const v = chrome.runtime.getManifest().version; $('spVer').textContent = 'v' + v; $('aboutVer').textContent = v; } catch { }
  $('copyMail').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText('socialmania99@gmail.com'); $('copyMail').textContent = 'Copied'; setTimeout(() => { $('copyMail').textContent = 'Copy email'; }, 1500); } catch { $('copyMail').textContent = 'Copy failed'; }
  });
  (async () => {
    const t = $('tgPanel'); if (!t) return;
    const get = async () => ((await chrome.storage.local.get(CopyitLib.SETTINGS))[CopyitLib.SETTINGS]) || {};
    t.checked = !!(await get()).sidePanel;
    t.addEventListener('change', async () => { const s = await get(); s.sidePanel = t.checked; await chrome.storage.local.set({ [CopyitLib.SETTINGS]: s }); });
  })();
  show(location.hash.slice(1));
})();
/* theme colour: ten gradient swatches. The chosen gradient colours buttons, active chips and highlights; backgrounds stay plain white or black. */
(() => {
  const T = window.CopyitTheme, host = document.getElementById('themeSw'); if (!T || !host) return;
  const THEMES = [
    ['Ruby', '#ef4444', '#a4161a'], ['Sunset', '#ffb347', '#ff4f9a'], ['Mint', '#14b8a6', '#4ade80'], ['Ocean', '#4f86f7', '#1e3a8a'],
    ['Sky', '#9cc3ff', '#5b9bff'], ['Violet', '#a855f7', '#ec4899'], ['Lime', '#22c55e', '#f5d90a'], ['Amber', '#fbbf24', '#f59e0b'],
    ['Flame', '#fb923c', '#dc2626'], ['Cyan', '#22d3ee', '#3b82f6'], ['Mono', '#1c1c1f', '#9a9aa2', true]
  ];
  const cur = () => { const g = T.gget(); return g ? THEMES.findIndex(t => g.stops[0] === t[1] && g.stops[1] === t[2]) : -1; };
  const paint = () => {
    const sel = cur();
    host.innerHTML = THEMES.map((t, i) => `<button type="button" role="radio" aria-checked="${i === sel}" class="${i === sel ? 'on' : ''}" data-i="${i}" title="${t[0]}" aria-label="${t[0]}" style="background:linear-gradient(180deg,${t[1]},${t[2]})"></button>`).join('');
  };
  host.addEventListener('click', e => {
    const b = e.target.closest('button[data-i]'); if (!b) return;
    const t = THEMES[+b.dataset.i];
    if (b.classList.contains('on')) { T.gset(null); T.set(''); } else { T.gset({ stops: [t[1], t[2]], style: 'linear', angle: 180, raw: !!t[3] }); T.set(''); }
    paint();
  });
  paint();
  addEventListener('storage', paint);
})();
