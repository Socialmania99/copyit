'use strict';
/* Makes the Microsoft Store screenshots (1920x1080 PNG) with demo clips. Run: xvfb-run -a -s "-screen 0 1920x1080x24" node test/store-shots.js */
const { _electron } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const OUT = process.env.OUT || path.join(__dirname, '..', 'store-screenshots'); fs.mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const CLIPS = [
  'Quarterly planning: ship Windows app, update website, reply to design review by Friday',
  'https://learn.microsoft.com/windows/apps/publish/',
  'const total = cart.items.reduce((sum, item) => sum + item.price * item.qty, 0);',
  '4111 1111 1111 1111',
  'password: Tr0ub4dor&3-demo',
  'Your verification code is 482913',
  'Invoice #2048 for design work, due 15 January. Thank you!',
  'sk-demo1234567890abcdefghijklmnop',
  'npm run build && npm test',
  'Best coffee near the office: Blue Door Cafe, 14 Park Street'
];
(async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'copyit-shots-'));
  const app = await _electron.launch({ executablePath: require('electron'), args: ['--no-sandbox', '--use-fake-device-for-media-stream', path.join(__dirname, '..')], env: { ...process.env, COPYIT_DATA: data, COPYIT_TEST: '1' } });
  const page = await app.firstWindow(); await sleep(2000);
  await page.evaluate(async () => { const s = (await chrome.storage.local.get('copyitSettings')).copyitSettings || {}; await chrome.storage.local.set({ copyitSettings: { ...s, firstRunDone: true } }); });
  for (const c of CLIPS.slice().reverse()) await page.evaluate(async c => chrome.runtime.sendMessage({ type: 'SAVE_ENTRY', entry: { content: c, source: 'manual' } }), c);
  await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; w.setContentSize(1920, 1080); w.center(); });
  const shot = async (n, p = page) => { await sleep(900); await p.screenshot({ path: path.join(OUT, n) }); console.log('saved', n); };
  await page.goto('copyit://app/dashboard.html'); await sleep(1200);
  await page.evaluate(() => window.scrollTo(0, 690));
  await shot('01-dashboard-sensitive-blur.png');
  await page.evaluate(async () => { const s = (await chrome.storage.local.get('copyitSettings')).copyitSettings; await chrome.storage.local.set({ copyitSettings: { ...s, blurAll: true } }); });
  await page.evaluate(() => window.scrollTo(0, 690));
  await shot('02-privacy-screen.png');
  await page.evaluate(async () => { const s = (await chrome.storage.local.get('copyitSettings')).copyitSettings; await chrome.storage.local.set({ copyitSettings: { ...s, blurAll: false } }); });
  await page.evaluate(() => { document.documentElement.dataset.mode = 'dark'; }); await sleep(500); await page.evaluate(() => window.scrollTo(0, 690)); await shot('03-dashboard-dark.png');
  await page.goto('copyit://app/settings.html#desktop'); await sleep(1500); await page.evaluate(() => { document.documentElement.dataset.mode = 'dark'; });
  await page.fill('#dtTry', 'my card is 4111 1111 1111 1111'); await page.evaluate(() => { const y = document.querySelector('#dtSens').closest('.sp-card').getBoundingClientRect().top + scrollY - 90; (document.scrollingElement || document.documentElement).scrollTo(0, y); }); await shot('04-settings-desktop-privacy.png');
  await page.goto('copyit://app/settings.html#tools'); await sleep(900); await page.evaluate(() => { document.documentElement.dataset.mode = 'dark'; }); await shot('05-capture-tools.png');
  await page.evaluate(() => window.copyitBridge.invoke('panel:open')); await sleep(2000);
  const panel = app.windows().find(w => w.url().includes('sidepanel.html'));
  if (panel) await shot('_piece-panel.png', panel);
  // capture studio + floating window (small windows: saved as PNG pieces, composed onto the dashboard by scripts/compose-store-shots.py)
  await page.evaluate(() => window.copyitBridge.invoke('cap:openStudio', 'rec')); await sleep(2500);
  const studio = app.windows().find(w => w.url().includes('capture.html'));
  if (studio) { await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().find(x => x.getTitle().includes('Capture Studio')); w.setContentSize(760, 1040); }); await studio.evaluate(() => { document.documentElement.dataset.mode = 'dark'; }); await sleep(900);
    await studio.click('#audioMode [data-a=both]'); await sleep(500); await studio.evaluate(() => window.scrollTo(0, 0)); await shot('_piece-studio.png', studio); }
  await page.evaluate(() => window.copyitBridge.invoke('cmp:open')); await sleep(2000);
  const fl = app.windows().find(w => w.url().includes('compact.html'));
  if (fl) { await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().find(x => x.getTitle().includes('floating')); w.setContentSize(420, 640); }); await fl.evaluate(() => { document.documentElement.dataset.mode = 'dark'; }); await sleep(800); await shot('_piece-float.png', fl); }
  await app.close();
})().catch(e => { console.error(e); process.exit(1); });
