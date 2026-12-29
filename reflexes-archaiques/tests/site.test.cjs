// Tests de bout en bout : node --test reflexes-archaiques/tests/*.cjs
// Playwright est déjà installé dans les sessions Claude Code. Chaque test a son propre navigateur vierge.
const { after, before, describe, test } = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { existsSync, readFileSync } = require('node:fs');
const { extname, join } = require('node:path');
const { chromium } = require('playwright');

const WWW = join(__dirname, '../www');
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2' };
const CLE = 'reflexes-archaiques-agenda-v2';
const VISITEUR = { prenom: 'Camille', nom: 'Test', email: 'camille@exemple.fr', telephone: '06 12 34 56 78' };

let navigateur, serveur, racine;
before(async () => {
  serveur = createServer((req, res) => {
    const chemin = join(WWW, new URL(req.url, 'http://x').pathname.replace(/\/$/, '/index.html'));
    if (!existsSync(chemin)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[extname(chemin)] ?? 'text/plain' }).end(readFileSync(chemin));
  });
  await new Promise((ok) => serveur.listen(0, '127.0.0.1', ok));
  racine = `http://127.0.0.1:${serveur.address().port}/`;
  navigateur = await chromium.launch();
});
after(async () => { await navigateur.close(); serveur.close(); });

// Ouvre un contexte, vérifie à la fin qu'aucune erreur JavaScript ni fichier manquant n'est passé.
const avec = (options, scenario) => async () => {
  const { reglages, agenda, ...contexte } = options;
  const ctx = await navigateur.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce', ...contexte });
  ctx.setDefaultTimeout(8000);
  const erreurs = [];
  ctx.on('weberror', (e) => erreurs.push(e.error().message));
  ctx.on('response', (r) => { if (r.status() === 404) erreurs.push(`404 ${r.url()}`); });
  if (reglages) {
    await ctx.route('**/js/config.js', (route) => route.fulfill({ contentType: 'text/javascript', body: `${readFileSync(join(WWW, 'js/config.js'), 'utf8')}\nObject.assign(CONFIG, ${JSON.stringify(reglages)});` }));
  }
  if (agenda) await ctx.addInitScript(([cle, v]) => { if (location.protocol === 'http:' && !localStorage.getItem(cle)) localStorage.setItem(cle, v); }, [CLE, JSON.stringify(agenda)]);
  const ouvrir = async (page = '') => { const p = await ctx.newPage(); await p.goto(racine + page); return p; };
  try {
    await scenario(ouvrir, ctx);
    assert.deepEqual(erreurs, []);
  } finally {
    await ctx.close();
  }
};

const remplir = async (page, valeurs = VISITEUR) => {
  await page.check('[value=suivi]');
  for (const [nom, valeur] of Object.entries(valeurs)) await page.fill(`#r-${nom}`, valeur);
};
const envoyer = (page) => page.click('#agenda [type=submit]');
const lireAgenda = (page) => page.evaluate((cle) => JSON.parse(localStorage.getItem(cle)), CLE);
const heures = (page) => page.locator('#agenda .heure').allInnerTexts();

describe('réservation', { concurrency: true }, () => {
  test('du choix du jour jusqu’à l’administration', avec({}, async (ouvrir) => {
    const admin = await ouvrir('admin.html');
    const page = await ouvrir();
    assert.equal(await page.locator('.date').count(), 4);
    assert.deepEqual(await heures(page), ['9h00', '10h00', '11h00', '14h00', '15h00', '16h00']);
    await page.locator('.date').nth(1).click();
    await page.locator('.heure').nth(1).click();

    await envoyer(page);
    assert.equal(await page.locator('#agenda .erreur:visible').count(), 5);
    await remplir(page, { prenom: 'Camille', nom: '<img src=x onerror=alert(1)>', email: 'camille@exemple', telephone: '06 12' });
    await envoyer(page);
    assert.equal(await page.locator('#agenda .erreur:visible').count(), 2);
    await page.fill('#r-email', VISITEUR.email);
    await page.fill('#r-telephone', VISITEUR.telephone);
    assert.equal(await page.locator('#agenda .erreur:visible').count(), 0);
    await envoyer(page);

    assert.match(await page.innerText('.confirmation'), /C’est réservé, Camille/);
    assert.match(await page.innerText('.quand'), /^samedi .* à 10h00$/);
    const lien = decodeURIComponent(await page.getAttribute('.confirmation a', 'href'));
    assert.match(lien, /^mailto:chamonix@reflexesarchaiques\.org\?subject=Réservation : samedi/);
    for (const attendu of ['Rendez-vous : Suivi (50 €)', 'Camille', VISITEUR.email, VISITEUR.telephone]) assert.ok(lien.includes(attendu), attendu);

    // L'administration s'est mise à jour sans rechargement, et le nom n'est jamais lu comme du HTML.
    assert.match(await admin.innerText('.carte'), /<img src=x/);
    assert.equal(await admin.locator('.carte img').count(), 0);

    // Réserver un autre créneau : l'heure prise est barrée, aucun faux message d'erreur.
    await page.click('text=Réserver un autre créneau');
    assert.ok(await page.locator('.heure').nth(1).isDisabled());
    assert.equal(await page.locator('.avis').count(), 0);

    admin.on('dialog', (d) => d.accept());
    await admin.click('text=Annuler ce rendez-vous');
    assert.equal(await admin.locator('.carte').count(), 0);
    await page.waitForFunction(() => !document.querySelectorAll('#agenda .heure')[1].disabled);
  }));

  test('créneau pris pendant la saisie', avec({}, async (ouvrir) => {
    const [a, b] = [await ouvrir(), await ouvrir()];
    for (const p of [a, b]) { await p.locator('.heure').nth(2).click(); await remplir(p); }
    await envoyer(a);
    assert.match(await b.innerText('.avis'), /vient d’être pris/);
    assert.equal((await lireAgenda(b)).reservations.length, 1);
    await b.locator('.heure').nth(3).click();
    assert.equal(await b.inputValue('#r-email'), VISITEUR.email);
    assert.ok(await b.isChecked('[value=suivi]'));
  }));

  test('agenda vide', avec({ agenda: { ouverts: [], reservations: [] } }, async (ouvrir) => {
    assert.match(await (await ouvrir()).innerText('.vide'), /Aucun créneau.*06 64 67 95 02/s);
  }));

  // Samedi 9 janvier 2027, 10h40 à Paris, vu depuis New York.
  test('heures passées et fuseau horaire', avec({
    timezoneId: 'America/New_York',
    agenda: { ouverts: ['2027-01-08T09:00', '2027-01-09T09:00', '2027-01-09T11:00', '2027-01-09T14:00'], reservations: [] },
  }, async (ouvrir, ctx) => {
    await ctx.clock.setFixedTime(new Date('2027-01-09T09:40:00Z'));
    const page = await ouvrir();
    assert.equal(await page.locator('.date').count(), 1);
    assert.deepEqual(await heures(page), ['11h00', '14h00']);
  }));

  test('plus de huit dates ouvertes', avec({ reglages: { depart: { jourDeSemaine: 3, nombre: 11 } } }, async (ouvrir) => {
    const page = await ouvrir();
    assert.equal(await page.locator('.date').count(), 8);
    await page.click('text=Voir plus de dates');
    assert.equal(await page.locator('.date').count(), 11);
  }));

  for (const [statut, visiteur, administration] of [[200, /vient de recevoir votre réservation/, /Mail envoyé/], [500, /mail n’est pas parti/, /Mail non parti/]]) {
    test(`webhook qui répond ${statut}`, avec({ reglages: { webhookMail: 'https://mail.test/webhook' } }, async (ouvrir, ctx) => {
      const recus = [];
      await ctx.route('https://mail.test/**', (route) => {
        recus.push(route.request().postDataJSON());
        route.fulfill({ status: statut, headers: { 'Access-Control-Allow-Origin': '*' } });
      });
      const page = await ouvrir();
      await page.locator('.heure').first().click();
      await remplir(page);
      await envoyer(page);
      await page.locator('.confirmation', { hasText: visiteur }).waitFor();
      assert.equal(recus[0].type, 'reservation');
      assert.equal(recus[0].repondreA, VISITEUR.email);
      assert.equal(recus[0].donnees.rendezVous, 'suivi');
      assert.match(await (await ouvrir('admin.html')).innerText('.carte summary'), administration);

      await page.click('#formulaire-contact button');
      assert.equal(await page.locator('#formulaire-contact .erreur:visible').count(), 2);
      await page.fill('#c-nom', 'Zoé');
      await page.fill('#c-email', 'zoe@exemple.fr');
      await page.fill('#c-message', 'Bonjour');
      await page.click('#formulaire-contact button');
      await page.locator('.retour', { hasText: statut === 200 ? /Merci/ : /n’est pas parti/ }).waitFor();
      assert.equal(recus[1].donnees.message, 'Bonjour');
    }));
  }
});

describe('administration', { concurrency: true }, () => {
  test('ouvrir n’importe quel jour, recopier, fermer', avec({ agenda: { ouverts: [], reservations: [] } }, async (ouvrir, ctx) => {
    await ctx.clock.setFixedTime(new Date('2027-01-05T09:00:00Z')); // un mardi
    const admin = await ouvrir('admin.html');
    const page = await ouvrir();
    assert.ok(await admin.locator('[data-cle="2027-01-04"]').isDisabled());

    // Un jeudi du mois suivant, une matinée et 18h.
    await admin.click('[data-cle=mois-apres]');
    await admin.click('[data-cle="2027-02-11"]');
    await admin.click('[data-cle=matin]');
    await admin.click('[data-cle="2027-02-11T18:00"]');
    assert.deepEqual((await lireAgenda(admin)).ouverts, ['2027-02-11T09:00', '2027-02-11T10:00', '2027-02-11T11:00', '2027-02-11T18:00']);
    await page.waitForSelector('.date');
    assert.match(await page.getAttribute('.date', 'aria-label'), /jeudi 11 février, 4 libres/);

    // Mêmes heures sur les 2 jeudis suivants.
    await admin.selectOption('#semaines', '2');
    await admin.click('[data-cle=recopier]');
    const jours = [...new Set((await lireAgenda(admin)).ouverts.map((c) => c.slice(0, 10)))];
    assert.deepEqual(jours, ['2027-02-11', '2027-02-18', '2027-02-25']);

    // Fermer une heure, puis la journée : un créneau réservé reste.
    await admin.click('[data-cle="2027-02-11T09:00"]');
    await page.locator('.heure').first().click();
    await remplir(page);
    await envoyer(page);
    await admin.waitForSelector('.carte');
    await admin.click('[data-cle=fermer]');
    assert.deepEqual((await lireAgenda(admin)).ouverts.filter((c) => c.startsWith('2027-02-11')), ['2027-02-11T10:00']);
    assert.ok(await admin.locator('.heure.reserve').isDisabled());
  }));

  test('remise à zéro', avec({ agenda: { ouverts: [], reservations: [] } }, async (ouvrir) => {
    const admin = await ouvrir('admin.html');
    admin.on('dialog', (d) => d.accept());
    await admin.click('#reinitialiser');
    assert.equal((await lireAgenda(admin)).ouverts.length, 24);
  }));
});

describe('mise en page', { concurrency: true }, () => {
  for (const [width, height] of [[320, 568], [360, 800], [412, 915], [600, 960], [820, 1180], [915, 412], [1024, 768], [1440, 900], [1920, 1080]]) {
    test(`rien ne dépasse à ${width} x ${height}, ni après rotation`, avec({ viewport: { width, height }, isMobile: width < 1000, hasTouch: width < 1000 }, async (ouvrir) => {
      const page = await ouvrir();
      await page.locator('.heure').first().click();
      const admin = await ouvrir('admin.html');
      for (const taille of [{ width, height }, { width: Math.max(320, height), height: width }, { width, height }]) {
        for (const p of [page, admin]) {
          await p.setViewportSize(taille);
          const { largeur, trop } = await p.evaluate(() => {
            const largeur = document.documentElement.clientWidth;
            const visible = (e) => e.checkVisibility({ visibilityProperty: true }) && !e.closest('.evitement');
            return { largeur, trop: [...document.querySelectorAll('body *')].filter((e) => visible(e) && (e.getBoundingClientRect().right > largeur + 1 || e.getBoundingClientRect().left < -1)).map((e) => e.className || e.tagName) };
          });
          assert.equal(largeur, taille.width);
          assert.deepEqual(trop, []);
        }
      }
    }));
  }

  test('menu et barre du bas sur téléphone', avec({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, async (ouvrir) => {
    const page = await ouvrir();
    assert.ok(!await page.isVisible('.menu'));
    assert.ok(!await page.isVisible('.barre')); // les boutons de l'accueil sont à l'écran
    await page.tap('.menu-bouton');
    await page.tap('.menu a[href="#situations"]');
    assert.ok(!await page.isVisible('.menu'));
    await page.locator('.barre').waitFor({ state: 'visible' });
    await page.tap('.barre a[href="#reservation"]');
    await page.locator('.barre').waitFor({ state: 'hidden' });
  }));

  test('ouverture directe du fichier, sans serveur', avec({}, async (_, ctx) => {
    const page = await ctx.newPage();
    await page.goto(`file://${WWW}/index.html`);
    assert.equal(await page.locator('.date').count(), 4);
  }));
});

test('les coordonnées et les prix de config.js sont les mêmes que dans la page', avec({}, async (ouvrir) => {
  const page = await ouvrir();
  const config = await page.evaluate('CONFIG');
  const contact = (await page.innerText('address')).replace(/\s+/g, ' ');
  for (const v of [config.cabinet.telephone, config.cabinet.email, config.cabinet.adresse]) assert.ok(contact.includes(v), v);
  assert.ok((await page.innerText('.itineraire')).replace(/\s+/g, ' ').includes(config.cabinet.adresse));
  for (const lien of await page.locator('#contact a[href*=maps]').all()) assert.match(decodeURIComponent(await lien.getAttribute('href')), /7\+place\+Edmond\+Desailloud/);
  const tarifs = (await page.locator('.tarifs dd').allInnerTexts()).map((t) => t.replace(/\s/g, ' '));
  assert.deepEqual(tarifs, config.rendezVous.map((r) => r.prix));
}));

// textes-origine.txt : les phrases de reflexesarchaiques.org, une par ligne. Chacune doit se lire d'une traite sur la page.
test('chaque phrase du site d’origine est là, entière', avec({}, async (ouvrir) => {
  const nettoyer = (t) => t.toLowerCase().replaceAll('’', '\'').replaceAll('…', '...').replace(/06\s64\s67\s95\s02/, '0664679502').replace(/[^a-z0-9à-ÿ€]+/g, ' ').trim();
  const page = await ouvrir();
  const blocs = (await page.locator('main :is(h1,h2,h3,p,li,.btn,.tarifs div)').evaluateAll((l) => l.flatMap((e) => [e.textContent, ...e.innerText.split('\n')]))).map(nettoyer);
  const origine = readFileSync(join(__dirname, 'textes-origine.txt'), 'utf8').trim().split('\n');
  assert.deepEqual(origine.filter((phrase) => !blocs.includes(nettoyer(phrase))), []);
}));

test('la connaissance du chat est à jour', () => {
  const { connaissance, SORTIE } = require('../outils/connaissance.cjs');
  assert.equal(readFileSync(SORTIE, 'utf8'), connaissance(), 'relancer node reflexes-archaiques/outils/connaissance.cjs');
});

// Faux widget n8n : mêmes classes, même message envoyé, sans rien télécharger. Le vrai se vérifie à la main après un changement de version.
const WIDGET = `export function createChat(o) {
  document.body.insertAdjacentHTML('beforeend', '<div id="n8n-chat"><div class="chat-window-wrapper"><div class="chat-window" style="display:none"><textarea></textarea><div class="recu"></div></div><button class="chat-window-toggle">+</button></div></div>');
  const q = (s) => document.querySelector('#n8n-chat ' + s);
  q('.chat-window-toggle').onclick = () => { const f = q('.chat-window').style; f.display = f.display ? '' : 'none'; };
  q('textarea').onkeydown = async (e) => {
    if (e.key !== 'Enter') return;
    const r = await fetch(o.webhookUrl, { method: 'POST', body: JSON.stringify({ chatInput: e.target.value, metadata: o.metadata }) });
    q('.recu').innerHTML = (await r.json()).output;
  };
}`;
const PERMIS = { 'access-control-allow-origin': '*' };
const brancherChat = async (ctx, repondre) => {
  const vus = { widget: 0, messages: [] };
  await ctx.route('https://cdn.jsdelivr.net/**', (route) => {
    vus.widget += 1;
    const css = route.request().url().endsWith('.css');
    return route.fulfill({ contentType: css ? 'text/css' : 'text/javascript', headers: PERMIS, body: css ? '' : WIDGET });
  });
  await ctx.route('https://apexus.app.n8n.cloud/**', (route) => {
    const message = route.request().postDataJSON();
    vus.messages.push(message);
    return route.fulfill({ contentType: 'application/json', headers: PERMIS, body: JSON.stringify({ output: repondre(message) }) });
  });
  return vus;
};
const demander = async (page, question) => { await page.fill('#n8n-chat textarea', question); await page.press('#n8n-chat textarea', 'Enter'); };
const lienCreneau = (c) => `<a target="_blank" href="#creneau=${c}">heure</a>`;

describe('chat', { concurrency: true }, () => {
  test('rien n’est chargé avant le clic, un créneau proposé ouvre le formulaire', avec({}, async (ouvrir, ctx) => {
    const vus = await brancherChat(ctx, (m) => lienCreneau(m.metadata.creneaux[8]));
    const page = await ouvrir();
    assert.equal(vus.widget, 0);
    await page.click('.chat-bouton');
    await page.waitForSelector('.chat-window', { state: 'visible' });
    await demander(page, 'Une place samedi ?');
    await page.click('#n8n-chat a');
    await page.waitForSelector('#agenda form');
    const { creneaux } = vus.messages[0].metadata;
    assert.deepEqual(creneaux, (await lireAgenda(page)).ouverts);
    assert.equal(await page.locator('.chat-window').isVisible(), false);
    assert.equal(await page.locator('.heure[aria-pressed=true]').innerText(), `${Number(creneaux[8].slice(11, 13))}h00`);
    await remplir(page);
    await envoyer(page);
    await page.waitForFunction((cle) => JSON.parse(localStorage.getItem(cle)).reservations.length === 1, CLE);
    assert.equal((await lireAgenda(page)).reservations[0].creneau, creneaux[8]);
    // Le créneau réservé n'est plus proposé au message suivant.
    await page.evaluate(() => scrollTo(0, 0));
    await page.click('.chat-bouton');
    await demander(page, 'Et maintenant ?');
    await page.waitForFunction(() => document.querySelector('#n8n-chat .recu').innerHTML);
    await page.waitForTimeout(100);
    assert.equal(vus.messages[1].metadata.creneaux.includes(creneaux[8]), false);
  }));

  test('créneau pris entre-temps, rubrique, Échap', avec({}, async (ouvrir, ctx) => {
    await brancherChat(ctx, (m) => (m.chatInput === 'contact' ? '<a href="#contact">contact</a>' : lienCreneau('2020-01-01T09:00')));
    const page = await ouvrir();
    await page.click('.chat-bouton');
    await demander(page, 'place');
    await page.click('#n8n-chat a');
    await page.waitForSelector('#agenda .avis');
    assert.equal(await page.locator('#agenda form').count(), 0);
    await page.evaluate(() => scrollTo(0, 0));
    await page.click('.chat-bouton');
    await page.waitForSelector('.chat-window', { state: 'visible' });
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.chat-window').isVisible(), false);
    assert.equal(await page.evaluate(() => document.activeElement.className), 'chat-bouton');
    await page.click('.chat-bouton');
    await demander(page, 'contact');
    await page.click('#n8n-chat a[href="#contact"]');
    await page.waitForFunction(() => Math.abs(document.getElementById('contact').getBoundingClientRect().top) < 200);
  }));

  test('chat injoignable : on arrive au formulaire de contact', avec({}, async (ouvrir, ctx) => {
    await ctx.route('https://cdn.jsdelivr.net/**', (route) => route.abort());
    const page = await ouvrir();
    await page.click('.chat-bouton');
    await page.waitForFunction(() => location.hash === '#contact');
  }));

  test('sans webhook, pas de bouton', avec({ reglages: { chat: { webhook: '' } } }, async (ouvrir) => {
    assert.equal(await (await ouvrir()).locator('.chat-bouton').count(), 0);
  }));

  for (const [width, height] of [[320, 568], [390, 844], [844, 390], [820, 1180], [1280, 800]]) {
    test(`le bouton ne couvre aucun formulaire à ${width} x ${height}`, avec({ viewport: { width, height } }, async (ouvrir) => {
      const page = await ouvrir();
      await page.click('.date >> nth=0');
      await page.click('.heure >> nth=0');
      const couverts = await page.evaluate(async () => {
        const vus = [];
        const bouton = document.querySelector('.chat-bouton');
        for (let y = 0; y < document.body.scrollHeight; y += innerHeight / 3) {
          scrollTo({ top: y, behavior: 'instant' });
          await new Promise((ok) => { setTimeout(ok, 60); });
          if (getComputedStyle(bouton).visibility === 'hidden') continue;
          const b = bouton.getBoundingClientRect();
          for (const e of document.querySelectorAll('.panneau, .barre:not(.cachee)')) {
            const p = e.getBoundingClientRect();
            if (p.left < b.right && p.right > b.left && p.top < b.bottom - 1 && p.bottom > b.top) vus.push([y, e.className]);
          }
        }
        return vus;
      });
      assert.deepEqual(couverts, []);
    }));
  }
});
