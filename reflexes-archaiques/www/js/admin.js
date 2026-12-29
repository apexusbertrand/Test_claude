// Administration : un calendrier pour ouvrir n'importe quel jour, la liste des réservations et les discussions du chat.
(() => {
  const zones = Object.fromEntries(['calendrier', 'jour', 'reservations', 'discussions', 'etat'].map((id) => [id, document.getElementById(id)]));
  const aujourdhui = () => Dates.maintenant().slice(0, 10);

  let date = aujourdhui();
  let mois = date.slice(0, 7);
  let semaines = '4';

  // ----- Échanges avec le serveur -----
  let effacement;
  function dire(phrase, echec = false) {
    // Accès expiré : l'écran du code dit déjà quoi faire.
    const texte = document.getElementById('espace').hidden ? '' : phrase;
    clearTimeout(effacement);
    zones.etat.textContent = texte;
    zones.etat.classList.toggle('echec', echec);
    if (texte && !echec) effacement = setTimeout(() => dire(''), 4000);
  }

  // L'écran change tout de suite, le serveur confirme derrière. Les demandes partent une par une, dans l'ordre.
  let file = Promise.resolve();
  let enAttente = 0;
  let confirme = []; // le dernier agenda donné par le serveur, remis en place si une demande échoue
  function enregistrer(action, donnees, apercu, fait = 'C’est enregistré.') {
    enAttente += 1;
    dire('Enregistrement...');
    Agenda.modifier(apercu);
    file = file.then(async () => {
      const { creneaux } = await Acces.appeler(action, donnees);
      enAttente -= 1;
      if (creneaux) confirme = creneaux;
      if (!creneaux || !enAttente) Agenda.remplacer(confirme);
      if (!creneaux) dire('Ce changement n’a pas été enregistré. Vérifiez votre connexion et recommencez.', true);
      else if (!enAttente && !zones.etat.classList.contains('echec')) dire(fait);
    });
  }

  const ouvrir = (liste, fait) => enregistrer('ouvrir', { creneaux: liste }, (agenda) => {
    const connus = new Set(agenda.map((c) => c.creneau));
    return [...agenda, ...liste.filter((c) => !connus.has(c) && c > Dates.maintenant()).map((creneau) => ({ creneau, libre: true }))];
  }, fait);
  // Un créneau réservé ne se ferme pas : il faut d'abord annuler le rendez-vous.
  const fermer = (liste) => enregistrer('fermer', { creneaux: liste }, (agenda) => agenda.filter((c) => !c.libre || !liste.includes(c.creneau)));
  const annuler = (id) => enregistrer('annuler', { id }, (agenda) => agenda.map((c) => (c.reservation?.id === id ? { creneau: c.creneau, libre: true } : c)), 'Le rendez-vous est annulé.');

  const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
  const bouton = (cle, texte, clic, attributs) => el('button', { type: 'button', class: 'btn btn-contour', 'data-cle': cle, texte, clic, ...attributs });
  const comptes = (d) => {
    const creneaux = Agenda.creneauxDuJour(d);
    return { libres: creneaux.filter((c) => c.libre && !c.passe).length, reserves: creneaux.filter((c) => c.reservation).length };
  };

  // ----- Calendrier -----
  function changerDeMois(sens) {
    mois = Dates.plus(`${mois}-15`, sens * 30).slice(0, 7);
    dessiner();
  }

  function caseDuJour(d) {
    const { libres, reserves } = comptes(d);
    const etat = [libres && pluriel(libres, 'libre'), reserves && pluriel(reserves, 'réservé')].filter(Boolean).join(', ') || 'fermé';
    return el('button', {
      type: 'button', 'data-cle': d, class: libres ? 'ouvert' : false,
      'aria-pressed': String(d === date), 'aria-label': `${Dates.jour(d)}, ${etat}`, disabled: d < aujourdhui(),
      clic: () => { date = d; dessiner(); },
    }, el('span', { texte: Number(d.slice(8)) }), reserves > 0 && el('small', { texte: reserves }));
  }

  function dessinerCalendrier() {
    const premier = `${mois}-01`;
    const cases = [];
    for (let d = premier; d.startsWith(mois); d = Dates.plus(d, 1)) cases.push(caseDuJour(d));
    cases[0].style.gridColumnStart = ((Dates.jourDeSemaine(premier) + 6) % 7) + 1; // la semaine commence le lundi
    remplacer(zones.calendrier,
      el('div', { class: 'mois' },
        bouton('mois-avant', '←', () => changerDeMois(-1), { 'aria-label': 'Mois précédent', disabled: mois <= aujourdhui().slice(0, 7) }),
        el('h3', { texte: Dates.formater(premier, { month: 'long', year: 'numeric' }), 'aria-live': 'polite' }),
        bouton('mois-apres', '→', () => changerDeMois(1), { 'aria-label': 'Mois suivant' })),
      el('div', { class: 'grille' },
        ...['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'].map((j) => el('span', { 'aria-hidden': 'true', texte: j })),
        ...cases),
      el('p', { class: 'legende' }, el('span', { class: 'ouvert' }), ' créneaux libres ', el('small', { texte: '2' }), ' réservations'));
  }

  // ----- Heures du jour choisi -----
  function dessinerJour() {
    const connus = new Map(Agenda.creneauxDuJour(date).map((c) => [c.creneau, c]));
    const heures = [...new Set([...Dates.creneaux(date, CONFIG.journee), ...connus.keys()])].sort();
    const nomDuJour = Dates.formater(date, { weekday: 'long' });
    const plage = ([debut, fin]) => `${Number(debut.slice(0, 2))}h-${Number(fin.slice(0, 2))}h`;

    const heure = (creneau) => {
      const reservation = connus.get(creneau)?.reservation;
      const ouvert = connus.has(creneau);
      return el('button', {
        type: 'button', class: `heure ${reservation ? 'reserve' : ''}`, 'data-cle': creneau, 'aria-pressed': String(ouvert),
        disabled: Boolean(reservation) || creneau <= Dates.maintenant(),
        clic: () => (ouvert ? fermer : ouvrir)([creneau]),
      }, el('strong', { texte: Dates.heure(creneau) }), el('small', { texte: reservation ? `${reservation.prenom} ${reservation.nom}` : ouvert ? 'ouvert' : 'fermé' }));
    };

    const recopier = () => {
      const dates = Array.from({ length: Number(semaines) }, (_, i) => Dates.plus(date, 7 * (i + 1)));
      ouvrir(dates.flatMap((d) => [...connus.keys()].map((c) => d + c.slice(10))), `C’est fait, jusqu’au ${Dates.jour(dates.at(-1))}.`);
    };
    const choixSemaines = el('select', { id: 'semaines', 'data-cle': 'semaines' },
      ...Array.from({ length: 12 }, (_, i) => el('option', { texte: i + 1, selected: String(i + 1) === semaines })));
    choixSemaines.addEventListener('change', () => { semaines = choixSemaines.value; });

    remplacer(zones.jour,
      el('h3', { texte: Dates.jour(date) }),
      el('div', { class: 'raccourcis' },
        bouton('matin', `Ouvrir ${plage(CONFIG.matin)}`, () => ouvrir(Dates.creneaux(date, CONFIG.matin))),
        bouton('apres-midi', `Ouvrir ${plage(CONFIG.apresMidi)}`, () => ouvrir(Dates.creneaux(date, CONFIG.apresMidi))),
        connus.size > 0 && bouton('fermer', 'Fermer la journée', () => fermer([...connus.keys()]))),
      el('div', { class: 'heures', role: 'group', 'aria-label': `Heures du ${Dates.jour(date)}` }, ...heures.map(heure)),
      connus.size > 0 && el('p', { class: 'recopier' },
        el('label', { for: 'semaines', texte: 'Mêmes heures sur les' }), choixSemaines, el('span', { texte: `${nomDuJour}s suivants` }),
        bouton('recopier', 'Recopier', recopier)));
  }

  // ----- Réservations -----
  function carte({ creneau, reservation: r }) {
    const demander = () => {
      const question = `Annuler le rendez-vous de ${r.prenom} ${r.nom} ?\nLe créneau redevient libre. Pensez à prévenir la personne, aucun mail ne lui est envoyé.`;
      if (confirm(question)) annuler(r.id);
    };
    return el('article', { class: 'carte' },
      el('h3', { texte: Dates.creneau(creneau) }),
      el('p', {}, el('strong', { texte: `${r.prenom} ${r.nom}` }), `, ${CONFIG.rendezVous.find((x) => x.id === r.rendezVous)?.nom ?? r.rendezVous}`),
      el('p', {}, el('a', { href: `mailto:${encodeURIComponent(r.email)}`, texte: r.email }), ' · ', el('a', { href: `tel:${r.telephone.replace(/[^\d+]/g, '')}`, texte: r.telephone })),
      r.mail === 'echec' && el('p', { class: 'alerte', texte: 'Le mail de confirmation n’est pas parti. Prévenez la personne.' }),
      bouton(`annuler-${r.id}`, 'Annuler ce rendez-vous', demander));
  }

  function dessinerReservations() {
    const liste = Agenda.reservations();
    remplacer(zones.reservations, ...(liste.length ? liste.map(carte) : [el('p', { texte: 'Aucune réservation pour l’instant.' })]));
  }

  // ----- Discussions du chat -----
  const quand = (heure) => `${Dates.jour(heure.slice(0, 10))} à ${Dates.heure(heure)}`;
  const sansLiens = (texte) => String(texte ?? '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');

  const discussion = (messages) => el('details', { class: 'carte' },
    el('summary', {}, el('strong', { texte: messages[0].visiteur }), ' ', el('span', { texte: `${quand(messages[0].quand)}, ${pluriel(messages.length, 'question')}` })),
    el('div', { class: 'echange' }, ...messages.flatMap((m) => [
      el('p', { class: 'visiteur', texte: m.visiteur }),
      el('p', { class: 'assistant', texte: sansLiens(m.assistant) }),
    ])));

  async function lireDiscussions() {
    const { discussions } = await Acces.appeler('discussions');
    if (!discussions) return zones.discussions.replaceChildren(el('p', { texte: 'Les discussions n’ont pas pu être lues. Rechargez la page.' }));
    zones.discussions.replaceChildren(...(discussions.length ? discussions.map(discussion) : [el('p', { texte: 'Aucune discussion pour l’instant.' })]));
  }

  // ----- Départ -----
  function dessiner() {
    dessinerCalendrier();
    dessinerJour();
    dessinerReservations();
  }

  async function lireAgenda() {
    if (enAttente) return;
    const { creneaux } = await Acces.appeler('lire');
    if (enAttente) return;
    if (!creneaux) { dire('L’agenda n’a pas pu être lu. Rechargez la page.', true); return; }
    confirme = creneaux;
    Agenda.remplacer(creneaux);
  }

  Agenda.abonner(dessiner);
  Acces.demarrer(async () => {
    zones.discussions.replaceChildren(el('p', { texte: 'Lecture des discussions...' }));
    dire('Lecture de l’agenda...');
    lireDiscussions();
    await lireAgenda();
    if (Agenda.etat !== 'pret') return;
    dire('');
    date = Agenda.datesAVenir()[0] ?? aujourdhui();
    mois = date.slice(0, 7);
    dessiner();
  });
  document.getElementById('quitter').addEventListener('click', () => Acces.quitter());
  // De retour sur la page : une réservation a pu arriver entre-temps.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && Agenda.etat === 'pret') lireAgenda();
  });
})();
