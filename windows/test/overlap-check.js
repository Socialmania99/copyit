'use strict';
/* Overlap + menu check: OUT=dir xvfb-run -a -s "-screen 0 1920x1080x24" node test/overlap-check.js */
const { _electron } = require('playwright'); const fs = require('fs'), os = require('os'), path = require('path');
const OUT = process.env.OUT || '/tmp/ov'; fs.mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const CLIPS = ['Quarterly planning: ship Windows app', 'https://learn.microsoft.com/windows/apps/publish/', 'const a = 1;', '4111 1111 1111 1111', 'password: Tr0ub4dor&3-demo', 'Invoice #2048 due 15 January'];
/* flags pairs of visible leaf-ish interactive/text elements whose boxes intersect and are not ancestor/descendant */
const SCAN = () => {
  const vis = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 3 && r.height > 3 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > .05 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth; };
  const els = [...document.querySelectorAll('button,input,select,a,.chip,.seg,.stat,.entry,h1,h2,.eyebrow,label')].filter(vis).filter(e => !e.closest('[hidden],.menu:not(.open)'));
  const out = [];
  for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
    const a = els[i], b = els[j]; if (a.contains(b) || b.contains(a)) continue;
    const A = a.getBoundingClientRect(), B = b.getBoundingClientRect();
    const w = Math.min(A.right, B.right) - Math.max(A.left, B.left), h = Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top);
    if (w > 4 && h > 4) out.push([a.id || a.className || a.tagName, b.id || b.className || b.tagName, Math.round(w) + 'x' + Math.round(h)].join(' | '));
  }
  /* horizontal overflow */
  if (document.documentElement.scrollWidth > innerWidth + 1) out.push('H-SCROLL ' + document.documentElement.scrollWidth + '>' + innerWidth);
  return out.slice(0, 25);
};
(async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'copyit-ov-'));
  const app = await _electron.launch({ executablePath: require('electron'), args: ['--no-sandbox', path.join(__dirname, '..')], env: { ...process.env, COPYIT_DATA: data, COPYIT_TEST: '1' } });
  const page = await app.firstWindow(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await sleep(2000);
  await page.evaluate(async () => { const s = (await chrome.storage.local.get('copyitSettings')).copyitSettings || {}; await chrome.storage.local.set({ copyitSettings: { ...s, firstRunDone: true } }); });
  for (const c of CLIPS) await page.evaluate(async c => chrome.runtime.sendMessage({ type: 'SAVE_ENTRY', entry: { content: c, source: 'manual' } }), c);
  const size = (w, h) => app.evaluate(({ BrowserWindow }, [w, h]) => { BrowserWindow.getAllWindows()[0].setContentSize(w, h); }, [w, h]);
  let bad = 0;
  const run = async (name, url, w, h, act) => {
    await page.goto(url); await size(w, h); await sleep(1300);
    if (act) await act();
    await sleep(500);
    const r = await page.evaluate(SCAN); await page.screenshot({ path: path.join(OUT, name + '.png') });
    console.log(name, r.length ? 'OVERLAPS:\n  ' + r.join('\n  ') : 'ok'); bad += r.length;
  };
  const menu = async () => { await page.click('#langBtn'); await sleep(400);
    const top = await page.evaluate(() => { const m = document.getElementById('langMenu'); const r = m.getBoundingClientRect(); const pts = [[.5, .15], [.5, .5], [.5, .85]].map(([x, y]) => document.elementFromPoint(r.left + r.width * x, r.top + r.height * y)); return pts.every(p => p && m.contains(p)); });
    console.log('  langMenu on top:', top); if (!top) bad++; };
  for (const [n, u, w, h] of [['popup', 'popup.html', 420, 640], ['panel', 'sidepanel.html', 400, 900], ['panel-narrow', 'sidepanel.html', 320, 700], ['dash1500', 'dashboard.html', 1500, 900], ['dash1100', 'dashboard.html', 1100, 800], ['dash820', 'dashboard.html', 820, 900], ['dash430', 'dashboard.html', 430, 900], ['settings', 'settings.html#general', 1200, 900], ['settings430', 'settings.html#general', 430, 900]]) {
    await run(n, 'copyit://app/' + u, w, h);
    if (!u.startsWith('settings')) await run(n + '-lang', 'copyit://app/' + u, w, h, menu);
  }
  console.log('errors', JSON.stringify(errs.slice(0, 5)), 'total issues', bad);
  await app.close();
})().catch(e => { console.error(e); process.exit(1); });
