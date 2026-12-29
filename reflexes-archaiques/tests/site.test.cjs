// Tests de bout en bout : node --test reflexes-archaiques/tests/*.cjs
// Playwright est déjà installé dans les sessions Claude Code. Chaque test a son propre navigateur vierge.
const { after, before, describe, test } = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { existsSync, readFileSync } = require('node:fs');
const { extname, join } = require('node:path');
const { chromium } = require('playwright');
const { creerServeur, noeudsCode } = require('./serveur.cjs');

const WWW = join(__dirname, '../www');
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2' };
const API = 'https://apexus.app.n8n.cloud/webhook/reflexes-archaiques/**';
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

// Par défaut, les prochains samedis sont ouverts matin et après-midi, comme sur la démo.
const jours = (jour, nombre) => {
  const debut = new Date();
  debut.setUTCDate(debut.getUTCDate() + 1 + ((jour - debut.getUTCDay() + 6) % 7));
  return Array.from({ length: nombre }, (_, i) => new Date(debut.getTime() + i * 7 * 86400000).toISOString().slice(0, 10))
    .flatMap((d) => ['09', '10', '11', '14', '15', '16'].map((h) => `${d}T${h}:00`));
};

// Ouvre un contexte relié au serveur d'essai, vérifie à la fin qu'aucune erreur JavaScript ni fichier manquant n'est passé.
const avec = (options, scenario) => async () => {
  const { reglages, creneaux = jours(6, 4), discussions, maintenant, ...contexte } = options;
  const ctx = await navigateur.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce', ...contexte });
  ctx.setDefaultTimeout(8000);
  const bdd = creerServeur({ creneaux, discussions, maintenant });
  await ctx.route(API, bdd.traiter);
  if (maintenant) await ctx.clock.setFixedTime(new Date(maintenant));
  const erreurs = [];
  ctx.on('weberror', (e) => erreurs.push(e.error().message));
  ctx.on('response', (r) => { if (r.status() === 404) erreurs.push(`404 ${r.url()}`); });
  if (reglages) {
    await ctx.route('**/js/config.js', (route) => route.fulfill({ contentType: 'text/javascript', body: `${readFileSync(join(WWW, 'js/config.js'), 'utf8')}\nObject.assign(CONFIG, ${JSON.stringify(reglages)});` }));
  }
  // ouvrir() amène la rubrique à l'écran et attend l'agenda, ouvrir('admin.html') passe par le code reçu par mail.
  const ouvrir = async (page = '') => {
    const p = await ctx.newPage();
    await p.goto(racine + page);
    if (page === 'admin.html') await entrer(p, bdd);
    else { await p.evaluate(() => Agenda.charger()); await p.locator('#agenda [role=status]').waitFor({ state: 'detached' }); }
    return p;
  };
  try {
    await scenario(ouvrir, ctx, bdd);
    assert.deepEqual(erreurs, []);
  } finally {
    await ctx.close();
  }
};

const entrer = async (page, bdd) => {
  if (await page.isVisible('#connexion')) {
    await page.fill('#email', 'apexus.claude@gmail.com');
    await page.click('#connexion [type=submit]');
    await page.waitForSelector('#code');
    await page.fill('#code', bdd.codes.at(-1));
    await page.click('#connexion [type=submit]');
  }
  await page.waitForSelector('#calendrier .grille');
};

const remplir = async (page, valeurs = VISITEUR) => {
  await page.check('[value=suivi]');
  for (const [nom, valeur] of Object.entries(valeurs)) await page.fill(`#r-${nom}`, valeur);
};
const envoyer = (page) => page.click('#agenda [type=submit]');
const ouverts = (bdd) => bdd.agenda.map((l) => l.creneau).sort();
const reserves = (bdd) => bdd.agenda.filter((l) => l.id_reservation);
const heures = (page) => page.locator('#agenda .heure').allInnerTexts();

describe('réservation', { concurrency: true }, () => {
  test('du choix du jour jusqu’aux mails et à l’administration', avec({}, async (ouvrir, ctx, bdd) => {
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

    await page.waitForSelector('.confirmation');
    assert.match(await page.innerText('.confirmation'), /C’est réservé, Camille[^]*camille@exemple\.fr/);
    assert.match(await page.innerText('.quand'), /^samedi .* à 10h00$/);
    const [cabinet, visiteur] = bdd.mails;
    assert.match(cabinet.sujet, /^Réservation : samedi .* à 10h00, Camille/);
    for (const attendu of ['Rendez-vous : Suivi (50 €)', VISITEUR.email, VISITEUR.telephone]) assert.ok(cabinet.texte.includes(attendu), attendu);
    assert.equal(visiteur.a, VISITEUR.email);
    assert.match(visiteur.texte, /Votre rendez-vous est réservé[^]*Samedi .* à 10h00\nSuivi \(50 €\)/);

    // Le nom n'est jamais lu comme du HTML, et le site public ne le reçoit pas.
    const admin = await ouvrir('admin.html');
    assert.match(await admin.innerText('.carte'), /<img src=x/);
    assert.equal(await admin.locator('.carte img').count(), 0);
    assert.equal(await page.evaluate(async () => JSON.stringify(await Serveur.appeler('creneaux')).includes('img')), false);

    // Réserver un autre créneau : l'heure prise est barrée, aucun faux message d'erreur.
    await page.click('text=Réserver un autre créneau');
    assert.ok(await page.locator('.heure').nth(1).isDisabled());
    assert.equal(await page.locator('.avis').count(), 0);

    admin.on('dialog', (d) => d.accept());
    await admin.click('text=Annuler ce rendez-vous');
    await admin.locator('.etat', { hasText: 'annulé' }).waitFor();
    assert.equal(await admin.locator('#reservations .carte').count(), 0);
    assert.equal(reserves(bdd).length, 0);
  }));

  test('créneau pris pendant la saisie, par quelqu’un d’autre', avec({}, async (ouvrir, ctx, bdd) => {
    const [a, b] = [await ouvrir(), await ouvrir()];
    for (const p of [a, b]) { await p.locator('.heure').nth(2).click(); await remplir(p); }
    await envoyer(a);
    await a.waitForSelector('.confirmation');
    await envoyer(b);
    await b.waitForSelector('.avis');
    assert.match(await b.innerText('.avis'), /vient d’être pris/);
    assert.ok(await b.locator('.heure').nth(2).isDisabled());
    assert.equal(reserves(bdd).length, 1);
    await b.locator('.heure').nth(3).click();
    assert.equal(await b.inputValue('#r-email'), VISITEUR.email);
    assert.ok(await b.isChecked('[value=suivi]'));
  }));

  test('double clic : une seule réservation', avec({}, async (ouvrir, ctx, bdd) => {
    const page = await ouvrir();
    await page.locator('.heure').first().click();
    await remplir(page);
    let repondre;
    bdd.attente = new Promise((ok) => { repondre = ok; });
    await page.dblclick('#agenda [type=submit]');
    assert.match(await page.innerText('#agenda [type=submit]'), /en cours/);
    repondre();
    await page.waitForSelector('.confirmation');
    assert.equal(bdd.appels.filter((x) => x === 'reserver').length, 1);
  }));

  test('serveur en panne, puis de retour', avec({}, async (ouvrir, ctx, bdd) => {
    const page = await ouvrir();
    await page.locator('.heure').first().click();
    await remplir(page);
    bdd.panne = true;
    await envoyer(page);
    await page.waitForSelector('.avis');
    assert.match(await page.innerText('.avis'), /n’a pas pu être confirmée.*06 64 67 95 02/);
    assert.equal(await page.inputValue('#r-nom'), VISITEUR.nom);
    const autre = await ouvrir();
    assert.match(await autre.innerText('.vide'), /ne répond pas.*06 64 67 95 02/s);
    bdd.panne = false;
    await autre.click('text=Réessayer');
    await autre.waitForSelector('.date');
    await envoyer(page);
    await page.waitForSelector('.confirmation');
  }));

  test('agenda vide', avec({ creneaux: [] }, async (ouvrir) => {
    assert.match(await (await ouvrir()).innerText('.vide'), /Aucun créneau.*06 64 67 95 02/s);
  }));

  test('l’agenda n’est lu que si le visiteur s’en approche', avec({}, async (_, ctx, bdd) => {
    const page = await ctx.newPage();
    await page.goto(racine);
    await page.waitForTimeout(300);
    assert.deepEqual(bdd.appels, []);
    await page.click('.entete a[href="#reservation"]');
    await page.waitForSelector('.date');
    assert.deepEqual(bdd.appels, ['creneaux']);
  }));

  // Samedi 9 janvier 2027, 10h40 à Paris, vu depuis New York.
  test('heures passées et fuseau horaire', avec({
    timezoneId: 'America/New_York',
    maintenant: '2027-01-09T09:40:00Z',
    creneaux: ['2027-01-08T09:00', '2027-01-09T09:00', '2027-01-09T11:00', '2027-01-09T14:00'],
  }, async (ouvrir) => {
    const page = await ouvrir();
    assert.equal(await page.locator('.date').count(), 1);
    assert.deepEqual(await heures(page), ['11h00', '14h00']);
  }));

  test('plus de huit dates ouvertes', avec({ creneaux: jours(3, 11) }, async (ouvrir) => {
    const page = await ouvrir();
    assert.equal(await page.locator('.date').count(), 8);
    await page.click('text=Voir plus de dates');
    assert.equal(await page.locator('.date').count(), 11);
  }));

  test('le serveur refuse ce que la page n’enverrait pas', avec({ creneaux: jours(6, 4) }, async (ouvrir, ctx, bdd) => {
    const page = await ouvrir();
    const demander = (corps) => page.evaluate((c) => Serveur.appeler('reserver', c), corps);
    const [libre, ...suivants] = ouverts(bdd);
    const bon = { ...VISITEUR, creneau: libre, rendezVous: 'suivi' };
    assert.deepEqual(await demander({ ...bon, creneau: '2027-01-03T03:00' }), { erreur: 'pris' });
    assert.deepEqual(await demander({ ...bon, creneau: '2020-01-04T09:00' }), { erreur: 'pris' });
    for (const faux of [{ rendezVous: 'toString' }, { nom: '' }, { nom: 'voir www.pub.fr' }, { email: 'a@b.fr, c@d.fr' }, { telephone: '12' }]) {
      assert.deepEqual(await demander({ ...bon, ...faux }), { erreur: 'invalide' });
    }
    for (const creneau of [libre, ...suivants.slice(0, 3)]) assert.deepEqual(await demander({ ...bon, creneau }), { ok: true });
    assert.deepEqual(await demander({ ...bon, creneau: suivants[4], email: 'autre@exemple.fr' }), { erreur: 'trop' }); // même téléphone, 5e rendez-vous
    for (let i = 4; i < 10; i += 1) assert.deepEqual(await demander({ ...bon, creneau: suivants[i], email: `v${i}@exemple.fr`, telephone: `061111111${i}` }), { ok: true });
    assert.deepEqual(await demander({ ...bon, creneau: suivants[12], email: 'v@exemple.fr', telephone: '0622222222' }), { erreur: 'trop' }); // 11e en une heure
  }));

  test('formulaire de contact', avec({}, async (ouvrir, ctx, bdd) => {
    const page = await ouvrir();
    await page.click('#formulaire-contact button');
    assert.equal(await page.locator('#formulaire-contact .erreur:visible').count(), 2);
    await page.fill('#c-nom', 'Zoé');
    await page.fill('#c-email', 'zoe@exemple.fr');
    await page.fill('#c-message', 'Bonjour');
    bdd.panne = true;
    await page.click('#formulaire-contact button');
    await page.locator('.retour a').waitFor();
    assert.match(await page.getAttribute('.retour a', 'href'), /^mailto:chamonix@reflexesarchaiques\.org\?.*body=Bonjour$/);
    bdd.panne = false;
    await page.click('#formulaire-contact button');
    await page.locator('.retour', { hasText: 'Merci' }).waitFor();
    assert.equal(bdd.mails.length, 1);
    assert.match(bdd.mails[0].texte, /De : Zoé \(zoe@exemple\.fr\)\n\nBonjour/);
    // Un robot remplit le champ caché : réponse polie, aucun mail.
    assert.deepEqual(await page.evaluate(() => Serveur.appeler('message', { nom: 'x', email: 'x@y.fr', message: 'x', site_web: 'x' })), { ok: true });
    assert.equal(bdd.mails.length, 1);
  }));
});

describe('administration', { concurrency: true }, () => {
  test('ouvrir n’importe quel jour, recopier, fermer', avec({ creneaux: [], maintenant: '2027-01-05T09:00:00Z' }, async (ouvrir, ctx, bdd) => { // un mardi
    const admin = await ouvrir('admin.html');
    const enregistre = () => admin.locator('.etat', { hasText: /enregistré|C’est fait/ }).waitFor();
    assert.ok(await admin.locator('[data-cle="2027-01-04"]').isDisabled());

    // Un jeudi du mois suivant, une matinée et 18h, sans attendre entre les deux.
    await admin.click('[data-cle=mois-apres]');
    await admin.click('[data-cle="2027-02-11"]');
    await admin.click('[data-cle=matin]');
    await admin.click('[data-cle="2027-02-11T18:00"]');
    await enregistre();
    assert.deepEqual(ouverts(bdd), ['2027-02-11T09:00', '2027-02-11T10:00', '2027-02-11T11:00', '2027-02-11T18:00']);
    const page = await ouvrir();
    assert.match(await page.getAttribute('.date', 'aria-label'), /jeudi 11 février, 4 libres/);

    // Mêmes heures sur les 2 jeudis suivants.
    await admin.selectOption('#semaines', '2');
    await admin.click('[data-cle=recopier]');
    await admin.locator('.etat', { hasText: 'jusqu’au jeudi 25 février' }).waitFor();
    assert.deepEqual([...new Set(ouverts(bdd).map((c) => c.slice(0, 10)))], ['2027-02-11', '2027-02-18', '2027-02-25']);

    // Un créneau réservé entre-temps reste, même si l'administration ferme la journée sans l'avoir vu.
    await page.locator('.heure').nth(1).click();
    await remplir(page);
    await envoyer(page);
    await page.waitForSelector('.confirmation');
    await admin.click('[data-cle=fermer]');
    await admin.waitForSelector('#reservations .carte');
    assert.deepEqual(ouverts(bdd).filter((c) => c.startsWith('2027-02-11')), ['2027-02-11T10:00']);
    assert.ok(await admin.locator('.heure.reserve').isDisabled());
  }));

  test('changement non enregistré : l’écran revient en arrière', avec({ creneaux: jours(6, 1) }, async (ouvrir, ctx, bdd) => {
    const admin = await ouvrir('admin.html');
    bdd.panne = true;
    await admin.click('[data-cle=fermer]');
    await admin.waitForSelector('.etat.echec');
    assert.equal(await admin.locator('#jour .heure[aria-pressed=true]').count(), 6);
  }));

  test('rien sans le code reçu par mail', avec({}, async (_, ctx, bdd) => {
    const page = await ctx.newPage();
    await page.goto(`${racine}admin.html`);
    const code = async (valeur) => { await page.fill('#code', valeur); await page.click('#connexion [type=submit]'); };
    assert.equal(await page.isVisible('#espace'), false);
    assert.deepEqual(bdd.appels, []);

    // Une autre adresse : même réponse à l'écran, mais aucun code ne part.
    await page.fill('#email', 'curieux@exemple.fr');
    await page.click('#connexion [type=submit]');
    await code('12345678');
    await page.locator('.erreur', { hasText: 'plus valable' }).waitFor();
    assert.equal(bdd.codes.length, 0);
    assert.deepEqual(await page.evaluate(() => Serveur.appeler('admin', { action: 'code', email: CONFIG.cabinet.email })), { ok: true });
    assert.equal(bdd.codes.length, 1); // Audrey peut entrer
    bdd.codes.length = 0;

    // Cinq essais faux, puis le bon code ne marche plus.
    await page.click('text=Demander un autre code');
    await page.fill('#email', 'apexus.claude@gmail.com');
    await page.click('#connexion [type=submit]');
    await page.waitForSelector('#code');
    const faux = bdd.codes[0] === '0000 0000' ? '11111111' : '00000000';
    for (let i = 1; i <= 5; i += 1) {
      await code(faux);
      await page.waitForFunction(() => !document.querySelector('#connexion [type=submit]').disabled);
      assert.equal(bdd.acces.find((l) => l.email === 'apexus.claude@gmail.com').essais, i);
    }
    await code(bdd.codes[0]);
    await page.locator('.erreur', { hasText: 'plus valable' }).waitFor();

    await page.click('text=Demander un autre code');
    await page.click('#connexion [type=submit]');
    await page.waitForSelector('#code');
    await code(bdd.codes[1]);
    await page.waitForSelector('#calendrier .grille');
    assert.ok(!JSON.stringify(bdd.acces).includes(await page.evaluate(() => JSON.parse(localStorage.getItem('reflexes-archaiques-acces')).jeton)));

    // L'appareil reste connecté, jusqu'à la déconnexion ou l'expiration.
    await page.reload();
    await page.waitForSelector('#calendrier .grille');
    bdd.acces.forEach((l) => { l.expire_le = '2020-01-01'; });
    await page.click('[data-cle=matin]');
    await page.waitForSelector('#email');
    assert.equal(await page.isVisible('#espace'), false);
    assert.equal(await page.innerText('.etat'), '');
  }));

  test('discussions du chat', avec({
    discussions: [
      { horodatage: '2026-12-29T20:53:18.199+01:00', session_id: 'a', message_visiteur: '<b>Qui</b> est Audrey ?', reponse_assistant: 'Audrey Marat reçoit à Chamonix.\n\nSource : [le site](#audrey)' },
      { horodatage: '2026-12-29T20:53:44.908+01:00', session_id: 'a', message_visiteur: 'Et le prix ?', reponse_assistant: '75 €.' },
      { horodatage: '2026-12-30T09:00:00.000+01:00', session_id: 'b', message_visiteur: 'Bonjour', reponse_assistant: 'Bonjour.' },
    ],
  }, async (ouvrir) => {
    const admin = await ouvrir('admin.html');
    const discussions = admin.locator('.discussions details');
    await discussions.first().waitFor();
    assert.match(await discussions.nth(0).innerText(), /Bonjour mercredi 30 décembre à 9h00, 1 question$/);
    assert.match(await discussions.nth(1).innerText(), /^<b>Qui<\/b> est Audrey \? mardi 29 décembre à 20h53, 2 questions$/);
    await discussions.nth(1).locator('summary').click();
    assert.deepEqual(await discussions.nth(1).locator('.assistant').allInnerTexts(), ['Audrey Marat reçoit à Chamonix.\n\nSource : le site', '75 €.']);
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
    await page.locator('#reservation').scrollIntoViewIfNeeded();
    await page.waitForSelector('.date');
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

test('pied de page : année en cours et lien vers Apexus', avec({ maintenant: '2028-03-05T09:00:00Z' }, async (ouvrir) => {
  const page = await ouvrir();
  assert.match(await page.locator('.pied').innerText(), /© 2023-2028 Chamonix réflexes archaïques\. Tous droits réservés\./);
  assert.equal(await page.locator('.credit a').getAttribute('href'), 'https://apexus.fr/IAWebsite/');
}));

test('la connaissance du chat est à jour', () => {
  const { connaissance, SORTIE } = require('../outils/connaissance.cjs');
  assert.equal(readFileSync(SORTIE, 'utf8'), connaissance(), 'relancer node reflexes-archaiques/outils/connaissance.cjs');
});

// Les vrais nœuds du flux qui envoie à Audrey la conversation de quelqu'un qui a laissé ses coordonnées.
describe('conversation transmise', () => {
  const codes = noeudsCode('chat/flux-conversation.js');
  const executer = (nom, lignes, avant) => new Function('$input', '$', codes[nom])({ all: () => lignes.map((json) => ({ json })) }, () => ({ first: () => ({ json: avant }) }));
  const chercher = (...textes) => executer('Coordonnées laissées ?', textes.map((t) => ({ message_visiteur: t })), { echange: 2 })[0]?.json.trouvees ?? [];

  test('téléphones et e-mails reconnus', () => {
    for (const t of ['06 12 34 56 78', '0612345678', '06.12.34.56.78', '04-50-12-34-56', '+33 6 12 34 56 78', '+33 (0)6 12 34 56 78', '0033612345678', '+41 79 123 45 67', 'zoe.martin@exemple.fr']) assert.deepEqual(chercher(`Bonjour, ${t}, merci`), [t]);
    assert.deepEqual(chercher('zoe@exemple.fr.', 'ou au 0612345678 10h'), ['zoe@exemple.fr', '0612345678']);
    for (const t of ['06 64 67 95 02 ?', '+33 6 64 67 95 02', 'chamonix@reflexesarchaiques.org', '06 12 34', 'le 09/01/2027 à 10h', 'né le 2019-03-14, 7 ans, 75 €', '']) assert.deepEqual(chercher(t), [], t);
  });

  test('un seul mail, avec toute la conversation, au dernier échange', () => {
    const lignes = [
      { id: 2, horodatage: '2027-01-09T10:05:00.000+01:00', message_visiteur: '<b>zoe@exemple.fr</b>', reponse_assistant: 'Merci. [Réserver](#reservation)' },
      { id: 1, horodatage: '2027-01-09T09:58:00.000+01:00', message_visiteur: 'Bonjour', reponse_assistant: 'Bonjour.' },
    ];
    const composer = (echange) => executer('Composer le mail', lignes, { echange, trouvees: ['06 12 34 56 78', 'zoe@exemple.fr'] });
    assert.deepEqual(composer(1), []);
    const { html, repondreA } = composer(2)[0].json;
    assert.equal(repondreA, 'zoe@exemple.fr');
    assert.match(html, /tel:0612345678[^]*le 09\/01\/2027 à 09h58[^]*Bonjour[^]*&lt;b&gt;zoe@exemple\.fr[^]*Merci\. Réserver</);
  });

  test('même reconnaissance dans les deux flux', () => {
    const fonction = (code) => code.match(/const coordonnees = [^]*?\n\];/)[0];
    assert.equal(fonction(noeudsCode('chat/flux-chat.js')['Préparer le message']), fonction(codes['Coordonnées laissées ?']));
  });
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
  await ctx.route('https://apexus.app.n8n.cloud/webhook/*/chat', (route) => {
    const message = route.request().postDataJSON();
    vus.messages.push(message);
    return route.fulfill({ contentType: 'application/json', headers: PERMIS, body: JSON.stringify({ output: repondre(message) }) });
  });
  return vus;
};
const demander = async (page, question) => { await page.fill('#n8n-chat textarea', question); await page.press('#n8n-chat textarea', 'Enter'); };
const lienCreneau = (c) => `<a target="_blank" href="#creneau=${c}">heure</a>`;

describe('chat', { concurrency: true }, () => {
  test('rien n’est chargé avant le clic, un créneau proposé ouvre le formulaire', avec({}, async (ouvrir, ctx, bdd) => {
    const vus = await brancherChat(ctx, (m) => lienCreneau(m.metadata.creneaux[8]));
    const page = await ouvrir();
    assert.equal(vus.widget, 0);
    await page.click('.chat-bouton');
    await page.waitForSelector('.chat-window', { state: 'visible' });
    await demander(page, 'Une place samedi ?');
    await page.click('#n8n-chat a');
    await page.waitForSelector('#agenda form');
    const { creneaux } = vus.messages[0].metadata;
    assert.deepEqual(creneaux, ouverts(bdd));
    assert.equal(await page.locator('.chat-window').isVisible(), false);
    assert.equal(await page.locator('.heure[aria-pressed=true]').innerText(), `${Number(creneaux[8].slice(11, 13))}h00`);
    await remplir(page);
    await envoyer(page);
    await page.waitForSelector('.confirmation');
    assert.equal(reserves(bdd)[0].creneau, creneaux[8]);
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
