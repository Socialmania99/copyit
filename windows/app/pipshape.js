/* Copyit webcam picture-in-picture: shapes, placement and drawing.
   The same code draws the live preview in Capture Studio and every frame of the recording, so what you see is what you get. */
(function (root, factory) { const m = factory(); if (typeof module === 'object' && module.exports) module.exports = m; else root.CopyitPip = m; })(typeof self !== 'undefined' ? self : this, function () {
  /* aspect: width / height of the frame. 0 = same as the camera */
  const SHAPES = {
    circle: { label: 'Circle', aspect: 1 },
    squircle: { label: 'Squircle', aspect: 1 },
    rounded: { label: 'Rounded', aspect: 0 },
    square: { label: 'Square', aspect: 1 },
    portrait: { label: 'Portrait', aspect: 3 / 4 },
    hexagon: { label: 'Hexagon', aspect: 1 },
    strip: { label: 'Wide strip', aspect: 21 / 9 }
  };
  const BORDERS = { none: null, white: '#ffffff', black: '#111111', accent: '__accent__', red: '#ef4444', green: '#22c55e' };
  const DEFAULTS = { shape: 'rounded', size: 22, x: 1, y: 1, border: 'white', bw: 2, shadow: true, mirror: true };
  const POSITIONS = { tl: [0, 0], tc: [.5, 0], tr: [1, 0], ml: [0, .5], mr: [1, .5], bl: [0, 1], bc: [.5, 1], br: [1, 1] };
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* turn saved settings (old or new) into one clean options object */
  function normalize(s) {
    s = s || {};
    const o = { ...DEFAULTS };
    if (SHAPES[s.capCamShape]) o.shape = s.capCamShape;
    const legacy = { s: 16, m: 22, l: 30 }[s.capCamSize];
    o.size = clamp(Number.isFinite(+s.capCamPct) && s.capCamPct ? +s.capCamPct : (legacy || o.size), 8, 50);
    const p = POSITIONS[s.capCamPos]; if (p) { o.x = p[0]; o.y = p[1]; }
    if (Number.isFinite(+s.capCamX) && s.capCamX !== '' && s.capCamX != null) o.x = clamp(+s.capCamX, 0, 1);
    if (Number.isFinite(+s.capCamY) && s.capCamY !== '' && s.capCamY != null) o.y = clamp(+s.capCamY, 0, 1);
    if (s.capCamBorder in BORDERS) o.border = s.capCamBorder;
    if (Number.isFinite(+s.capCamBW) && s.capCamBW !== '' && s.capCamBW != null) o.bw = clamp(+s.capCamBW, 0, 8);
    if (typeof s.capCamShadow === 'boolean') o.shadow = s.capCamShadow;
    o.mirror = s.capCamMirror !== false;
    return o;
  }

  /* where the frame goes on a canvas of cw x ch. x and y are 0..1 positions inside the free space. */
  function rect(o, cw, ch, camAspect) {
    const sh = SHAPES[o.shape] || SHAPES.rounded, asp = sh.aspect || camAspect || 16 / 9;
    const m = Math.round(Math.min(cw, ch) * .03);
    if (o.fill) { let w = cw - 2 * m, h = Math.round(w / asp); if (h > ch - 2 * m) { h = ch - 2 * m; w = Math.round(h * asp); } return { x: Math.round((cw - w) / 2), y: Math.round((ch - h) / 2), w, h }; }
    let w = Math.round(cw * o.size / 100), h = Math.round(w / asp);
    const maxH = Math.round(ch * .6); if (h > maxH) { h = maxH; w = Math.round(h * asp); }
    const x = Math.round(m + (cw - w - 2 * m) * clamp(o.x, 0, 1)), y = Math.round(m + (ch - h - 2 * m) * clamp(o.y, 0, 1));
    return { x, y, w, h };
  }

  /* trace the outline of a shape; works on a 2D context */
  function trace(g, shape, x, y, w, h) {
    g.beginPath();
    if (shape === 'circle') { g.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2); }
    else if (shape === 'hexagon') {
      const cx = x + w / 2, cy = y + h / 2, rx = w / 2, ry = h / 2;
      for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3, px = cx + rx * Math.cos(a) * 1.0, py = cy + ry * Math.sin(a) * 1.0; i ? g.lineTo(px, py) : g.moveTo(px, py); }
      g.closePath();
    } else {
      const r = shape === 'squircle' ? Math.min(w, h) * .3 : shape === 'square' ? Math.min(w, h) * .03 : shape === 'strip' ? Math.min(w, h) * .2 : Math.min(w, h) * .1;
      g.roundRect(x, y, w, h, r);
    }
  }

  /* draw the camera into ctx (g). cam is a video element (or canvas). accent is the theme colour for the "accent" border. */
  function draw(g, cam, o, cw, ch, accent) {
    const cwid = cam.videoWidth || cam.width, chei = cam.videoHeight || cam.height; if (!cwid || !chei) return null;
    const r = rect(o, cw, ch, cwid / chei);
    g.save();
    if (o.shadow) { g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = Math.round(r.w * .06); g.shadowOffsetY = Math.round(r.w * .02); trace(g, o.shape, r.x, r.y, r.w, r.h); g.fillStyle = '#000'; g.fill(); }
    g.restore();
    g.save(); trace(g, o.shape, r.x, r.y, r.w, r.h); g.clip();
    /* cover-fit: crop the camera picture to the frame, centred, never stretched */
    const fa = r.w / r.h, ca = cwid / chei; let sx = 0, sy = 0, sw = cwid, sh = chei;
    if (ca > fa) { sw = Math.round(chei * fa); sx = Math.round((cwid - sw) / 2); } else { sh = Math.round(cwid / fa); sy = Math.round((chei - sh) / 2); }
    if (o.mirror) { g.translate(r.x + r.w, r.y); g.scale(-1, 1); g.drawImage(cam, sx, sy, sw, sh, 0, 0, r.w, r.h); } else g.drawImage(cam, sx, sy, sw, sh, r.x, r.y, r.w, r.h);
    g.restore();
    const col = BORDERS[o.border] === '__accent__' ? (accent || '#3b6ef5') : BORDERS[o.border];
    if (col && o.bw > 0) { g.save(); g.lineWidth = Math.max(2, Math.round(r.w * o.bw / 100)); g.strokeStyle = col; trace(g, o.shape, r.x, r.y, r.w, r.h); g.stroke(); g.restore(); }
    return r;
  }

  return { SHAPES, BORDERS, POSITIONS, DEFAULTS, normalize, rect, trace, draw };
});
