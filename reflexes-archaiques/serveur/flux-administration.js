// Flux n8n « Site Réflexes archaïques, Administration » (SDK n8n) : ce que la page admin.html peut demander.
// C'est la copie de référence : modifier ici, valider, puis mettre à jour le flux dans n8n.
// Une seule adresse, POST /webhook/reflexes-archaiques/admin, avec { action, ... } :
//   code { email }            envoie un code par mail si l'adresse est autorisée
//   session { email, code }   échange le code contre un jeton, valable 60 jours
//   lire, ouvrir { creneaux }, fermer { creneaux }, annuler { id }   renvoient tout l'agenda, avec le jeton
//   discussions, quitter      avec le jeton
const agenda = { __rl: true, mode: 'id', value: '9WFQ6ETgYlKywt4U', cachedResultName: 'agenda_reflexes_archaiques' };
const acces = { __rl: true, mode: 'id', value: 'liRyC8ubA7qsFqrH', cachedResultName: 'acces_reflexes_archaiques' };
const chat = { __rl: true, mode: 'id', value: 'fdyjMkbBWChC5XHs', cachedResultName: 'chat_reflexes_archaiques' };
const cestLeCode = { conditions: [{ keyName: 'type', condition: 'eq', keyValue: 'code' }, { keyName: 'email', condition: 'eq', keyValue: expr('{{ $json.ligne.email }}') }] };

const demande = trigger({
  type: 'n8n-nodes-base.webhook',
  version: 2.1,
  config: {
    name: 'Administration (site)',
    position: [0, 400],
    parameters: { httpMethod: 'POST', path: 'reflexes-archaiques/admin', responseMode: 'responseNode', options: { allowedOrigins: 'https://apexusbertrand.github.io' } },
  },
  output: [{ body: { action: 'lire', jeton: 'x' } }],
});

const lireAcces = node({
  type: 'n8n-nodes-base.dataTable',
  version: 1.1,
  config: {
    name: 'Lire les accès',
    position: [240, 400],
    parameters: { resource: 'row', operation: 'get', dataTableId: acces, returnAll: true },
    alwaysOutputData: true,
  },
  output: [{ type: 'session', email: 'a@b.fr', empreinte: 'x', expire_le: '2027-01-01T00:00:00.000Z' }],
});

const decider = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Décider',
    position: [480, 400],
    parameters: {
      mode: 'runOnceForAllItems',
      language: 'javaScript',
      jsCode: `// Vérifie l'accès, puis choisit la suite. Rien ne passe sans un jeton valable, sauf la demande de code.
const ADMINISTRATEURS = ['chamonix@reflexesarchaiques.org', 'apexus.claude@gmail.com']; // adresses qui peuvent ouvrir l'administration
const CODE_MINUTES = 10;
const ESSAIS = 5; // par code
const CODES_PAR_HEURE = 5;
const SESSION_JOURS = 60;

const { createHash, randomBytes, randomInt } = require('crypto');
const empreinte = (t) => createHash('sha256').update(String(t)).digest('hex');
const dans = (minutes) => new Date(Date.now() + minutes * 60000).toISOString();
const sortir = (suite, http, reponse, plus = {}) => [{ json: { suite, http, reponse, ...plus } }];

const b = $('Administration (site)').first().json.body || {};
const acces = $input.all().map((i) => i.json).filter((l) => l.type);
const email = String(b.email ?? '').trim().toLowerCase().slice(0, 160);
const connu = acces.find((l) => l.type === 'code' && l.email === email);

if (b.action === 'code') {
  if (!ADMINISTRATEURS.includes(email)) return sortir('repondre', 200, { ok: true });
  const memeHeure = Boolean(connu && connu.fenetre > dans(-60));
  const envois = memeHeure ? connu.envois + 1 : 1;
  if (envois > CODES_PAR_HEURE) return sortir('repondre', 429, { erreur: 'trop' });
  const code = String(randomInt(100000000)).padStart(8, '0');
  const ligne = { email, empreinte: empreinte(email + code), expire_le: dans(CODE_MINUTES), envois, fenetre: memeHeure ? connu.fenetre : dans(0) };
  return sortir('code', 200, { ok: true }, { ligne, code: code.slice(0, 4) + ' ' + code.slice(4) });
}

if (b.action === 'session') {
  if (!connu || !connu.empreinte || connu.expire_le < dans(0) || connu.essais >= ESSAIS) return sortir('repondre', 401, { erreur: 'perime' });
  const juste = empreinte(email + String(b.code ?? '').replace(/\\D/g, '')) === connu.empreinte;
  if (!juste) return sortir('essai', 401, { erreur: 'faux' }, { ligne: { email, essais: connu.essais + 1 } });
  const jeton = randomBytes(32).toString('hex');
  return sortir('session', 200, { jeton }, { ligne: { email, empreinte: empreinte(jeton), expire_le: dans(SESSION_JOURS * 1440) } });
}

const cle = empreinte(b.jeton ?? '');
const session = acces.find((l) => l.type === 'session' && l.empreinte === cle && l.expire_le > dans(0) && ADMINISTRATEURS.includes(l.email));
if (!session) return sortir('repondre', 401, { erreur: 'session' });

if (b.action === 'lire') return sortir('lire', 200, {});
if (b.action === 'discussions') return sortir('discussions', 200, {});
if (b.action === 'quitter') return sortir('quitter', 200, { ok: true }, { empreinte: cle });
if (b.action === 'annuler' && typeof b.id === 'string' && b.id) return sortir('annuler', 200, {}, { id: b.id });
if (['ouvrir', 'fermer'].includes(b.action) && Array.isArray(b.creneaux)) {
  const paris = (jours) => new Date(Date.now() + jours * 86400000).toLocaleString('sv-SE', { timeZone: 'Europe/Paris' }).slice(0, 16).replace(' ', 'T');
  const [maintenant, limite] = [paris(0), paris(550)];
  const valables = [...new Set(b.creneaux)].filter((c) => /^\\d{4}-\\d{2}-\\d{2}T([01]\\d|2[0-3]):[0-5]\\d$/.test(c) && !Number.isNaN(Date.parse(c)) && c > maintenant && c < limite).slice(0, 500);
  return valables.length ? valables.map((creneau) => ({ json: { suite: b.action, creneau } })) : sortir('lire', 200, {});
}
return sortir('repondre', 400, { erreur: 'invalide' });`,
    },
  },
  output: [{ suite: 'lire', http: 200, reponse: {} }],
});

const aiguiller = switchCase({
  version: 3.2,
  config: {
    name: 'Suite',
    position: [720, 320],
    parameters: {
      mode: 'rules',
      rules: {
        values: [
          { renameOutput: true, outputKey: 'code', conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'strict' }, conditions: [{ leftValue: expr('{{ $json.suite }}'), operator: { type: 'string', operation: 'equals' }, rightValue: 'code' }], combinator: 'and' } },
          { renameOutput: true, outputKey: 'essai', conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'strict' }, conditions: [{ leftValue: expr('{{ $json.suite }}'), operator: { type: 'string', operation: 'equals' }, rightValue: 'essai' }], combinator: 'and' } },
          { renameOutput: true, outputKey: 'session', conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'strict' }, conditions: [{ leftValue: expr('{{ $json.suite }}'), operator: { type: 'string', operation: 'equals' }, rightValue: 'session' }], combinator: 'and' } },
          { renameOutput: true, outputKey: 'quitter', conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'strict' }, conditions: [{ leftValue: expr('{{ $json.suite }}'), operator: { type: 'string', operation: 'equals' }, rightValue: 'quitter' }], combinator: 'and' } },
          { renameOutput: true, outputKey: 'ouvrir', conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'strict' }, conditions: [{ leftValue: expr('{{ $json.suite }}'), operator: { type: 'string', operation: 'equals' }, rightValue: 'ouvrir' }], combinator: 'and' } },
          { renameOutput: true, outputKey: 'fermer', conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'strict' }, conditions: [{ leftValue: expr('{{ $json.suite }}'), operator: { type: 'string', operation: 'equals' }, rightValue: 'fermer' }], combinator: 'and' } },
          { renameOutput: true, outputKey: 'annuler', conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'strict' }, conditions: [{ leftValue: expr('{{ $json.suite }}'), operator: { type: 'string', operation: 'equals' }, rightValue: 'annuler' }], combinator: 'and' } },
          { renameOutput: true, outputKey: 'lire', conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'strict' }, conditions: [{ leftValue: expr('{{ $json.suite }}'), operator: { type: 'string', operation: 'equals' }, rightValue: 'lire' }], combinator: 'and' } },
          { renameOutput: true, outputKey: 'discussions', conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'strict' }, conditions: [{ leftValue: expr('{{ $json.suite }}'), operator: { type: 'string', operation: 'equals' }, rightValue: 'discussions' }], combinator: 'and' } },
        ],
      },
      options: { fallbackOutput: 'extra', renameFallbackOutput: 'répondre' },
    },
  },
});

// ----- Accès -----
const garderCode = node({
  type: 'n8n-nodes-base.dataTable',
  version: 1.1,
  config: {
    name: 'Garder le code',
    position: [1040, -320],
    parameters: {
      resource: 'row',
      operation: 'upsert',
      dataTableId: acces,
      matchType: 'allConditions',
      filters: cestLeCode,
      columns: {
        mappingMode: 'defineBelow',
        value: {
          type: 'code',
          email: expr('{{ $json.ligne.email }}'),
          empreinte: expr('{{ $json.ligne.empreinte }}'),
          expire_le: expr('{{ $json.ligne.expire_le }}'),
          essais: 0,
          envois: expr('{{ $json.ligne.envois }}'),
          fenetre: expr('{{ $json.ligne.fenetre }}'),
        },
        schema: [
          { id: 'type', displayName: 'type', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true },
          { id: 'email', displayName: 'email', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true },
          { id: 'empreinte', displayName: 'empreinte', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true },
          { id: 'expire_le', displayName: 'expire_le', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true },
          { id: 'essais', displayName: 'essais', required: false, defaultMatch: false, display: true, type: 'number', canBeUsedToMatch: true },
          { id: 'envois', displayName: 'envois', required: false, defaultMatch: false, display: true, type: 'number', canBeUsedToMatch: true },
          { id: 'fenetre', displayName: 'fenetre', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true },
        ],
      },
    },
  },
  output: [{ id: 1 }],
});

const repondreCode = node({
  type: 'n8n-nodes-base.respondToWebhook',
  version: 1.5,
  config: {
    name: 'Répondre code envoyé',
    position: [1280, -320],
    parameters: { respondWith: 'json', responseBody: expr('{{ { ok: true } }}'), options: { responseCode: 200 } },
  },
  output: [{ id: 1 }],
});

const mailCode = node({
  type: 'n8n-nodes-base.gmail',
  version: 2.2,
  config: {
    name: 'Mail du code',
    position: [1520, -320],
    parameters: {
      resource: 'message',
      operation: 'send',
      sendTo: expr("{{ $('Décider').first().json.ligne.email }}"),
      subject: expr("Votre code : {{ $('Décider').first().json.code }}"),
      emailType: 'text',
      message: expr(`Votre code pour ouvrir l'administration du site Réflexes archaïques : {{ $('Décider').first().json.code }}

Il est valable 10 minutes. Si vous n'avez rien demandé, ne faites rien.`),
      options: { appendAttribution: false, senderName: 'Site Réflexes archaïques' },
    },
    credentials: { gmailOAuth2: { id: 'Lvc7ImPNsOcz6WAu', name: 'Gmail Claude' } },
    retryOnFail: true,
    maxTries: 2,
    waitBetweenTries: 2000,
  },
  output: [{ id: 'x' }],
});

const compterEssai = node({
  type: 'n8n-nodes-base.dataTable',
  version: 1.1,
  config: {
    name: "Compter l'essai",
    position: [1040, -140],
    parameters: {
      resource: 'row',
      operation: 'update',
      dataTableId: acces,
      matchType: 'allConditions',
      filters: cestLeCode,
      columns: {
        mappingMode: 'defineBelow',
        value: { essais: expr('{{ $json.ligne.essais }}') },
        schema: [{ id: 'essais', displayName: 'essais', required: false, defaultMatch: false, display: true, type: 'number', canBeUsedToMatch: true }],
      },
    },
    alwaysOutputData: true,
  },
  output: [{ id: 1 }],
});

const userCode = node({
  type: 'n8n-nodes-base.dataTable',
  version: 1.1,
  config: {
    name: 'Rendre le code inutilisable',
    position: [1040, 40],
    parameters: {
      resource: 'row',
      operation: 'update',
      dataTableId: acces,
      matchType: 'allConditions',
      filters: cestLeCode,
      columns: {
        mappingMode: 'defineBelow',
        value: { empreinte: '' },
        schema: [{ id: 'empreinte', displayName: 'empreinte', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true }],
      },
    },
    alwaysOutputData: true,
  },
  output: [{ id: 1 }],
});

const garderSession = node({
  type: 'n8n-nodes-base.dataTable',
  version: 1.1,
  config: {
    name: 'Garder la session',
    position: [1280, 40],
    parameters: {
      resource: 'row',
      operation: 'insert',
      dataTableId: acces,
      columns: {
        mappingMode: 'defineBelow',
        value: {
          type: 'session',
          email: expr("{{ $('Décider').first().json.ligne.email }}"),
          empreinte: expr("{{ $('Décider').first().json.ligne.empreinte }}"),
          expire_le: expr("{{ $('Décider').first().json.ligne.expire_le }}"),
        },
        schema: [
          { id: 'type', displayName: 'type', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true },
          { id: 'email', displayName: 'email', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true },
          { id: 'empreinte', displayName: 'empreinte', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true },
          { id: 'expire_le', displayName: 'expire_le', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true },
        ],
      },
    },
    executeOnce: true,
  },
  output: [{ id: 1 }],
});

const effacerSession = node({
  type: 'n8n-nodes-base.dataTable',
  version: 1.1,
  config: {
    name: 'Effacer la session',
    position: [1040, 220],
    parameters: { resource: 'row', operation: 'deleteRows', dataTableId: acces, matchType: 'allConditions', filters: { conditions: [{ keyName: 'empreinte', condition: 'eq', keyValue: expr('{{ $json.empreinte }}') }] } },
    alwaysOutputData: true,
  },
  output: [{ id: 1 }],
});

const repondre = node({
  type: 'n8n-nodes-base.respondToWebhook',
  version: 1.5,
  config: {
    name: 'Répondre',
    position: [1760, 40],
    parameters: { respondWith: 'json', responseBody: expr("{{ $('Décider').first().json.reponse }}"), options: { responseCode: expr("{{ $('Décider').first().json.http }}") } },
  },
});

// ----- Agenda -----
const ouvrir = node({
  type: 'n8n-nodes-base.dataTable',
  version: 1.1,
  config: {
    name: 'Ouvrir le créneau',
    position: [1040, 400],
    parameters: {
      resource: 'row',
      operation: 'upsert',
      dataTableId: agenda,
      matchType: 'allConditions',
      filters: { conditions: [{ keyName: 'creneau', condition: 'eq', keyValue: expr('{{ $json.creneau }}') }] },
      columns: {
        mappingMode: 'defineBelow',
        value: { creneau: expr('{{ $json.creneau }}') },
        schema: [{ id: 'creneau', displayName: 'creneau', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true }],
      },
    },
    alwaysOutputData: true,
  },
  output: [{ creneau: '2027-01-09T09:00' }],
});

const fermer = node({
  type: 'n8n-nodes-base.dataTable',
  version: 1.1,
  config: {
    name: "Fermer s'il est libre",
    position: [1040, 580],
    parameters: { resource: 'row', operation: 'deleteRows', dataTableId: agenda, matchType: 'allConditions', filters: { conditions: [{ keyName: 'creneau', condition: 'eq', keyValue: expr('{{ $json.creneau }}') }, { keyName: 'id_reservation', condition: 'isEmpty' }] } },
    alwaysOutputData: true,
  },
  output: [{ creneau: '2027-01-09T09:00' }],
});

const annuler = node({
  type: 'n8n-nodes-base.dataTable',
  version: 1.1,
  config: {
    name: 'Annuler la réservation',
    position: [1040, 760],
    parameters: {
      resource: 'row',
      operation: 'update',
      dataTableId: agenda,
      matchType: 'allConditions',
      filters: { conditions: [{ keyName: 'id_reservation', condition: 'eq', keyValue: expr('{{ $json.id }}') }] },
      columns: {
        mappingMode: 'defineBelow',
        value: {
          id_reservation: expr('{{ null }}'),
          rendez_vous: expr('{{ null }}'),
          prenom: expr('{{ null }}'),
          nom: expr('{{ null }}'),
          email: expr('{{ null }}'),
          telephone: expr('{{ null }}'),
          reserve_le: expr('{{ null }}'),
          mail: expr('{{ null }}'),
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
  output: [{ creneau: '2027-01-09T09:00' }],
});

const relire = node({
  type: 'n8n-nodes-base.dataTable',
  version: 1.1,
  config: {
    name: "Relire l'agenda",
    position: [1360, 580],
    parameters: {
      resource: 'row',
      operation: 'get',
      dataTableId: agenda,
      matchType: 'allConditions',
      filters: { conditions: [{ keyName: 'creneau', condition: 'gte', keyValue: expr("{{ $now.setZone('Europe/Paris').toFormat('yyyy-LL-dd') }}") }] },
      returnAll: true,
    },
    executeOnce: true,
    alwaysOutputData: true,
  },
  output: [{ creneau: '2027-01-09T09:00', id_reservation: null }],
});

const agendaComplet = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Agenda avec les noms',
    position: [1600, 580],
    parameters: {
      mode: 'runOnceForAllItems',
      language: 'javaScript',
      jsCode: `// Réservé à l'administration : on n'arrive ici qu'avec un jeton valable.
const creneaux = $input.all().map((i) => i.json).filter((l) => l.creneau)
  .map((l) => ({
    creneau: l.creneau,
    libre: !l.id_reservation,
    ...(l.id_reservation && { reservation: { id: l.id_reservation, rendezVous: l.rendez_vous, prenom: l.prenom, nom: l.nom, email: l.email, telephone: l.telephone, mail: l.mail } }),
  }))
  .sort((a, b) => a.creneau.localeCompare(b.creneau));
return [{ json: { creneaux } }];`,
    },
  },
  output: [{ creneaux: [] }],
});

const repondreAgenda = node({
  type: 'n8n-nodes-base.respondToWebhook',
  version: 1.5,
  config: {
    name: "Répondre l'agenda",
    position: [1840, 580],
    parameters: { respondWith: 'json', responseBody: expr('{{ $json }}'), options: { responseCode: 200 } },
  },
});

// ----- Discussions du chat -----
const lireDiscussions = node({
  type: 'n8n-nodes-base.dataTable',
  version: 1.1,
  config: {
    name: 'Lire les discussions',
    position: [1040, 960],
    parameters: { resource: 'row', operation: 'get', dataTableId: chat, returnAll: true },
    alwaysOutputData: true,
  },
  output: [{ horodatage: '2027-01-09T09:00:00.000+01:00', session_id: 'a', message_visiteur: 'Bonjour', reponse_assistant: 'Bonjour.' }],
});

const grouper = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Une discussion par visiteur',
    position: [1360, 960],
    parameters: {
      mode: 'runOnceForAllItems',
      language: 'javaScript',
      jsCode: `// Les plus récentes d'abord, les messages dans l'ordre. Le chat efface tout au bout de 30 jours.
const parSession = {};
$input.all().map((i) => i.json).filter((l) => l.session_id)
  .sort((a, b) => String(a.horodatage).localeCompare(String(b.horodatage)))
  .forEach((l) => (parSession[l.session_id] ??= []).push({ quand: String(l.horodatage).slice(0, 16), visiteur: l.message_visiteur, assistant: l.reponse_assistant }));
const discussions = Object.values(parSession).sort((a, b) => b.at(-1).quand.localeCompare(a.at(-1).quand));
return [{ json: { discussions } }];`,
    },
  },
  output: [{ discussions: [] }],
});

const repondreDiscussions = node({
  type: 'n8n-nodes-base.respondToWebhook',
  version: 1.5,
  config: {
    name: 'Répondre les discussions',
    position: [1600, 960],
    parameters: { respondWith: 'json', responseBody: expr('{{ $json }}'), options: { responseCode: 200 } },
  },
});

// ----- Ménage -----
const nuit = trigger({
  type: 'n8n-nodes-base.scheduleTrigger',
  version: 1.4,
  config: {
    name: 'Chaque nuit à 4 h',
    position: [0, 1200],
    parameters: { rule: { interval: [{ field: 'days', daysInterval: 1, triggerAtHour: 4, triggerAtMinute: 0 }] } },
  },
  output: [{}],
});

const oublierCreneaux = node({
  type: 'n8n-nodes-base.dataTable',
  version: 1.1,
  config: {
    name: 'Effacer les rendez-vous de plus de 3 mois',
    position: [240, 1200],
    parameters: { resource: 'row', operation: 'deleteRows', dataTableId: agenda, matchType: 'allConditions', filters: { conditions: [{ keyName: 'creneau', condition: 'lt', keyValue: expr("{{ $now.setZone('Europe/Paris').minus({ months: 3 }).toFormat('yyyy-LL-dd') }}") }] } },
    alwaysOutputData: true,
  },
  output: [{}],
});

const oublierAcces = node({
  type: 'n8n-nodes-base.dataTable',
  version: 1.1,
  config: {
    name: 'Effacer les accès périmés',
    position: [480, 1200],
    parameters: { resource: 'row', operation: 'deleteRows', dataTableId: acces, matchType: 'allConditions', filters: { conditions: [{ keyName: 'expire_le', condition: 'lt', keyValue: expr('{{ $now.minus({ hours: 2 }).toUTC().toISO() }}') }] } },
    executeOnce: true,
  },
  output: [{}],
});

export default workflow('reflexes-archaiques-administration', 'Site Réflexes archaïques, Administration', {
  settings: { timezone: 'Europe/Paris', saveDataSuccessExecution: 'none', saveDataErrorExecution: 'all', saveManualExecutions: false },
})
  .add(demande)
  .to(lireAcces)
  .to(decider)
  .to(aiguiller
    .onCase(0, garderCode.to(repondreCode.to(mailCode)))
    .onCase(1, compterEssai.to(repondre))
    .onCase(2, userCode.to(garderSession.to(repondre)))
    .onCase(3, effacerSession.to(repondre))
    .onCase(4, ouvrir.to(relire))
    .onCase(5, fermer.to(relire))
    .onCase(6, annuler.to(relire))
    .onCase(7, relire)
    .onCase(8, lireDiscussions.to(grouper.to(repondreDiscussions)))
    .onCase(9, repondre))
  .add(relire)
  .to(agendaComplet)
  .to(repondreAgenda)
  .add(nuit)
  .to(oublierCreneaux)
  .to(oublierAcces)
  .add(sticky(`## Administration du site Réflexes archaïques
La page admin.html passe toujours par ici. On y entre avec un code reçu par mail (8 chiffres, 10 minutes, 5 essais, 5 codes par heure), échangé contre un jeton valable 60 jours. Seules les empreintes du code et du jeton sont gardées, dans acces_reflexes_archaiques. Les adresses autorisées sont en tête du nœud « Décider ».
Chaque nuit, les rendez-vous de plus de 3 mois et les accès périmés sont effacés. Source : reflexes-archaiques/serveur/flux-administration.js.`, [], { position: [0, 100], width: 640, height: 240, color: 5 }));
