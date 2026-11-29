# Génération du PDF du guide de bienvenue

Le PDF `Guide_De_Bienvenue/Guide-de-bienvenue-Le-Belmaris.pdf` est produit **à partir de la page web elle-même** :
même texte, même ordre, mise en page A4 dédiée (couverture, sommaire paginé, chapitres numérotés, QR codes, 4e de couverture).

À relancer après **chaque modification** de `Guide_De_Bienvenue/index.html` :

1. Servir le site en local : `python3 -m http.server 8765` depuis la racine du site.
2. `npm install` (dépendance : `qrcode`), Playwright/Chromium, Python avec `pymupdf` et `pillow`.
3. Préparer `assets/` : `node maps.js` (captures des 3 cartes Google) et des copies allégées des photos dans `assets/photos/` (1100 px, 1800 px pour photo-01).
4. `./make_pdf.sh` : rendu en deux passes (la seconde inscrit les numéros de page du sommaire), signets et métadonnées.
