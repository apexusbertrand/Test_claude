// Tous les réglages de la réservation sont ici.
window.CONFIG = {
  // Adresse qui reçoit les réservations et les messages du formulaire de contact.
  adminEmail: 'chamonix@reflexesarchaiques.org',

  // URL qui reçoit le mail à envoyer (webhook n8n, par exemple). Vide : mode démo, aucun mail ne part tout seul.
  webhookMail: '',

  // Jours proposés : 0 = dimanche, 1 = lundi, 2 = mardi, 3 = mercredi... Ajouter 6 pour les samedis.
  jours: [3],

  dureeMinutes: 30,

  // Première et dernière heure affichées dans l'administration.
  grille: ['08:00', '19:00'],

  // Boutons d'ouverture rapide de l'administration.
  matin: ['09:00', '12:00'],
  apresMidi: ['14:00', '17:00'],

  // Nombre de dates à venir gérées dans l'administration.
  datesAVenir: 8,

  // Démo : dates ouvertes d'office au premier lancement (matin et après-midi). 0 pour partir d'un agenda vide.
  datesOuvertesAuDepart: 4,
};
