/* Copyit settings page: category navigation, back button, small helpers. The settings themselves are wired in app.js. */
(() => {
  const $ = id => document.getElementById(id);
  const TITLES = { general: 'General', tools: 'Page tools', privacy: 'Privacy & security', storage: 'Storage & clean-up', backup: 'Import & export', danger: 'Danger zone', about: 'About Copyit' };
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
/* theme colour: preset swatches */
(() => {
  const T = window.CopyitTheme, row = document.getElementById('thmRow'); if (!T || !row) return;
  const P = [['aurora','Blue','#4a8dff','#2a45d8'],['ruby','Ruby','#ff5a5a','#b3262e'],['sunset','Sunset','#ffd15c','#ff55d0'],['mint','Mint','#5ae8c3','#1f9e91'],['ocean','Ocean','#4aa5d6','#1f2a7a'],['sky','Sky','#a9d8ff','#6a8dff'],['orchid','Orchid','#9b45f5','#f25aa8'],['lime','Lime','#3fb95f','#f0f550'],['honey','Honey','#ffd04d','#f9a15a'],['flame','Flame','#ffa63d','#e8190a'],['aqua','Aqua','#5af5ff','#4ab8ff'],['graphite','Graphite','#e4e6ee','#15161b']];
  row.innerHTML = P.map(([k, n, a, b]) => `<button type="button" role="radio" data-p="${k}" title="${n}" aria-label="${n}" style="--a:${a};--b:${b}"><svg class="i ck" viewBox="0 0 24 24"><path d="M5 12.5l4.500 4.500L19 7.500"/></svg></button>`).join('');
  const mark = () => row.querySelectorAll('button').forEach(b => { const on = b.dataset.p === T.getPreset(); b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); });
  row.addEventListener('click', e => { const b = e.target.closest('button[data-p]'); if (b) { T.setPreset(b.dataset.p); mark(); } });
  mark();
})();
/* gradient angle slider (0 to 180 degrees) */
(() => {
  const T = window.CopyitTheme, r = document.getElementById('angRange'), o = document.getElementById('angOut'), z = document.getElementById('angReset'); if (!T || !r) return;
  const paint = a => { r.value = a; o.textContent = a + '°'; r.setAttribute('aria-valuenow', a); r.style.setProperty('--fill', (a / 180 * 100) + '%'); };
  paint(T.getAngle());
  r.addEventListener('input', () => paint(T.setAngle(r.value)));
  z.addEventListener('click', () => paint(T.setAngle(T.DEFAULT_ANGLE)));
  addEventListener('copyit-angle', () => paint(T.getAngle()));
  addEventListener('storage', e => { if (e.key === 'copyitAngle') paint(T.getAngle()); });
})();
