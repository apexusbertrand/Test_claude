// Dates et heures, toujours à l'heure du cabinet (Europe/Paris).
// Une date s'écrit « 2027-01-09 », un créneau « 2027-01-09T09:00 ».
const Dates = (() => {
  const utc = (date) => new Date(`${date}T00:00Z`);
  const formater = (date, options) => utc(date).toLocaleDateString('fr-FR', { timeZone: 'UTC', ...options });
  const minutes = (heure) => Number(heure.slice(0, 2)) * 60 + Number(heure.slice(3, 5));

  return {
    maintenant: () => new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Paris' }).slice(0, 16).replace(' ', 'T'),

    plus(date, jours) {
      const d = utc(date);
      d.setUTCDate(d.getUTCDate() + jours);
      return d.toISOString().slice(0, 10);
    },
    jourDeSemaine: (date) => utc(date).getUTCDay(),

    // creneaux('2027-01-09', ['09:00', '12:00']) : tous les départs de la plage.
    creneaux(date, [debut, fin]) {
      const liste = [];
      for (let m = minutes(debut); m + CONFIG.pasMinutes <= minutes(fin); m += CONFIG.pasMinutes) {
        liste.push(`${date}T${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
      }
      return liste;
    },

    // Textes
    formater,
    jour: (date) => formater(date, { weekday: 'long', day: 'numeric', month: 'long' }),
    heure: (creneau) => `${Number(creneau.slice(11, 13))}h${creneau.slice(14)}`,
    creneau: (c) => `${formater(c.slice(0, 10), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} à ${Dates.heure(c)}`,
  };
})();
