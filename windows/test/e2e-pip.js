'use strict';
/* Records the screen with the (fake) webcam in every PiP shape and checks the camera is really in the video. */
const { _electron } = require('playwright'); const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const sleep = ms => new Promise(r => setTimeout(r, ms)); let fails = 0; const ok = (c, m) => { console.log((c ? 'ok    ' : 'FAIL  ') + m); if (!c) fails++; };
(async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'copyit-pip-')), out = process.env.PIPOUT || fs.mkdtempSync(path.join(os.tmpdir(), 'copyit-pipo-'));
  const app = await _electron.launch({ executablePath: require('electron'), args: ['--no-sandbox', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', path.join(__dirname, '..')], env: { ...process.env, COPYIT_DATA: data, COPYIT_TEST: '1' } });
  const page = await app.firstWindow(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await sleep(1800);
  await page.evaluate(async out => { const s = (await chrome.storage.local.get('copyitSettings')).copyitSettings || {}; await chrome.storage.local.set({ copyitSettings: { ...s, firstRunDone: true, capDir: out } }); }, out);
  await page.evaluate(() => window.copyitBridge.invoke('cap:openStudio', 'rec')); await sleep(2500);
  const studio = app.windows().find(w => w.url().includes('capture.html')); if (!studio) { console.log('no studio'); process.exit(1); }
  await studio.waitForLoadState('domcontentloaded'); await sleep(1500);
  await studio.click('#cpTabs [data-tab=rec]'); await sleep(600);
  await studio.check('#camOn'); await sleep(1500);
  ok(await studio.locator('#camShape button').count() === 7, '7 PiP shapes offered');
  ok(await studio.locator('#camBubble').isChecked(), 'movable camera bubble is on by default');
  /* ---- bubble: records, moves with the mouse, resizes ---- */
  await studio.click('#camShape [data-shape=circle]'); await sleep(300);
  await studio.click('#recGo'); await sleep(3500);
  const bubWin = () => app.windows().find(w => w.url().includes('campip.html'));
  ok(!!bubWin(), 'camera bubble window opens while recording');
  const bounds = () => app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().find(x => x.getTitle() === 'Copyit camera'); return w ? w.getBounds() : null; });
  const b0 = await bounds(); console.log('      bubble bounds', JSON.stringify(b0));
  ok(b0 && b0.x > 800 && b0.y > 400, 'bubble starts at the bottom-right');
  if (bubWin()) {
    const cvOk = await bubWin().evaluate(() => { const c = document.getElementById('cv'); const d = c.getContext('2d').getImageData(c.width / 2, c.height / 2, 1, 1).data; return d[3] > 0; });
    ok(cvOk, 'camera picture drawn in the bubble');
    const x0 = b0.x + 100, y0 = b0.y + 120;
    { const sp = spawnSync('python3', [path.join(__dirname, 'xmouse.py'), 'drag', String(x0), String(y0), String(x0 - 500), String(y0 - 300)], { encoding: 'utf8' }); await sleep(500);
      const b1 = await bounds(); console.log('      after drag', JSON.stringify(b1), sp.stderr.slice(0, 120)); ok(b1 && Math.abs((b0.x - b1.x) - 500) < 40 && Math.abs((b0.y - b1.y) - 300) < 40, 'bubble follows the mouse (moved ' + (b0.x - b1.x) + ',' + (b0.y - b1.y) + ')'); }
    await bubWin().evaluate(() => document.getElementById('bBig').click()); await sleep(500);
    const b2 = await bounds(); ok(b2.width > b0.width, 'bigger button resizes the bubble: ' + b0.width + ' -> ' + b2.width);
    await bubWin().evaluate(() => { document.getElementById('bShape').click(); document.getElementById('bShape').click(); }); await sleep(600);
    const b3 = await bounds(); ok(b3.height !== b2.height || b3.width !== b2.width, 'shape button changes the frame');
  }
  await sleep(1500); await studio.click('#barStop'); await sleep(2500);
  ok(!bubWin(), 'bubble closes when recording stops');
  const f0 = fs.readdirSync(out).filter(x => /\.(mp4|webm)$/.test(x)).map(x => ({ x, t: fs.statSync(path.join(out, x)).mtimeMs })).sort((a, b) => b.t - a.t)[0];
  ok(!!f0, 'bubble recording saved');
  /* ---- one window / bubble off: the camera is drawn into the picture ---- */
  await studio.uncheck('#camBubble'); await sleep(300);
  const shapes = ['circle', 'hexagon', 'rounded'];
  for (const sh of shapes) {
    await studio.click(`#camShape [data-shape=${sh}]`); await studio.click('#camPosGrid [data-p=br]', { force: true }); await sleep(300);
    await studio.fill('#camPct', '30').catch(() => { }); await studio.evaluate(() => { const r = document.getElementById('camPct'); r.value = 30; r.dispatchEvent(new Event('input')); r.dispatchEvent(new Event('change')); });
    await studio.click('#recGo'); await sleep(3500); await studio.click('#barStop'); await sleep(2500);
    const f = fs.readdirSync(out).filter(x => /\.(mp4|webm)$/.test(x)).map(x => ({ x, t: fs.statSync(path.join(out, x)).mtimeMs })).sort((a, b) => b.t - a.t)[0];
    ok(!!f, sh + ': recording saved'); if (!f) continue;
    const png = path.join(out, sh + '.png'); spawnSync('ffmpeg', ['-y', '-v', 'error', '-ss', '1.5', '-i', path.join(out, f.x), '-frames:v', '1', png]);
    const info = spawnSync('python3', ['-I', '-c', `
from PIL import Image
im=Image.open('${png}').convert('RGB'); W,H=im.size
# bottom-right 30% x region: look at the colour variety (camera test pattern is bright, desktop is flat)
box=im.crop((int(W*.66),int(H*.58),int(W*.98),int(H*.98))); cols=len(set(box.resize((40,24)).getdata()))
print(W,H,cols)
`], { encoding: 'utf8' });
    const [W, H, cols] = info.stdout.trim().split(' ').map(Number);
    console.log('      ' + sh + ' frame ' + W + 'x' + H + ', distinct colours in PiP area: ' + cols);
    ok(cols > 40, sh + ': camera picture is present in the recording');
  }
  ok(errs.length === 0, 'no page errors ' + JSON.stringify(errs.slice(0, 3)));
  await app.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
