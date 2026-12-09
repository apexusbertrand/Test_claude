# Versions traduites du site et du guide (FR · EN · NL · DE)

Le français est la **seule source** : les versions anglaise, néerlandaise et allemande sont générées.

## Site principal
- Source : `index.html` (racine du site).
- `python build_site.py <racine du site>` écrit `en/index.html`, `nl/index.html`, `de/index.html` :
  textes traduits (`tr_site.py`), `lang`, `canonical`, `hreflang`, `og:locale`, sélecteur de langue,
  JSON-LD, liens Airbnb/Booking/La Villa Booking dans la langue du visiteur, chemins des images en `../`.
- `sitemap.xml` déclare les 4 URL et leurs alternatives (`xhtml:link`).

## Guide de bienvenue
- Source : `guide-source-fr.html` (le `Guide_De_Bienvenue/index.html` publié en est dérivé, avec la typographie française).
- `python build_guide.py guide-source-fr.html <site>/Guide_De_Bienvenue` écrit la page française et les sous-dossiers
  `en/`, `nl/`, `de/` (textes : `tr_guide1.py`, `tr_guide2.py`), avec les 4 liens de téléchargement PDF versionnés.
- `deploy-guide.sh` : copie les images et reconstruit le guide dans les deux dépôts.
- Les PDF se génèrent ensuite avec `../guide-pdf/make_pdf.sh`.

## Fonctionnement
- `i18n.py` découpe la page en unités de texte (clé = empreinte SHA-1 du texte français) ;
  tout élément marqué `translate="no"` est laissé tel quel.
- Si un texte français est modifié ou ajouté, la construction **s'arrête** et liste les textes sans traduction :
  il suffit d'ajouter la clé et ses 3 traductions dans le fichier `tr_*.py` concerné.
- `coverage.py` vérifie qu'aucun texte visible n'échappe au découpage.

Les traductions ont été rédigées avec soin mais gagneraient à être relues par des locuteurs natifs.
