// Rubrique « Réserver un créneau » : un jour, une heure, ses coordonnées.
const Reservation = (() => {
  const DATES_AFFICHEES = 8;
  const DEJA_PRIS = 'Ce créneau vient d’être pris. Choisissez une autre heure.';
  const { cabinet } = CONFIG;
  const zone = document.getElementById('agenda');

  const etat = { date: null, creneau: null, saisie: {}, avis: '', toutesLesDates: false, confirmation: null };

  const visibles = (date) => Agenda.creneauxDuJour(date).filter((c) => !c.passe);
  const libres = (date) => visibles(date).filter((c) => !c.reservation).map((c) => c.creneau);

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
    el('div', { class: 'heures', role: 'group', 'aria-label': `Heures du ${Dates.jour(etat.date)}` }, ...visibles(etat.date).map(({ creneau, reservation }) => el('button', {
      type: 'button', class: 'heure', 'data-cle': creneau, texte: Dates.heure(creneau),
      disabled: Boolean(reservation), 'aria-pressed': String(creneau === etat.creneau), 'aria-label': reservation && `${Dates.heure(creneau)}, déjà réservé`,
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
      el('button', { type: 'submit', class: 'btn', texte: `Réserver le ${Dates.jour(etat.creneau.slice(0, 10))} à ${Dates.heure(etat.creneau)}` }),
      el('p', { class: 'mention', texte: `Ces coordonnées sont transmises à ${cabinet.praticienne} pour gérer votre rendez-vous.` }));
    form.addEventListener('input', () => { etat.saisie = Object.fromEntries(new FormData(form)); });
    form.addEventListener('submit', reserver);
    return form;
  }

  async function reserver(e) {
    e.preventDefault();
    const personne = valeursValides(e.target);
    if (!personne) return;

    const { creneau } = etat;
    etat.creneau = null; // avant d'écrire : l'agenda redessine la rubrique dès qu'il change
    const reservation = Agenda.reserver(creneau, personne);
    if (!reservation) {
      etat.avis = DEJA_PRIS;
      dessiner();
      return;
    }
    etat.confirmation = { reservation, statut: 'en cours' };
    dessiner();
    montrer('.confirmation', '.confirmation');

    const statut = await Mail.envoyer(Mail.reservation(reservation));
    if (etat.confirmation?.reservation === reservation) etat.confirmation.statut = statut;
    Agenda.noterMail(reservation.id, statut);
  }

  function suiteDuMail({ reservation, statut }) {
    const mail = Mail.reservation(reservation);
    if (statut === 'en cours') return el('p', { texte: `Envoi du mail à ${cabinet.praticienne}...` });
    if (statut === 'envoye') return el('p', { texte: `${cabinet.praticienne} vient de recevoir votre réservation par mail.` });
    if (statut === 'echec') {
      return el('p', {}, `Votre créneau est bien réservé, mais le mail n’est pas parti. Prévenez ${cabinet.praticienne} par SMS au ${cabinet.telephone}, ou `, Mail.lien(mail, 'envoyez-lui ce mail'), '.');
    }
    return el('div', { class: 'demo' },
      el('p', { texte: `Démo : l’envoi automatique n’est pas encore branché. Voici le mail que recevra ${mail.destinataire} :` }),
      el('pre', { texte: `${mail.sujet}\n\n${mail.texte}` }),
      el('p', {}, Mail.lien(mail, 'L’envoyer depuis ma messagerie')));
  }

  const confirmation = () => el('div', { class: 'confirmation', tabindex: '-1', 'data-cle': 'confirmation' },
    el('h3', { texte: `C’est réservé, ${etat.confirmation.reservation.prenom}.` }),
    el('p', { class: 'quand', texte: Dates.creneau(etat.confirmation.reservation.creneau) }),
    el('p', { texte: cabinet.adresse }),
    suiteDuMail(etat.confirmation),
    el('button', { type: 'button', class: 'btn btn-contour', texte: 'Réserver un autre créneau', clic: () => { etat.confirmation = null; dessiner(); } }));

  function dessiner() {
    if (etat.confirmation) return remplacer(zone, confirmation());

    const dates = Agenda.datesAVenir();
    if (!dates.length) {
      return remplacer(zone, el('p', { class: 'vide' }, 'Aucun créneau n’est ouvert pour le moment. Écrivez à ',
        el('a', { href: `mailto:${cabinet.email}`, texte: cabinet.email }), ` ou envoyez un SMS au ${cabinet.telephone}.`));
    }
    if (etat.creneau && !libres(etat.date).includes(etat.creneau)) Object.assign(etat, { creneau: null, avis: DEJA_PRIS });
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
  function choisir(creneau) {
    const date = creneau.slice(0, 10);
    const libre = libres(date).includes(creneau);
    const { toutesLesDates } = etat;
    Object.assign(etat, {
      confirmation: null, avis: libre ? '' : DEJA_PRIS, creneau: libre ? creneau : null,
      date: libre ? date : etat.date, toutesLesDates: toutesLesDates || Agenda.datesAVenir().indexOf(date) >= DATES_AFFICHEES,
    });
    dessiner();
    document.getElementById('reservation').scrollIntoView();
    if (libre) montrer('form', 'input');
  }

  Agenda.abonner(dessiner);
  dessiner();
  return { choisir };
})();
