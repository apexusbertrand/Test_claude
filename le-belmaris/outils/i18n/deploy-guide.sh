#!/bin/bash
# Publie le guide (4 langues) dans les deux dépôts, puis contrôle la page française.
cd "$(dirname "$0")"
SLUG=$(tr -d '\n' < slug.txt)
for d in /home/user/lebelmaris-website /home/user/Test_claude/le-belmaris; do
  mkdir -p "$d/$SLUG/tv" "$d/$SLUG/parking" "$d/$SLUG/chauffage" "$d/$SLUG/wifi" "$d/$SLUG/poubelles"
  cp wifi-reseau.png "$d/$SLUG/wifi-reseau.png"; cp tv/*.jpg "$d/$SLUG/tv/"; cp wifi/*.png "$d/$SLUG/wifi/"
  cp poubelles/*.jpg "$d/$SLUG/poubelles/"; cp parking/*.jpg "$d/$SLUG/parking/"; cp chauffage/*.jpg "$d/$SLUG/chauffage/"
  ../pdfenv/bin/python ../i18n/build_guide.py guide.html "$d/$SLUG" | sed "s#^#[$(basename $d)] #"
done
node shot.js 2>&1 | tail -2
