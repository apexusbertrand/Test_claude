# Génération des PDF du guide de bienvenue (4 langues)

Les PDF du dossier `Guide_De_Bienvenue/` sont produits **à partir des pages web elles-mêmes** :
même texte, même ordre, mise en page A4 dédiée (couverture, sommaire paginé, chapitres numérotés,
QR codes, 4e de couverture avec la photo de la digue).

| Langue | Page | PDF |
|---|---|---|
| Français | `Guide_De_Bienvenue/` | `Guide-de-bienvenue-Le-Belmaris.pdf` |
| English | `Guide_De_Bienvenue/en/` | `Welcome-guide-Le-Belmaris.pdf` |
| Nederlands | `Guide_De_Bienvenue/nl/` | `Welkomstgids-Le-Belmaris.pdf` |
| Deutsch | `Guide_De_Bienvenue/de/` | `Willkommensmappe-Le-Belmaris.pdf` |

À relancer après **chaque modification** du guide (et après avoir reconstruit les pages traduites, voir `../i18n/README.md`) :

1. Servir le site en local : `python3 -m http.server 8765` depuis la racine du site.
2. `npm install` (dépendance : `qrcode`), Playwright/Chromium, Python avec `pymupdf` et `pillow` (variable `PY`).
3. Préparer `assets/` : `node maps.js` (captures des 3 cartes Google) et des copies allégées des photos dans `assets/photos/` (1100 px, 1800 px pour photo-01).
4. `./make_pdf.sh` (ou `LANGS="de" ./make_pdf.sh` pour une seule langue) : rendu en deux passes (la seconde inscrit
   les numéros de page du sommaire), signets et métadonnées traduits, copie dans les deux dépôts, puis
   reconstruction des pages du guide pour que les liens de téléchargement portent la nouvelle version (`?v=…`).
5. Contrôle visuel : `python sheets.py` produit une planche des pages de chaque langue.

Fichiers :
- `pdf_langs.json` : textes propres au PDF par langue (sommaire, pied de page, 4e de couverture, signets, métadonnées).
- `build.js` + `transform.js` : transforme la page web en document A4 (sans retirer ni ajouter d'information).
- `pdf.css` : mise en page A4 ; les dernières règles resserrent le chapitre Wimereux pour que les textes
  néerlandais et allemands, plus longs, tiennent sur une page (13 pages dans les 4 langues).
- `pagenums.py`, `finalize.py` : numéros de page du sommaire, signets, métadonnées.
