'use strict';
/* Pro design layer: layout, spring tokens, odometer, spotlight, sticky veil, and that nothing broke. */
const { _electron } = require('playwright'); const fs = require('fs'), os = require('os'), path = require('path');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let bad = 0; const ok = (c, m) => { console.log((c ? 'ok    ' : 'FAIL  ') + m); if (!c) bad++; };
(async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'copyit-epro-'));
  const app = await _electron.launch({ executablePath: require('electron'), args: ['--no-sandbox', path.join(__dirname, '..')], env: { ...process.env, COPYIT_DATA: data, COPYIT_TEST: '1' } });
  const page = await app.firstWindow(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await sleep(2000);
  await page.evaluate(async () => { const s = (await chrome.storage.local.get('copyitSettings')).copyitSettings || {}; await chrome.storage.local.set({ copyitSettings: { ...s, firstRunDone: true } }); });
  for (let i = 0; i < 14; i++) await page.evaluate(async i => chrome.runtime.sendMessage({ type: 'SAVE_ENTRY', entry: { content: 'Clip number ' + i + ' lorem ipsum dolor sit amet', source: 'manual' } }), i);
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1500, 900)); await sleep(2500);
  ok(await page.evaluate(() => document.documentElement.classList.contains('pro')), 'pro layer active');
  ok(await page.evaluate(() => /^linear\(/.test(document.documentElement.style.getPropertyValue('--sp-settle'))), 'spring curves generated (linear easing)');
  ok(await page.evaluate(() => !!document.querySelector('.wrap > .rail') && !!document.querySelector('.wrap > .main #list')), 'two-pane layout: rail + main');
  const stat = await page.evaluate(() => document.querySelector('.stat b').textContent.replace(/\s+/g, ''));
  ok(stat === '14', 'stat odometer settles on the real number (' + stat + ')');
  ok(await page.evaluate(() => document.querySelectorAll('.entry').length === 14), '14 clips rendered');
  const hv = await page.evaluate(() => { const e = document.querySelector('.entry'); const r = e.getBoundingClientRect(); e.dispatchEvent(new PointerEvent('pointermove', { clientX: r.left + 30, clientY: r.top + 20, bubbles: true })); return e.style.getPropertyValue('--mx'); });
  ok(/px$/.test(hv), 'cursor spotlight follows the pointer (' + hv + ')');
  const hs = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(hs <= 1, 'no horizontal scroll at 1500px');
  await page.evaluate(() => window.scrollTo(0, 600)); await sleep(700);
  ok(await page.evaluate(() => document.querySelector('.toolbar').classList.contains('stuck')), 'toolbar gets its veil once stuck');
  await page.evaluate(() => window.scrollTo(0, 0)); await sleep(700);
  ok(await page.evaluate(() => !document.querySelector('.toolbar').classList.contains('stuck')), 'veil gone at top');
  /* a new save must update the stat with a roll and land on the right value */
  await page.evaluate(async () => chrome.runtime.sendMessage({ type: 'SAVE_ENTRY', entry: { content: 'one more clip', source: 'manual' } })); await sleep(2200);
  const s2 = await page.evaluate(() => document.querySelector('.stat b').textContent.replace(/\s+/g, ''));
  ok(s2 === '15', 'stat updates after a save (' + s2 + ')');
  await page.setViewportSize ? 0 : 0;
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(420, 900)); await sleep(1200);
  ok(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth <= 1), 'no horizontal scroll at 420px');
  await page.goto('copyit://app/settings.html#general'); await sleep(1500);
  ok(await page.evaluate(() => document.documentElement.classList.contains('pro')), 'settings page uses the pro layer');
  ok(errs.length === 0, 'no page errors ' + JSON.stringify(errs.slice(0, 2)));
  await app.close(); console.log(bad ? '\n' + bad + ' failed' : '\nall pro design checks passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
