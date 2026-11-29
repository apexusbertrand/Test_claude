#!/bin/bash
# Régénère le PDF du guide à partir de la page publiée localement (serveur sur :8765 servant le site).
set -e
cd "$(dirname "$0")"
PY=${PY:-../pdfenv/bin/python}
node build.js pass1.pdf
$PY pagenums.py pass1.pdf
node build.js pass2.pdf pages.json
$PY pagenums.py pass2.pdf > /dev/null
$PY finalize.py pass2.pdf Guide-de-bienvenue-Le-Belmaris.pdf
for d in /home/user/lebelmaris-website /home/user/Test_claude/le-belmaris; do cp Guide-de-bienvenue-Le-Belmaris.pdf "$d/Guide_De_Bienvenue/"; done
# Lien de téléchargement versionné (évite que les navigateurs gardent l'ancien PDF en cache)
V=$(md5sum Guide-de-bienvenue-Le-Belmaris.pdf | cut -c1-8)
sed -i -E "s#href=\"Guide-de-bienvenue-Le-Belmaris\.pdf(\?v=[0-9a-f]+)?\"#href=\"Guide-de-bienvenue-Le-Belmaris.pdf?v=$V\"#g" ../guide_src/guide.html
../guide_src/deploy.sh > /dev/null 2>&1 || true
echo "lien PDF versionné : v=$V"
