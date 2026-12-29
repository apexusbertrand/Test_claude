// Administration : un calendrier pour ouvrir n'importe quel jour, et la liste des réservations.
(() => {
  const STATUTS = {
    'en cours': 'Mail en cours',
    envoye: 'Mail envoyé',
    echec: 'Mail non parti (erreur d’envoi)',
    demo: 'Mail non envoyé (démo, envoi pas encore branché)',
  };
  const zones = Object.fromEntries(['calendrier', 'jour', 'reservations'].map((id) => [id, document.getElementById(id)]));
  const aujourdhui = () => Dates.maintenant().slice(0, 10);

  let date = Agenda.datesAVenir()[0] ?? aujourdhui();
  let mois = date.slice(0, 7);
  let semaines = '4';
  let message = '';

  const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
  const bouton = (cle, texte, clic, attributs) => el('button', { type: 'button', class: 'btn btn-contour', 'data-cle': cle, texte, clic, ...attributs });
  const comptes = (d) => {
    const creneaux = Agenda.creneauxDuJour(d);
    return { libres: creneaux.filter((c) => !c.reservation && !c.passe).length, reserves: creneaux.filter((c) => c.reservation).length };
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
      clic: () => { date = d; message = ''; dessiner(); },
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
        clic: () => { message = ''; (ouvert ? Agenda.fermer : Agenda.ouvrir)([creneau]); },
      }, el('strong', { texte: Dates.heure(creneau) }), el('small', { texte: reservation ? `${reservation.prenom} ${reservation.nom}` : ouvert ? 'ouvert' : 'fermé' }));
    };

    const recopier = () => {
      const dates = Array.from({ length: Number(semaines) }, (_, i) => Dates.plus(date, 7 * (i + 1)));
      message = `C’est fait, jusqu’au ${Dates.jour(dates.at(-1))}.`;
      Agenda.ouvrir(dates.flatMap((d) => [...connus.keys()].map((c) => d + c.slice(10))));
    };
    const choixSemaines = el('select', { id: 'semaines', 'data-cle': 'semaines' },
      ...Array.from({ length: 12 }, (_, i) => el('option', { texte: i + 1, selected: String(i + 1) === semaines })));
    choixSemaines.addEventListener('change', () => { semaines = choixSemaines.value; });

    remplacer(zones.jour,
      el('h3', { texte: Dates.jour(date) }),
      el('div', { class: 'raccourcis' },
        bouton('matin', `Ouvrir ${plage(CONFIG.matin)}`, () => Agenda.ouvrir(Dates.creneaux(date, CONFIG.matin))),
        bouton('apres-midi', `Ouvrir ${plage(CONFIG.apresMidi)}`, () => Agenda.ouvrir(Dates.creneaux(date, CONFIG.apresMidi))),
        connus.size > 0 && bouton('fermer', 'Fermer la journée', () => Agenda.fermer([...connus.keys()]))),
      el('div', { class: 'heures', role: 'group', 'aria-label': `Heures du ${Dates.jour(date)}` }, ...heures.map(heure)),
      connus.size > 0 && el('p', { class: 'recopier' },
        el('label', { for: 'semaines', texte: 'Mêmes heures sur les' }), choixSemaines, el('span', { texte: `${nomDuJour}s suivants` }),
        bouton('recopier', 'Recopier', recopier)),
      el('p', { role: 'status', texte: message }));
  }

  // ----- Réservations -----
  function carte(r) {
    const mail = Mail.reservation(r);
    const annuler = () => {
      const question = `Annuler le rendez-vous de ${r.prenom} ${r.nom} ?\nLe créneau redevient libre. Pensez à prévenir la personne, aucun mail ne lui est envoyé.`;
      if (confirm(question)) Agenda.annuler(r.id);
    };
    return el('article', { class: 'carte' },
      el('h3', { texte: Dates.creneau(r.creneau) }),
      el('p', {}, el('strong', { texte: `${r.prenom} ${r.nom}` }), `, ${CONFIG.rendezVous.find((x) => x.id === r.rendezVous).nom}`),
      el('p', {}, el('a', { href: `mailto:${encodeURIComponent(r.email)}`, texte: r.email }), ' · ', el('a', { href: `tel:${r.telephone.replace(/[^\d+]/g, '')}`, texte: r.telephone })),
      el('details', {}, el('summary', { texte: STATUTS[r.mail] }), el('pre', { texte: `À : ${mail.destinataire}\nObjet : ${mail.sujet}\n\n${mail.texte}` })),
      bouton(`annuler-${r.id}`, 'Annuler ce rendez-vous', annuler));
  }

  function dessinerReservations() {
    const liste = Agenda.reservationsAVenir();
    remplacer(zones.reservations, ...(liste.length ? liste.map(carte) : [el('p', { texte: 'Aucune réservation pour l’instant.' })]));
  }

  function dessiner() {
    dessinerCalendrier();
    dessinerJour();
    dessinerReservations();
  }

  document.getElementById('reinitialiser').addEventListener('click', () => {
    if (confirm('Effacer toutes les réservations de la démo et revenir aux créneaux de départ ?')) Agenda.reinitialiser();
  });
  Agenda.abonner(dessiner);
  dessiner();
})();
