#!/bin/bash
cd "$(dirname "$0")/.."
declare -A MAP=( [en-US]=en [ar-SA]=ar [zh-CN]=zh-CN [zh-TW]=zh-TW [fr-FR]=fr [de-DE]=de [hi-IN]=hi [it-IT]=it [ja-JP]=ja [ko-KR]=ko [pt-BR]=pt [ru-RU]=ru [es-ES]=es )
run(){ code=$1; out="store-screenshots-v2/$code"; rm -rf "$out"; LANG_CODE="${MAP[$code]}" OUT="$out" xvfb-run -a -s "-screen 0 1920x1080x24" node test/store-shots-v2.js >/dev/null 2>&1; echo "done $code $(ls $out | wc -l)"; }
for code in "${!MAP[@]}"; do run $code & while [ $(jobs -r | wc -l) -ge 3 ]; do sleep 2; done; done; wait; echo ALLDONE
