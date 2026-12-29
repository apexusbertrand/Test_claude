// Agenda : créneaux ouverts et réservations.
// Démo : tout est gardé dans ce navigateur (localStorage). Seules lire() et ecrire() y touchent.
const Agenda = (() => {
  const CLE = 'reflexes-archaiques-agenda-v2';
  const abonnes = [];
  let memoire = null; // repli si le navigateur refuse localStorage

  function depart() {
    const { jourDeSemaine, nombre } = CONFIG.depart;
    let date = Dates.maintenant().slice(0, 10);
    while (Dates.jourDeSemaine(date) !== jourDeSemaine) date = Dates.plus(date, 1);
    const dates = Array.from({ length: nombre }, (_, i) => Dates.plus(date, 7 * i));
    return {
      ouverts: dates.flatMap((d) => [...Dates.creneaux(d, CONFIG.matin), ...Dates.creneaux(d, CONFIG.apresMidi)]),
      reservations: [],
    };
  }

  function lire() {
    try {
      const lu = JSON.parse(localStorage.getItem(CLE));
      if (Array.isArray(lu?.ouverts) && Array.isArray(lu?.reservations)) return lu;
    } catch { /* stockage refusé ou contenu illisible */ }
    if (!memoire) ecrire(depart());
    return memoire;
  }

  function ecrire(donnees) {
    memoire = donnees;
    try { localStorage.setItem(CLE, JSON.stringify(donnees)); } catch { /* on reste en mémoire */ }
  }

  function modifier(action) {
    const donnees = lire();
    const resultat = action(donnees);
    ecrire(donnees);
    prevenir();
    return resultat;
  }

  const prevenir = () => abonnes.forEach((f) => f());
  // L'autre onglet (visiteur ou administration) se met à jour tout seul.
  addEventListener('storage', (e) => { if (e.key === CLE || e.key === null) prevenir(); });

  // Créneaux ouverts ou réservés d'une date : [{ creneau, reservation, passe }]
  function creneauxDuJour(date) {
    const { ouverts, reservations } = lire();
    const maintenant = Dates.maintenant();
    return [...new Set([...ouverts, ...reservations.map((r) => r.creneau)])]
      .filter((c) => c.startsWith(date))
      .sort()
      .map((creneau) => ({ creneau, passe: creneau <= maintenant, reservation: reservations.find((r) => r.creneau === creneau) }));
  }

  return {
    abonner: (f) => abonnes.push(f),
    creneauxDuJour,

    // Dates qui ont encore au moins un créneau à venir, libre ou réservé.
    datesAVenir() {
      const { ouverts, reservations } = lire();
      const maintenant = Dates.maintenant();
      const aVenir = [...ouverts, ...reservations.map((r) => r.creneau)].filter((c) => c > maintenant);
      return [...new Set(aVenir.map((c) => c.slice(0, 10)))].sort();
    },

    // Tous les créneaux qu'un visiteur peut encore réserver.
    creneauxLibres() {
      const { ouverts, reservations } = lire();
      const maintenant = Dates.maintenant();
      return ouverts.filter((c) => c > maintenant && !reservations.some((r) => r.creneau === c)).sort();
    },

    reservationsAVenir() {
      const aujourdhui = Dates.maintenant().slice(0, 10);
      return lire().reservations.filter((r) => r.creneau >= aujourdhui).sort((a, b) => a.creneau.localeCompare(b.creneau));
    },

    ouvrir(liste) {
      modifier((d) => {
        const maintenant = Dates.maintenant();
        d.ouverts = [...new Set([...d.ouverts, ...liste.filter((c) => c > maintenant)])];
      });
    },

    // Un créneau réservé ne se ferme pas : il faut d'abord annuler la réservation.
    fermer(liste) {
      modifier((d) => {
        d.ouverts = d.ouverts.filter((c) => !liste.includes(c) || d.reservations.some((r) => r.creneau === c));
      });
    },

    // Relit l'agenda juste avant d'écrire : renvoie null si le créneau vient d'être pris ou fermé.
    reserver(creneau, { rendezVous, prenom, nom, email, telephone }) {
      return modifier((d) => {
        const libre = d.ouverts.includes(creneau) && !d.reservations.some((r) => r.creneau === creneau);
        if (!libre || creneau <= Dates.maintenant()) return null;
        const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
        const reservation = { id, creneau, rendezVous, prenom, nom, email, telephone, mail: 'en cours' };
        d.reservations.push(reservation);
        return reservation;
      });
    },

    annuler(id) {
      modifier((d) => { d.reservations = d.reservations.filter((r) => r.id !== id); });
    },

    noterMail(id, statut) {
      modifier((d) => { d.reservations.filter((r) => r.id === id).forEach((r) => { r.mail = statut; }); });
    },

    reinitialiser() {
      ecrire(depart());
      prevenir();
    },
  };
})();
