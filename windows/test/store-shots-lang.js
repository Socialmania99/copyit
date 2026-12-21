'use strict';
/* Store screenshots in one language: the dashboard, privacy screen, dark dashboard and side panel are translated by the app itself.
   Usage: LANG=fr OUT=dir xvfb-run -a -s "-screen 0 1920x1080x24" node test/store-shots-lang.js */
const { _electron } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const LANG = process.env.LANG_CODE || 'fr', OUT = process.env.OUT; fs.mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const CLIPS = ['Quarterly planning: ship Windows app, update website, reply to design review by Friday', 'https://learn.microsoft.com/windows/apps/publish/', 'const total = cart.items.reduce((sum, item) => sum + item.price * item.qty, 0);', '4111 1111 1111 1111', 'password: Tr0ub4dor&3-demo', 'Your verification code is 482913', 'Invoice #2048 for design work, due 15 January. Thank you!', 'sk-demo1234567890abcdefghijklmnop', 'npm run build && npm test', 'Best coffee near the office: Blue Door Cafe, 14 Park Street'];
(async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'copyit-sl-'));
  const app = await _electron.launch({ executablePath: require('electron'), args: ['--no-sandbox', path.join(__dirname, '..')], env: { ...process.env, COPYIT_DATA: data, COPYIT_TEST: '1' } });
  const page = await app.firstWindow(); await sleep(2000);
  await page.evaluate(async lang => { const s = (await chrome.storage.local.get('copyitSettings')).copyitSettings || {}; await chrome.storage.local.set({ copyitSettings: { ...s, firstRunDone: true }, copyitLang: lang }); localStorage.setItem('copyitLang', lang); }, LANG);
  for (const c of CLIPS.slice().reverse()) await page.evaluate(async c => chrome.runtime.sendMessage({ type: 'SAVE_ENTRY', entry: { content: c, source: 'manual' } }), c);
  await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; w.setContentSize(1920, 1080); w.center(); });
  const shot = async (n, p = page) => { await sleep(900); await p.screenshot({ path: path.join(OUT, n) }); console.log('saved', n); };
  await page.goto('copyit://app/dashboard.html'); await sleep(1800);
  await page.evaluate(() => window.scrollTo(0, 690)); await shot('01-dashboard-sensitive-blur.png');
  const flag = v => page.evaluate(async v => { const s = (await chrome.storage.local.get('copyitSettings')).copyitSettings; await chrome.storage.local.set({ copyitSettings: { ...s, blurAll: v } }); }, v);
  await flag(true); await page.evaluate(() => window.scrollTo(0, 690)); await shot('02-privacy-screen.png'); await flag(false);
  await page.evaluate(() => { document.documentElement.dataset.mode = 'dark'; }); await sleep(500); await page.evaluate(() => window.scrollTo(0, 690)); await shot('03-dashboard-dark.png');
  await page.evaluate(() => window.copyitBridge.invoke('panel:open')); await sleep(2200);
  const panel = app.windows().find(w => w.url().includes('sidepanel.html'));
  if (panel) { await panel.evaluate(() => { document.documentElement.dataset.mode = 'dark'; }); await shot('_piece-panel.png', panel); }
  await app.close();
})().catch(e => { console.error(e); process.exit(1); });
