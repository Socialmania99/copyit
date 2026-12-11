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
/* custom colour: build a background gradient (2 colours), pick a style and angle; the accent follows the strongest colour */
(() => {
  const T = window.CopyitTheme, $ = id => document.getElementById(id); if (!T || !$('gp')) return;
  const SW = ['#111111', '#ffffff', '#8a8a8a', '#ee2233', '#c726d9', '#2b46f0', '#14a7e8', '#12b865', '#5cf021', '#ffd91a', '#f26a1b'];
  const STY = [['linear', 'Linear'], ['diagonal', 'Diagonal']];
  const DEF = { stops: ['#1f2147', '#13a8e8'], style: 'linear', angle: 178 };
  let g = JSON.parse(JSON.stringify(T.gget() || DEF)), sel = 0;
  if (g.stops.length > 2) g.stops = [g.stops[0], g.stops[g.stops.length - 1]];
  if (g.style !== 'diagonal') g.style = 'linear';
  const hsv = hex => { const [r, gg, b] = T.hex2rgb(hex), mx = Math.max(r, gg, b) / 255, mn = Math.min(r, gg, b) / 255, [h] = T.rgb2hsl([r, gg, b]); return [h, mx ? (mx - mn) / mx * 100 : 0, mx * 100]; };
  const hex = (h, s, v) => { s /= 100; v /= 100; const l = v * (1 - s / 2), sl = l === 0 || l === 1 ? 0 : (v - l) / Math.min(l, 1 - l); return T.toHex(T.hsl2rgb(h, sl, l)); };
  const saved = () => { T.gset(g); const acc = g.stops.map(x => ({ x, s: hsv(x) })).sort((a, b) => (b.s[1] * Math.min(1, b.s[2] / 50)) - (a.s[1] * Math.min(1, a.s[2] / 50)))[0].x; T.set(acc); };
  function render(save) {
    const cur = g.stops[sel], [h, s, v] = hsv(cur);
    $('gpStops').innerHTML = g.stops.map((c, i) => `<span class="gp-st${i === sel ? ' on' : ''}"><button type="button" data-i="${i}" style="background:${c}" aria-label="Colour ${i + 1} ${c}"></button></span>`).join('');
    $('gpStyles').innerHTML = STY.map(([k, n]) => `<button type="button" data-st="${k}" class="${g.style === k ? 'on' : ''}" style="background:${T.gradCss({ ...g, style: k })}"><span>${n}</span></button>`).join('');
    $('gpH').value = h; $('gpS').value = s; $('gpV').value = v;
    $('gpH').style.setProperty('--sl', 'linear-gradient(90deg,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)');
    $('gpS').style.setProperty('--sl', `linear-gradient(90deg,${hex(h, 0, v)},${hex(h, 100, v)})`);
    $('gpV').style.setProperty('--sl', `linear-gradient(90deg,#000,${hex(h, s, 100)})`);
    $('gpHex').value = cur; $('gpChip').style.background = cur;
    $('gpAngle').value = g.angle; $('gpAngleV').textContent = g.angle + '°'; $('gpAngle').disabled = g.style !== 'linear';
    document.querySelectorAll('#gpSw button').forEach(b => b.classList.toggle('on', b.dataset.c === cur));
    if (save) saved();
  }
  const setCur = c => { g.stops[sel] = c; render(true); };
  $('gpSw').innerHTML = SW.map(c => `<button type="button" data-c="${c}" style="background:${c}" title="${c}" aria-label="${c}"></button>`).join('');
  $('gpSw').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setCur(b.dataset.c); });
  $('gpStops').addEventListener('click', e => {
    const b = e.target.closest('button[data-i]'); if (b) { sel = +b.dataset.i; render(false); }
  });
  $('gpStyles').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { g.style = b.dataset.st; render(true); } });
  const slide = () => setCur(hex(+$('gpH').value, +$('gpS').value, +$('gpV').value));
  ['gpH', 'gpS', 'gpV'].forEach(id => $(id).addEventListener('input', slide));
  $('gpHex').addEventListener('input', e => { let v = e.target.value.trim(); if (v[0] !== '#') v = '#' + v; if (/^#[0-9a-f]{6}$/i.test(v)) { g.stops[sel] = v.toLowerCase(); const keep = e.target; render(true); keep.focus(); keep.value = v; } });
  $('gpAngle').addEventListener('input', e => { g.angle = +e.target.value; render(true); });
  $('gpSwap').addEventListener('click', () => { g.stops.reverse(); sel = g.stops.length - 1 - sel; render(true); });
  $('gpReset').addEventListener('click', () => { T.gset(null); T.set(''); g = JSON.parse(JSON.stringify(DEF)); sel = 0; render(false); });
  render(false);
})();
