// node build.js <sortie.pdf> [pages.json]
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const QR = require('qrcode');
const fs = require('fs');
const path = require('path');
const transform = require('./transform.js');

const OUT = process.argv[2] || 'guide.pdf';
const pageNums = process.argv[3] && process.argv[3] !== '-' ? JSON.parse(fs.readFileSync(process.argv[3], 'utf8')) : {};
const LANG = process.argv[4] || 'fr';
const L = JSON.parse(fs.readFileSync(path.join(__dirname, 'pdf_langs.json'), 'utf8'))[LANG];
const BASE = 'http://localhost:8765/Guide_De_Bienvenue/' + L.path;
const ONLINE = 'https://lebelmaris.fr/Guide_De_Bienvenue/' + L.path;
const ONLINE_LABEL = ('lebelmaris.fr/Guide_De_Bienvenue/' + L.path).replace(/\/$/, '');

const dataUri = f => 'data:image/jpeg;base64,' + fs.readFileSync(f).toString('base64');

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 794, height: 1123 }, locale: 'fr-FR' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  // Photos allégées pour le PDF (mêmes photos, poids réduit)
  await page.route(/\/photo-\d+\.jpg$/, route => {
    const f = path.join(__dirname, 'assets/photos', path.basename(new URL(route.request().url()).pathname));
    route.fulfill({ path: f, contentType: 'image/jpeg' });
  });
  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForTimeout(1500);
  await page.emulateMedia({ media: 'screen' });

  // Chapitres = menu du site, dans son ordre (pour le sommaire et les signets)
  const chapters = await page.evaluate(() => Array.from(document.querySelectorAll('#navlist a')).map(a => ({ id: a.getAttribute('href').slice(1), label: a.textContent.trim() })));
  fs.writeFileSync(path.join(__dirname, 'chapters-' + LANG + '.json'), JSON.stringify(chapters));
  const urls = await page.evaluate(() => Array.from(document.querySelectorAll('a.btn[href^="http"], .addr a')).map(a => a.href));
  urls.push(ONLINE);
  const qr = {};
  for (const u of urls) qr[u] = await QR.toString(u, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#0F2B46', light: '#FFFFFF' } });

  const maps = [0, 1, 2].map(i => dataUri(path.join(__dirname, `assets/map-${i}.jpg`)));
  const q = s => JSON.stringify(s);
  const css = fs.readFileSync(path.join(__dirname, 'pdf.css'), 'utf8') +
    '\n@page { @bottom-left { content: ' + q(L.brand) + '; } @bottom-right { content: ' + q(ONLINE_LABEL + '      ') + ' counter(page) " / " counter(pages); } }\n';
  const backImg = dataUri(path.join(__dirname, 'assets/fin-digue-wimereux-pdf.jpg'));
  const res = await page.evaluate(transform, { qr, maps, pageNums, online: ONLINE, onlineLabel: ONLINE_LABEL, css, backImg, S: L });
  await page.waitForTimeout(400);

  await page.pdf({ path: OUT, format: 'A4', printBackground: true, preferCSSPageSize: true, outline: true, tagged: true });
  console.log(JSON.stringify({ out: OUT, qr: Object.keys(qr).length, ...res, errors }));
  await b.close();
})();
