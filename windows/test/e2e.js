'use strict';
/* End-to-end smoke test: launches the real app under a virtual display and drives it. Run with: xvfb-run -a node test/e2e.js */
const { _electron } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const SHOTS = process.env.SHOTS || path.join(os.tmpdir(), 'copyit-shots');
fs.mkdirSync(SHOTS, { recursive: true });
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok    ' : 'FAIL  ') + m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'copyit-e2e-'));
  const app = await _electron.launch({ executablePath: require('electron'), args: ['--no-sandbox', process.env.APP_PATH || path.join(__dirname, '..')], env: { ...process.env, COPYIT_DATA: data, COPYIT_TEST: '1' } });
  const page = await app.firstWindow();
  const errors = []; page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.waitForLoadState('domcontentloaded'); await sleep(1800);
  ok(await page.title() === 'Copyit Dashboard', 'dashboard loads: ' + await page.title());
  ok(await page.evaluate(() => !!(window.chrome && chrome.storage && chrome.runtime.id)), 'chrome shim present');
  ok(await page.evaluate(() => typeof CopyitSens === 'object'), 'sensitive detector loaded in page');

  // first-run welcome appears, accept defaults except keep monitor off
  ok(await page.locator('#welcomeDlg').count() === 1, 'welcome dialog shown on first run');
  await page.screenshot({ path: path.join(SHOTS, '1-welcome.png') });
  await page.click('#wGo'); await sleep(400);
  ok(await page.evaluate(async () => (await chrome.storage.local.get('copyitSettings')).copyitSettings.firstRunDone === true), 'welcome saved settings');

  // save clips through the same message the UI uses
  const save = c => page.evaluate(async c => chrome.runtime.sendMessage({ type: 'SAVE_ENTRY', entry: { content: c, source: 'manual' } }), c);
  for (const c of ['Meeting notes for Monday', 'https://example.com/docs', 'const x = (a, b) => a + b;', '4111 1111 1111 1111', 'password: hunter2024!', 'Verification code 482913']) await save(c);
  await sleep(900);
  ok(await page.locator('.entry').count() === 6, 'six clips rendered: ' + await page.locator('.entry').count());
  ok(await page.locator('.pv.blurred').count() === 3, 'three sensitive clips blurred: ' + await page.locator('.pv.blurred').count());
  await page.screenshot({ path: path.join(SHOTS, '2-dashboard.png') });
  await page.locator('.pv.blurred .reveal').first().click(); await sleep(300);
  ok(await page.locator('.pv.blurred').count() === 2, 'reveal un-blurs one clip');
  // detection can be switched off
  await page.evaluate(async () => { const s = (await chrome.storage.local.get('copyitSettings')).copyitSettings; s.sensDetect = false; await chrome.storage.local.set({ copyitSettings: s }); });
  await sleep(600);
  ok(await page.locator('.pv.blurred').count() === 0, 'detection off -> nothing blurred');
  await page.evaluate(async () => { const s = (await chrome.storage.local.get('copyitSettings')).copyitSettings; s.sensDetect = true; await chrome.storage.local.set({ copyitSettings: s }); });
  await sleep(500);
  // privacy screen
  await page.evaluate(async () => { const s = (await chrome.storage.local.get('copyitSettings')).copyitSettings; s.blurAll = true; await chrome.storage.local.set({ copyitSettings: s }); });
  await sleep(400);
  ok(await page.evaluate(() => document.body.classList.contains('priv-all')), 'privacy screen class on');
  await page.screenshot({ path: path.join(SHOTS, '3-privacy-screen.png') });
  await page.evaluate(async () => { const s = (await chrome.storage.local.get('copyitSettings')).copyitSettings; s.blurAll = false; await chrome.storage.local.set({ copyitSettings: s }); });

  // settings > desktop panel
  await page.click('#openSettings'); await page.waitForURL(/settings\.html/); await sleep(900);
  await page.goto('copyit://app/settings.html#desktop'); await sleep(1200);
  ok(await page.locator('#dtMonitor').count() === 1, 'desktop settings panel built');
  await page.fill('#dtTry', 'my aadhaar is 2345 6789 0124 and card 4111 1111 1111 1111'); await sleep(200);
  ok((await page.locator('#dtTryOut').innerText()).includes('Would be blurred'), 'detector tester works: ' + (await page.locator('#dtTryOut').innerText()));
  await page.screenshot({ path: path.join(SHOTS, '4-settings-desktop.png'), fullPage: false });
  await page.goto('copyit://app/settings.html#tools'); await sleep(600);
  ok(await page.locator('#tgMonitor').count() === 1 && await page.locator('#btnOcr').count() === 1, 'capture tools panel built');
  await page.screenshot({ path: path.join(SHOTS, '5-settings-tools.png') });

  // OCR
  const b64 = fs.readFileSync(process.env.OCR_IMG || '/tmp/claude-0/ocr-test.png').toString('base64');
  const t0 = Date.now();
  const r = await page.evaluate(async b => window.copyitBridge.invoke('desk:ocrImage', 'data:image/png;base64,' + b), b64);
  console.log('      OCR ->', JSON.stringify(r).slice(0, 160), (Date.now() - t0) + 'ms');
  ok(r && r.ok && /Copyit/i.test(r.text), 'on-device OCR reads text');

  // clipboard watcher
  await page.evaluate(async () => { const s = (await chrome.storage.local.get('copyitSettings')).copyitSettings; s.monitor = true; await chrome.storage.local.set({ copyitSettings: s }); });
  await sleep(1200);
  await app.evaluate(({ clipboard }) => clipboard.writeText('copied from another app 123'));
  await sleep(2200);
  const items = await page.evaluate(async () => (await chrome.storage.local.get('savedTexts')).savedTexts.map(x => [x.content, x.source]));
  ok(items.some(([c, s]) => c === 'copied from another app 123' && s === 'clipboard-monitor'), 'clipboard watcher saved a copy');
  await app.evaluate(({ clipboard }) => clipboard.writeText('sk-' + 'a1B2c3D4e5F6g7H8i9J0k1L2'));
  await sleep(1800);
  await page.evaluate(async () => { const s = (await chrome.storage.local.get('copyitSettings')).copyitSettings; s.skipSensitive = true; await chrome.storage.local.set({ copyitSettings: s }); });
  await sleep(300);
  await app.evaluate(({ clipboard }) => clipboard.writeText('password: another-secret-99'));
  await sleep(1800);
  const items2 = await page.evaluate(async () => (await chrome.storage.local.get('savedTexts')).savedTexts.map(x => x.content));
  ok(items2.some(c => c.startsWith('sk-')), 'sensitive copy saved when skip-sensitive is off');
  ok(!items2.includes('password: another-secret-99'), 'sensitive copy NOT saved when skip-sensitive is on');
  await page.evaluate(async () => { const s = (await chrome.storage.local.get('copyitSettings')).copyitSettings; s.monitor = false; await chrome.storage.local.set({ copyitSettings: s }); });
  await sleep(1200);
  await app.evaluate(({ clipboard }) => clipboard.writeText('should not be saved when monitor off'));
  await sleep(1500);
  const items3 = await page.evaluate(async () => (await chrome.storage.local.get('savedTexts')).savedTexts.map(x => x.content));
  ok(!items3.includes('should not be saved when monitor off'), 'monitor off -> nothing auto-saved');

  // helper windows
  const before = app.windows().length;
  await page.evaluate(() => window.copyitBridge.invoke('panel:open')); await sleep(1500);
  ok(app.windows().length === before + 1, 'side panel window opens');
  const panel = app.windows().find(w => w.url().includes('sidepanel.html'));
  if (panel) { await sleep(700); await panel.screenshot({ path: path.join(SHOTS, '6-sidepanel.png') }); }
  // responsive
  await page.goto('copyit://app/dashboard.html'); await sleep(900);
  await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().find(x => x.webContents.getURL().includes('dashboard')); w.setSize(420, 800); });
  await sleep(700); await page.screenshot({ path: path.join(SHOTS, '7-narrow.png') });
  const hs = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(hs <= 1, 'no horizontal scroll at 420px wide (' + hs + 'px)');

  const real = errors.filter(e => !/Autofill|DevTools|favicon/i.test(e));
  ok(real.length === 0, 'no page errors' + (real.length ? ': ' + real.slice(0, 5).join(' | ') : ''));
  await app.close();
  console.log(fails ? `\n${fails} FAILED` : '\nall e2e checks passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error('e2e crashed:', e); process.exit(2); });
