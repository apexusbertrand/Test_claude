// Flux n8n « Site Réflexes archaïques, Agenda » (SDK n8n) : ce que le site public peut demander.
// C'est la copie de référence : modifier ici, valider, puis mettre à jour le flux dans n8n.
//   GET  /webhook/reflexes-archaiques/creneaux  les créneaux à venir, libres ou pris, sans aucun nom
//   POST /webhook/reflexes-archaiques/reserver  { creneau, rendezVous, prenom, nom, email, telephone }
//   POST /webhook/reflexes-archaiques/message   { nom, email, objet, message }
const agenda = { __rl: true, mode: 'id', value: '9WFQ6ETgYlKywt4U', cachedResultName: 'agenda_reflexes_archaiques' };
const gmail = { gmailOAuth2: { id: 'Lvc7ImPNsOcz6WAu', name: 'Gmail Claude' } };
const cabinet = 'chamonix@reflexesarchaiques.org'; // reçoit les réservations et les messages
const origine = 'https://apexusbertrand.github.io';
const depuisAujourdhui = { conditions: [{ keyName: 'creneau', condition: 'gte', keyValue: expr("{{ $now.setZone('Europe/Paris').toFormat('yyyy-LL-dd') }}") }] };

// ----- Créneaux à venir -----
const demandeCreneaux = trigger({
  type: 'n8n-nodes-base.webhook',
  version: 2.1,
  config: {
    name: 'Créneaux (site)',
    position: [0, 0],
    parameters: { httpMethod: 'GET', path: 'reflexes-archaiques/creneaux', responseMode: 'responseNode', options: { allowedOrigins: origine } },
  },
  output: [{ body: {} }],
});

const lireCreneaux = node({
  type: 'n8n-nodes-base.dataTable',
  version: 1.1,
  config: {
    name: 'Lire les créneaux',
    position: [240, 0],
    parameters: { resource: 'row', operation: 'get', dataTableId: agenda, matchType: 'allConditions', filters: depuisAujourdhui, returnAll: true },
    alwaysOutputData: true,
  },
  output: [{ creneau: '2027-01-09T09:00', id_reservation: null }],
});

const creneauxPublics = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Créneaux sans les noms',
    position: [480, 0],
    parameters: {
      mode: 'runOnceForAllItems',
      language: 'javaScript',
      jsCode: `// Le site public ne reçoit que l'heure et « libre ou pris ». Aucun nom ne sort d'ici.
const maintenant = new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Paris' }).slice(0, 16).replace(' ', 'T');
const creneaux = $input.all().map((i) => i.json)
  .filter((l) => l.creneau > maintenant)
  .map((l) => ({ creneau: l.creneau, libre: !l.id_reservation }))
  .sort((a, b) => a.creneau.localeCompare(b.creneau));
return [{ json: { http: 200, reponse: { creneaux } } }];`,
    },
  },
  output: [{ http: 200, reponse: { creneaux: [] } }],
});

const repondreCreneaux = node({
  type: 'n8n-nodes-base.respondToWebhook',
  version: 1.5,
  config: {
    name: 'Répondre les créneaux',
    position: [720, 0],
    parameters: {
      respondWith: 'json',
      responseBody: expr('{{ $json.reponse }}'),
      options: { responseCode: 200, responseHeaders: { entries: [{ name: 'Cache-Control', value: 'no-store' }] } },
    },
  },
});

// ----- Réservation -----
const demandeReservation = trigger({
  type: 'n8n-nodes-base.webhook',
  version: 2.1,
  config: {
    name: 'Réserver (site)',
    position: [0, 320],
    parameters: { httpMethod: 'POST', path: 'reflexes-archaiques/reserver', responseMode: 'responseNode', options: { allowedOrigins: origine } },
  },
  output: [{ body: { creneau: '2027-01-09T09:00', rendezVous: 'suivi', prenom: 'Camille', nom: 'Test', email: 'camille@exemple.fr', telephone: '0612345678' } }],
});

const lireAgenda = node({
  type: 'n8n-nodes-base.dataTable',
  version: 1.1,
  config: {
    name: "Lire l'agenda",
    position: [240, 320],
    parameters: { resource: 'row', operation: 'get', dataTableId: agenda, matchType: 'allConditions', filters: depuisAujourdhui, returnAll: true },
    alwaysOutputData: true,
  },
  output: [{ creneau: '2027-01-09T09:00', id_reservation: null }],
});

const verifier = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Vérifier la demande',
    position: [480, 320],
    parameters: {
      mode: 'runOnceForAllItems',
      language: 'javaScript',
      jsCode: `// Contrôle la demande et rédige les deux mails. Le créneau n'est pris qu'au nœud suivant.
const DEMO = true; // à passer à false pour la vraie mise en ligne
const RENDEZ_VOUS = { bilan: '1ère rencontre, test de vos réflexes (75 €)', suivi: 'Suivi (50 €)' }; // comme dans www/js/config.js
const MAX_PAR_PERSONNE = 4; // rendez-vous à venir pour un même e-mail ou téléphone
const MAX_PAR_HEURE = 10; // au-delà, c'est sans doute un robot qui remplit l'agenda

const maintenant = new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Paris' }).slice(0, 16).replace(' ', 'T');
const refuser = (http, erreur) => [{ json: { valable: false, http, reponse: { erreur } } }];
const texte = (v, max) => String(v ?? '').replace(/\\s+/g, ' ').trim().slice(0, max);
const chiffres = (t) => String(t ?? '').replace(/\\D/g, '');

const b = $('Réserver (site)').first().json.body || {};
const r = {
  creneau: texte(b.creneau, 16), rendezVous: texte(b.rendezVous, 10),
  prenom: texte(b.prenom, 60), nom: texte(b.nom, 60), email: texte(b.email, 160).toLowerCase(), telephone: texte(b.telephone, 30),
};
const valable = Object.keys(RENDEZ_VOUS).includes(r.rendezVous) && r.prenom && r.nom && !/https?:|www\\./i.test(r.prenom + r.nom)
  && /^[^\\s@,;<>]+@[^\\s@,;<>]+\\.[^\\s@,;<>]{2,}$/.test(r.email) && /^\\d{10,15}$/.test(chiffres(r.telephone));
if (!valable) return refuser(400, 'invalide');

const agenda = $input.all().map((i) => i.json).filter((l) => l.creneau);
const lignes = agenda.filter((l) => l.creneau === r.creneau);
if (r.creneau <= maintenant || !lignes.length || lignes.some((l) => l.id_reservation)) return refuser(409, 'pris');

const pris = agenda.filter((l) => l.id_reservation);
const memeTelephone = (l) => chiffres(l.telephone).slice(-9) === chiffres(r.telephone).slice(-9);
const ilYaUneHeure = new Date(Date.now() - 3600000).toISOString();
if (pris.filter((l) => l.email === r.email || memeTelephone(l)).length >= MAX_PAR_PERSONNE) return refuser(429, 'trop');
if (pris.filter((l) => l.reserve_le > ilYaUneHeure).length >= MAX_PAR_HEURE) return refuser(429, 'trop');

const id = require('crypto').randomUUID();
const jour = new Date(r.creneau.slice(0, 10) + 'T00:00Z').toLocaleDateString('fr-FR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const quand = jour + ' à ' + Number(r.creneau.slice(11, 13)) + 'h' + r.creneau.slice(14);

const mailCabinet = {
  sujet: 'Réservation : ' + quand + ', ' + r.prenom + ' ' + r.nom,
  texte: [
    'Nouvelle réservation depuis le site.', '',
    'Créneau : ' + quand,
    'Rendez-vous : ' + RENDEZ_VOUS[r.rendezVous],
    'Prénom : ' + r.prenom, 'Nom : ' + r.nom, 'E-mail : ' + r.email, 'Téléphone : ' + r.telephone, '',
    'Une confirmation part aussi à la personne. Répondre à ce mail lui écrit directement.',
    'Agenda : https://apexusbertrand.github.io/Test_claude/reflexes-archaiques/admin.html',
    ...(DEMO ? ['', 'Mail envoyé par la nouvelle version du site, encore en démonstration.'] : []),
  ].join('\\n'),
};
const mailVisiteur = {
  sujet: 'Votre rendez-vous du ' + quand,
  texte: [
    'Bonjour ' + r.prenom + ',', '',
    'Votre rendez-vous est réservé.', '',
    ...(DEMO ? ['Le site est encore en démonstration : Audrey Marat reçoit votre réservation, mais vérifiez avec elle par SMS avant de vous déplacer.', ''] : []),
    quand.charAt(0).toUpperCase() + quand.slice(1),
    RENDEZ_VOUS[r.rendezVous],
    'Audrey Marat, réflexes archaïques',
    'Corpus santé, 7 place Edmond Desailloud, Chamonix',
    'Itinéraire : https://www.google.com/maps/search/?api=1&query=Corpus+Sant%C3%A9%2C+7+place+Edmond+Desailloud%2C+74400+Chamonix-Mont-Blanc', '',
    'Un empêchement ? Prévenez Audrey Marat par SMS au 06 64 67 95 02.',
  ].join('\\n'),
};
return [{ json: { valable: true, id, reserveLe: new Date().toISOString(), ...r, mailCabinet, mailVisiteur } }];`,
    },
  },
  output: [{ valable: true, id: 'a', reserveLe: '2026-12-29T20:00:00.000Z', creneau: '2027-01-09T09:00', rendezVous: 'suivi', prenom: 'Camille', nom: 'Test', email: 'camille@exemple.fr', telephone: '0612345678', mailCabinet: { sujet: 's', texte: 't' }, mailVisiteur: { sujet: 's', texte: 't' } }],
});

const demandeValable = ifElse({
  version: 2.2,
  config: {
    name: 'Demande valable ?',
    position: [720, 320],
    parameters: {
      conditions: {
        options: { caseSensitive: true, leftValue: '', typeValidation: 'strict' },
        conditions: [{ leftValue: expr('{{ $json.valable }}'), operator: { type: 'boolean', operation: 'true', singleValue: true }, rightValue: '' }],
        combinator: 'and',
      },
    },
  },
});

const prendre = node({
  type: 'n8n-nodes-base.dataTable',
  version: 1.1,
  config: {
    name: 'Prendre le créneau',
    position: [960, 240],
    parameters: {
      resource: 'row',
      operation: 'update',
      dataTableId: agenda,
      matchType: 'allConditions',
      // Le deuxième filtre empêche la double réservation : à l'écriture, un créneau déjà pris ne correspond plus.
      filters: { conditions: [{ keyName: 'creneau', condition: 'eq', keyValue: expr('{{ $json.creneau }}') }, { keyName: 'id_reservation', condition: 'isEmpty' }] },
      columns: {
        mappingMode: 'defineBelow',
        value: {
          id_reservation: expr('{{ $json.id }}'),
          rendez_vous: expr('{{ $json.rendezVous }}'),
          prenom: expr('{{ $json.prenom }}'),
          nom: expr('{{ $json.nom }}'),
          email: expr('{{ $json.email }}'),
          telephone: expr('{{ $json.telephone }}'),
          reserve_le: expr('{{ $json.reserveLe }}'),
          mail: 'en cours',
        },
        schema: [
          { id: 'id_reservation', displayName: 'id_reservation', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true },
          { id: 'rendez_vous', displayName: 'rendez_vous', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true },
          { id: 'prenom', displayName: 'prenom', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true },
          { id: 'nom', displayName: 'nom', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true },
          { id: 'email', displayName: 'email', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true },
          { id: 'telephone', displayName: 'telephone', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true },
          { id: 'reserve_le', displayName: 'reserve_le', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true },
          { id: 'mail', displayName: 'mail', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true },
        ],
      },
    },
    alwaysOutputData: true,
  },
  output: [{ creneau: '2027-01-09T09:00', id_reservation: 'a' }],
});

const obtenu = ifElse({
  version: 2.2,
  config: {
    name: 'Créneau obtenu ?',
    position: [1200, 240],
    parameters: {
      conditions: {
        options: { caseSensitive: true, leftValue: '', typeValidation: 'strict' },
        conditions: [{ leftValue: expr("{{ $json.id_reservation === $('Vérifier la demande').first().json.id }}"), operator: { type: 'boolean', operation: 'true', singleValue: true }, rightValue: '' }],
        combinator: 'and',
      },
    },
  },
});

const confirmer = node({
  type: 'n8n-nodes-base.respondToWebhook',
  version: 1.5,
  config: {
    name: 'Répondre réservé',
    position: [1440, 160],
    parameters: { respondWith: 'json', responseBody: expr('{{ { ok: true } }}'), options: { responseCode: 200 } },
  },
  output: [{ creneau: '2027-01-09T09:00' }],
});

const mailCabinet = node({
  type: 'n8n-nodes-base.gmail',
  version: 2.2,
  config: {
    name: 'Mail au cabinet',
    position: [1680, 160],
    parameters: {
      resource: 'message',
      operation: 'send',
      sendTo: cabinet,
      subject: expr("{{ $('Vérifier la demande').first().json.mailCabinet.sujet }}"),
      emailType: 'text',
      message: expr("{{ $('Vérifier la demande').first().json.mailCabinet.texte }}"),
      options: { appendAttribution: false, senderName: 'Site Réflexes archaïques', replyTo: expr("{{ $('Vérifier la demande').first().json.email }}") },
    },
    credentials: gmail,
    onError: 'continueRegularOutput',
    retryOnFail: true,
    maxTries: 2,
    waitBetweenTries: 2000,
  },
  output: [{ id: 'x' }],
});

const mailVisiteur = node({
  type: 'n8n-nodes-base.gmail',
  version: 2.2,
  config: {
    name: 'Confirmation au visiteur',
    position: [1920, 160],
    parameters: {
      resource: 'message',
      operation: 'send',
      sendTo: expr("{{ $('Vérifier la demande').first().json.email }}"),
      subject: expr("{{ $('Vérifier la demande').first().json.mailVisiteur.sujet }}"),
      emailType: 'text',
      message: expr("{{ $('Vérifier la demande').first().json.mailVisiteur.texte }}"),
      options: { appendAttribution: false, senderName: 'Réflexes archaïques Chamonix', replyTo: cabinet },
    },
    credentials: gmail,
    onError: 'continueRegularOutput',
    retryOnFail: true,
    maxTries: 2,
    waitBetweenTries: 2000,
  },
  output: [{ id: 'y' }],
});

const noter = node({
  type: 'n8n-nodes-base.dataTable',
  version: 1.1,
  config: {
    name: "Noter l'envoi",
    position: [2160, 160],
    parameters: {
      resource: 'row',
      operation: 'update',
      dataTableId: agenda,
      matchType: 'allConditions',
      filters: { conditions: [{ keyName: 'id_reservation', condition: 'eq', keyValue: expr("{{ $('Vérifier la demande').first().json.id }}") }] },
      columns: {
        mappingMode: 'defineBelow',
        value: { mail: expr("{{ $('Confirmation au visiteur').first().json.id ? 'envoye' : 'echec' }}") },
        schema: [{ id: 'mail', displayName: 'mail', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true }],
      },
    },
  },
  output: [{ id: 1 }],
});

const dejaPris = node({
  type: 'n8n-nodes-base.respondToWebhook',
  version: 1.5,
  config: {
    name: 'Répondre déjà pris',
    position: [1440, 360],
    parameters: { respondWith: 'json', responseBody: expr("{{ { erreur: 'pris' } }}"), options: { responseCode: 409 } },
  },
});

const refuser = node({
  type: 'n8n-nodes-base.respondToWebhook',
  version: 1.5,
  config: {
    name: 'Répondre refusé',
    position: [960, 440],
    parameters: { respondWith: 'json', responseBody: expr('{{ $json.reponse }}'), options: { responseCode: expr('{{ $json.http }}') } },
  },
});

// ----- Formulaire de contact -----
const demandeMessage = trigger({
  type: 'n8n-nodes-base.webhook',
  version: 2.1,
  config: {
    name: 'Message (site)',
    position: [0, 680],
    parameters: { httpMethod: 'POST', path: 'reflexes-archaiques/message', responseMode: 'responseNode', options: { allowedOrigins: origine } },
  },
  output: [{ body: { nom: 'Zoé', email: 'zoe@exemple.fr', objet: '', message: 'Bonjour' } }],
});

const preparer = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Préparer le message',
    position: [240, 680],
    parameters: {
      mode: 'runOnceForAllItems',
      language: 'javaScript',
      jsCode: `// Un robot (champ caché rempli, ou plus de deux liens) reçoit une réponse polie, sans mail.
const b = $input.first().json.body || {};
const ligne = (v, max) => String(v ?? '').replace(/\\s+/g, ' ').trim().slice(0, max);
const nom = ligne(b.nom, 80), email = ligne(b.email, 160), objet = ligne(b.objet, 120);
const message = String(b.message ?? '').trim().slice(0, 4000);
if (!nom || !/^[^\\s@,;<>]+@[^\\s@,;<>]+\\.[^\\s@,;<>]{2,}$/.test(email)) return [{ json: { envoyer: false, http: 400, reponse: { erreur: 'invalide' } } }];
const robot = ligne(b.site_web, 10) !== '' || (message.match(/https?:/gi) || []).length > 2;
if (robot) return [{ json: { envoyer: false, http: 200, reponse: { ok: true } } }];
return [{ json: { envoyer: true, email, sujet: 'Message du site : ' + (objet || nom), texte: 'De : ' + nom + ' (' + email + ')\\n\\n' + (message || '(message vide)') + '\\n\\nRépondre à ce mail écrit directement à cette personne.' } }];`,
    },
  },
  output: [{ envoyer: true, email: 'zoe@exemple.fr', sujet: 's', texte: 't' }],
});

const aEnvoyer = ifElse({
  version: 2.2,
  config: {
    name: 'Message à envoyer ?',
    position: [480, 680],
    parameters: {
      conditions: {
        options: { caseSensitive: true, leftValue: '', typeValidation: 'strict' },
        conditions: [{ leftValue: expr('{{ $json.envoyer }}'), operator: { type: 'boolean', operation: 'true', singleValue: true }, rightValue: '' }],
        combinator: 'and',
      },
    },
  },
});

const mailMessage = node({
  type: 'n8n-nodes-base.gmail',
  version: 2.2,
  config: {
    name: 'Mail du message',
    position: [720, 600],
    parameters: {
      resource: 'message',
      operation: 'send',
      sendTo: cabinet,
      subject: expr('{{ $json.sujet }}'),
      emailType: 'text',
      message: expr('{{ $json.texte }}'),
      options: { appendAttribution: false, senderName: 'Site Réflexes archaïques', replyTo: expr('{{ $json.email }}') },
    },
    credentials: gmail,
    onError: 'continueErrorOutput',
  },
  output: [{ id: 'z' }],
});

const messageParti = node({
  type: 'n8n-nodes-base.respondToWebhook',
  version: 1.5,
  config: {
    name: 'Répondre message parti',
    position: [960, 540],
    parameters: { respondWith: 'json', responseBody: expr('{{ { ok: true } }}'), options: { responseCode: 200 } },
  },
});

const messageEchoue = node({
  type: 'n8n-nodes-base.respondToWebhook',
  version: 1.5,
  config: {
    name: 'Répondre message non parti',
    position: [960, 700],
    parameters: { respondWith: 'json', responseBody: expr("{{ { erreur: 'mail' } }}"), options: { responseCode: 502 } },
  },
});

const messageSansMail = node({
  type: 'n8n-nodes-base.respondToWebhook',
  version: 1.5,
  config: {
    name: 'Répondre sans envoyer',
    position: [720, 840],
    parameters: { respondWith: 'json', responseBody: expr('{{ $json.reponse }}'), options: { responseCode: expr('{{ $json.http }}') } },
  },
});

export default workflow('reflexes-archaiques-agenda', 'Site Réflexes archaïques, Agenda', {
  settings: { timezone: 'Europe/Paris', saveDataSuccessExecution: 'none', saveDataErrorExecution: 'all', saveManualExecutions: false },
})
  .add(demandeCreneaux)
  .to(lireCreneaux)
  .to(creneauxPublics)
  .to(repondreCreneaux)
  .add(demandeReservation)
  .to(lireAgenda)
  .to(verifier)
  .to(demandeValable
    .onTrue(prendre.to(obtenu
      .onTrue(confirmer.to(mailCabinet.to(mailVisiteur.to(noter))))
      .onFalse(dejaPris)))
    .onFalse(refuser))
  .add(demandeMessage)
  .to(preparer)
  .to(aEnvoyer
    .onTrue(mailMessage.to(messageParti))
    .onFalse(messageSansMail))
  .add(mailMessage.onError(messageEchoue))
  .add(sticky(`## Agenda public du site Réflexes archaïques
Trois demandes du site : la liste des créneaux (jamais de nom), une réservation, un message de contact. L'agenda est la table agenda_reflexes_archaiques : une ligne par créneau ouvert, id_reservation vide = libre. Le créneau est pris par une écriture filtrée sur « encore libre », donc jamais deux fois.
Réservations et messages partent à chamonix@reflexesarchaiques.org. L'administration a son propre flux. Source : reflexes-archaiques/serveur/flux-agenda.js.`, [], { position: [0, -240], width: 900, height: 180, color: 5 }));
