'use strict';
/* Studio button on the dashboard, blurred pictures, text from saved pictures, formatted previews. */
const { _electron } = require('playwright'); const fs = require('fs'), os = require('os'), path = require('path');
const sleep = ms => new Promise(r => setTimeout(r, ms)); let fails = 0; const ok = (c, m) => { console.log((c ? 'ok    ' : 'FAIL  ') + m); if (!c) fails++; };
const OUT = process.env.OUT || '/tmp/pv'; fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'copyit-pv-'));
  const app = await _electron.launch({ executablePath: require('electron'), args: ['--no-sandbox', path.join(__dirname, '..')], env: { ...process.env, COPYIT_DATA: data, COPYIT_TEST: '1' } });
  const page = await app.firstWindow(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await sleep(1800);
  await page.evaluate(async () => { const s = (await chrome.storage.local.get('copyitSettings')).copyitSettings || {}; await chrome.storage.local.set({ copyitSettings: { ...s, firstRunDone: true } }); });
  const save = c => page.evaluate(async c => chrome.runtime.sendMessage({ type: 'SAVE_ENTRY', entry: { content: c, source: 'manual' } }), c);
  const b64 = fs.readFileSync(process.env.OCR_IMG || '/tmp/claude-0/ocr-test.png').toString('base64');
  await page.evaluate(async b => { const blob = await (await fetch('data:image/png;base64,' + b)).blob(); const du = await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(blob); }); const im = await new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = du; });
    await chrome.runtime.sendMessage({ type: 'SAVE_ENTRY', blob: du, entry: { content: 'Image ' + im.width + '×' + im.height + ' PNG', kind: 'image', source: 'manual', hash: 'h' + Date.now(), image: { mime: 'image/png', w: im.width, h: im.height, size: blob.size, thumb: du } } }); }, b64);
  await save('<!doctype html><html><head><style>h1{color:#c0392b}</style></head><body><h1>Hello Copyit</h1><p>Rendered page</p><script>document.title="x"</script></body></html>');
  await save('{"name":"Copyit","tags":["a","b"],"nested":{"ok":true,"n":3}}');
  await save('name,qty\nApple,3\nPear,5\nPlum,9');
  await save('#3b6ef5\n#ef4444\nrgb(34,197,94)');
  await save('h1{color:red;font-size:40px}\nbutton{background:#222;color:#fff}');
  await save('# Title\n\nSome **bold** text\n\n- one\n- two');
  await page.goto('copyit://app/dashboard.html'); await sleep(1800);
  await page.evaluate(() => { const s = document.querySelector('.hero'); });
  // 1 studio button
  ok(await page.locator('#openStudio').count() === 1, 'Studio button on dashboard');
  await page.click('#openStudio'); await sleep(2500);
  ok(app.windows().some(w => w.url().includes('capture.html')), 'Studio window opens from dashboard');
  // 2 picture blur
  const imgCard = page.locator('.entry.t-image'); ok(await imgCard.count() === 1, 'image clip present');
  ok(await imgCard.locator('.pv.blurred').count() === 1, 'saved picture is blurred');
  ok(await imgCard.locator('.revtog').count() === 1, 'picture has eye icon');
  await imgCard.locator('.revtog').click(); await sleep(400);
  ok(await page.locator('.entry.t-image .pv.blurred').count() === 0, 'eye reveals the picture');
  await page.locator('.entry.t-image .revtog').click(); await sleep(400);
  ok(await page.locator('.entry.t-image .pv.blurred').count() === 1, 'eye hides it again');
  await page.screenshot({ path: OUT + '/1-dashboard.png' });
  // 3 preview: blurred in window, ocr
  await page.locator('.entry.t-image [data-action=view]').click(); await sleep(900);
  ok(await page.locator('#vwBody.vw-blurred').count() === 1, 'picture blurred inside preview window');
  await page.click('#vwUnblur'); await sleep(500);
  ok(await page.locator('#vwBody.vw-blurred').count() === 0, 'Reveal picture works in preview');
  ok(await page.locator('#vwOcr').isVisible(), 'Copy text from image button in preview');
  await page.click('#vwOcr'); await page.waitForSelector('#vwOcrText', { timeout: 60000 }); await sleep(500);
  const txt = await page.inputValue('#vwOcrText'); ok(/Copyit/i.test(txt), 'text read from saved picture: ' + JSON.stringify(txt.slice(0, 50)));
  await page.screenshot({ path: OUT + '/2-image-preview.png' });
  await page.keyboard.press('Escape'); await sleep(500);
  // 4 formats
  const open = async sel => { await page.locator(sel).locator('[data-action=view]').first().click(); await sleep(900); };
  const frameDoc = () => page.evaluate(() => document.querySelector('#vwBody iframe')?.srcdoc || '');
  await page.evaluate(() => document.querySelectorAll('.entry').forEach(e => e.dataset.k = e.className));
  const cards = await page.locator('.entry').evaluateAll(es => es.map(e => e.querySelector('.entry-text,.tablewrap,.md')?.textContent.slice(0, 30) + '|' + e.className));
  console.log('      cards', cards.length);
  const byText = t => page.locator('.entry', { hasText: t }).first();
  await byText('Hello Copyit').locator('[data-action=view]').click(); await sleep(900);
  ok(await page.locator('#vwFmtBar:not([hidden])').count() === 1 && (await page.innerText('#vwFmtLabel')) === 'Web page', 'HTML clip detected as Web page');
  ok((await frameDoc()).includes('Hello Copyit') && await page.locator('#vwBody iframe[sandbox=""]').count() === 1, 'HTML shown in locked frame');
  const h1 = await page.frameLocator('#vwBody iframe').locator('h1').evaluate(e => getComputedStyle(e).color).catch(() => '');
  ok(/192, 57, 43/.test(h1), 'page style applied (h1 red): ' + h1);
  await page.screenshot({ path: OUT + '/3-html-preview.png' });
  await page.click('[data-vwf=src]'); await sleep(400);
  ok(await page.locator('#vwBody pre.vw-code, #vwBody .vw-text').count() === 1 && (await page.innerText('#vwBody')).includes('<h1>'), 'Source toggle shows the code');
  await page.keyboard.press('Escape'); await sleep(400);
  for (const [t, label, sel] of [['"nested"', 'JSON', null], ['Apple', 'Table', 'table'], ['#3b6ef5', 'Colours', '.vw-sw'], ['font-size:40px', 'CSS', null], ['Some', 'Markdown', '.md']]) {
    await byText(t).locator('[data-action=view]').click(); await sleep(800);
    ok((await page.innerText('#vwFmtLabel')) === label, label + ' detected');
    if (sel) ok(await page.locator('#vwBody ' + sel).count() > 0, label + ' drawn');
    else ok(await page.locator('#vwBody iframe').count() === 1, label + ' drawn in frame');
    if (label === 'JSON') await page.screenshot({ path: OUT + '/4-json-preview.png' });
    if (label === 'Colours') await page.screenshot({ path: OUT + '/5-colours-preview.png' });
    await page.keyboard.press('Escape'); await sleep(350);
  }
  ok(errs.length === 0, 'no page errors ' + JSON.stringify(errs.slice(0, 3)));
  await app.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
