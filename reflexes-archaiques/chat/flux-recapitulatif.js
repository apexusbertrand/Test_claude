// Flux n8n « Site Réflexes archaïques, Récapitulatif du chat » (SDK n8n).
// C'est la copie de référence : modifier ici, valider, puis mettre à jour le flux dans n8n.
const table = { __rl: true, mode: 'id', value: 'fdyjMkbBWChC5XHs', cachedResultName: 'chat_reflexes_archaiques' };

const soir = trigger({
  type: 'n8n-nodes-base.scheduleTrigger',
  version: 1.4,
  config: {
    name: 'Chaque soir à 18 h',
    position: [0, 100],
    parameters: { rule: { interval: [{ field: 'days', daysInterval: 1, triggerAtHour: 18, triggerAtMinute: 0 }] } },
  },
  output: [{}],
});

const lire = node({
  type: 'n8n-nodes-base.dataTable',
  version: 1.1,
  config: {
    name: 'Lire les échanges depuis la veille',
    position: [240, 0],
    parameters: {
      resource: 'row',
      operation: 'get',
      dataTableId: table,
      matchType: 'allConditions',
      filters: { conditions: [{ keyName: 'jour', condition: 'gte', keyValue: expr("{{ $now.setZone('Europe/Paris').minus({ days: 1 }).toFormat('yyyy-LL-dd') }}") }] },
      returnAll: true,
    },
  },
  output: [{ horodatage: '2027-01-09T09:00:00.000+01:00', jour: '2027-01-09', session_id: 'a', page: '/', message_visiteur: 'Bonjour', reponse_assistant: 'Bonjour.' }],
});

const composer = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Composer le récapitulatif',
    position: [480, 0],
    parameters: {
      mode: 'runOnceForAllItems',
      language: 'javaScript',
      jsCode: `// Les dernières 24 heures en un seul mail, une conversation après l'autre. Rien à envoyer s'il n'y a eu personne.
const fin = $now.setZone('Europe/Paris').startOf('minute');
const debut = fin.minus({ days: 1 });
const lignes = $input.all().map((i) => i.json)
  .filter((r) => { const t = DateTime.fromISO(String(r.horodatage)); return r.session_id && t >= debut && t < fin; })
  .sort((a, b) => String(a.horodatage).localeCompare(String(b.horodatage)));
if (!lignes.length) return [];

const h = (v) => String(v || '').replace(/\\[([^\\]]+)\\]\\([^)]*\\)/g, '$1')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\\n/g, '<br>');
const conversations = {};
for (const r of lignes) (conversations[r.session_id] ??= []).push(r);
const liste = Object.values(conversations);
const jour = fin.toFormat('dd/LL/yyyy');

const html = '<h2 style="color:#16362c">Conversations du chat Réflexes archaïques, ' + jour + '</h2>'
  + '<p>' + liste.length + ' conversation(s), ' + lignes.length + ' message(s). Les messages laissés pour Audrey Marat ont déjà été envoyés à part. Tout est effacé au bout de 30 jours.</p>'
  + liste.map((msgs, n) => '<h3 style="color:#16362c;border-top:3px solid #ffc23d;padding-top:8px">Conversation ' + (n + 1) + ', ' + String(msgs[0].horodatage).slice(11, 16) + '</h3>'
    + msgs.map((m) => '<p><b>Visiteur :</b> ' + h(m.message_visiteur) + '</p><p style="color:#4a5a53"><b>Assistant :</b> ' + h(m.reponse_assistant) + '</p>').join('')).join('');
return [{ json: { objet: 'Chat Réflexes archaïques : ' + liste.length + ' conversation(s) le ' + jour, html } }];`,
    },
  },
  output: [{ objet: 'Chat Réflexes archaïques', html: '<p></p>' }],
});

const envoyer = node({
  type: 'n8n-nodes-base.gmail',
  version: 2.2,
  config: {
    name: 'Envoyer le récapitulatif',
    position: [720, 0],
    parameters: {
      resource: 'message',
      operation: 'send',
      sendTo: 'apexus.claude@gmail.com',
      subject: expr('{{ $json.objet }}'),
      emailType: 'html',
      message: expr('{{ $json.html }}'),
      options: { appendAttribution: false, senderName: 'Site Réflexes archaïques' },
    },
    credentials: { gmailOAuth2: { id: 'Lvc7ImPNsOcz6WAu', name: 'Gmail Claude' } },
  },
  output: [{ id: 'x' }],
});

const effacer = node({
  type: 'n8n-nodes-base.dataTable',
  version: 1.1,
  config: {
    name: 'Effacer après 30 jours',
    position: [240, 220],
    parameters: {
      resource: 'row',
      operation: 'deleteRows',
      dataTableId: table,
      matchType: 'allConditions',
      filters: { conditions: [{ keyName: 'jour', condition: 'lt', keyValue: expr("{{ $now.setZone('Europe/Paris').minus({ days: 30 }).toFormat('yyyy-LL-dd') }}") }] },
    },
  },
  output: [{ id: 1 }],
});

export default workflow('reflexes-archaiques-recapitulatif', 'Site Réflexes archaïques, Récapitulatif du chat', { timezone: 'Europe/Paris' })
  .add(soir)
  .to(lire)
  .to(composer)
  .to(envoyer)
  .add(soir)
  .to(effacer)
  .add(sticky(`## Récapitulatif du soir
Chaque jour à 18 h (heure de Paris), un seul mail avec les conversations du chat des dernières 24 heures, provisoirement à apexus.claude. Aucun mail s'il n'y a eu personne. Les échanges de plus de 30 jours sont effacés de chat_reflexes_archaiques.
Source de ce flux : reflexes-archaiques/chat/flux-recapitulatif.js.`, [], { position: [200, -200], width: 720, height: 160, color: 5 }));
