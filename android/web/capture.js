/* Copyit Capture Studio for Android. Screenshots, screen recording (full screen, one app window or a region;
   system audio and / or mic; front-camera picture-in-picture) and live streaming. The work is done by the app's
   native capture service (MediaProjection); this page only chooses the options and shows the state. */
(() => {
  'use strict';
  const B = window.copyitBridge, Lib = window.CopyitLib;
  const $ = id => document.getElementById(id);
  if (!B || !Lib) return;
  const SETTINGS = Lib.SETTINGS, DEF = Lib.DEFAULT_SETTINGS;
  const load = async () => ({ ...DEF, ...((await chrome.storage.local.get(SETTINGS))[SETTINGS] || {}) });
  const patch = async p => { const s = await load(); await chrome.storage.local.set({ [SETTINGS]: { ...s, ...p } }); return { ...s, ...p }; };
  const radio = (box, attr, val) => box.querySelectorAll('button').forEach(b => { const on = b.dataset[attr] === val; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
  let msgT = 0, caps = {}, tab = 'shot', shotStyle = 'screen', srcStyle = 'screen', audioMode = 'none', lastShot = null, lastRec = null, busy = false;
  const msg = (t, ok) => { const m = $('cpMsg'); clearTimeout(msgT); if (!t) { m.hidden = true; return; } m.textContent = t; m.className = 'cp-msg' + (ok ? ' ok' : ''); m.hidden = false; msgT = setTimeout(() => { m.hidden = true; }, ok ? 6000 : 12000); };
  const fmt = ms => { const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return (h ? String(h).padStart(2, '0') + ':' : '') + String(m).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };

  function setTab(t) {
    tab = ['shot', 'rec', 'live'].includes(t) ? t : 'shot';
    document.querySelectorAll('#cpTabs button').forEach(b => { const on = b.dataset.tab === tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    $('secShot').hidden = tab !== 'shot'; $('secSource').hidden = tab === 'shot'; $('secRec').hidden = tab !== 'rec'; $('secLive').hidden = tab !== 'live';
    notes();
  }
  function notes() {
    const w = caps.appWindow ? 'Android shows its own picker: choose “A single app” and only that app is captured.' : 'This Android version has no single-app picker, so the whole screen is captured. Update to Android 14 for one-app capture.';
    const r = 'After you press the button, drag a box over the part of the screen you want. It needs “Display over other apps”.';
    const st = tab === 'shot' ? shotStyle : srcStyle, el = tab === 'shot' ? $('styleNote') : $('srcNote');
    el.textContent = st === 'window' ? w : st === 'region' ? r : 'The whole screen, like you see it.';
    $('audioNote').textContent = caps.sysAudio ? 'System audio is what your phone plays (videos, games, music). Apps that block it stay silent. Mic narration records your voice.' : 'System audio needs Android 10 or newer, so only mic narration is available on this phone.';
    document.querySelectorAll('#audioMode [data-a=system],#audioMode [data-a=both]').forEach(b => { b.disabled = !caps.sysAudio; b.style.opacity = caps.sysAudio ? '' : .45; });
  }
  $('cpTabs').addEventListener('click', e => { const b = e.target.closest('button[data-tab]'); if (b) setTab(b.dataset.tab); });
  for (const [box, set] of [['shotStyle', v => { shotStyle = v; }], ['srcStyle', v => { srcStyle = v; }]]) $(box).addEventListener('click', e => { const b = e.target.closest('button[data-style]'); if (!b) return; set(b.dataset.style); radio($(box), 'style', b.dataset.style); notes(); });
  $('audioMode').addEventListener('click', e => { const b = e.target.closest('button[data-a]'); if (!b || b.disabled) return; audioMode = b.dataset.a; radio($('audioMode'), 'a', audioMode); patch({ capAudio: audioMode }); });
  $('camOn').addEventListener('change', () => { $('camOpts').hidden = !$('camOn').checked; patch({ capCam: $('camOn').checked }); });
  $('camPos').addEventListener('change', () => patch({ capCamPos: $('camPos').value }));
  $('camSize').addEventListener('change', () => patch({ capCamSize: $('camSize').value }));
  $('camShape').addEventListener('change', () => patch({ capCamShape: $('camShape').value }));
  $('recFps').addEventListener('change', () => patch({ capFps: +$('recFps').value }));
  $('recQ').addEventListener('change', () => patch({ capQuality: $('recQ').value }));
  $('cpBack').addEventListener('click', () => { if (history.length > 1) history.back(); else location.href = 'dashboard.html'; });
  $('cpTheme').addEventListener('click', () => { const dark = document.documentElement.dataset.mode === 'dark'; try { window.CopyitTheme && window.CopyitTheme.setMode ? window.CopyitTheme.setMode(dark ? 'light' : 'dark') : (document.documentElement.dataset.mode = dark ? 'light' : 'dark'); localStorage.setItem('vaultMode', dark ? 'light' : 'dark'); } catch { } });

  const camJob = () => ({ on: $('camOn').checked, pos: $('camPos').value, size: $('camSize').value, mirror: $('camMirror').checked, shape: $('camShape').value });
  const fail = r => msg((r && r.error) || 'Could not start.');
  /* ---------- screenshot ---------- */
  $('shotGo').addEventListener('click', async () => {
    if (busy) return; busy = true; const btn = $('shotGo'); btn.disabled = true; btn.textContent = 'Allow capture, then wait…'; msg('');
    try {
      await patch({ capFormat: $('shotFmt').value });
      const r = await B.invoke('cap:shot', { style: shotStyle, delay: +$('shotDelay').value, fmt: $('shotFmt').value });
      if (r && r.ok === false) fail(r);
    } catch (e) { msg(e.message || 'Could not take the screenshot.'); }
    busy = false; btn.disabled = false; btn.textContent = 'Take screenshot';
  });
  $('shotShow').addEventListener('click', () => lastShot && B.invoke('cap:showFile', { uri: lastShot.uri, mime: lastShot.mime }));
  $('shotShare').addEventListener('click', () => lastShot && B.invoke('cap:shareFile', { uri: lastShot.uri, mime: lastShot.mime }));

  /* ---------- copy text from the screen ---------- */
  const ocr = async style => {
    if (busy) return; busy = true; msg('');
    try { const r = await B.invoke('cap:ocrScreen', { style, delay: style === 'screen' ? 3 : 0 }); if (r && r.ok === false) fail(r); else if (style === 'screen') msg('Open the screen with the text. Reading in 3 seconds…', true); }
    catch (e) { msg(e.message || 'Could not read the screen.'); }
    busy = false;
  };
  $('ocrRegion').addEventListener('click', () => ocr('region'));
  $('ocrFull').addEventListener('click', () => ocr('screen'));

  /* ---------- recording + streaming ---------- */
  let st = { state: 'idle' }, timer = 0;
  function paintBar() {
    const on = st.state === 'rec' || st.state === 'paused' || st.state === 'live';
    document.body.classList.toggle('recording', on); $('cpBar').hidden = !on; $('barLive').hidden = st.state !== 'live';
    $('barPause').hidden = st.state === 'live'; $('barPause').textContent = st.state === 'paused' ? 'Resume' : 'Pause'; $('barDot').classList.toggle('paused', st.state === 'paused');
    clearInterval(timer); if (on) { const t0 = Date.now() - (st.ms || 0); const tick = () => { $('barTime').textContent = fmt(st.state === 'paused' ? st.ms : Date.now() - t0); }; tick(); timer = setInterval(tick, 500); }
    if (st.kbps) $('barKbps').textContent = Math.round(st.kbps) + ' kbps';
  }
  $('recGo').addEventListener('click', async () => {
    if (busy) return; busy = true; msg('');
    try {
      const r = await B.invoke('cap:rec', { style: srcStyle, audio: audioMode, fps: +$('recFps').value, quality: $('recQ').value, cam: camJob() });
      if (r && r.ok === false) fail(r);
    } catch (e) { msg(e.message || 'Could not start.'); }
    busy = false;
  });
  $('lvGo').addEventListener('click', async () => {
    if (busy) return; const url = $('lvUrl').value.trim(), key = $('lvKey').value.trim(); if (!/^rtmps?:\/\//i.test(url)) { msg('Type the server address first. It starts with rtmp:// or rtmps://'); return; }
    busy = true; msg('');
    try {
      patch({ streamUrl: url });
      const r = await B.invoke('cap:streamStart', { style: srcStyle, url, key, mic: $('lvMic').checked, height: +$('lvH').value, fps: +$('recFps').value, kbps: +$('lvK').value, cam: camJob() });
      if (r && r.ok === false) fail(r);
    } catch (e) { msg(e.message || 'Could not go live.'); }
    busy = false;
  });
  $('barStop').addEventListener('click', () => B.invoke(st.state === 'live' ? 'cap:streamStop' : 'cap:recStop'));
  $('barPause').addEventListener('click', () => B.invoke(st.state === 'paused' ? 'cap:recResume' : 'cap:recPause'));
  $('recShow').addEventListener('click', () => lastRec && B.invoke('cap:showFile', { uri: lastRec.uri, mime: 'video/mp4' }));
  $('recShare').addEventListener('click', () => lastRec && B.invoke('cap:shareFile', { uri: lastRec.uri, mime: 'video/mp4' }));

  B.on('cap:state', s => {
    if (!s) return; const prev = st.state; st = s; paintBar();
    if (s.state === 'shot' && s.uri) { lastShot = s; window.__copyitLastShot = s; $('shotImg').src = s.thumb || ''; $('shotPath').textContent = `${s.name || 'Screenshot'}  (${s.width} × ${s.height})`; $('shotOut').hidden = false; setTab('shot'); msg('Screenshot saved' + (s.copied ? ' and copied.' : '.'), true); }
    if (s.state === 'idle' && s.uri && s.video) { lastRec = s; $('recPath').textContent = s.name || ''; $('recOut').hidden = false; setTab('rec'); msg('Recording saved.', true); }
    if (s.state === 'idle' && prev === 'live') msg('The live stream has ended.', true);
    if (s.error) msg(s.error);
  });
  B.on('cap:cmd', (cmd, arg) => { if (cmd === 'tab') setTab(arg); });

  (async () => {
    const S = await load(); caps = await B.invoke('cap:caps').catch(() => ({}));
    audioMode = ['none', 'system', 'mic', 'both'].includes(S.capAudio) ? S.capAudio : 'none'; if (!caps.sysAudio && (audioMode === 'system' || audioMode === 'both')) audioMode = 'mic'; radio($('audioMode'), 'a', audioMode);
    $('shotFmt').value = S.capFormat === 'jpg' ? 'jpg' : 'png'; $('recFps').value = String(S.capFps || 30); $('recQ').value = S.capQuality || 'std';
    $('camOn').checked = !!S.capCam; $('camOpts').hidden = !S.capCam; $('camPos').value = S.capCamPos || 'br'; $('camSize').value = S.capCamSize || 'm'; $('camShape').value = ['rect','square','circle','squircle','wide','hex'].includes(S.capCamShape) ? S.capCamShape : 'rect'; $('lvUrl').value = S.streamUrl || '';
    const cur = await B.invoke('cap:status').catch(() => null); if (cur) { st = cur; paintBar(); }
    setTab(location.hash.slice(1) || 'shot');
  })();
})();
