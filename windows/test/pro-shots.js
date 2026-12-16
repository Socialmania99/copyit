'use strict';
/* Visual check of the Pro redesign: OUT=dir xvfb-run -a -s "-screen 0 1920x1080x24" node test/pro-shots.js */
const { _electron } = require('playwright'); const fs = require('fs'), os = require('os'), path = require('path');
const OUT = process.env.OUT || '/tmp/pro'; fs.mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const CLIPS = ['Quarterly planning: ship Windows app, update website, reply to design review by Friday', 'https://learn.microsoft.com/windows/apps/publish/', 'const total = cart.items.reduce((sum, item) => sum + item.price * item.qty, 0);', '4111 1111 1111 1111', 'password: Tr0ub4dor&3-demo', 'Your verification code is 482913', 'Invoice #2048 for design work, due 15 January. Thank you!', 'sk-demo1234567890abcdefghijklmnop', 'npm run build && npm test', 'Best coffee near the office: Blue Door Cafe, 14 Park Street'];
(async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'copyit-pro-'));
  const app = await _electron.launch({ executablePath: require('electron'), args: ['--no-sandbox', '--use-fake-device-for-media-stream', path.join(__dirname, '..')], env: { ...process.env, COPYIT_DATA: data, COPYIT_TEST: '1' } });
  const page = await app.firstWindow(); const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await sleep(2000);
  await page.evaluate(async () => { const s = (await chrome.storage.local.get('copyitSettings')).copyitSettings || {}; await chrome.storage.local.set({ copyitSettings: { ...s, firstRunDone: true } }); });
  for (const c of CLIPS.slice().reverse()) await page.evaluate(async c => chrome.runtime.sendMessage({ type: 'SAVE_ENTRY', entry: { content: c, source: 'manual' } }), c);
  const size = (w, h) => app.evaluate(({ BrowserWindow }, [w, h]) => { const x = BrowserWindow.getAllWindows()[0]; x.setContentSize(w, h); }, [w, h]);
  const shot = async n => { await sleep(1400); await page.screenshot({ path: path.join(OUT, n) }); console.log('saved', n); };
  await page.goto('copyit://app/dashboard.html'); await size(1600, 960); await sleep(1500);
  await page.evaluate(() => { document.documentElement.dataset.mode = 'light'; }); await shot('dash-light.png');
  await page.evaluate(() => { document.documentElement.dataset.mode = 'dark'; }); await shot('dash-dark.png');
  await size(1100, 800); await shot('dash-1100.png');
  await size(820, 900); await shot('dash-820.png');
  await size(430, 900); await shot('dash-430.png');
  await size(1600, 960); await page.evaluate(() => { document.documentElement.dataset.mode = 'light'; });
  await page.goto('copyit://app/settings.html#general'); await sleep(1200); await shot('settings-light.png');
  await page.evaluate(() => { document.documentElement.dataset.mode = 'dark'; }); await page.goto('copyit://app/settings.html#desktop'); await sleep(1200); await shot('settings-dark.png');
  console.log('errors', JSON.stringify(errs.slice(0, 5)));
  await app.close();
})().catch(e => { console.error(e); process.exit(1); });
