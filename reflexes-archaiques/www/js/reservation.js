// Rubrique « Réserver un créneau » : un jour, une heure, ses coordonnées.
const Reservation = (() => {
  const DATES_AFFICHEES = 8;
  const { cabinet } = CONFIG;
  const AVIS = {
    pris: 'Ce créneau vient d’être pris. Choisissez une autre heure.',
    trop: `Impossible de réserver un rendez-vous de plus pour le moment. Envoyez un SMS au ${cabinet.telephone}.`,
    invalide: 'Vos coordonnées n’ont pas été acceptées. Vérifiez-les et réessayez.',
    reseau: `La réservation n’a pas pu être confirmée. Si aucun mail ne vous arrive d’ici quelques minutes, réessayez ou envoyez un SMS au ${cabinet.telephone}.`,
  };
  const zone = document.getElementById('agenda');

  const etat = { date: null, creneau: null, saisie: {}, avis: '', envoi: false, toutesLesDates: false, confirmation: null };

  const visibles = (date) => Agenda.creneauxDuJour(date).filter((c) => !c.passe);
  const libres = (date) => visibles(date).filter((c) => c.libre).map((c) => c.creneau);

  function choixDuJour(dates) {
    const affichees = etat.toutesLesDates ? dates : dates.slice(0, DATES_AFFICHEES);
    return el('div', {},
      el('h3', { texte: 'Le jour' }),
      el('div', { class: 'dates', role: 'group', 'aria-label': 'Jours disponibles' }, ...affichees.map((date) => {
        const n = libres(date).length;
        const places = n ? `${n} libre${n > 1 ? 's' : ''}` : 'complet';
        return el('button', {
          type: 'button', class: 'date', 'data-cle': date, 'aria-pressed': String(date === etat.date), 'aria-label': `${Dates.jour(date)}, ${places}`,
          clic: () => { Object.assign(etat, { date, creneau: null, avis: '' }); dessiner(); },
        },
        el('span', { texte: Dates.formater(date, { weekday: 'short' }) }),
        el('strong', { texte: Dates.formater(date, { day: 'numeric' }) }),
        el('span', { texte: Dates.formater(date, { month: 'short' }) }),
        el('small', { texte: places }));
      })),
      affichees.length < dates.length && el('button', {
        type: 'button', class: 'lien', texte: 'Voir plus de dates', clic: () => { etat.toutesLesDates = true; dessiner(); },
      }));
  }

  const choixDeLheure = () => el('div', {},
    el('h3', { texte: 'L’heure' }),
    el('div', { class: 'heures', role: 'group', 'aria-label': `Heures du ${Dates.jour(etat.date)}` }, ...visibles(etat.date).map(({ creneau, libre }) => el('button', {
      type: 'button', class: 'heure', 'data-cle': creneau, texte: Dates.heure(creneau),
      disabled: !libre, 'aria-pressed': String(creneau === etat.creneau), 'aria-label': !libre && `${Dates.heure(creneau)}, déjà réservé`,
      clic: () => { Object.assign(etat, { creneau, avis: '' }); dessiner(); montrer('form', 'input'); },
    }))));

  const champ = (nom, libelle, attributs) => el('div', { class: 'champ' },
    el('label', { for: `r-${nom}`, texte: libelle }),
    el('input', { id: `r-${nom}`, name: nom, 'data-cle': nom, required: true, 'aria-describedby': `r-${nom}-erreur`, value: etat.saisie[nom], ...attributs }),
    el('p', { class: 'erreur', id: `r-${nom}-erreur` }));

  function coordonnees() {
    const form = el('form', { novalidate: true },
      el('h3', { texte: 'Vos coordonnées' }),
      el('fieldset', { class: 'champ choix' },
        el('legend', { texte: 'Votre rendez-vous' }),
        ...CONFIG.rendezVous.map((r) => el('label', {},
          el('input', { type: 'radio', name: 'rendezVous', value: r.id, 'data-cle': r.id, required: true, checked: etat.saisie.rendezVous === r.id }),
          el('span', { texte: r.nom }), el('strong', { texte: r.prix }))),
        el('p', { class: 'erreur' })),
      el('div', { class: 'champs' },
        champ('prenom', 'Prénom', { autocomplete: 'given-name' }),
        champ('nom', 'Nom', { autocomplete: 'family-name' }),
        champ('email', 'E-mail', { type: 'email', autocomplete: 'email' }),
        champ('telephone', 'Téléphone', { type: 'tel', autocomplete: 'tel' })),
      el('button', {
        type: 'submit', class: 'btn', 'data-cle': 'reserver', disabled: etat.envoi,
        texte: etat.envoi ? 'Réservation en cours...' : `Réserver le ${Dates.jour(etat.creneau.slice(0, 10))} à ${Dates.heure(etat.creneau)}`,
      }),
      el('p', { class: 'mention', texte: `Ces coordonnées servent à ${cabinet.praticienne} pour gérer votre rendez-vous. Elles sont effacées de l’agenda trois mois après.` }));
    form.addEventListener('input', () => { etat.saisie = Object.fromEntries(new FormData(form)); });
    form.addEventListener('submit', reserver);
    return form;
  }

  async function reserver(e) {
    e.preventDefault();
    const personne = valeursValides(e.target);
    if (!personne || etat.envoi) return;

    const { creneau } = etat;
    Object.assign(etat, { saisie: personne, envoi: true, avis: '' });
    dessiner();
    const { ok, erreur } = await Serveur.appeler('reserver', { creneau, ...personne });
    etat.envoi = false;

    if (ok) {
      Object.assign(etat, { creneau: null, confirmation: { creneau, ...personne } });
      Agenda.modifier((liste) => liste.map((c) => (c.creneau === creneau ? { ...c, libre: false } : c)));
      montrer('.confirmation', '.confirmation');
      return;
    }
    if (erreur === 'pris') {
      etat.creneau = null;
      await Agenda.charger();
    }
    etat.avis = AVIS[erreur] ?? AVIS.reseau;
    dessiner();
    zone.querySelector('.avis').scrollIntoView({ block: 'center' });
  }

  const confirmation = ({ prenom, email, creneau }) => el('div', { class: 'confirmation', tabindex: '-1', 'data-cle': 'confirmation' },
    el('h3', { texte: `C’est réservé, ${prenom}.` }),
    el('p', { class: 'quand', texte: Dates.creneau(creneau) }),
    el('p', {}, el('a', { href: cabinet.itineraire, target: '_blank', rel: 'noopener', texte: cabinet.adresse })),
    el('p', { texte: `Un mail de confirmation part à ${email}. S’il n’arrive pas, regardez dans les indésirables.` }),
    el('button', { type: 'button', class: 'btn btn-contour', texte: 'Réserver un autre créneau', clic: () => { etat.confirmation = null; dessiner(); } }));

  // Sans créneau à montrer, le visiteur garde un moyen de prendre rendez-vous.
  const autrement = (phrase, ...suite) => el('p', { class: 'vide' }, `${phrase} Écrivez à `,
    el('a', { href: `mailto:${cabinet.email}`, texte: cabinet.email }), ` ou envoyez un SMS au ${cabinet.telephone}.`, ...suite);

  function dessiner() {
    if (etat.confirmation) return remplacer(zone, confirmation(etat.confirmation));
    if (Agenda.etat === 'attente') return remplacer(zone, el('p', { class: 'vide', role: 'status', texte: 'Lecture de l’agenda...' }));
    if (Agenda.etat === 'panne') {
      return remplacer(zone, autrement('L’agenda ne répond pas.'),
        el('button', { type: 'button', class: 'btn btn-contour', texte: 'Réessayer', clic: (e) => { e.target.disabled = true; Agenda.charger(); } }));
    }
    const dates = Agenda.datesAVenir();
    if (!dates.length) return remplacer(zone, autrement('Aucun créneau n’est ouvert pour le moment.'));
    if (etat.creneau && !libres(etat.date).includes(etat.creneau)) Object.assign(etat, { creneau: null, avis: AVIS.pris });
    if (!dates.includes(etat.date)) Object.assign(etat, { date: dates.find((d) => libres(d).length) ?? dates[0], creneau: null });

    remplacer(zone,
      choixDuJour(dates),
      etat.avis && el('p', { class: 'avis', role: 'alert', texte: etat.avis }),
      choixDeLheure(),
      etat.creneau && coordonnees());
  }

  // Amène une partie à l'écran et y place le focus.
  function montrer(partie, cible) {
    zone.querySelector(cible).focus({ preventScroll: true });
    zone.querySelector(partie).scrollIntoView({ block: 'nearest' });
  }

  // Un créneau choisi ailleurs (dans le chat) : ouvre le formulaire, ou prévient s'il n'est plus libre.
  async function choisir(creneau) {
    if (Agenda.etat !== 'pret') await Agenda.charger();
    const date = creneau.slice(0, 10);
    const libre = libres(date).includes(creneau);
    const { toutesLesDates } = etat;
    Object.assign(etat, {
      confirmation: null, avis: libre ? '' : AVIS.pris, creneau: libre ? creneau : null,
      date: libre ? date : etat.date, toutesLesDates: toutesLesDates || Agenda.datesAVenir().indexOf(date) >= DATES_AFFICHEES,
    });
    dessiner();
    document.getElementById('reservation').scrollIntoView();
    if (libre) montrer('form', 'input');
  }

  Agenda.abonner(dessiner);
  dessiner();

  // L'agenda n'est lu que si le visiteur s'approche de la rubrique, puis relu s'il revient sur la page plus tard.
  const guetteur = new IntersectionObserver((entrees) => {
    if (!entrees.some((e) => e.isIntersecting)) return;
    guetteur.disconnect();
    if (Agenda.etat === 'attente') Agenda.charger();
  }, { rootMargin: '100% 0px' });
  guetteur.observe(zone);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && Agenda.etat === 'pret' && Agenda.age > 120000) Agenda.charger();
  });

  return { choisir };
})();
