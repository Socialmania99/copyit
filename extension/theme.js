/* Copyit custom accent colour. Loaded first on every extension page; applies the saved colour and follows changes live. */
(() => {
  const KEY = 'copyitAccent', root = document.documentElement;
  const hex2rgb = h => { h = h.replace('#', ''); if (h.length === 3) h = [...h].map(c => c + c).join(''); const n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const rgb2hsl = ([r, g, b]) => { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l = (mx + mn) / 2; let h = 0, s = 0; if (d) { s = d / (1 - Math.abs(2 * l - 1)); h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; if (h < 0) h += 360; } return [h, s, l]; };
  const hsl2rgb = (h, s, l) => { const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(h / 60 % 2 - 1)), m = l - c / 2; const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]; return [r, g, b].map(v => Math.round((v + m) * 255)); };
  const toHex = a => '#' + a.map(v => v.toString(16).padStart(2, '0')).join('');
  const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
  const VARS = ['--grad', '--acc-l', '--accent-soft', '--accent-rgb', '--g1', '--g2', '--g3', '--b1', '--b2', '--b3', '--on', '--hover'];
  function apply(hex) {
    VARS.forEach(v => root.style.removeProperty(v));
    if (!/^#[0-9a-f]{6}$/i.test(hex || '')) { if (root.dataset.theme === 'custom') delete root.dataset.theme; if (gget()) applyGrad(gget()); return false; }
    const base = hex2rgb(hex), [h, s0, l0] = rgb2hsl(base), s = Math.max(s0, .35);
    const mk = l => toHex(hsl2rgb(h, s, Math.min(.95, Math.max(.05, l))));
    const ink = mk(Math.min(l0, .42)), soft = mk(Math.max(l0, .7)), g2 = toHex(base), g1 = mk(l0 + .12), g3 = mk(l0 - .12);
    const st = (k, v) => root.style.setProperty(k, v);
    st('--acc-l', ink); st('--accent-soft', soft); st('--accent-rgb', hsl2rgb(h, s, Math.min(l0, .42)).join(','));
    st('--g1', g1); st('--g2', g2); st('--g3', g3); st('--b1', g1); st('--b2', g2); st('--b3', soft);
    st('--on', lum(base) > .5 ? '#14161d' : '#fff'); st('--hover', `rgba(${base.join(',')},.12)`);
    root.dataset.theme = 'custom';
    if (gget()) applyGrad(gget());
    return true;
  }
  const get = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
  const set = hex => {
    try { hex ? localStorage.setItem(KEY, hex) : localStorage.removeItem(KEY); } catch { }
    try { chrome.storage.local.set({ [KEY]: hex || '' }); } catch { }
    apply(hex);
  };
  /* button / component gradient: { stops:[hex,hex], style:'linear|diagonal', angle:0-360 }. Page backgrounds are never touched: they stay plain light or dark. */
  const GK = 'copyitGrad';
  const gget = () => { try { const g = JSON.parse(localStorage.getItem(GK) || 'null'); return g && Array.isArray(g.stops) && g.stops.length >= 2 ? g : null; } catch { return null; } };
  /* keep each colour vivid but readable as a button: not too dark, not too pale */
  const lift = hex => { const [h, s, l] = rgb2hsl(hex2rgb(hex)); return toHex(hsl2rgb(h, Math.max(s, .45), Math.min(.6, Math.max(.4, l)))); };
  const stops2 = g => { const st = g.stops.length > 2 ? [g.stops[0], g.stops[g.stops.length - 1]] : g.stops; return st.map(lift); };
  function gradCss(g) {
    if (!g) return '';
    const c = stops2(g), a = g.style === 'diagonal' ? 135 : (Number.isFinite(+g.angle) ? +g.angle : 178);
    return `linear-gradient(${a}deg, ${c[0]}, ${c[1]})`;
  }
  const VG = ['--grad', '--g1', '--g2', '--g3', '--on'];
  function applyGrad(g) {
    const old = document.getElementById('copyitGradStyle'); if (old) old.remove();
    root.classList.remove('has-grad'); root.style.removeProperty('--page-grad');
    if (!g) { apply(get()); return; }
    const c = stops2(g), mid = toHex(hex2rgb(c[0]).map((v, i) => Math.round((v + hex2rgb(c[1])[i]) / 2)));
    const st = (k, v) => root.style.setProperty(k, v);
    st('--g1', c[0]); st('--g2', mid); st('--g3', c[1]); st('--grad', gradCss(g));
    st('--on', (lum(hex2rgb(c[0])) + lum(hex2rgb(c[1]))) / 2 > .5 ? '#14161d' : '#fff');
  }
  const gset = g => {
    try { g ? localStorage.setItem(GK, JSON.stringify(g)) : localStorage.removeItem(GK); } catch { }
    try { chrome.storage.local.set({ [GK]: g || null }); } catch { }
    applyGrad(g);
  };
  /* theme colour: one of the preset themes (the old custom colour / gradient builder was removed) */
  const PK = 'copyitPreset', NAMES = [['aurora','Blue','#4a8dff','#2a45d8'],['ruby','Ruby','#ff5a5a','#b3262e'],['sunset','Sunset','#ffd15c','#ff55d0'],['mint','Mint','#5ae8c3','#1f9e91'],['ocean','Ocean','#4aa5d6','#1f2a7a'],['sky','Sky','#a9d8ff','#6a8dff'],['orchid','Orchid','#9b45f5','#f25aa8'],['lime','Lime','#3fb95f','#f0f550'],['honey','Honey','#ffd04d','#f9a15a'],['flame','Flame','#ffa63d','#e8190a'],['aqua','Aqua','#5af5ff','#4ab8ff'],['graphite','Graphite','#e4e6ee','#15161b']].map(p => p[0]);
  const pget = () => { try { const v = localStorage.getItem(PK) || ''; return NAMES.includes(v) ? v : 'aurora'; } catch { return 'aurora'; } };
  function papply(n) {
    n = NAMES.includes(n) ? n : pget();
    VARS.concat(['--page-grad']).forEach(v => root.style.removeProperty(v));
    const o = document.getElementById('copyitGradStyle'); if (o) o.remove(); root.classList.remove('has-grad');
    if (n === 'aurora') delete root.dataset.theme; else root.dataset.theme = n;
    return n;
  }
  const pset = n => { if (!NAMES.includes(n)) return; try { localStorage.setItem(PK, n); } catch { } try { chrome.storage.local.set({ [PK]: n }); } catch { } papply(n); try { dispatchEvent(new Event('copyit-preset')); } catch { } };
  /* gradient angle (0 to 180 degrees) for buttons and highlights. Backgrounds are never touched. */
  const AK = 'copyitAngle', DEF_ANG = 135;
  const clampA = v => { v = Math.round(Number(v)); return Number.isFinite(v) ? Math.min(180, Math.max(0, v)) : DEF_ANG; };
  const aget = () => { try { const v = localStorage.getItem(AK); return v === null || v === '' ? DEF_ANG : clampA(v); } catch { return DEF_ANG; } };
  const aapply = a => { if (a === DEF_ANG) root.style.removeProperty('--ang'); else root.style.setProperty('--ang', a + 'deg'); return a; };
  const aset = v => { const a = clampA(v); try { a === DEF_ANG ? localStorage.removeItem(AK) : localStorage.setItem(AK, String(a)); } catch { } try { chrome.storage.local.set({ [AK]: a }); } catch { } aapply(a); try { dispatchEvent(new Event('copyit-angle')); } catch { } return a; };
  window.CopyitTheme = { getAngle: aget, setAngle: aset, DEFAULT_ANGLE: DEF_ANG, apply, get, set, hex2rgb, rgb2hsl, hsl2rgb, toHex, gget, gset, gradCss, applyGrad, applyPreset: papply, setPreset: pset, getPreset: pget, PRESETS: NAMES };
  try { localStorage.removeItem(KEY); localStorage.removeItem(GK); } catch { }
  try { chrome.storage.local.remove([KEY, GK]); } catch { }
  papply(); aapply(aget());
  addEventListener('storage', e => { if (e.key === PK) papply(); if (e.key === AK) aapply(aget()); });
  try { chrome.storage.local.get(AK).then(r => { const v = r && r[AK]; if (v !== undefined && v !== null && clampA(v) !== aget()) { try { clampA(v) === DEF_ANG ? localStorage.removeItem(AK) : localStorage.setItem(AK, String(clampA(v))); } catch { } aapply(clampA(v)); } }); } catch { }
  try { chrome.storage.local.get(PK).then(r => { const v = r && r[PK]; if (v && v !== pget() && NAMES.includes(v)) { try { localStorage.setItem(PK, v); } catch { } papply(v); } }); } catch { }
})();
