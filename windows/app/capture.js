/* Copyit Capture Studio (page). Screenshots, screen recording (full screen, window or region; system audio and/or microphone;
   optional webcam picture-in-picture) and live streaming. Recording is done here with the browser engine; the data goes to the
   main process in small pieces which saves the file or feeds ffmpeg for a live stream. */
(() => {
  'use strict';
  const B = window.copyitBridge, Lib = window.CopyitLib;
  const $ = id => document.getElementById(id);
  if (!B || !Lib) return;
  const SETTINGS = Lib.SETTINGS, DEF = Lib.DEFAULT_SETTINGS;
  const load = async () => ({ ...DEF, ...((await chrome.storage.local.get(SETTINGS))[SETTINGS] || {}) });
  const patch = async p => { const s = await load(); await chrome.storage.local.set({ [SETTINGS]: { ...s, ...p } }); return { ...s, ...p }; };
  let S = { ...DEF };

  /* ---------- small helpers ---------- */
  let msgT = 0;
  const msg = (t, ok) => { const m = $('cpMsg'); clearTimeout(msgT); if (!t) { m.hidden = true; return; } m.textContent = t; m.className = 'cp-msg' + (ok ? ' ok' : ''); m.hidden = false; msgT = setTimeout(() => { m.hidden = true; }, ok ? 6000 : 12000); };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const kbd = a => String(a || '').replace('CommandOrControl', 'Ctrl').replace(/\+/g, ' + ');
  const radio = (box, attr, val) => box.querySelectorAll('button').forEach(b => { const on = b.dataset[attr] === val; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
  const evenN = n => Math.max(2, Math.round(n / 2) * 2);

  /* ---------- tabs ---------- */
  let tab = 'shot';
  function setTab(t) {
    tab = ['shot', 'rec', 'live'].includes(t) ? t : 'shot';
    document.querySelectorAll('#cpTabs button').forEach(b => { const on = b.dataset.tab === tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    $('secShot').hidden = tab !== 'shot'; $('secSource').hidden = tab === 'shot'; $('secRec').hidden = tab !== 'rec'; $('secLive').hidden = tab !== 'live';
    refreshSources(); if (tab === 'live') checkFfmpeg();
    if (typeof camPreview === 'function' && ($('camOn').checked || camStream)) camPreview();
  }
  $('cpTabs').addEventListener('click', e => { const b = e.target.closest('button[data-tab]'); if (b) setTab(b.dataset.tab); });

  /* ---------- sources (screens and windows) ---------- */
  let sources = [], shotStyle = 'screen', srcStyle = 'screen', shotPick = null, srcPick = null, region = null;
  const tileHtml = (s, on) => `<button type="button" class="cp-tile${on ? ' on' : ''}" data-id="${s.id.replace(/"/g, '')}"><img src="${s.thumb}" alt=""><span>${s.icon ? `<img src="${s.icon}" alt="">` : ''}${esc(s.name)}</span></button>`;
  const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function paint() {
    for (const [box, style, pick] of [[$('shotTiles'), shotStyle, shotPick], [$('srcTiles'), srcStyle, srcPick]]) {
      if (style === 'region') {
        box.innerHTML = `<button type="button" class="cp-tile region" data-region="1">${region && box.id === 'srcTiles' ? 'Change the area' : 'Drag a box on your screen'}</button>`;
        continue;
      }
      const list = sources.filter(s => s.kind === style);
      box.innerHTML = list.length ? list.map(s => tileHtml(s, pick === s.id)).join('') : `<p class="cp-empty">${style === 'window' ? 'No open windows found. Open the window you want, then press refresh.' : 'No screen found.'}</p>`;
    }
    const rn = $('regionNote'); rn.hidden = !(srcStyle === 'region' && region);
    if (region) rn.textContent = `Area: ${region.rect.w} × ${region.rect.h} px. Press Start to record only this part of the screen.`;
  }
  async function refreshSources() {
    try { sources = await B.invoke('cap:sources') || []; } catch { sources = []; }
    if (!shotPick || !sources.some(s => s.id === shotPick)) shotPick = (sources.find(s => s.kind === shotStyle) || {}).id || null;
    if (!srcPick || !sources.some(s => s.id === srcPick)) srcPick = (sources.find(s => s.kind === srcStyle) || {}).id || null;
    paint();
  }
  function bindStyle(boxId, get, set, tilesId) {
    $(boxId).addEventListener('click', e => {
      const b = e.target.closest('button[data-style]'); if (!b) return;
      set(b.dataset.style); radio($(boxId), 'style', b.dataset.style);
      const first = sources.find(s => s.kind === b.dataset.style); if (boxId === 'shotStyle') shotPick = first ? first.id : null; else srcPick = first ? first.id : null;
      paint();
    });
  }
  bindStyle('shotStyle', () => shotStyle, v => { shotStyle = v; });
  bindStyle('srcStyle', () => srcStyle, v => { srcStyle = v; });
  $('shotTiles').addEventListener('click', e => { const t = e.target.closest('.cp-tile'); if (t && t.dataset.id) { shotPick = t.dataset.id; paint(); } });
  $('srcTiles').addEventListener('click', async e => {
    const t = e.target.closest('.cp-tile'); if (!t) return;
    if (t.dataset.region) { const r = await B.invoke('cap:pickRegion').catch(() => null); if (r && r.ok) { region = r; paint(); } return; }
    srcPick = t.dataset.id; paint();
  });

  /* ---------- screenshots ---------- */
  let lastShot = '';
  $('shotGo').addEventListener('click', async () => {
    const btn = $('shotGo'), delay = +$('shotDelay').value, hide = S.capHideSelf !== false;
    await patch({ capFormat: $('shotFmt').value }); S.capFormat = $('shotFmt').value;
    btn.disabled = true; btn.textContent = delay ? `Capturing in ${delay} seconds…` : 'Capturing…'; msg('');
    try {
      let r;
      if (shotStyle === 'region') r = await B.invoke('cap:shotRegion', { delay, hide });
      else if (shotStyle === 'window') { if (!shotPick) throw new Error('Choose a window first.'); r = await B.invoke('cap:shotWindow', { id: shotPick, delay, hide }); }
      else { const sc = sources.find(s => s.id === shotPick); r = await B.invoke('cap:shotScreen', { displayId: sc && sc.displayId, delay, hide }); }
      if (r && r.ok) { lastShot = r.file; $('shotImg').src = r.thumb; $('shotPath').textContent = `${r.file}  (${r.width} × ${r.height})`; $('shotOut').hidden = false; msg('Screenshot saved' + (S.capClipboard !== false ? ' and copied.' : '.'), true); }
      else if (r && r.error) msg(r.error);
    } catch (e) { msg(e.message || 'Could not take the screenshot.'); }
    btn.disabled = false; btn.textContent = 'Take screenshot';
  });
  $('shotShow').addEventListener('click', () => B.invoke('cap:showFile', lastShot));

  /* ---------- sound + webcam options ---------- */
  let audioMode = 'none';
  $('audioMode').addEventListener('click', async e => {
    const b = e.target.closest('button[data-a]'); if (!b) return;
    audioMode = b.dataset.a; radio($('audioMode'), 'a', audioMode); patch({ capAudio: audioMode });
    const mic = audioMode === 'mic' || audioMode === 'both'; $('micWrap').hidden = !mic; if (mic) await devices(true);
  });
  async function devices(ask) {
    try {
      let list = await navigator.mediaDevices.enumerateDevices();
      if (ask && !list.some(d => d.label)) { try { (await navigator.mediaDevices.getUserMedia({ audio: true, video: $('camOn').checked })).getTracks().forEach(t => t.stop()); list = await navigator.mediaDevices.enumerateDevices(); } catch (e) { msg('Windows blocked the microphone or camera. Open Windows Settings > Privacy & security and allow desktop apps to use them.'); } }
      const fill = (sel, kind, label) => { const cur = sel.value; sel.innerHTML = list.filter(d => d.kind === kind).map((d, i) => `<option value="${esc(d.deviceId)}">${esc(d.label || `${label} ${i + 1}`)}</option>`).join('') || `<option value="">No ${label.toLowerCase()} found</option>`; if (cur) sel.value = cur; };
      fill($('micSel'), 'audioinput', 'Microphone'); fill($('camSel'), 'videoinput', 'Camera');
    } catch { }
  }
  /* ---------- webcam: one camera stream shared by the live preview and the recording ---------- */
  const PIP = window.CopyitPip;
  let camStream = null, camOpening = null, camId = '', camOpt = PIP.normalize({}), stageRaf = 0, stageBg = null;
  const camEl = () => $('camPrev');
  const accentCss = () => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#3b6ef5';
  async function openCam() {
    const want = $('camSel').value || '';
    if (camStream && camStream.getVideoTracks().some(t => t.readyState === 'live') && want === camId) return camStream;
    if (camOpening) return camOpening;
    closeCam();
    camOpening = (async () => {
      const dev = want ? { deviceId: { exact: want } } : {};
      let st;
      try { st = await navigator.mediaDevices.getUserMedia({ video: { ...dev, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }); }
      catch (e) { st = await navigator.mediaDevices.getUserMedia({ video: want ? { deviceId: { exact: want } } : true, audio: false }); }
      camStream = st; camId = want;
      const v = camEl(); v.srcObject = st; try { await v.play(); } catch { }
      if (!v.videoWidth) await new Promise(r => { v.onloadeddata = r; setTimeout(r, 2500); });
      st.getVideoTracks()[0].addEventListener('ended', () => { if (camStream === st) camStream = null; });
      return st;
    })();
    try { return await camOpening; } finally { camOpening = null; }
  }
  function closeCam() { if (camStream) { camStream.getTracks().forEach(t => t.stop()); camStream = null; } const v = camEl(); if (v) v.srcObject = null; }
  async function camPreview() {
    if (!$('camOn').checked || tab === 'shot') { closeCam(); stopStage(); return; }
    try { await openCam(); await devices(false); startStage(); }
    catch { msg('No camera could be opened. Check that it is connected and allowed in Windows Settings > Privacy & security > Camera.'); $('camOn').checked = false; $('camOpts').hidden = true; patch({ capCam: false }); closeCam(); stopStage(); }
  }
  /* live placement preview: the chosen screen as a backdrop, the camera drawn exactly like the recording will draw it */
  function startStage() { if (!stageRaf) stageRaf = requestAnimationFrame(stageLoop); }
  function stopStage() { if (stageRaf) cancelAnimationFrame(stageRaf); stageRaf = 0; }
  function stageBackdrop() {
    const src = srcStyle === 'region' ? null : sources.find(s => s.id === srcPick) || sources.find(s => s.kind === 'screen');
    const url = src && src.thumb; if (!url) { stageBg = null; return; }
    if (!stageBg || stageBg.dataset.u !== url) { const i = new Image(); i.dataset.u = url; i.src = url; stageBg = i; }
  }
  function stageLoop() {
    stageRaf = 0; if (!$('camOn').checked || document.hidden || session) return; /* paused while recording */
    const c = $('camStage'), g = c.getContext('2d'); stageBackdrop();
    if (stageBg && stageBg.complete && stageBg.naturalWidth) g.drawImage(stageBg, 0, 0, c.width, c.height);
    else { const gr = g.createLinearGradient(0, 0, c.width, c.height); gr.addColorStop(0, '#2a3350'); gr.addColorStop(1, '#101521'); g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height); }
    camStageRect = PIP.draw(g, camEl(), camOpt, c.width, c.height, accentCss());
    stageRaf = requestAnimationFrame(stageLoop);
  }
  let camStageRect = null;
  function saveCam() {
    patch({ capCamShape: camOpt.shape, capCamPct: camOpt.size, capCamX: camOpt.x, capCamY: camOpt.y, capCamBorder: camOpt.border, capCamBW: camOpt.bw, capCamShadow: camOpt.shadow, capCamMirror: camOpt.mirror, capCamPos: '' });
  }
  function camUi() {
    $('camShape').innerHTML = Object.entries(PIP.SHAPES).map(([k, v]) => `<button type="button" role="radio" data-shape="${k}" aria-checked="${k === camOpt.shape}" class="${k === camOpt.shape ? 'on' : ''}"><i style="${shapeCss(k)}"></i>${v.label}</button>`).join('');
    $('camPosGrid').innerHTML = Object.entries(PIP.POSITIONS).map(([k, p]) => `<button type="button" data-p="${k}" title="${k}" aria-label="Place ${k}" class="${Math.abs(p[0] - camOpt.x) < .02 && Math.abs(p[1] - camOpt.y) < .02 ? 'on' : ''}"></button>`).join('');
    $('camPct').value = camOpt.size; $('camPctV').textContent = camOpt.size + '%'; $('camBW').value = camOpt.bw; $('camBWV').textContent = camOpt.bw;
    $('camBorder').value = camOpt.border; $('camShadow').checked = camOpt.shadow; $('camMirror').checked = camOpt.mirror;
  }
  function shapeCss(k) {
    return ({ circle: 'width:28px;height:28px;border-radius:50%', squircle: 'width:28px;height:28px;border-radius:32%', rounded: 'border-radius:7px', square: 'width:28px;height:28px;border-radius:2px', portrait: 'width:22px;height:30px;border-radius:5px', hexagon: 'width:28px;height:28px;clip-path:polygon(25% 4%,75% 4%,100% 50%,75% 96%,25% 96%,0 50%)', strip: 'width:40px;height:17px;border-radius:5px' })[k];
  }
  const camSet = p => { camOpt = { ...camOpt, ...p }; camUi(); saveCam(); };
  $('camShape').addEventListener('click', e => { const b = e.target.closest('button[data-shape]'); if (b) camSet({ shape: b.dataset.shape }); });
  $('camPosGrid').addEventListener('click', e => { const b = e.target.closest('button[data-p]'); if (b) { const p = PIP.POSITIONS[b.dataset.p]; camSet({ x: p[0], y: p[1] }); } });
  $('camPct').addEventListener('input', () => { camOpt.size = +$('camPct').value; $('camPctV').textContent = camOpt.size + '%'; }); $('camPct').addEventListener('change', () => camSet({ size: +$('camPct').value }));
  $('camBW').addEventListener('input', () => { camOpt.bw = +$('camBW').value; $('camBWV').textContent = camOpt.bw; }); $('camBW').addEventListener('change', () => camSet({ bw: +$('camBW').value }));
  $('camBorder').addEventListener('change', () => camSet({ border: $('camBorder').value }));
  $('camShadow').addEventListener('change', () => camSet({ shadow: $('camShadow').checked }));
  $('camMirror').addEventListener('change', () => camSet({ mirror: $('camMirror').checked }));
  let camBubble = true;
  $('camBubble').addEventListener('change', () => { camBubble = $('camBubble').checked; patch({ capCamBubble: camBubble }); });
  /* drag the camera inside the preview */
  (() => {
    const c = $('camStage'); let drag = null;
    const pos = e => { const r = c.getBoundingClientRect(); return { px: (e.clientX - r.left) / r.width * c.width, py: (e.clientY - r.top) / r.height * c.height }; };
    c.addEventListener('pointerdown', e => { if (!camStageRect) return; const p = pos(e), r = camStageRect; const inside = p.px >= r.x && p.px <= r.x + r.w && p.py >= r.y && p.py <= r.y + r.h; drag = inside ? { dx: p.px - r.x, dy: p.py - r.y, w: r.w, h: r.h } : { dx: r.w / 2, dy: r.h / 2, w: r.w, h: r.h }; c.setPointerCapture(e.pointerId); c.classList.add('drag'); move(e); });
    const move = e => { if (!drag) return; const p = pos(e), m = Math.round(Math.min(c.width, c.height) * .03); const fx = (p.px - drag.dx - m) / Math.max(1, c.width - drag.w - 2 * m), fy = (p.py - drag.dy - m) / Math.max(1, c.height - drag.h - 2 * m); camOpt.x = Math.min(1, Math.max(0, fx)); camOpt.y = Math.min(1, Math.max(0, fy)); };
    c.addEventListener('pointermove', move);
    const end = () => { if (!drag) return; drag = null; c.classList.remove('drag'); camUi(); saveCam(); };
    c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
  })();
  $('camOn').addEventListener('change', async () => { $('camOpts').hidden = !$('camOn').checked; patch({ capCam: $('camOn').checked }); if ($('camOn').checked) await devices(true); camPreview(); });
  $('camSel').addEventListener('change', camPreview);
  window.CopyitCamDebug = { get opt() { return camOpt; }, get stream() { return camStream; } };
  $('recFps').addEventListener('change', () => patch({ capFps: +$('recFps').value }));
  $('recQ').addEventListener('change', () => patch({ capQuality: $('recQ').value }));

  /* ---------- recording engine ---------- */
  const QUALITY = { small: 2.5e6, std: 5e6, high: 10e6 };
  const pickMime = list => list.find(m => { try { return MediaRecorder.isTypeSupported(m); } catch { return false; } }) || '';
  let session = null;                // the running recording or stream

  async function buildStream({ needSilentAudio }) {
    const fps = +$('recFps').value || 30, cleanup = [], notes = [];
    const src = srcStyle === 'region' ? (region ? sources.find(s => s.kind === 'screen' && String(s.displayId) === String(region.displayId)) : null) : sources.find(s => s.id === srcPick);
    if (!src) throw new Error(srcStyle === 'region' ? 'Drag a box on your screen first.' : 'Choose a screen or window first.');
    const wantSys = audioMode === 'system' || audioMode === 'both', wantMic = audioMode === 'mic' || audioMode === 'both';
    const vc = { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: src.id, maxFrameRate: fps, maxWidth: 7680, maxHeight: 4320 } };
    let screen, sysOk = false;
    if (wantSys && src.kind === 'screen') {
      try { screen = await navigator.mediaDevices.getUserMedia({ audio: { mandatory: { chromeMediaSource: 'desktop' } }, video: vc }); sysOk = screen.getAudioTracks().length > 0; } catch { screen = null; }
      if (!sysOk && screen) { /* video only */ }
    }
    if (wantSys && src.kind !== 'screen') notes.push('System audio is only available when you record a whole screen, so this window is recorded without it.');
    if (wantSys && src.kind === 'screen' && !sysOk) notes.push('System audio could not be started, so it is not in this recording.');
    if (!screen) screen = await navigator.mediaDevices.getUserMedia({ audio: false, video: vc });
    cleanup.push(() => screen.getTracks().forEach(t => t.stop()));

    let video = screen.getVideoTracks()[0];
    const cam = $('camOn').checked, crop = srcStyle === 'region' && region;
    /* screen and region: the camera is a real window on the screen that the user can drag while recording; one window: drawn into the picture */
    const bubble = cam && camBubble && src.kind === 'screen';
    if (bubble) {
      closeCam();
      const disp = srcStyle === 'region' && region ? region.displayId : src.displayId;
      const wpx = Math.round(Math.min(640, Math.max(160, (region && srcStyle === 'region' ? region.bounds.width : (src.bounds ? src.bounds.width : 1920)) * camOpt.size / 100)));
      const ok = await B.invoke('cap:bubbleOpen', { ...camOpt, deviceId: $('camSel').value || '' }, wpx, disp, { x: camOpt.x, y: camOpt.y }).catch(() => null);
      if (ok === true) { cleanup.push(() => { B.invoke('cap:bubbleClose').catch(() => { }); }); notes.push('Drag the camera bubble anywhere on the screen while recording. Scroll to resize, double-click to change shape.'); }
      else notes.push('The camera bubble could not be opened.');
    }
    if ((cam && !bubble) || crop) {
      const vid = document.createElement('video'); vid.muted = true; vid.srcObject = new MediaStream([video]); await vid.play();
      await new Promise(r => { if (vid.videoWidth) r(); else vid.onloadedmetadata = r; });
      let sx = 0, sy = 0, sw = vid.videoWidth, sh = vid.videoHeight;
      if (crop) { const kx = vid.videoWidth / region.bounds.width, ky = vid.videoHeight / region.bounds.height; sx = Math.round(region.rect.x * kx); sy = Math.round(region.rect.y * ky); sw = Math.min(vid.videoWidth - sx, Math.round(region.rect.w * kx)); sh = Math.min(vid.videoHeight - sy, Math.round(region.rect.h * ky)); }
      const cw = evenN(sw), ch = evenN(sh), canvas = document.createElement('canvas'); canvas.width = cw; canvas.height = ch;
      const g = canvas.getContext('2d', { alpha: false });
      let cv = null, camNote = '';
      if (cam) {
        try { await openCam(); cv = camEl(); if (cv.paused) await cv.play().catch(() => { }); } catch { notes.push('The camera could not be opened, so it is not in this recording.'); cv = null; }
      }
      const opt = { ...camOpt }, acc = accentCss();
      const draw = () => {
        g.drawImage(vid, sx, sy, sw, sh, 0, 0, cw, ch);
        if (cv) PIP.draw(g, cv, opt, cw, ch, acc);
      };
      draw(); const timer = setInterval(draw, Math.round(1000 / fps)); cleanup.push(() => clearInterval(timer));
      video = canvas.captureStream(fps).getVideoTracks()[0];
      if (cam && !cv && !notes.length) notes.push('The camera could not be opened, so it is not in this recording.');
    }

    const audioTracks = [];
    if (sysOk) audioTracks.push(...screen.getAudioTracks());
    if (wantMic) {
      try { const mic = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: $('micSel').value ? { exact: $('micSel').value } : undefined, echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false }); cleanup.push(() => mic.getTracks().forEach(t => t.stop())); audioTracks.push(...mic.getAudioTracks()); }
      catch { notes.push('The microphone could not be opened, so your voice is not recorded.'); }
    }
    let audio = null;
    if (audioTracks.length > 1 || (!audioTracks.length && needSilentAudio)) {
      const ac = new AudioContext(), dest = ac.createMediaStreamDestination();
      audioTracks.forEach(t => ac.createMediaStreamSource(new MediaStream([t])).connect(dest));
      cleanup.push(() => ac.close().catch(() => { }));
      audio = dest.stream.getAudioTracks()[0];
    } else if (audioTracks.length === 1) audio = audioTracks[0];
    return { stream: new MediaStream(audio ? [video, audio] : [video]), cleanup: () => cleanup.forEach(f => { try { f(); } catch { } }), notes, hasAudio: !!audio };
  }

  /* a recorder whose pieces are sent to the main process one after the other */
  function makeRecorder(stream, mimes, bps, send) {
    const mime = pickMime(mimes), rec = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: bps, audioBitsPerSecond: 128000 });
    let q = Promise.resolve();
    rec.ondataavailable = e => { if (e.data && e.data.size) q = q.then(async () => send(await e.data.arrayBuffer())).catch(() => { }); };
    const stopped = new Promise(res => { rec.onstop = () => q.then(res); });
    return { rec, mime, stopped };
  }

  const fmt = ms => { const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return (h ? String(h).padStart(2, '0') + ':' : '') + String(m).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
  function barOn(on, live) {
    document.body.classList.toggle('recording', on); $('cpBar').hidden = !on; $('barLive').hidden = !live;
    B.invoke('cap:recBar', on).catch(() => { });
  }

  async function startSession(kind) {
    if (session) return;
    msg('');
    const live = kind === 'live', saveFile = !live || $('lvSave').checked;
    let built = null, fileRec = null, streamRec = null, fileId = null;
    try {
      if (live) {
        const url = $('lvUrl').value.trim(), key = $('lvKey').value.trim();
        if (!url) throw new Error('Type the server address first.');
        const r = await B.invoke('cap:streamStart', { url, key, height: +$('lvH').value, fps: +$('recFps').value, kbps: +$('lvK').value });
        if (!r || !r.ok) { if (r && r.needFfmpeg) checkFfmpeg(); throw new Error((r && r.error) || 'Could not start the stream.'); }
        patch({ streamUrl: url });
      }
      built = await buildStream({ needSilentAudio: live });
      const bps = QUALITY[$('recQ').value] || QUALITY.std;
      if (saveFile) {
        const mimes = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
        const mime = pickMime(mimes), ext = /mp4/.test(mime) ? 'mp4' : 'webm', b = await B.invoke('cap:recBegin', ext);
        if (!b || !b.ok) throw new Error('Could not create the file.');
        fileId = b.id; fileRec = makeRecorder(built.stream, mimes, bps, buf => B.invoke('cap:recChunk', fileId, buf));
      }
      if (live) streamRec = makeRecorder(built.stream, ['video/webm;codecs=vp8,opus', 'video/webm;codecs=vp8', 'video/webm'], 3e6, buf => B.invoke('cap:streamChunk', buf));
      session = { kind, built, fileRec, streamRec, fileId, t0: Date.now(), paused: 0, pausedAt: 0, ended: false };
      built.stream.getVideoTracks()[0].addEventListener('ended', () => stopSession());
      if (fileRec) fileRec.rec.start(1000);
      if (streamRec) streamRec.rec.start(250);
      session.timer = setInterval(() => { const s = session; if (!s) return; $('barTime').textContent = fmt((s.pausedAt || Date.now()) - s.t0 - s.paused); }, 500);
      $('barTime').textContent = '00:00'; $('barPause').textContent = 'Pause'; $('barDot').classList.remove('paused'); $('barPause').hidden = live;
      barOn(true, live);
      if (built.notes.length) setTimeout(() => msg(built.notes.join(' ')), 600);
    } catch (e) {
      if (built) built.cleanup();
      if (fileId) B.invoke('cap:recEnd', fileId).catch(() => { });
      if (live) B.invoke('cap:streamStop').catch(() => { });
      session = null; barOn(false);
      msg(e && e.name === 'NotAllowedError' ? 'Windows did not allow capture. Check Settings > Privacy & security for camera, microphone and screen.' : (e && e.message) || 'Could not start.');
    }
  }
  async function stopSession() {
    const s = session; if (!s || s.ended) return; s.ended = true; clearInterval(s.timer);
    try { if (s.fileRec && s.fileRec.rec.state !== 'inactive') s.fileRec.rec.stop(); if (s.streamRec && s.streamRec.rec.state !== 'inactive') s.streamRec.rec.stop(); } catch { }
    await Promise.all([s.fileRec && s.fileRec.stopped, s.streamRec && s.streamRec.stopped].filter(Boolean));
    s.built.cleanup();
    if (s.kind === 'live') await B.invoke('cap:streamStop').catch(() => { });
    let out = null; if (s.fileId) out = await B.invoke('cap:recEnd', s.fileId).catch(() => null);
    session = null; barOn(false); if ($('camOn').checked) startStage();
    if (out && out.ok) { lastRec = out.file; $('recPath').textContent = out.file; $('recOut').hidden = false; $('recMp4').hidden = !/\.webm$/i.test(out.file); if (tab !== 'rec') setTab('rec'); msg('Recording saved.', true); }
    else if (s.kind === 'live') msg('The live stream has ended.', true);
  }
  let lastRec = '';
  $('barStop').addEventListener('click', stopSession);
  $('barPause').addEventListener('click', () => {
    const s = session; if (!s || !s.fileRec) return; const r = s.fileRec.rec;
    if (r.state === 'recording') { r.pause(); s.pausedAt = Date.now(); $('barPause').textContent = 'Resume'; $('barDot').classList.add('paused'); }
    else if (r.state === 'paused') { r.resume(); s.paused += Date.now() - s.pausedAt; s.pausedAt = 0; $('barPause').textContent = 'Pause'; $('barDot').classList.remove('paused'); }
  });
  $('recGo').addEventListener('click', () => startSession('rec'));
  $('recShow').addEventListener('click', () => B.invoke('cap:showFile', lastRec));
  $('recMp4').addEventListener('click', async () => {
    const b = $('recMp4'); b.disabled = true; b.textContent = 'Converting…';
    const r = await B.invoke('cap:toMp4', lastRec).catch(() => null);
    b.disabled = false; b.textContent = 'Convert to MP4 (plays everywhere)';
    if (r && r.ok) { lastRec = r.file; $('recPath').textContent = r.file; b.hidden = true; msg('Saved as MP4.', true); } else msg((r && r.error) || 'Could not convert. ffmpeg is needed.');
  });
  $('lvGo').addEventListener('click', () => startSession('live'));

  /* ---------- live stream status ---------- */
  async function checkFfmpeg() {
    const box = $('lvFf'); const r = await B.invoke('cap:ffmpeg').catch(() => ({ ok: false }));
    if (r && r.ok) { box.className = 'cp-ff'; box.textContent = 'ffmpeg is ready. ' + (r.version || ''); }
    else { box.className = 'cp-ff bad'; box.innerHTML = 'Live streaming needs the free program <b>ffmpeg</b>, which Copyit does not include. Install it (for example: winget install ffmpeg) or choose ffmpeg.exe. <button type="button" class="btn sm" id="lvPick">Choose ffmpeg.exe</button>'; $('lvPick').addEventListener('click', async () => { const p = await B.invoke('cap:pickFfmpeg').catch(() => null); if (p && p.ok) checkFfmpeg(); }); }
  }
  B.on('cap:streamState', st => {
    if (!st) return;
    if (st.state === 'live' && st.kbps) $('barKbps').textContent = Math.round(st.kbps) + ' kbps';
    if (st.state === 'error' && session && session.kind === 'live') { msg('Stream problem: ' + (st.line || 'the server did not accept the connection') + '. Check the address and key.'); stopSession(); }
    if (st.state === 'ended' && st.code && session && session.kind === 'live') { msg('The stream stopped: ' + (st.line || 'ffmpeg ended unexpectedly') + '.'); stopSession(); }
  });

  /* ---------- commands from shortcuts / main ---------- */
  B.on('cap:cmd', (cmd, arg) => {
    if (cmd === 'tab') setTab(arg);
    if (cmd === 'toggleRecord') { if (session) stopSession(); else { srcStyle = 'screen'; srcPick = null; setTab('rec'); refreshSources().then(() => { srcPick = (sources.find(s => s.kind === 'screen') || {}).id; startSession('rec'); }); } }
  });
  addEventListener('beforeunload', () => { if (session) { try { session.built.cleanup(); } catch { } } });

  $('cpTheme').addEventListener('click', () => { const dark = document.documentElement.dataset.mode === 'dark'; try { window.CopyitTheme && window.CopyitTheme.setMode ? window.CopyitTheme.setMode(dark ? 'light' : 'dark') : (document.documentElement.dataset.mode = dark ? 'light' : 'dark'); localStorage.setItem('vaultMode', dark ? 'light' : 'dark'); } catch { } });

  /* ---------- start ---------- */
  (async () => {
    S = await load();
    audioMode = ['none', 'system', 'mic', 'both'].includes(S.capAudio) ? S.capAudio : 'none'; radio($('audioMode'), 'a', audioMode);
    $('micWrap').hidden = !(audioMode === 'mic' || audioMode === 'both');
    $('shotFmt').value = S.capFormat === 'jpg' ? 'jpg' : 'png'; $('recFps').value = String(S.capFps || 30); $('recQ').value = S.capQuality || 'std';
    camOpt = PIP.normalize(S); camUi(); camBubble = S.capCamBubble !== false; $('camBubble').checked = camBubble; $('lvUrl').value = S.streamUrl || '';
    $('recKey').textContent = kbd(S.recHotkey);
    await devices(false);
    if (S.capCam) { $('camOn').checked = true; $('camOpts').hidden = false; }
    setTab(location.hash.slice(1) || 'shot');
  })();
})();
