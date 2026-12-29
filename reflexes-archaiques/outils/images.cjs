// Fabrique les images du site à partir de sources/. À relancer après avoir changé une photo :
//   node outils/images.cjs
const { chromium } = require('playwright');
const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const SOURCES = join(__dirname, '../sources');
const IMG = join(__dirname, '../www/img');
// Nom publié, fichier d'origine, largeurs. Jamais plus large que l'original.
const PHOTOS = [
  ['accueil', 'hero.jpg', [480, 937]],
  ['mains', 'mains.jpg', [480, 960]],
  ['audrey', 'audrey.jpg', [400, 684]],
  ['feuille', 'feuille.jpg', [480, 750]],
  ['rmti', 'rmti.png', [225]],
];
const enLigne = (chemin, type) => `data:${type};base64,${readFileSync(chemin).toString('base64')}`;

(async () => {
  const navigateur = await chromium.launch();
  const page = await navigateur.newPage();

  for (const [nom, fichier, largeurs] of PHOTOS) {
    for (const largeur of largeurs) {
      const webp = await page.evaluate(async ([src, l]) => {
        const image = Object.assign(new Image(), { src });
        await image.decode();
        const toile = Object.assign(document.createElement('canvas'), { width: l, height: Math.round(image.naturalHeight * l / image.naturalWidth) });
        const dessin = toile.getContext('2d');
        dessin.imageSmoothingQuality = 'high';
        dessin.drawImage(image, 0, 0, toile.width, toile.height);
        return toile.toDataURL('image/webp', 0.8).split(',')[1];
      }, [enLigne(join(SOURCES, fichier), fichier.endsWith('png') ? 'image/png' : 'image/jpeg'), largeur]);
      writeFileSync(join(IMG, largeurs.length > 1 ? `${nom}-${largeur}.webp` : `${nom}.webp`), Buffer.from(webp, 'base64'));
    }
  }

  // Aperçu de partage (WhatsApp, Facebook, mail) et icône d'écran d'accueil.
  await page.setViewportSize({ width: 1200, height: 630 });
  await page.goto(`file://${join(__dirname, 'partage.html')}`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(IMG, 'partage.jpg'), type: 'jpeg', quality: 82 });
  await page.setViewportSize({ width: 180, height: 180 });
  await page.setContent(`<body style="margin:0;background:#16362c"><img width="180" height="180" src="${enLigne(join(IMG, 'icone.svg'), 'image/svg+xml')}">`);
  await page.screenshot({ path: join(IMG, 'icone-180.png') });
  await navigateur.close();
})();
