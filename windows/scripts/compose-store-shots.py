#!/usr/bin/env python3
"""Builds store screenshots 07 and 08 (1920x1080) from the dashboard shot and the Capture Studio / floating window pieces."""
import pathlib
from PIL import Image, ImageFilter, ImageEnhance, ImageDraw
D = pathlib.Path(__file__).resolve().parent.parent / 'store-screenshots'
base = Image.open(D / '03-dashboard-dark.png').convert('RGB').resize((1920, 1080))
def shadowed(bg, piece, x, y):
    sh = Image.new('RGBA', bg.size, (0, 0, 0, 0)); d = ImageDraw.Draw(sh)
    d.rounded_rectangle((x, y + 14, x + piece.width, y + piece.height + 14), 18, fill=(0, 0, 0, 150))
    sh = sh.filter(ImageFilter.GaussianBlur(26)); out = bg.convert('RGBA'); out.alpha_composite(sh)
    mask = Image.new('L', piece.size, 0); ImageDraw.Draw(mask).rounded_rectangle((0, 0, piece.width, piece.height), 14, fill=255)
    out.paste(piece.convert('RGBA'), (x, y), mask); return out.convert('RGB')
dim = ImageEnhance.Brightness(base.filter(ImageFilter.GaussianBlur(5))).enhance(.55)
st = Image.open(D / '_piece-studio.png'); fl = Image.open(D / '_piece-float.png')
s7 = shadowed(dim, st, (1920 - st.width) // 2, (1080 - st.height) // 2); s7.save(D / '07-capture-studio.png')
s8 = shadowed(base, fl, 1920 - fl.width - 90, 120); s8.save(D / '08-floating-window.png')
for f in ('_piece-studio.png', '_piece-float.png'): (D / f).unlink(missing_ok=True)
# 06: side panel docked on the right edge of the dark dashboard
pn = Image.open(D / '_piece-panel.png').convert('RGB'); b6 = base.copy(); b6.paste(pn, (1920 - pn.width, 0)); b6.save(D / '06-side-panel.png')
(D / '_piece-panel.png').unlink(missing_ok=True)
for n in ('01-dashboard-sensitive-blur', '02-privacy-screen', '03-dashboard-dark', '04-settings-desktop-privacy', '05-capture-tools'):
    im = Image.open(D / (n + '.png')).convert('RGB')
    if im.size != (1920, 1080): im.resize((1920, 1080), Image.LANCZOS).save(D / (n + '.png'))
print('composed 06, 07 and 08; all 1920x1080')
