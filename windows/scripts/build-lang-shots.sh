#!/bin/bash
# Builds Store screenshots for every Store language into store-screenshots-lang/<store-code>/
cd "$(dirname "$0")/.."
declare -A MAP=( [ar-SA]=ar [zh-CN]=zh-CN [zh-TW]=zh-TW [fr-FR]=fr [de-DE]=de [hi-IN]=hi [it-IT]=it [ja-JP]=ja [ko-KR]=ko [pt-BR]=pt [ru-RU]=ru [es-ES]=es )
for code in "${!MAP[@]}"; do
  out="store-screenshots-lang/$code"; rm -rf "$out"
  LANG_CODE="${MAP[$code]}" OUT="$out" xvfb-run -a -s "-screen 0 1920x1080x24" node test/store-shots-lang.js >/dev/null 2>&1
  python3 - "$out" <<'PY'
import sys, pathlib
from PIL import Image
D = pathlib.Path(sys.argv[1])
for f in D.glob('0*.png'):
    im = Image.open(f).convert('RGB')
    if im.size != (1920, 1080): im.resize((1920, 1080), Image.LANCZOS).save(f)
base = Image.open(D / '03-dashboard-dark.png').convert('RGB'); pn = D / '_piece-panel.png'
if pn.exists(): p = Image.open(pn).convert('RGB'); base.paste(p, (1920 - p.width, 0)); base.save(D / '06-side-panel.png'); pn.unlink()
PY
  echo "done $code $(ls $out | wc -l) files"
done
echo ALLDONE
