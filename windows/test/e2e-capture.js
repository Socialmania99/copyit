'use strict';
/* End-to-end test for: click-to-reveal eye, white swatch, tray popup close + drag, floating window, Capture Studio
   (screenshots, recording with webcam + mic, live stream through ffmpeg). Run: xvfb-run -a node test/e2e-capture.js */
const { _electron } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const SHOTS = process.env.SHOTS || path.join(os.tmpdir(), 'copyit-shots2');
fs.mkdirSync(SHOTS, { recursive: true });
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok    ' : 'FAIL  ') + m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'copyit-e2e2-')), out = fs.mkdtempSync(path.join(os.tmpdir(), 'copyit-cap-')), streamOut = path.join(out, 'stream.mkv');
  const app = await _electron.launch({
    executablePath: require('electron'),
    args: ['--no-sandbox', '--use-fake-device-for-media-stream', process.env.APP_PATH || path.join(__dirname, '..')],
    env: { ...process.env, COPYIT_DATA: data, COPYIT_TEST: '1', COPYIT_TEST_STREAM_OUT: streamOut }
  });
  const page = await app.firstWindow(); const errors = [];
  page.on('pageerror', e => errors.push('main: ' + e)); page.on('console', m => { if (m.type() === 'error') errors.push('main: ' + m.text()); });
  await page.waitForLoadState('domcontentloaded'); await sleep(1800);
  const setS = p => page.evaluate(async p => { const s = (await chrome.storage.local.get('copyitSettings')).copyitSettings || {}; await chrome.storage.local.set({ copyitSettings: { ...s, ...p } }); }, p);
  await setS({ firstRunDone: true, capDir: out, capHistory: true, capClipboard: true });
  await page.reload(); await sleep(1500);
  const save = c => page.evaluate(async c => chrome.runtime.sendMessage({ type: 'SAVE_ENTRY', entry: { content: c, source: 'manual' } }), c);
  for (const c of ['Meeting notes for Monday', 'https://example.com/docs', 'const x = 1;', '4111 1111 1111 1111', 'password: hunter2024!', 'Verification code 482913']) await save(c);
  await sleep(900);

  /* ---- click to reveal / hide icon ---- */
  ok(await page.locator('.revtog').count() === 3, 'eye icon on each sensitive clip: ' + await page.locator('.revtog').count());
  await page.locator('.revtog').first().click(); await sleep(300);
  ok(await page.locator('.pv.blurred').count() === 2 && await page.locator('.revtog.on').count() === 1, 'eye click reveals one clip');
  await page.locator('.revtog.on').first().click(); await sleep(300);
  ok(await page.locator('.pv.blurred').count() === 3, 'eye click again hides it');
  await page.screenshot({ path: path.join(SHOTS, 'a-eye.png') });
  await setS({ clickReveal: false }); await sleep(600);
  ok(await page.locator('.revtog').count() === 0 && await page.locator('.reveal').count() === 0, 'click-reveal off: no eye and no Reveal button');
  const blurBefore = await page.locator('.pv.blurred > *:not(.reveal)').first().evaluate(e => getComputedStyle(e).filter);
  await page.locator('.pv.blurred').first().hover(); await sleep(350);
  const blurAfter = await page.locator('.pv.blurred > *:not(.reveal)').first().evaluate(e => getComputedStyle(e).filter);
  ok(/blur/.test(blurBefore) && blurAfter === 'none', `hover reveals when icon is off (${blurBefore} -> ${blurAfter})`);
  await setS({ clickReveal: true }); await sleep(400);

  /* ---- white swatch ---- */
  await page.goto('copyit://app/settings.html#appearance'); await sleep(900);
  const sw = page.locator('#gpSw button[data-c="#ffffff"]');
  ok(await sw.count() === 1, 'white swatch in custom colour panel');
  const cat = await page.evaluate(() => [...document.querySelectorAll('[data-cat]')].map(a => a.dataset.cat).join(','));
  await page.evaluate(() => { const p = document.querySelector('#gpSw'); p && p.scrollIntoView(); });
  if (await sw.isVisible().catch(() => false)) { await sw.click(); await sleep(300); ok((await page.inputValue('#gpHex')) === '#ffffff', 'clicking white sets #ffffff'); await page.screenshot({ path: path.join(SHOTS, 'b-white.png') }); }
  else console.log('note  colour panel not visible on #appearance; categories: ' + cat);
  await page.goto('copyit://app/dashboard.html'); await sleep(900);

  /* ---- tray popup: close button + drag ---- */
  await app.evaluate(() => global.__copyitTest.togglePopup({ x: 500, y: 500 })); await sleep(1500);
  const popup = app.windows().find(w => w.url().includes('popup.html'));
  ok(!!popup, 'tray popup opens');
  if (popup) {
    await popup.waitForLoadState('domcontentloaded'); await sleep(700);
    ok(await popup.locator('#winClose').count() === 1, 'popup has a close (X) button');
    ok(await popup.evaluate(() => getComputedStyle(document.querySelector('.top')).webkitAppRegion === 'drag'), 'popup header is a drag area');
    ok(await popup.evaluate(() => getComputedStyle(document.querySelector('#winClose')).webkitAppRegion === 'no-drag'), 'popup buttons stay clickable (no-drag)');
    await popup.screenshot({ path: path.join(SHOTS, 'c-popup.png') });
    await popup.click('#winPin'); await sleep(200);
    ok(await popup.evaluate(() => document.getElementById('winPin').classList.contains('on')), 'pin button keeps popup open');
    await popup.click('#winPin'); await sleep(200);
    // move like a drag would
    const moved = await app.evaluate(() => { const w = global.__copyitTest.popup(); const [x, y] = w.getPosition(); w.setPosition(x + 120, y + 60); const [nx, ny] = w.getPosition(); return nx - x === 120 && ny - y === 60; });
    ok(moved, 'popup window can be moved anywhere');
    await popup.click('#winClose'); await sleep(500);
    ok(await app.evaluate(() => !global.__copyitTest.popup().isVisible()), 'close button hides popup back to tray (app keeps running)');
  }

  /* ---- floating compact window ---- */
  await page.evaluate(() => window.copyitBridge.invoke('cmp:open')); await sleep(1800);
  const fl = app.windows().find(w => w.url().includes('compact.html'));
  ok(!!fl, 'floating window opens');
  if (fl) {
    fl.on('pageerror', e => errors.push('float: ' + e)); await fl.waitForLoadState('domcontentloaded'); await sleep(900);
    ok(await fl.locator('.fl-item').count() === 6, 'floating list shows clips: ' + await fl.locator('.fl-item').count());
    ok(await fl.locator('.fl-item .tx.blurred').count() === 3, 'floating list blurs sensitive clips');
    await fl.locator('[data-act=eye]').first().click(); await sleep(250);
    ok(await fl.locator('.fl-item .tx.blurred').count() === 2, 'floating eye reveals');
    await fl.locator('[data-act=eye]').first().click(); await sleep(250);
    ok(await fl.locator('.fl-item .tx.blurred').count() === 3, 'floating eye hides again');
    ok(await fl.evaluate(() => getComputedStyle(document.querySelector('.fl-top')).webkitAppRegion === 'drag'), 'floating header drags');
    await fl.fill('#flQ', 'meeting'); await sleep(250);
    ok(await fl.locator('.fl-item').count() === 1, 'floating search filters');
    await fl.fill('#flQ', ''); await sleep(250);
    await fl.locator('.fl-item').first().click(); await sleep(400);
    ok(await app.evaluate(({ clipboard }) => clipboard.readText().length > 0), 'click on a clip copies it');
    await fl.screenshot({ path: path.join(SHOTS, 'd-float.png') });
    const full = await app.evaluate(() => global.__copyitTest.float().getSize());
    await fl.click('#flMini'); await sleep(500);
    const mini = await app.evaluate(() => global.__copyitTest.float().getSize());
    ok(mini[1] < 80 && full[1] > 300, `shrinks to a small bar (${full} -> ${mini})`);
    await fl.screenshot({ path: path.join(SHOTS, 'd2-float-mini.png') });
    await fl.click('#flMini'); await sleep(500);
    const back = await app.evaluate(() => global.__copyitTest.float().getSize());
    ok(back[1] > 300, 'expands back');
    await fl.click('#flOp'); await sleep(200);
    ok(JSON.parse(fs.readFileSync(path.join(data, 'window-state.json'), 'utf8')).float.opacity === 85, 'see-through level changes (saved 85)');
    await fl.click('#flClose'); await sleep(400);
    ok(await app.evaluate(() => !global.__copyitTest.float().isVisible()), 'floating close hides it');
  }

  /* ---- capture studio ---- */
  await page.evaluate(() => window.copyitBridge.invoke('cap:openStudio', 'shot')); await sleep(2500);
  const st = app.windows().find(w => w.url().includes('capture.html'));
  ok(!!st, 'capture studio opens');
  if (st) {
    st.on('pageerror', e => errors.push('studio: ' + e)); st.on('console', m => { if (m.type() === 'error') errors.push('studio: ' + m.text()); });
    await sleep(1200);
    const n = await st.locator('#shotTiles .cp-tile').count();
    ok(n >= 1, 'screens listed: ' + n);
    await st.screenshot({ path: path.join(SHOTS, 'e-studio-shot.png') });

    // full screen
    const before = await page.evaluate(async () => ((await chrome.storage.local.get('savedTexts')).savedTexts || []).length);
    await st.click('#shotGo'); await sleep(3500);
    let pics = fs.readdirSync(out).filter(f => /^Copyit-.*\.png$/.test(f));
    ok(pics.length === 1 && fs.statSync(path.join(out, pics[0])).size > 2000, 'full-screen screenshot saved: ' + pics.join(','));
    ok(await app.evaluate(({ clipboard }) => !clipboard.readImage().isEmpty()), 'screenshot copied to clipboard');
    const after = await page.evaluate(async () => ((await chrome.storage.local.get('savedTexts')).savedTexts || []).length);
    ok(after === before + 1, 'screenshot added to Copyit list');
    await st.screenshot({ path: path.join(SHOTS, 'e2-studio-shot-saved.png') });

    // window list
    await st.click('#shotStyle [data-style=window]'); await sleep(600);
    const wn = await st.locator('#shotTiles .cp-tile[data-id]').count();
    if (wn === 0) console.log('note  no window list under this virtual display (no window manager); window capture is checked on real Windows'); else ok(true, 'open windows listed: ' + wn);
    if (wn) { await st.locator('#shotTiles .cp-tile[data-id]').first().click(); await st.click('#shotGo'); await sleep(3500); pics = fs.readdirSync(out).filter(f => /^Copyit-.*\.png$/.test(f)); ok(pics.length >= 2, 'window screenshot saved (' + pics.length + ' pictures)'); }

    // region: drive the drag overlay
    await st.click('#shotStyle [data-style=region]'); await sleep(300);
    const regionP = st.click('#shotGo');
    await sleep(2500);
    const snip = app.windows().find(w => w.url().includes('snip.html'));
    ok(!!snip, 'region overlay opens');
    if (snip) { await snip.mouse.move(120, 120); await snip.mouse.down(); await snip.mouse.move(520, 380, { steps: 6 }); try { await snip.mouse.up(); } catch { } }
    await regionP; await sleep(2500);
    pics = fs.readdirSync(out).filter(f => /^Copyit-.*\.png$/.test(f)); ok(pics.length >= (wn ? 3 : 2), 'region screenshot saved (' + pics.length + ' pictures)');

    // JPG + delay options present
    ok(await st.locator('#shotDelay option').count() === 4 && await st.locator('#shotFmt option').count() === 2, 'delay and format options present');

    // record: full screen + webcam PiP + mic
    await st.click('#cpTabs [data-tab=rec]'); await sleep(800);
    await st.screenshot({ path: path.join(SHOTS, 'f-studio-rec.png') });
    await st.click('#audioMode [data-a=both]'); await sleep(700);
    ok(await st.locator('#micSel option').count() >= 1, 'microphone list filled');
    await st.check('#camOn'); await sleep(1200);
    ok(await st.locator('#camSel option').count() >= 1 && await st.locator('#camOpts').isVisible(), 'camera options shown');
    await st.screenshot({ path: path.join(SHOTS, 'f2-studio-cam.png') });
    await st.click('#recGo'); await sleep(1500);
    ok(await st.evaluate(() => document.body.classList.contains('recording')), 'recording bar active');
    const sz = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find(w => w.getTitle().includes('Capture Studio')).getSize());
    ok(sz[1] < 120, 'studio shrinks to a bar while recording: ' + sz);
    await sleep(3500);
    spawnSync('import', ['-window', 'root', path.join(SHOTS, 'f3-recording-bar-root.png')], { env: process.env });
    await st.click('#barPause'); await sleep(900); ok((await st.textContent('#barPause')) === 'Resume', 'pause works');
    await st.click('#barPause'); await sleep(1500);
    await st.click('#barStop'); await sleep(2500);
    const vids = fs.readdirSync(out).filter(f => /\.(mp4|webm)$/.test(f));
    if (vids.length === 1 && /\.webm$/.test(vids[0])) { ok(await st.locator('#recMp4').isVisible(), 'convert-to-MP4 button offered for webm'); await st.click('#recMp4'); for (let i = 0; i < 240 && !(await st.locator('#recMp4').isHidden()); i++) await sleep(500); const mp = fs.readdirSync(out).filter(f => /\.mp4$/.test(f)); const pr = mp[0] ? spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name', '-of', 'csv=p=0', path.join(out, mp[0])], { encoding: 'utf8' }).stdout : ''; ok(/h264/.test(pr) && /aac/.test(pr), 'converted to H.264/AAC MP4: ' + pr.trim().replace(/\n/g, ' ')); vids.splice(0, vids.length, ...mp); }
    ok(vids.length === 1 && fs.statSync(path.join(out, vids[0])).size > 5000, 'recording file saved: ' + vids.map(v => v + ' ' + fs.statSync(path.join(out, v)).size).join(','));
    if (vids.length) {
      const pr = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,codec_name,width,height', '-of', 'csv=p=0', path.join(out, vids[0])], { encoding: 'utf8' });
      console.log('      probe: ' + pr.stdout.trim().replace(/\n/g, ' | '));
      ok(/video/.test(pr.stdout) && /audio/.test(pr.stdout), 'recording has picture and microphone sound');
    }
    ok(!(await st.evaluate(() => document.body.classList.contains('recording'))), 'studio back to normal after stop');

    // region recording
    await st.uncheck('#camOn'); await st.click('#srcStyle [data-style=region]'); await sleep(300);
    const pickP = st.click('#srcTiles .cp-tile.region'); await sleep(2500);
    const sn2 = app.windows().find(w => w.url().includes('snip.html'));
    if (sn2) { await sn2.mouse.move(100, 100); await sn2.mouse.down(); await sn2.mouse.move(500, 340, { steps: 5 }); try { await sn2.mouse.up(); } catch { } }
    await pickP; await sleep(1500);
    ok(await st.locator('#regionNote').isVisible(), 'region chosen for recording');
    await st.click('#audioMode [data-a=none]'); await st.click('#recGo'); await sleep(3500); await st.click('#barStop'); await sleep(2500);
    const vids2 = fs.readdirSync(out).filter(f => /\.(mp4|webm)$/.test(f));
    ok(vids2.length === 2, 'region recording saved');
    const newest = vids2.find(f => !vids.includes(f)) || vids2[vids2.length - 1];
    if (newest) { const pr = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', path.join(out, newest)], { encoding: 'utf8' }); const [w, h] = pr.stdout.trim().split(',').map(Number); console.log('      region size: ' + w + 'x' + h); ok(w > 100 && w < 700 && h > 100 && h < 500, 'region video is cropped to the box'); }

    // live stream (ffmpeg writes to a test file instead of the internet)
    await st.click('#cpTabs [data-tab=live]'); await sleep(900);
    const ff = await st.locator('#lvFf').innerText(); ok(/ffmpeg is ready/.test(ff), 'ffmpeg detected: ' + ff.slice(0, 40));
    await st.fill('#lvUrl', ''); await st.click('#lvGo'); await sleep(500);
    ok(/server address/i.test(await st.locator('#cpMsg').innerText()), 'empty address is refused politely');
    await st.fill('#lvUrl', 'rtmp://live.example.invalid/app'); await st.fill('#lvKey', 'abc123');
    await st.click('#audioMode [data-a=mic]'); await sleep(500);
    await st.click('#lvGo'); await sleep(1500);
    ok(await st.evaluate(() => document.body.classList.contains('recording')) && await st.locator('#barLive').isVisible(), 'LIVE badge shown');
    await sleep(5000);
    await st.screenshot({ path: path.join(SHOTS, 'g-live.png') });
    await st.click('#barStop'); await sleep(3500);
    ok(fs.existsSync(streamOut) && fs.statSync(streamOut).size > 3000, 'stream data reached ffmpeg output: ' + (fs.existsSync(streamOut) ? fs.statSync(streamOut).size : 0));
    if (fs.existsSync(streamOut)) { const pr = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name,height', '-of', 'csv=p=0', streamOut], { encoding: 'utf8' }); console.log('      stream probe: ' + pr.stdout.trim().replace(/\n/g, ' | ')); ok(/h264/.test(pr.stdout) && /aac/.test(pr.stdout) && /720/.test(pr.stdout), 'stream is H.264 + AAC at 720p'); }
    ok(!fs.readFileSync(path.join(data, 'store.json'), 'utf8').includes('abc123'), 'stream key is never saved');
    // junk address rejected by the main process
    await app.evaluate(() => { delete process.env.COPYIT_TEST_STREAM_OUT; });
    const bad = await st.evaluate(() => window.copyitBridge.invoke('cap:streamStart', { url: 'http://evil.example/x', key: '' }));
    ok(bad && !bad.ok && /rtmp/.test(bad.error), 'non-rtmp address rejected');
  }

  // blocked: camera permission for non-studio pages
  const perm = await page.evaluate(async () => { try { await navigator.mediaDevices.getUserMedia({ video: true }); return 'granted'; } catch (e) { return e.name; } });
  ok(perm !== 'granted', 'dashboard cannot open the camera (' + perm + ')');
  const blocked = await page.evaluate(() => window.copyitBridge.invoke('cap:shotScreen', {}).then(r => r && r.error || 'allowed').catch(() => 'rejected'));
  console.log('      page-level capture call result: ' + String(blocked).slice(0, 40));

  const real = errors.filter(e => !/gvt1|proxy|Autofill|net::ERR/i.test(e));
  ok(real.length === 0, 'no page errors' + (real.length ? ': ' + real.slice(0, 4).join(' || ') : ''));
  await app.close();
  console.log(fails ? `\n${fails} FAILED` : '\nall capture e2e checks passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error('E2E crashed:', e); process.exit(2); });
