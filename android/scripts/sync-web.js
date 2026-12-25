#!/usr/bin/env node
'use strict';
/* Builds the Android web layer: takes the Copyit UI from ../windows/app (the same UI as the Chrome extension),
   drops the desktop-only files, lays android/web on top and injects the bridge into every page.
   Run:  node scripts/sync-web.js     (the Gradle build runs it automatically) */
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..');
const SRC = path.resolve(root, '..', 'windows', 'app');
const OVER = path.join(root, 'web');
const OUT = path.join(root, 'app', 'src', 'main', 'assets', 'www');

const DROP = new Set(['desktop.js', 'snip.html', 'snip.js', 'sidepanel.html', 'offscreen.html', 'offscreen.js', 'capture.html', 'capture.js', 'popup.html', 'pip.js.map']);
const PAGES_NO_UI = new Set(['viewer.html']);

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const copy = (from, to, skip) => {
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    const f = path.join(from, e.name), t = path.join(to, e.name);
    if (e.isDirectory()) { fs.mkdirSync(t, { recursive: true }); copy(f, t, skip); }
    else if (!(skip && skip.has(e.name))) fs.copyFileSync(f, t);
  }
};
copy(SRC, OUT, DROP);
copy(OVER, OUT);

const head = '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><script src="bridge.js"></script><script src="shim.js"></script><link rel="stylesheet" href="desktop.css"><link rel="stylesheet" href="droid.css"><link rel="stylesheet" href="droid-ui.css"><link rel="stylesheet" href="droid-up.css">';
const up = '<script src="viewsplit.js"></script><script src="zoom.js"></script><script src="livetext.js"></script><script src="droid-up.js"></script>';
const tail = '<script src="droid.js"></script><script src="droid-motion.js"></script>' + up;
for (const f of fs.readdirSync(OUT).filter(n => n.endsWith('.html'))) {
  const p = path.join(OUT, f); let h = fs.readFileSync(p, 'utf8');
  h = h.replace(/<meta name="viewport"[^>]*>/i, '');
  h = /<head[^>]*>/i.test(h) ? h.replace(/<head[^>]*>/i, m => m + head) : head + h;
  const t = PAGES_NO_UI.has(f) ? '<script src="zoom.js"></script><script src="livetext.js"></script><script src="droid-up.js"></script>' : tail + (f === 'capture.html' ? '<script src="shotsheet.js"></script>' : '');
  h = /<\/body>/i.test(h) ? h.replace(/<\/body>/i, t + '</body>') : h + t;
  fs.writeFileSync(p, h);
}
// Windows wording -> phone wording in the unchanged UI strings
const words = [[/Desktop &amp; privacy tools/g, 'Privacy &amp; phone tools'], [/<div class="sp-card"><h2>Side panel<\/h2>.*?<\/div><\/div>/g, ''], [/stored locally on this PC/g, 'stored locally on this phone'], [/on this PC/g, 'on this phone'], [/press Ctrl\+V here, /g, 'paste into the search box, '], [/drop a file, or use the screen-text shortcut/g, 'share to Copyit, or use the floating bubble'], [/Ctrl\+V/g, 'paste']];
words.push([/Desktop & privacy tools/g, 'Privacy & phone tools']);
for (const f of ['dashboard.html', 'settings.html', 'settings.js', 'compact.html', 'app.js']) {
  const p = path.join(OUT, f); if (!fs.existsSync(p)) continue; let s = fs.readFileSync(p, 'utf8'); for (const [a, b] of words) s = s.replace(a, b); fs.writeFileSync(p, s);
}
// the shim builds chrome.runtime.getURL() from this origin: use the real one on Android
{ const p = path.join(OUT, 'shim.js'); let s = fs.readFileSync(p, 'utf8'); s = s.replace("const ORIGIN = 'copyit://app/';", "const ORIGIN = new URL('./', location.href).href;"); fs.writeFileSync(p, s); }
console.log('web layer ready:', OUT, fs.readdirSync(OUT).length, 'files');
