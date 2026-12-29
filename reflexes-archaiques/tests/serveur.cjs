// Serveur d'essai : des tables en mémoire et les vrais nœuds Code des flux n8n (serveur/*.js).
// Les règles testées sont donc celles qui tournent en vrai. Seules les lectures et écritures sont imitées ici.
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const RIEN = ['workflow', 'sticky', 'newCredential', 'nodeJson', 'languageModel', 'memory'];
function noeudsCode(fichier) {
  const codes = {};
  const chaine = new Proxy(() => {}, { get: () => chaine, apply: () => chaine });
  const noter = (d) => { if (d.config.parameters?.jsCode) codes[d.config.name] = d.config.parameters.jsCode; return chaine; };
  const source = readFileSync(join(__dirname, '..', fichier), 'utf8').replace('export default', 'return');
  new Function('node', 'trigger', 'ifElse', 'switchCase', 'expr', ...RIEN, source)(noter, noter, noter, noter, String, ...RIEN.map(() => chaine));
  return codes;
}
const CODES = { ...noeudsCode('serveur/flux-agenda.js'), ...noeudsCode('serveur/flux-administration.js') };

// maintenant : l'heure du serveur, pour les scénarios à date fixe.
function creerServeur({ creneaux = [], discussions = [], maintenant } = {}) {
  const bdd = { agenda: creneaux.map((c) => (typeof c === 'string' ? { creneau: c } : c)), acces: [], chat: discussions, mails: [], codes: [], panne: false, attente: null, appels: [] };
  class Horloge extends Date {
    constructor(...a) { super(...(a.length || !maintenant ? a : [maintenant])); }
    static now() { return maintenant ? new Date(maintenant).getTime() : Date.now(); }
  }
  const executer = (nom, lignes, corps) => {
    const items = lignes.map((json) => ({ json }));
    return new Function('$input', '$', 'require', 'Date', CODES[nom])(
      { all: () => items, first: () => items[0] }, () => ({ first: () => ({ json: { body: corps } }) }), require, Horloge,
    ).map((i) => i.json);
  };
  const reserver = (corps) => {
    const [r] = executer('Vérifier la demande', bdd.agenda, corps);
    if (!r.valable) return [r.http, r.reponse];
    const ligne = bdd.agenda.find((l) => l.creneau === r.creneau && !l.id_reservation);
    Object.assign(ligne, { id_reservation: r.id, rendez_vous: r.rendezVous, prenom: r.prenom, nom: r.nom, email: r.email, telephone: r.telephone, reserve_le: r.reserveLe, mail: 'envoye' });
    bdd.mails.push({ a: 'cabinet', ...r.mailCabinet }, { a: r.email, ...r.mailVisiteur });
    return [200, { ok: true }];
  };
  const message = (corps) => {
    const [m] = executer('Préparer le message', [{ body: corps }]);
    if (!m.envoyer) return [m.http, m.reponse];
    bdd.mails.push({ a: 'cabinet', ...m });
    return [200, { ok: true }];
  };
  const agendaComplet = () => [200, executer('Agenda avec les noms', bdd.agenda)[0]];
  const admin = (corps) => {
    const suites = executer('Décider', bdd.acces, corps);
    const { suite, http, reponse, ligne } = suites[0];
    const code = bdd.acces.find((l) => l.type === 'code' && l.email === ligne?.email);
    const actions = {
      code() { bdd.acces = bdd.acces.filter((l) => l !== code); bdd.acces.push({ type: 'code', essais: 0, ...ligne }); bdd.codes.push(suites[0].code); return [http, reponse]; },
      essai() { code.essais = ligne.essais; return [http, reponse]; },
      session() { code.empreinte = ''; bdd.acces.push({ type: 'session', ...ligne }); return [http, reponse]; },
      quitter() { bdd.acces = bdd.acces.filter((l) => l.empreinte !== suites[0].empreinte); return [http, reponse]; },
      ouvrir() { suites.forEach(({ creneau }) => { if (!bdd.agenda.some((l) => l.creneau === creneau)) bdd.agenda.push({ creneau }); }); return agendaComplet(); },
      fermer() { bdd.agenda = bdd.agenda.filter((l) => l.id_reservation || !suites.some((s) => s.creneau === l.creneau)); return agendaComplet(); },
      annuler() { bdd.agenda = bdd.agenda.map((l) => (l.id_reservation === suites[0].id ? { creneau: l.creneau } : l)); return agendaComplet(); },
      lire: agendaComplet,
      discussions: () => [200, executer('Une discussion par visiteur', bdd.chat)[0]],
      repondre: () => [http, reponse],
    };
    return actions[suite]();
  };
  const routes = { creneaux: () => { const [r] = executer('Créneaux sans les noms', bdd.agenda); return [r.http, r.reponse]; }, reserver, message, admin };

  bdd.traiter = async (route) => {
    const chemin = new URL(route.request().url()).pathname.split('/').at(-1);
    bdd.appels.push(chemin);
    if (bdd.attente) await bdd.attente;
    if (bdd.panne) return route.abort();
    const [status, corps] = routes[chemin](route.request().postDataJSON());
    return route.fulfill({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(corps) });
  };
  return bdd;
}

module.exports = { creerServeur, noeudsCode };
