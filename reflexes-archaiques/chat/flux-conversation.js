// Flux n8n « Site Réflexes archaïques, Conversation à transmettre » (SDK n8n).
// C'est la copie de référence : modifier ici, valider, puis mettre à jour le flux dans n8n.
const audrey = 'chamonix@reflexesarchaiques.org';
const table = { __rl: true, mode: 'id', value: 'fdyjMkbBWChC5XHs', cachedResultName: 'chat_reflexes_archaiques' };
const echange = { id: 1, horodatage: '2027-01-09T09:00:00.000+01:00', jour: '2027-01-09', session_id: 'a', page: '/', message_visiteur: 'Rappelez-moi au 06 12 34 56 78', reponse_assistant: 'C’est noté.' };

const depart = trigger({
  type: 'n8n-nodes-base.executeWorkflowTrigger',
  version: 1.3,
  config: {
    name: 'Nouvel échange dans le chat',
    position: [0, 0],
    parameters: {
      inputSource: 'workflowInputs',
      workflowInputs: { values: [{ name: 'session_id', type: 'string' }, { name: 'echange', type: 'number' }] },
    },
  },
  output: [{ session_id: 'a', echange: 1 }],
});

const lire = node({
  type: 'n8n-nodes-base.dataTable',
  version: 1.1,
  config: {
    name: 'Lire la conversation',
    position: [240, 0],
    parameters: {
      resource: 'row',
      operation: 'get',
      dataTableId: table,
      matchType: 'allConditions',
      filters: { conditions: [{ keyName: 'session_id', condition: 'eq', keyValue: expr('{{ $json.session_id }}') }] },
      returnAll: true,
    },
  },
  output: [echange],
});

const chercher = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Coordonnées laissées ?',
    position: [480, 0],
    parameters: {
      mode: 'runOnceForAllItems',
      language: 'javaScript',
      jsCode: `// Téléphones et e-mails écrits par le visiteur, ceux d'Audrey Marat mis à part. Même fonction dans flux-chat.js.
const coordonnees = (texte) => [
  ...(texte.match(/[^\\s@<>,;:()]+@[^\\s@<>,;:()]+\\.[a-z]{2,}/gi) || []).filter((e) => !/@reflexesarchaiques\\.org$/i.test(e)),
  ...(texte.match(/(?:(?:\\+|00)33[\\s.-]*(?:\\(0\\)[\\s.-]*)?|(?<!\\d)0)[1-9](?:[\\s.-]*\\d){8}|(?:\\+|00)\\d{2,3}(?:[\\s.-]*\\d){7,10}/g) || []).filter((t) => !t.replace(/\\D/g, '').endsWith('664679502')),
];

// Sans coordonnées dans la conversation, on s'arrête là : aucun mail.
const trouvees = $input.all().flatMap((i) => coordonnees(String(i.json.message_visiteur || '')));
return trouvees.length ? [{ json: { ...$('Nouvel échange dans le chat').first().json, trouvees: [...new Set(trouvees)] } }] : [];`,
    },
  },
  output: [{ session_id: 'a', echange: 1, trouvees: ["06 12 34 56 78"] }],
});

const attendre = node({
  type: 'n8n-nodes-base.wait',
  version: 1.3,
  config: {
    name: 'Attendre 10 minutes',
    position: [720, 0],
    parameters: { resume: 'timeInterval', amount: 10, unit: 'minutes' },
  },
  output: [{ session_id: 'a', echange: 1, trouvees: ["06 12 34 56 78"] }],
});

const relire = node({
  type: 'n8n-nodes-base.dataTable',
  version: 1.1,
  config: {
    name: 'Relire la conversation',
    position: [960, 0],
    parameters: {
      resource: 'row',
      operation: 'get',
      dataTableId: table,
      matchType: 'allConditions',
      filters: { conditions: [{ keyName: 'session_id', condition: 'eq', keyValue: expr('{{ $json.session_id }}') }] },
      returnAll: true,
    },
  },
  output: [echange],
});

const composer = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Composer le mail',
    position: [1200, 0],
    parameters: {
      mode: 'runOnceForAllItems',
      language: 'javaScript',
      jsCode: `// Toute la conversation en un mail. Si le visiteur a écrit depuis, c'est l'échange suivant qui l'enverra.
const { echange, trouvees } = $('Coordonnées laissées ?').first().json;
const lignes = $input.all().map((i) => i.json).sort((a, b) => a.id - b.id);
if (!lignes.length || lignes.at(-1).id > echange) return [];

const h = (v) => String(v || '').replace(/\\[([^\\]]+)\\]\\([^)]*\\)/g, '$1')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/\\n/g, '<br>');
const debut = String(lignes[0].horodatage);
const jour = debut.slice(8, 10) + '/' + debut.slice(5, 7) + '/' + debut.slice(0, 4);
const lien = (c) => '<a href="' + (c.includes('@') ? 'mailto:' + h(c) : 'tel:' + c.replace('(0)', '').replace(/[^\\d+]/g, '')) + '">' + h(c) + '</a>';

const html = '<p>Une personne a laissé ses coordonnées dans le chat du site : <b>' + trouvees.map(lien).join(', ') + '</b></p>'
  + '<h3 style="color:#16362c;border-top:3px solid #ffc23d;padding-top:8px">La conversation, le ' + jour + ' à ' + debut.slice(11, 16).replace(':', 'h') + '</h3>'
  + lignes.map((m) => '<p><b>Visiteur :</b> ' + h(m.message_visiteur) + '</p><p style="color:#4a5a53"><b>Assistant :</b> ' + h(m.reponse_assistant) + '</p>').join('')
  + '<p style="color:#4a5a53;border-top:1px solid #ccc;padding-top:8px">Mail envoyé par la nouvelle version du site Réflexes archaïques, encore en démonstration : https://apexusbertrand.github.io/Test_claude/reflexes-archaiques/</p>';
return [{ json: { objet: 'Chat du site : ' + trouvees[0] + ' a laissé ses coordonnées', html, repondreA: trouvees.find((c) => c.includes('@')) || '' } }];`,
    },
  },
  output: [{ objet: 'Chat du site : 06 12 34 56 78 a laissé ses coordonnées', html: '<p></p>', repondreA: '' }],
});

const envoyer = node({
  type: 'n8n-nodes-base.gmail',
  version: 2.2,
  config: {
    name: 'Mail à Audrey',
    position: [1440, 0],
    parameters: {
      resource: 'message',
      operation: 'send',
      sendTo: audrey,
      subject: expr('{{ $json.objet }}'),
      emailType: 'html',
      message: expr('{{ $json.html }}'),
      options: { appendAttribution: false, senderName: 'Site Réflexes archaïques', replyTo: expr('{{ $json.repondreA }}') },
    },
    credentials: { gmailOAuth2: newCredential('Gmail Claude', 'Lvc7ImPNsOcz6WAu') },
    retryOnFail: true,
    maxTries: 3,
    waitBetweenTries: 5000,
  },
  output: [{ id: 'a' }],
});

export default workflow('reflexes-archaiques-conversation', 'Site Réflexes archaïques, Conversation à transmettre', { settings: { timezone: 'Europe/Paris', saveDataSuccessExecution: 'none' } })
  .add(depart)
  .to(lire)
  .to(chercher)
  .to(attendre)
  .to(relire)
  .to(composer)
  .to(envoyer)
  .add(sticky(`## Conversation à transmettre à Audrey
Appelé par le flux du chat après chaque échange. Si le visiteur a écrit un téléphone ou un e-mail, on attend 10 minutes de silence puis toute la conversation part par mail à Audrey Marat. Si le visiteur revient plus tard, la conversation complète repart.
Source de ce flux : reflexes-archaiques/chat/flux-conversation.js.`, [], { position: [0, -240], width: 900, height: 180, color: 5 }));
