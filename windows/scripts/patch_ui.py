#!/usr/bin/env python3
"""Applies the desktop patches to a fresh copy of the Copyit extension UI in ./app (idempotent)."""
import re, pathlib, sys
A = pathlib.Path(__file__).resolve().parent.parent / 'app'
def rd(n): return (A / n).read_text(encoding='utf8')
def wr(n, s): (A / n).write_text(s, encoding='utf8')
def sub1(s, old, new, name):
    if new in s: return s
    if old not in s: print('WARN: pattern not found in', name, ':', old[:60]); return s
    return s.replace(old, new, 1)

# --- lib.js: desktop defaults + pluggable sensitive detector
s = rd('lib.js')
s = sub1(s, "sidePanel: false };", "sidePanel: false,\n    /* desktop */ monitor: false, skipPM: true, skipSensitive: false, sensCustom: [], saveScreenText: true, sensDetect: true, sensCats: { secrets: true, financial: true, identity: true, recovery: true, otp: true, contact: false }, scanImages: false, blurAll: false, blurOnUnfocus: false, hideFromCapture: false, clearAfter: 30, sensTtl: 0, autostart: false, closeToTray: true, panelOnTop: true, hotkey: 'CommandOrControl+Shift+Y', ocrHotkey: 'CommandOrControl+Shift+O', firstRunDone: false };", 'lib.js defaults')
a = s.index('  function sensitiveOf(content) {')
b = s.index("\n  }\n", a) + 5
s = s[:a] + """  function sensitiveOf(content) {
    const S = (typeof CopyitSens !== 'undefined') ? CopyitSens : null;
    const cfg = (typeof globalThis !== 'undefined' && globalThis.__copyitSens) || {};
    return S ? S.detect(content, cfg) : '';
  }
""" + s[b:] if 'const S = (typeof CopyitSens' not in s else s
wr('lib.js', s)

# --- html: load sensitive.js before lib.js
for f in ['dashboard.html', 'popup.html', 'sidepanel.html', 'settings.html', 'viewer.html']:
    h = rd(f)
    if 'sensitive.js' not in h: h = h.replace('<script src="lib.js"></script>', '<script src="sensitive.js"></script>\n<script src="lib.js"></script>', 1)
    wr(f, h)

# --- dashboard wording
h = rd('dashboard.html')
h = h.replace('all stored locally in Chrome.', 'all stored locally on this PC.')
h = h.replace('Copyit saves only when you ask: press Ctrl+V here, press “Save clipboard”, drop a file, or use the right-click menu. It does not monitor the clipboard in the background.',
              'Copyit saves only when you ask: press Ctrl+V here, press “Save clipboard”, drop a file, or use the screen-text shortcut. Automatic saving is off unless you switch it on in Settings.')
wr('dashboard.html', h)

# --- app.js: image sensitivity flag, new sources
s = rd('app.js')
s = sub1(s, "const sens = isImg ? '' : sensitiveOf(c);", "const sens = isImg ? (x.sens || '') : sensitiveOf(c);", 'app.js sens')
s = sub1(s, "import: { label: 'Imported' },", "'clipboard-monitor': { label: 'Auto-saved' }, 'screen-text': { label: 'Screen text' }, import: { label: 'Imported' },", 'app.js sources')
s = s.replace("Copyit asks Chrome for access to websites. It only lifts that block for the preview frame. It does not read your pages.", "Copyit lifts that block for this preview frame only. It does not read your pages.")
wr('app.js', s)

# --- settings.js: add desktop category title
s = rd('settings.js')
s = sub1(s, "privacy: 'Privacy & security',", "privacy: 'Privacy & security', desktop: 'Desktop & privacy tools',", 'settings.js')
s = s.replace("tools: 'Page tools'", "tools: 'Capture tools'")
wr('settings.js', s)

# --- settings.html: nav + panels
h = rd('settings.html')
if 'data-cat="desktop"' not in h:
    nav = '<a href="#desktop" data-cat="desktop"><svg class="i" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>Desktop &amp; privacy tools</a>\n      '
    h = h.replace('<a href="#privacy" data-cat="privacy">', nav + '<a href="#privacy" data-cat="privacy">', 1)
    h = re.sub(r'(<a href="#tools" data-cat="tools">.*?</svg>)Page tools</a>', r'\1Capture tools</a>', h, count=1, flags=re.S)
    h = re.sub(r'<div class="sp-card"><h2>Page tools</h2>.*?<div id="toolsHost"></div></div>',
               '<div class="sp-card"><h2>Capture tools</h2><p class="sp-sub">Turn automatic saving on or off and grab text from anywhere on your screen. Everything runs on this PC.</p><div id="toolsHost"></div></div>', h, count=1, flags=re.S)
    h = re.sub(r'<div class="sp-card"><h2>Pop-out player</h2>.*?</div>\n', '', h, count=1, flags=re.S)
    h = h.replace('<section class="sp-panel" id="cat-privacy"', '<section class="sp-panel" id="cat-desktop" data-panel="desktop" hidden><div id="desktopHost"></div></section>\n\n    <section class="sp-panel" id="cat-privacy"', 1)
    h = h.replace('<script src="settings.js"></script>', '<script src="settings.js"></script>', 1)
wr('settings.html', h)

# --- tools.js: replaced by desktop version
src = pathlib.Path(__file__).resolve().parent / 'desktop-tools.js'
if src.exists(): wr('tools.js', src.read_text(encoding='utf8'))

# --- 1.2.1 additions: eye icon (click to reveal / hide), white swatch, new defaults (Capture Studio, floating window)
a = rd('app.js')
if 'revtog' not in a:
    a = sub1(a, 'const topBtns = `<button class="ib" data-action="share"', 'const revBtn = (sens && settings.blur && settings.clickReveal !== false) ? `<button class="ib revtog${revealed.has(x.id) ? \' on\' : \'\'}" data-action="reveal" aria-pressed="${revealed.has(x.id)}" title="${revealed.has(x.id) ? \'Hide this clip again\' : \'Show this clip\'}">${revealed.has(x.id) ? ICON.eye : EYE_OFF}</button>` : \'\';\n  const topBtns = `${revBtn}<button class="ib" data-action="share"', 'eye icon')
    a = sub1(a, 'const revealed = new Set();', 'const revealed = new Set();\nconst EYE_OFF = \'<svg class="i" viewBox="0 0 24 24"><path d="M3 3l18 18M10.6 6.2A9.7 9.7 0 0 1 12 6c5 0 8.5 4.2 9.5 6-.4.7-1.2 1.9-2.4 3M6.3 7.8C4.4 9.2 3 11 2.5 12c1 1.8 4.5 6 9.5 6 1.6 0 3-.4 4.2-1M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>\';', 'eye off icon')
    a = sub1(a, "case 'reveal': revealed.add(item.id); render(); break;", "case 'reveal': if (revealed.has(item.id)) revealed.delete(item.id); else revealed.add(item.id); render(); break;", 'reveal toggle')
    a = a.replace('${blur ? `<button class="reveal" data-action="reveal">${ICON.eye}Reveal</button>` : \'\'}', '${blur && settings.clickReveal !== false ? `<button class="reveal" data-action="reveal">${ICON.eye}Reveal</button>` : \'\'}', 1)
    wr('app.js', a)
t = rd('settings.js')
if "'#ffffff'" not in t:
    t = sub1(t, "const SW = ['#111111', '#8a8a8a',", "const SW = ['#111111', '#ffffff', '#8a8a8a',", 'white swatch'); wr('settings.js', t)
l = rd('lib.js')
if 'clickReveal' not in l:
    l = sub1(l, 'firstRunDone: false };', "firstRunDone: false, clickReveal: true, floatHotkey: 'CommandOrControl+Shift+F', shotHotkey: 'CommandOrControl+Alt+S', recHotkey: 'CommandOrControl+Alt+R', capDir: '', capFormat: 'png', capDelay: 0, capHistory: true, capClipboard: true, capHideSelf: true, capAudio: 'none', capCam: false, capCamPos: 'br', capCamSize: 'm', capFps: 30, ffmpegPath: '', streamUrl: '', floatOpacity: 100 };", 'defaults'); wr('lib.js', l)

print('patched ok')
