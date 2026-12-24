/* Copyit text reader engine (v1.2.3, "multi-pass").
   Takes a picture (ImageBitmap or canvas), prepares several versions of it, reads each with the bundled
   Tesseract engine, scores every result and keeps the best one. Everything runs on this device.
   Passes: (1) the picture's own colours turned into dark-on-light, (2) the same at a size the reader likes best,
   (3) plain brightness, (4) local threshold for noisy backgrounds, (5) single-colour masks for outlined or
   coloured text, (6) column split for page layouts, (7) dark patches (buttons, caption boxes) read inverted.
   Words that only some passes could see are merged into the best reading. It stops early when a result is clearly good. */
(() => {
  const PAD = 28;                       // white margin around the picture (the reader is more accurate with one)
  const TARGET_LINE = 40;               // the line height (px) the reader likes best
  const MAX_PIXELS = 5.5e6;
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

  /* ---------- picture helpers ---------- */
  function sizeOf(src) { return { w: src.naturalWidth || src.videoWidth || src.displayWidth || src.width, h: src.naturalHeight || src.videoHeight || src.displayHeight || src.height }; }
  function canvasOf(src, w, h, k, sx = 0, sy = 0, sw, sh) {
    const s = sizeOf(src); sw = sw || s.w; sh = sh || s.h;
    const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round((w || sw) * k)); cv.height = Math.max(1, Math.round((h || sh) * k));
    const g = cv.getContext('2d', { willReadFrequently: true }); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);        // transparent pixels become white
    g.drawImage(src, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
    return cv;
  }
  // draw in steps when shrinking a lot, so thin strokes do not vanish
  function resample(src, k) {
    let cur = src, s = sizeOf(src), w = s.w, h = s.h;
    const tw = Math.max(1, Math.round(w * k)), th = Math.max(1, Math.round(h * k));
    if (k >= 1) return canvasOf(src, tw, th, 1);
    while (w * 0.5 > tw) { w = Math.round(w * 0.5); h = Math.round(h * 0.5); cur = canvasOf(cur, w, h, 1); }
    return canvasOf(cur, tw, th, 1);
  }
  function withPad(cv, value = 255) {
    const out = document.createElement('canvas'); out.width = cv.width + PAD * 2; out.height = cv.height + PAD * 2;
    const g = out.getContext('2d'); g.fillStyle = `rgb(${value},${value},${value})`; g.fillRect(0, 0, out.width, out.height); g.drawImage(cv, PAD, PAD);
    return out;
  }

  /* ---------- turning colours into dark text on a light page ---------- */
  function palette(d, w, h) {
    // k-means with three centres on a sample of pixels. "Paper" is the colour along the picture border; "ink" is the
    // other colour that touches the paper in many places and looks most different from it (letters have many edges,
    // a plain stripe has few)
    const step = Math.max(1, Math.floor(Math.sqrt(w * h / 40000))), gw = Math.ceil(w / step), gh = Math.ceil(h / step), n = gw * gh;
    const px = new Float32Array(n * 3);
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const i = (Math.min(h - 1, y * step) * w + Math.min(w - 1, x * step)) * 4, j = (y * gw + x) * 3; px[j] = d[i]; px[j + 1] = d[i + 1]; px[j + 2] = d[i + 2]; }
    const dist = (j, c) => (px[j] - c[0]) ** 2 + (px[j + 1] - c[1]) ** 2 + (px[j + 2] - c[2]) ** 2;
    let lo = 0, hi = 0, lmin = 1e9, lmax = -1;
    for (let i = 0; i < n; i++) { const l = px[i * 3] * .299 + px[i * 3 + 1] * .587 + px[i * 3 + 2] * .114; if (l < lmin) { lmin = l; lo = i; } if (l > lmax) { lmax = l; hi = i; } }
    const at = i => [px[i * 3], px[i * 3 + 1], px[i * 3 + 2]];
    let cs = [at(lo), at(hi)], far = 0, fd = -1;
    for (let i = 0; i < n; i++) { const dd = Math.min(dist(i * 3, cs[0]), dist(i * 3, cs[1])); if (dd > fd) { fd = dd; far = i; } }
    cs.push(at(far));
    const lab = new Uint8Array(n);
    for (let it = 0; it < 9; it++) {
      const sum = cs.map(() => [0, 0, 0, 0]);
      for (let i = 0; i < n; i++) { let b = 0, bd = 1e18; for (let c = 0; c < 3; c++) { const dd = dist(i * 3, cs[c]); if (dd < bd) { bd = dd; b = c; } } lab[i] = b; const q = sum[b]; q[0] += px[i * 3]; q[1] += px[i * 3 + 1]; q[2] += px[i * 3 + 2]; q[3]++; }
      cs = cs.map((c, k) => sum[k][3] ? [sum[k][0] / sum[k][3], sum[k][1] / sum[k][3], sum[k][2] / sum[k][3]] : c);
    }
    const bv = [0, 0, 0], border = i => bv[lab[i]]++;
    for (let x = 0; x < gw; x++) { border(x); border((gh - 1) * gw + x); } for (let y = 0; y < gh; y++) { border(y * gw); border(y * gw + gw - 1); }
    const paper = bv.indexOf(Math.max(...bv)), edges = [0, 0, 0];
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      const i = y * gw + x, a = lab[i];
      if (x + 1 < gw) { const b = lab[i + 1]; if (a !== b) { if (a === paper) edges[b]++; else if (b === paper) edges[a]++; } }
      if (y + 1 < gh) { const b = lab[i + gw]; if (a !== b) { if (a === paper) edges[b]++; else if (b === paper) edges[a]++; } }
    }
    const emax = Math.max(...edges.filter((_, c) => c !== paper));
    let ink = -1, bd = -1;
    for (let c = 0; c < 3; c++) if (c !== paper && edges[c] >= emax * 0.35) { const dd = (cs[c][0] - cs[paper][0]) ** 2 + (cs[c][1] - cs[paper][1]) ** 2 + (cs[c][2] - cs[paper][2]) ** 2; if (dd > bd) { bd = dd; ink = c; } }
    if (ink < 0) ink = (paper + 1) % 3;
    let alt = -1, ae = -1; for (let c = 0; c < 3; c++) if (c !== paper && c !== ink && edges[c] > ae) { ae = edges[c]; alt = c; }
    return { paper: cs[paper], ink: cs[ink], alt: alt >= 0 ? cs[alt] : null };
  }
  function projectGray(cv, useAlt) {
    const w = cv.width, h = cv.height, g = cv.getContext('2d', { willReadFrequently: true }), im = g.getImageData(0, 0, w, h), d = im.data;
    const pal = palette(d, w, h), paper = pal.paper, ink = useAlt ? pal.alt : pal.ink;
    if (!ink) return null;
    const ax = [ink[0] - paper[0], ink[1] - paper[1], ink[2] - paper[2]], len2 = ax[0] ** 2 + ax[1] ** 2 + ax[2] ** 2 || 1;
    const sep = Math.sqrt(len2);
    if (sep < 24) return null;                                          // paper and ink look the same: nothing to separate
    const out = new Uint8ClampedArray(w * h);
    for (let i = 0, j = 0; i < d.length; i += 4, j++) {
      let t = ((d[i] - paper[0]) * ax[0] + (d[i + 1] - paper[1]) * ax[1] + (d[i + 2] - paper[2]) * ax[2]) / len2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      out[j] = 255 - Math.round(t * 255);
    }
    return { gray: out, w, h, sep };
  }
  function plainGray(cv) {
    const w = cv.width, h = cv.height, d = cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
    const out = new Uint8ClampedArray(w * h); let sum = 0;
    for (let i = 0, j = 0; i < d.length; i += 4, j++) { const l = d[i] * .299 + d[i + 1] * .587 + d[i + 2] * .114; out[j] = l; sum += l; }
    if (sum / (w * h) < 118) for (let j = 0; j < out.length; j++) out[j] = 255 - out[j];   // light text on dark: flip
    return { gray: out, w, h };
  }
  function stretch(o) {                                                   // spread the grey levels so faint text becomes clear
    const hist = new Uint32Array(256); for (const v of o.gray) hist[v]++;
    const n = o.gray.length; let lo = 0, hi = 255, c = 0;
    for (let i = 0; i < 256; i++) { c += hist[i]; if (c >= n * 0.005) { lo = i; break; } }
    c = 0; for (let i = 255; i >= 0; i--) { c += hist[i]; if (c >= n * 0.10) { hi = i; break; } }   // paper is usually the brightest 10%+
    if (hi - lo < 12) return o;
    const s = 255 / (hi - lo), out = new Uint8ClampedArray(n);
    for (let i = 0; i < n; i++) { const v = (o.gray[i] - lo) * s; out[i] = v < 0 ? 0 : v > 255 ? 255 : v; }
    return { ...o, gray: out };
  }
  function sauvola(o, win = 31, k = 0.28) {                               // local threshold: copes with shadows, gradients and photos
    const { gray, w, h } = o, W = w + 1;
    const I = new Float64Array(W * (h + 1)), I2 = new Float64Array(W * (h + 1));
    for (let y = 0; y < h; y++) { let rs = 0, rs2 = 0; for (let x = 0; x < w; x++) { const v = gray[y * w + x]; rs += v; rs2 += v * v; I[(y + 1) * W + x + 1] = I[y * W + x + 1] + rs; I2[(y + 1) * W + x + 1] = I2[y * W + x + 1] + rs2; } }
    const r = win >> 1, out = new Uint8ClampedArray(w * h);
    for (let y = 0; y < h; y++) {
      const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
      for (let x = 0; x < w; x++) {
        const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1), cnt = (x1 - x0) * (y1 - y0);
        const s = I[y1 * W + x1] - I[y0 * W + x1] - I[y1 * W + x0] + I[y0 * W + x0], s2 = I2[y1 * W + x1] - I2[y0 * W + x1] - I2[y1 * W + x0] + I2[y0 * W + x0];
        const m = s / cnt, sd = Math.sqrt(Math.max(0, s2 / cnt - m * m));
        out[y * w + x] = gray[y * w + x] > m * (1 + k * (sd / 128 - 1)) ? 255 : 0;
      }
    }
    return { ...o, gray: out };
  }
  function flatten(o, r = 70) {                                           // lift dark blotches of the background to white (soft shadows, gradients, photos)
    const { gray, w, h } = o, W = w + 1, I = new Float64Array(W * (h + 1));
    for (let y = 0; y < h; y++) { let rs = 0; for (let x = 0; x < w; x++) { rs += gray[y * w + x]; I[(y + 1) * W + x + 1] = I[y * W + x + 1] + rs; } }
    const out = new Uint8ClampedArray(w * h);
    for (let y = 0; y < h; y++) {
      const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
      for (let x = 0; x < w; x++) {
        const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
        const bg = (I[y1 * W + x1] - I[y0 * W + x1] - I[y1 * W + x0] + I[y0 * W + x0]) / ((x1 - x0) * (y1 - y0));
        const v = gray[y * w + x] + (255 - bg) * 0.9; out[y * w + x] = v < 0 ? 0 : v > 255 ? 255 : v;
      }
    }
    return stretch({ ...o, gray: out });
  }
  function unsharp(o, amt = 0.6) {                                        // gentle sharpening after enlarging
    const { gray, w, h } = o, out = new Uint8ClampedArray(gray.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, l = x ? gray[i - 1] : gray[i], r = x < w - 1 ? gray[i + 1] : gray[i], u = y ? gray[i - w] : gray[i], dn = y < h - 1 ? gray[i + w] : gray[i];
      const v = gray[i] + amt * (4 * gray[i] - l - r - u - dn) / 2; out[i] = v < 0 ? 0 : v > 255 ? 255 : v;
    }
    return { ...o, gray: out };
  }
  function toCanvas(o) {
    const cv = document.createElement('canvas'); cv.width = o.w; cv.height = o.h;
    const g = cv.getContext('2d'), im = g.createImageData(o.w, o.h), d = im.data;
    for (let i = 0, j = 0; j < o.gray.length; i += 4, j++) { d[i] = d[i + 1] = d[i + 2] = o.gray[j]; d[i + 3] = 255; }
    g.putImageData(im, 0, 0); return cv;
  }
  /* black text on white, keeping only pixels close to one colour (for outlined, coloured or glowing text) */
  function colourMask(cv, target, tol) {
    const w = cv.width, h = cv.height, d = cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
    const out = new Uint8ClampedArray(w * h), t2 = tol * tol;
    for (let i = 0, j = 0; i < d.length; i += 4, j++) { const dr = d[i] - target[0], dg = d[i + 1] - target[1], db = d[i + 2] - target[2]; out[j] = (dr * dr + dg * dg + db * db) <= t2 ? 0 : 255; }
    return { gray: out, w, h };
  }
  function candidateColours(cv) {                                          // the few colours text is most likely drawn in
    const w = cv.width, h = cv.height, d = cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
    const bins = new Map(), step = Math.max(1, Math.floor(Math.sqrt(w * h / 60000)));
    for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) {
      const i = (y * w + x) * 4, key = (d[i] >> 5) << 6 | (d[i + 1] >> 5) << 3 | (d[i + 2] >> 5), b = bins.get(key) || { n: 0, r: 0, g: 0, b: 0 };
      b.n++; b.r += d[i]; b.g += d[i + 1]; b.b += d[i + 2]; bins.set(key, b);
    }
    const all = [...bins.values()].map(b => ({ n: b.n, c: [b.r / b.n, b.g / b.n, b.b / b.n] }));
    const lum = c => c[0] * .299 + c[1] * .587 + c[2] * .114, sat = c => Math.max(...c) - Math.min(...c), total = all.reduce((a, b) => a + b.n, 0);
    const pick = [];
    const white = all.filter(b => lum(b.c) > 205 && sat(b.c) < 60).sort((a, b) => b.n - a.n)[0];
    const black = all.filter(b => lum(b.c) < 55 && sat(b.c) < 60).sort((a, b) => b.n - a.n)[0];
    const vivid = all.filter(b => sat(b.c) > 110 && lum(b.c) > 90).sort((a, b) => b.n - a.n)[0];
    for (const [k, b, min] of [['white', white, 0.004], ['black', black, 0.004], ['vivid', vivid, 0.004]]) if (b && b.n / total > min) pick.push({ k, c: b.c.map(Math.round) });
    return pick;
  }

  /* ---------- reading + scoring ---------- */
  const HAS = /[\p{L}\p{N}]/u, SIMPLE = /^[\p{L}\p{N}][\p{L}\p{N}'’\-.,:;!?%$€£¥@#&()\/+*=_~<>\[\]{}|"]*$/u;
  // a word is kept when the reader is sure of it; short symbol tokens (=>, {, ©, $) are kept when it is very sure
  const keepWord = w => {
    const t = (w.t || '').trim(); if (!t) return false;
    if (!HAS.test(t)) return w.c >= 72 && t.length <= 4 && !/^[.,'`´‘’"“”:;·•|_\-–—~^*]+$/.test(t);
    return w.c >= 62 || (w.c >= 45 && t.length >= 3 && SIMPLE.test(t));
  };
  const strongWord = w => { const t = (w.t || '').trim(); return !!t && HAS.test(t) && w.c >= (t.length < 2 ? 92 : 74); };
  function scoreOf(words) {
    let s = 0, kept = 0, junk = 0;
    for (const w of words) {
      const t = (w.t || '').trim(); if (!t) continue;
      if (keepWord(w)) { s += Math.min(t.length, 12) * (w.c / 100); kept++; } else if (w.c < 40) junk++;
    }
    return { score: s - 0.35 * junk, kept, junk, quality: kept / ((kept + junk) || 1) };
  }
  const median = a => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
  const hOf = w => w.y1 - w.y0;
  function lineHeight(words) { return median(words.filter(w => keepWord(w) && /[\p{L}\p{N}]{2,}/u.test(w.t)).map(hOf).filter(v => v > 4)); }

  // words in picture coordinates (source pixels), grouped into the reader's own lines
  function wordsOf(data, map) {
    const out = []; let li = 0, pi = 0;
    const take = (ln, p) => { const id = li++; for (const w of (ln.words || [])) { const b = map(w.bbox); out.push({ t: w.text || '', c: w.confidence, x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1, li: id, pi: p }); } };
    if (data.blocks && data.blocks.length) { for (const bl of data.blocks) for (const p of (bl.paragraphs || [])) { for (const ln of (p.lines || [])) take(ln, pi); pi++; } }
    else for (const ln of (data.lines || [])) take(ln, 0);
    if (!out.length && data.words) for (const w of data.words) { const b = map(w.bbox); out.push({ t: w.text, c: w.confidence, x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1, li: li++, pi: 0 }); }
    return out;
  }
  function toLines(words) {
    const m = new Map();
    for (const w of words) { const k = w.pi * 100000 + w.li; (m.get(k) || m.set(k, []).get(k)).push(w); }
    return [...m.entries()].sort((a, b) => a[0] - b[0]).map(([, ws]) => ({ ws, pi: ws[0].pi }));
  }
  const area = w => Math.max(1, (w.x1 - w.x0) * (w.y1 - w.y0));
  const overlap = (a, b) => { const x = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), y = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0); return x > 0 && y > 0 ? x * y : 0; };
  // add words another pass found (and the base pass missed) into the base reading, in the right line
  function mergeInto(base, extra) {
    const lines = toLines(base.filter(keepWord)).map(l => ({ ws: l.ws.slice(), pi: l.pi }));
    const have = base.filter(keepWord);
    let added = 0;
    for (const w of extra) {
      if (!strongWord(w)) continue;
      const ov = have.filter(b => overlap(b, w) / Math.min(area(b), area(w)) > 0.2);
      if (ov.length) {
        if (!ov.every(b => !HAS.test(b.t || ''))) continue;                 // a real word is already there
        for (const b of ov) { have.splice(have.indexOf(b), 1); for (const l of lines) { const i = l.ws.indexOf(b); if (i >= 0) l.ws.splice(i, 1); } }   // a stray symbol sat where a word is: replace it
      }
      const hh = hOf(w), cy = (w.y0 + w.y1) / 2; let hit = null, bestGap = 1e9;
      for (const l of lines) {
        const y0 = Math.min(...l.ws.map(v => v.y0)), y1 = Math.max(...l.ws.map(v => v.y1)), x0 = Math.min(...l.ws.map(v => v.x0)), x1 = Math.max(...l.ws.map(v => v.x1));
        if (cy < y0 + (y1 - y0) * 0.1 || cy > y1 - (y1 - y0) * 0.1) continue;
        const gap = w.x1 < x0 ? x0 - w.x1 : w.x0 > x1 ? w.x0 - x1 : 0;
        if (gap <= Math.max(hh, y1 - y0) * 2.2 && gap < bestGap) { hit = l; bestGap = gap; }
      }
      if (hit) hit.ws.push(w); else lines.push({ ws: [w], pi: -1 });
      have.push(w); added++;
    }
    return { lines, added };
  }
  // final reading order: the reader's own lines (they follow tilted text), lines that share a row are joined, columns go one after another
  function layoutText(lines, cutsSrc) {
    const cuts = (cutsSrc || []).slice().sort((a, b) => a - b);
    const colOf = ws => { const cx = ws.reduce((a, w) => a + (w.x0 + w.x1) / 2, 0) / ws.length; let c = 0; while (c < cuts.length && cx > cuts[c]) c++; return c; };
    const cols = new Map();
    for (const l of lines) {
      if (!l.ws.length) continue;
      if (!cuts.length) { (cols.get(0) || cols.set(0, []).get(0)).push(l.ws); continue; }
      const per = new Map(); for (const w of l.ws) { const c = colOf([w]); (per.get(c) || per.set(c, []).get(c)).push(w); }
      for (const [c, ws] of per) (cols.get(c) || cols.set(c, []).get(c)).push(ws);
    }
    const parts = [];
    for (const [, segs] of [...cols.entries()].sort((a, b) => a[0] - b[0])) {
      const rows = segs.map(ws => ({ ws: ws.slice(), cy: median(ws.map(w => (w.y0 + w.y1) / 2)), h: median(ws.map(hOf)) || 14 })).sort((a, b) => a.cy - b.cy);
      const merged = [];
      for (const r of rows) { const p = merged[merged.length - 1]; if (p && Math.abs(r.cy - p.cy) < 0.4 * Math.max(r.h, p.h)) { p.ws.push(...r.ws); p.cy = median(p.ws.map(w => (w.y0 + w.y1) / 2)); p.h = Math.max(p.h, r.h); } else merged.push(r); }
      const hMed = median(merged.map(r => r.h)) || 20; let out = '', prev = null;
      for (const r of merged) {
        r.ws.sort((a, b) => a.x0 - b.x0);
        r.ws = r.ws.filter((w, i, arr) => !arr.slice(0, i).some(p => overlap(p, w) / Math.min(area(p), area(w)) > 0.5));
        if (r.ws.length === 1 && r.ws[0].t.trim().length <= 2 && r.ws[0].c < 85 && merged.length > 1) continue;     // lone stray marks
        const text = r.ws.map(w => w.t.trim()).join(' ');
        if (prev) out += (r.cy - prev.cy) > hMed * 2.3 ? '\n\n' : '\n';
        out += text; prev = r;
      }
      if (out) parts.push(out);
    }
    return parts.join('\n\n').trim();
  }

  /* ---------- the engine ---------- */
  function create(getWorker, opts = {}) {
    const budget = opts.budgetMs || 22000, log = opts.log || (() => { });
    // read one prepared canvas. k = enlargement used, dx / dy = where this canvas starts inside the padded picture
    async function recognize(cv, psm, k, dx = 0, dy = 0) {
      const w = await getWorker();
      await w.setParameters({ tessedit_pageseg_mode: String(psm), preserve_interword_spaces: '1', user_defined_dpi: '300' });
      const { data } = await w.recognize(cv, {}, { blocks: true, text: true });
      const map = b => ({ x0: (b.x0 + dx - PAD) / k, y0: (b.y0 + dy - PAD) / k, x1: (b.x1 + dx - PAD) / k, y1: (b.y1 + dy - PAD) / k });
      const words = wordsOf(data, map), sc = scoreOf(words);
      return { words, ...sc, lh: lineHeight(words) * k, psm };
    }

    async function read(src) {
      const t0 = now(), s = sizeOf(src);
      if (!s.w || !s.h || s.w < 6 || s.h < 6) return { text: '', confidence: 0, kept: 0 };
      // size for the first pass: small pictures are enlarged, big ones kept inside the pixel budget
      let k1 = Math.max(s.w, s.h) < 1300 ? Math.min(3, 1500 / Math.max(s.w, s.h)) : 1;
      if (s.w * s.h * k1 * k1 > MAX_PIXELS) k1 = Math.sqrt(MAX_PIXELS / (s.w * s.h));
      const cache = new Map();
      const baseAt = k => { const key = Math.round(k * 1000); if (!cache.has(key)) cache.set(key, resample(src, k)); return cache.get(key); };
      const passes = []; let bestK = k1;
      const timeLeft = () => now() - t0 < budget;
      const add = (r, tag, k) => { r.tag = tag; r.k = k; passes.push(r); log(tag, r.score.toFixed(1), 'kept', r.kept, 'q', r.quality.toFixed(2), 'lh', Math.round(r.lh), r.words.filter(keepWord).map(w => w.t).join(' ').slice(0, 50)); return r; };
      const bestPass = () => passes.reduce((a, b) => (!a || b.score > a.score ? b : a), null);
      const gray0 = k => { const cv = baseAt(k), p = projectGray(cv); return p ? stretch(p) : stretch(plainGray(cv)); };
      const prep = (k, mode) => {
        const cv = baseAt(k); let o;
        if (mode === 'F' || mode === 'G') { o = projectGray(cv, mode === 'G'); o = flatten(o ? stretch(o) : stretch(plainGray(cv)), Math.max(30, Math.round(TARGET_LINE * 1.6))); if (k > 1.5) o = unsharp(o, 0.5); }
        else if (mode === 'P' || mode === 'Q') { o = projectGray(cv, mode === 'Q'); o = o ? stretch(o) : stretch(plainGray(cv)); if (k > 1.5) o = unsharp(o, 0.5); }
        else if (mode === 'L') { o = stretch(plainGray(cv)); if (k > 1.5) o = unsharp(o, 0.5); }
        else if (mode === 'S') { const p = projectGray(cv); o = sauvola(stretch(p || plainGray(cv)), (Math.round(TARGET_LINE * 0.9) | 1)); }
        return withPad(toCanvas(o), 255);
      };
      const run = async (k, mode, psm, tag) => add(await recognize(prep(k, mode), psm, k), tag || `${mode}/psm${psm}@${k.toFixed(2)}`, k);

      /* does the best reading explain most of the writing in the picture? (looks for left-over ink and dark patches) */
      const coverage = k => {
        const o = gray0(k), b = bestPass(); if (!b) return { gap: 1, mixed: false, dark: 0 };
        const lhPx = Math.max(20, b.lh || TARGET_LINE);
        const w = o.w, h = o.h, G = o.gray, boxes = b.words.filter(keepWord).map(v => [v.x0 * k - 7, v.y0 * k - 7, v.x1 * k + 7, v.y1 * k + 7]);
        const covered = new Uint8Array(w * h);
        for (const [x0, y0, x1, y1] of boxes) for (let y = Math.max(0, y0 | 0); y < Math.min(h, y1 | 0); y++) covered.fill(1, y * w + Math.max(0, x0 | 0), y * w + Math.min(w, x1 | 0));
        let ink = 0, left = 0, mid = 0; for (let i = 0; i < G.length; i++) { const v = G[i]; if (v < 80) { ink++; if (!covered[i]) left++; } else if (v < 205 && !covered[i]) mid++; }
        const C = Math.max(24, Math.round(lhPx * 0.9)), st = Math.max(1, Math.floor(C / 8)); let dark = 0, light = 0;     // cells are bigger than a letter stroke, so only real dark patches count
        for (let y = 0; y + C <= h; y += C) for (let x = 0; x + C <= w; x += C) {
          const vals = []; for (let yy = 0; yy < C; yy += st) for (let xx = 0; xx < C; xx += st) vals.push(G[(y + yy) * w + x + xx]);
          vals.sort((a, c) => a - c); const med = vals[vals.length >> 1]; if (vals[vals.length - 1] - vals[0] < 60 && med > 200) continue;
          if (med < 80) dark++; else if (med > 200) light++;
        }
        return { gap: ink ? left / ink : 0, left, mixed: dark >= 4 && light >= 4, dark, lhPx, busy: mid / G.length > 0.12 };
      };
      const good = r => r && r.kept >= 2 && r.quality >= 0.9 && (r.score / Math.max(1, r.kept)) > 3.2;

      /* pass 1: colours -> dark on light, then re-run at the size the reader likes best */
      let r = await run(k1, 'P', 3);
      if (r.lh) {
        const f = TARGET_LINE / r.lh;
        if (f > 1.35 || f < 0.7) {
          let k2 = Math.min(Math.max(k1 * f, 0.25), 6); if (s.w * s.h * k2 * k2 > MAX_PIXELS) k2 = Math.sqrt(MAX_PIXELS / (s.w * s.h));
          if (Math.abs(k2 / k1 - 1) > 0.18) { const r2 = await run(k2, 'P', 3); if (r2.score >= r.score * 0.9) bestK = k2; }
        }
      }
      const b0 = bestPass(); if (b0 && b0.k && b0.k !== bestK) bestK = b0.k;
      const cov = coverage(bestK);
      log('coverage gap', cov.gap.toFixed(2), 'mixed', cov.mixed, 'dark', cov.dark, 'busy', cov.busy);

      /* page columns: real columns have several long lines on each side (buttons and menus do not) */
      let colCuts = gutters(prep(bestK, 'P'));
      if (colCuts) {
        const kw = bestPass().words.filter(keepWord), edges = [-1e9, ...colCuts.map(c => (c - PAD) / bestK), 1e9];
        for (let i = 0; i < edges.length - 1 && colCuts; i++) {
          const inCol = kw.filter(w => { const cx = (w.x0 + w.x1) / 2; return cx > edges[i] && cx <= edges[i + 1]; }), ys = [];
          for (const w of inCol.sort((a, b) => a.y0 - b.y0)) { const cy = (w.y0 + w.y1) / 2; if (!ys.length || cy - ys[ys.length - 1] > hOf(w) * 0.8) ys.push(cy); }
          if (ys.length < 2 || inCol.length / ys.length < 3.2) colCuts = null;
        }
      }
      if (colCuts) { const cols = await columnRead(prep(bestK, 'P'), bestK); if (cols) { cols.score *= 1.15; add(cols, 'columns', bestK); } }
      /* dark patches (buttons, caption boxes) hold light text that the main pass cannot see: read them inverted */
      if (cov.dark >= 4 && timeLeft()) { const dr = await darkRead(gray0(bestK), bestK, cov.lhPx); if (dr && dr.kept) add(dr, 'dark-regions', bestK); }
      const complete = good(bestPass()) && cov.gap < 0.25 && !cov.mixed && !cov.busy;

      if (!complete) {
        const plan = cov.busy ? [['Q', 3], ['G', 3], ['F', 3], ['L', 3], ['S', 3], ['P', 11], ['P', 6]] : [['L', 3], ['S', 3], ['Q', 3], ['G', 3], ['F', 3], ['P', 11], ['P', 6]];
        const sig = p => p.words.filter(keepWord).map(w => w.t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')).join(' ');
        for (const [mode, psm] of plan) {
          if (!timeLeft()) break;
          await run(bestK, mode, psm);
          // stop when two different passes read exactly the same words (and nothing is left unexplained)
          const bp = bestPass();
          if (good(bp) && !cov.mixed && cov.gap < 0.3 && passes.some(p => p !== bp && sig(p) === sig(bp))) break;
          // or when one pass is excellent: many words, every one confident, and no other pass found more
          if (!cov.mixed && !cov.busy && cov.gap < 0.3 && bp.kept >= 8 && bp.quality >= 0.97 && bp.score / bp.kept > 3.4 && bp.kept >= 0.9 * Math.max(...passes.map(p => p.kept))) break;
        }
        const weak = !good(bestPass()) || bestPass().quality < 0.9 || bestPass().kept < 4;
        if (timeLeft() && weak) {                                     // single-colour masks: outlined, glowing or coloured text
          const cv = baseAt(bestK);
          for (const cand of candidateColours(cv)) for (const tol of [60, 95]) {
            if (!timeLeft()) break;
            add(await recognize(withPad(toCanvas(colourMask(cv, cand.c, tol)), 255), 3, bestK), `mask-${cand.k}-${tol}`, bestK);
          }
        }
      }
      const base = bestPass();
      if (!base) return { text: '', confidence: 0, kept: 0 };
      // combine: start from the best pass, add words only other passes could see
      let cur = base.words.filter(keepWord), added = 0, curLines = toLines(cur).map(l => ({ ws: l.ws.slice(), pi: l.pi }));
      for (const p of passes) {
        if (p === base) continue;
        const m = mergeInto(cur, p.words);
        if (m.added) { added += m.added; cur = m.lines.flatMap(l => l.ws); curLines = m.lines; }
      }
      log('merged', added, 'extra words from', passes.length, 'passes');
      const cutsSrc = colCuts ? colCuts.map(c => (c - PAD) / bestK) : null;
      let text = layoutText(curLines, cutsSrc);
      // a picture with no writing gives a few weak scraps: report nothing instead
      const alnum = (text.match(/[\p{L}\p{N}]/gu) || []).length, top = Math.max(0, ...cur.map(w => w.c));
      if (alnum < 4 || (alnum < 8 && top < 88) || (cur.length <= 3 && cur.every(w => w.c < 80))) text = '';
      const sc = scoreOf(cur);
      // word boxes (picture pixels, in reading order) so a page can let people select the text with the cursor
      const lines = text ? curLines.map(l => ({ pi: l.pi, ws: l.ws.filter(w => (w.t || '').trim()).map(w => ({ t: w.t.trim(), x0: w.x0, y0: w.y0, x1: w.x1, y1: w.y1 })) })).filter(l => l.ws.length) : [];
      return { text, confidence: Math.round(100 * sc.quality), kept: sc.kept, lines, size: { w: s.w, h: s.h } };
    }

    function gutters(cv) {
      const w = cv.width, h = cv.height, d = cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
      const ink = new Uint32Array(w); for (let y = PAD; y < h - PAD; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4] < 140) ink[x]++;
      const minInk = Math.max(3, (h - PAD * 2) * 0.004), cuts = []; let run = 0, start = 0;
      for (let x = PAD; x < w - PAD; x++) { if (ink[x] <= minInk) { if (!run) start = x; run++; } else { if (run >= Math.max(18, w * 0.02) && start > PAD + 40 && x < w - PAD - 40) cuts.push(Math.round(start + run / 2)); run = 0; } }
      return cuts.length && cuts.length <= 3 ? cuts : null;
    }
    // dark patches inside the picture (buttons, caption boxes): read them inverted, as their own small pictures
    function darkRegions(o) {
      const { w, h, gray } = o, C = 6, gw = Math.ceil(w / C), gh = Math.ceil(h / C), dark = new Uint8Array(gw * gh);
      for (let cy = 0; cy < gh; cy++) for (let cx = 0; cx < gw; cx++) {
        let n = 0, t = 0; for (let y = cy * C; y < Math.min(h, cy * C + C); y++) for (let x = cx * C; x < Math.min(w, cx * C + C); x++) { t++; if (gray[y * w + x] < 90) n++; }
        dark[cy * gw + cx] = n / t >= 0.6 ? 1 : 0;
      }
      const seen = new Uint8Array(gw * gh), out = [];
      for (let i = 0; i < dark.length; i++) {
        if (!dark[i] || seen[i]) continue;
        const st = [i]; seen[i] = 1; let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, n = 0;
        while (st.length) {
          const j = st.pop(), cx = j % gw, cy = (j / gw) | 0; n++; if (cx < x0) x0 = cx; if (cx > x1) x1 = cx; if (cy < y0) y0 = cy; if (cy > y1) y1 = cy;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue; const q = ny * gw + nx; if (dark[q] && !seen[q]) { seen[q] = 1; st.push(q); } }
        }
        const bw = (x1 - x0 + 1) * C, bh = (y1 - y0 + 1) * C;
        if (bw >= 48 && bh >= 24 && n / ((x1 - x0 + 1) * (y1 - y0 + 1)) >= 0.55 && bw * bh < w * h * 0.7) out.push({ x: x0 * C, y: y0 * C, w: bw, h: bh });
      }
      return out.sort((a, b) => b.w * b.h - a.w * a.h).slice(0, 8);
    }
    async function darkRead(o, k, lhPx) {
      const regs = darkRegions(o).filter(r => r.h >= lhPx * 1.15); if (!regs.length) return null;
      const all = [];
      for (const r of regs) {
        const cv = document.createElement('canvas'); cv.width = r.w + PAD * 2; cv.height = r.h + PAD * 2;
        const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
        const sub = document.createElement('canvas'); sub.width = r.w; sub.height = r.h;
        const sg = sub.getContext('2d'), im = sg.createImageData(r.w, r.h);
        for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) { const v = 255 - o.gray[(r.y + y) * o.w + r.x + x]; const j = (y * r.w + x) * 4; im.data[j] = im.data[j + 1] = im.data[j + 2] = v; im.data[j + 3] = 255; }
        sg.putImageData(im, 0, 0); g.drawImage(sub, PAD, PAD);
        const rr = await recognize(cv, r.h < TARGET_LINE * 2.4 ? 7 : 6, k, r.x, r.y);
        all.push(...rr.words);
      }
      const sc = scoreOf(all); return { words: all, ...sc, lh: lineHeight(all) * k, psm: 7 };
    }
    // read each column on its own
    async function columnRead(cv, k) {
      const w = cv.width, h = cv.height, cuts = gutters(cv); if (!cuts) return null;
      const edges = [0, ...cuts, w], parts = [];
      for (let i = 0; i < edges.length - 1; i++) {
        const sub = document.createElement('canvas'); sub.width = edges[i + 1] - edges[i]; sub.height = h;
        const g = sub.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, sub.width, sub.height); g.drawImage(cv, edges[i], 0, sub.width, h, 0, 0, sub.width, h);
        const rr = await recognize(sub, 6, k, edges[i]);
        for (const wd of rr.words) { wd.pi += i * 1000; wd.li += i * 100000; }
        parts.push(rr);
      }
      const words = parts.flatMap(p => p.words), sc = scoreOf(words);
      return { words, ...sc, lh: median(parts.map(p => p.lh)), psm: 6 };
    }
    return { read };
  }

  const api = { create, _t: { flatten, palette, projectGray, stretch, sauvola, plainGray, toCanvas, withPad, resample, candidateColours, colourMask, unsharp } };
  (typeof self !== 'undefined' ? self : window).CopyitOCR = api;
})();
