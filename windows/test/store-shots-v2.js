'use strict';
/* Distinct Store screenshots per function, in one language. LANG_CODE=fr OUT=dir xvfb-run -a -s "-screen 0 1920x1080x24" node test/store-shots-v2.js */
const { _electron } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const LANG = process.env.LANG_CODE || 'en', OUT = process.env.OUT; fs.mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const CLIPS = ['Quarterly planning: ship Windows app, update website, reply to design review by Friday', 'https://learn.microsoft.com/windows/apps/publish/', 'const total = cart.items.reduce((sum, item) => sum + item.price * item.qty, 0);', '4111 1111 1111 1111', 'password: Tr0ub4dor&3-demo', 'Your verification code is 482913', 'Invoice #2048 for design work, due 15 January. Thank you!', 'sk-demo1234567890abcdefghijklmnop', 'npm run build && npm test', 'Best coffee near the office: Blue Door Cafe, 14 Park Street'];
(async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'copyit-v2-'));
  const app = await _electron.launch({ executablePath: require('electron'), args: ['--no-sandbox', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', path.join(__dirname, '..')], env: { ...process.env, COPYIT_DATA: data, COPYIT_TEST: '1' } });
  const page = await app.firstWindow(); await sleep(2000);
  await page.evaluate(async lang => { const s = (await chrome.storage.local.get('copyitSettings')).copyitSettings || {}; await chrome.storage.local.set({ copyitSettings: { ...s, firstRunDone: true }, copyitLang: lang }); localStorage.setItem('copyitLang', lang); }, LANG);
  for (const c of CLIPS.slice().reverse()) await page.evaluate(async c => chrome.runtime.sendMessage({ type: 'SAVE_ENTRY', entry: { content: c, source: 'manual' } }), c);
  await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; w.setContentSize(1600, 900); w.center(); });
  const shot = async (n, p = page, o = {}) => { await sleep(900); await p.screenshot({ path: path.join(OUT, n), ...o }); console.log('saved', n); };
  const flag = v => page.evaluate(async v => { const s = (await chrome.storage.local.get('copyitSettings')).copyitSettings; await chrome.storage.local.set({ copyitSettings: { ...s, blurAll: v } }); }, v);
  await page.goto('copyit://app/dashboard.html'); await sleep(1800);
  await page.evaluate(() => window.scrollTo(0, 0)); await shot('d1-dashboard.png');
  // second dashboard view: scrolled to the sensitive clips (real size, nothing cropped)
  await page.evaluate(() => window.scrollTo(0, 520)); await sleep(700);
  await shot('d2-closeup.png');
  await page.evaluate(() => window.scrollTo(0, 0));
  await flag(true); await page.evaluate(() => window.scrollTo(0, 0)); await shot('d3-privacy.png'); await flag(false);
  await page.evaluate(() => { document.documentElement.dataset.mode = 'dark'; window.scrollTo(0, 0); }); await shot('d7-dark.png');
  await page.goto('copyit://app/settings.html#general'); await sleep(1500); await page.evaluate(() => { document.documentElement.dataset.mode = 'light'; window.scrollTo(0, 0); }); await shot('d4-appearance.png');
  await page.goto('copyit://app/settings.html#tools'); await sleep(1200); await page.evaluate(() => { document.documentElement.dataset.mode = 'dark'; window.scrollTo(0, 0); }); await shot('d6-tools.png');
  await page.goto('copyit://app/settings.html#desktop'); await sleep(1500); await page.evaluate(() => { document.documentElement.dataset.mode = 'dark'; });
  await page.fill('#dtTry', 'my card is 4111 1111 1111 1111').catch(() => {}); await page.evaluate(() => { const y = document.querySelector('#dtSens').closest('.sp-card').getBoundingClientRect().top + scrollY - 90; (document.scrollingElement || document.documentElement).scrollTo(0, y); }); await shot('d5-privacy-tools.png');
  await page.goto('copyit://app/dashboard.html'); await sleep(1200);
  await page.evaluate(() => window.copyitBridge.invoke('panel:open')); await sleep(2200);
  const panel = app.windows().find(w => w.url().includes('sidepanel.html'));
  if (panel) await shot('p-panel.png', panel);
  await app.evaluate(() => global.__copyitTest && global.__copyitTest.togglePopup && global.__copyitTest.togglePopup()); await sleep(1800);
  const pop = app.windows().find(w => w.url().includes('popup.html'));
  if (pop) await shot('p-popup.png', pop);
  await page.evaluate(() => window.copyitBridge.invoke('cap:openStudio', 'rec')); await sleep(2500);
  const studio = app.windows().find(w => w.url().includes('capture.html'));
  if (studio) { await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().find(x => x.getTitle().includes('Capture Studio')); w.setContentSize(760, 1000); }); await sleep(900);
    await studio.click('#audioMode [data-a=both]'); await sleep(500); await studio.check('#camOn'); await sleep(1400); await studio.click('#camShape [data-shape=circle]'); await sleep(900); await studio.evaluate(() => { const c = document.getElementById('camOn').closest('.cp-card'); window.scrollTo(0, c.getBoundingClientRect().top + scrollY - 70); }); await sleep(600); await shot('p-studio.png', studio); }
  await page.evaluate(() => window.copyitBridge.invoke('cmp:open')); await sleep(2000);
  const fl = app.windows().find(w => w.url().includes('compact.html'));
  if (fl) { await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().find(x => x.getTitle().includes('floating')); w.setContentSize(420, 640); }); await sleep(800); await shot('p-float.png', fl); }
  await app.close();
})().catch(e => { console.error(e); process.exit(1); });
