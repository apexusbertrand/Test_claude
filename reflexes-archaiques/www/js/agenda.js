// L'agenda tel que le serveur l'a donné. Le site ne reçoit que « libre ou pris », l'administration reçoit aussi les noms.
const Agenda = (() => {
  const abonnes = [];
  let creneaux = []; // [{ creneau, libre, reservation }]
  let etat = 'attente'; // puis 'pret', ou 'panne' si le serveur n'a jamais répondu
  let luLe = 0;
  let lecture = null;

  const prevenir = () => abonnes.forEach((f) => f());
  const aVenir = () => creneaux.filter((c) => c.creneau > Dates.maintenant());

  function remplacer(liste) {
    creneaux = [...liste].sort((a, b) => a.creneau.localeCompare(b.creneau));
    etat = 'pret';
    prevenir();
  }

  // Lit les créneaux du site. Deux appels en même temps n'en font qu'un. En cas de panne, on garde ce qu'on avait.
  function charger() {
    lecture ??= Serveur.appeler('creneaux').then((reponse) => {
      lecture = null;
      if (reponse.creneaux) {
        luLe = Date.now();
        remplacer(reponse.creneaux);
      } else if (etat !== 'pret') {
        etat = 'panne';
        prevenir();
      }
    });
    return lecture;
  }

  return {
    get etat() { return etat; },
    get age() { return Date.now() - luLe; },
    abonner: (f) => abonnes.push(f),
    charger,
    remplacer,
    modifier: (f) => remplacer(f(creneaux)),
    tous: () => creneaux,

    // Créneaux ouverts ou réservés d'une date : [{ creneau, libre, reservation, passe }]
    creneauxDuJour(date) {
      const maintenant = Dates.maintenant();
      return creneaux.filter((c) => c.creneau.startsWith(date)).map((c) => ({ ...c, passe: c.creneau <= maintenant }));
    },
    // Dates qui ont encore au moins un créneau à venir, libre ou réservé.
    datesAVenir: () => [...new Set(aVenir().map((c) => c.creneau.slice(0, 10)))],
    // Tous les créneaux qu'un visiteur peut encore réserver.
    creneauxLibres: () => aVenir().filter((c) => c.libre).map((c) => c.creneau),
    // Rendez-vous à partir d'aujourd'hui (administration).
    reservations: () => creneaux.filter((c) => c.reservation && c.creneau >= Dates.maintenant().slice(0, 10)),
  };
})();
