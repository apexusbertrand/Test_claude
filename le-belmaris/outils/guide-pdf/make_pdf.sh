#!/bin/bash
# Régénère les 4 PDF du guide (fr, en, nl, de) à partir des pages publiées localement (serveur sur :8765).
set -e
cd "$(dirname "$0")"
PY=${PY:-../pdfenv/bin/python}
for L in ${LANGS:-fr en nl de}; do
  F=$($PY -c "import json;print(json.load(open('pdf_langs.json'))['$L']['file'])")
  node build.js pass1-$L.pdf - $L
  $PY pagenums.py pass1-$L.pdf chapters-$L.json pages-$L.json
  node build.js pass2-$L.pdf pages-$L.json $L
  $PY pagenums.py pass2-$L.pdf chapters-$L.json pages-$L.json > /dev/null
  $PY finalize.py pass2-$L.pdf "$F" $L
  for d in /home/user/lebelmaris-website /home/user/Test_claude/le-belmaris; do cp "$F" "$d/Guide_De_Bienvenue/"; done
done
# Pages du guide reconstruites : liens PDF versionnés (évite les anciens PDF en cache)
../guide_src/deploy.sh > /dev/null 2>&1 || true
echo "PDF publiés et liens mis à jour"
