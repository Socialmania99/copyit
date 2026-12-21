/* Camera bubble: the webcam in the chosen shape. Drag it with the mouse, scroll to resize, double-click to change the shape. */
(() => {
  const B = window.copyitBridge, PIP = window.CopyitPip, $ = id => document.getElementById(id);
  const cv = $('cv'), g = cv.getContext('2d'), cam = $('cam'), BAR = 40;
  const ORDER = ['circle', 'squircle', 'rounded', 'square', 'portrait', 'hexagon', 'strip'];
  let opt = null, W = 280, stream = null, raf = 0;
  const aspect = () => (PIP.SHAPES[opt.shape].aspect || (cam.videoWidth && cam.videoHeight ? cam.videoWidth / cam.videoHeight : 16 / 9));
  const resize = () => B.invoke('bub:size', { w: W, h: Math.round(W / aspect()) + BAR }).catch(() => { });
  async function start(o) {
    opt = { ...PIP.normalize({}), ...(o.opt || {}) }; W = o.w || 280;
    try {
      const dev = opt.deviceId ? { deviceId: { exact: opt.deviceId } } : {};
      try { stream = await navigator.mediaDevices.getUserMedia({ video: { ...dev, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }); }
      catch { stream = await navigator.mediaDevices.getUserMedia({ video: opt.deviceId ? { deviceId: { exact: opt.deviceId } } : true, audio: false }); }
      cam.srcObject = stream; await cam.play().catch(() => { });
      if (opt.shape === 'rounded') resize();
    } catch { B.invoke('bub:hide').catch(() => { }); return; }
    loop();
  }
  function loop() {
    raf = requestAnimationFrame(loop);
    const r = cv.getBoundingClientRect(), d = devicePixelRatio || 1, w = Math.round(r.width * d), h = Math.round(r.height * d);
    if (!w || !h) return;
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    g.clearRect(0, 0, w, h);
    PIP.draw(g, cam, { ...opt, fill: true }, w, h, '#3b6ef5');
  }
  /* drag with the mouse: the main process follows the cursor, so it also works over other windows */
  let down = false;
  cv.addEventListener('pointerdown', e => { if (e.button !== 0) return; down = true; cv.setPointerCapture(e.pointerId); cv.classList.add('drag'); B.invoke('bub:drag', true).catch(() => { }); });
  const up = () => { if (!down) return; down = false; cv.classList.remove('drag'); B.invoke('bub:drag', false).catch(() => { }); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); addEventListener('blur', up);
  cv.addEventListener('wheel', e => { e.preventDefault(); W = Math.max(120, Math.min(720, W + (e.deltaY < 0 ? 16 : -16))); resize(); }, { passive: false });
  const cycle = () => { const i = ORDER.indexOf(opt.shape); opt.shape = ORDER[(i + 1) % ORDER.length]; resize(); };
  cv.addEventListener('dblclick', cycle);
  $('bShape').addEventListener('click', cycle);
  $('bSmall').addEventListener('click', () => { W = Math.max(120, W - 24); resize(); });
  $('bBig').addEventListener('click', () => { W = Math.min(720, W + 24); resize(); });
  $('bMirror').addEventListener('click', () => { opt.mirror = !opt.mirror; });
  $('bHide').addEventListener('click', () => B.invoke('bub:hide').catch(() => { }));
  B.on('bub:init', start);
  addEventListener('beforeunload', () => { cancelAnimationFrame(raf); if (stream) stream.getTracks().forEach(t => t.stop()); });
})();
