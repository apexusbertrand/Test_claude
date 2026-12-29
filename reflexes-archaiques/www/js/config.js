// Tous les réglages du site sont ici.
const CONFIG = {
  // Repris aussi dans index.html (en-tête, contact, bouton SMS) : changer les deux.
  cabinet: {
    praticienne: 'Audrey Marat',
    adresse: 'Corpus santé, 7 place Edmond Desailloud, Chamonix',
    telephone: '06 64 67 95 02',
    email: 'chamonix@reflexesarchaiques.org', // reçoit les réservations et les messages
  },

  // URL qui reçoit les mails à envoyer (webhook n8n, par exemple). Vide : mode démo, rien ne part tout seul.
  webhookMail: '',

  // Assistant du chat (flux n8n « Site Réflexes archaïques, Agent Chat »). webhook vide : pas de chat.
  chat: {
    webhook: 'https://apexus.app.n8n.cloud/webhook/81451075-3328-4ed8-bbbf-ab98f2ef44ba/chat',
    version: '1.42.6', // version figée du widget @n8n/chat
    accueil: [
      'Bonjour, je suis l’assistant du site. Posez-moi vos questions sur les réflexes archaïques. Je peux aussi vous aider à trouver un créneau ou à contacter Audrey Marat.',
      'Je suis un robot : je réponds à partir du site d’Audrey Marat, de reflexes.org et de Wikipédia, et je ne remplace pas un avis médical. Nos échanges sont gardés 30 jours, évitez d’y mettre des informations de santé.',
    ],
  },

  // Un créneau démarre toutes les heures, quel que soit le rendez-vous.
  pasMinutes: 60,

  // Rendez-vous proposés au visiteur. Les prix sont aussi dans la rubrique Réserver de index.html.
  rendezVous: [
    { id: 'bilan', nom: '1ère rencontre, test de vos réflexes', prix: '75 €' },
    { id: 'suivi', nom: 'Suivi', prix: '50 €' },
  ],

  // Administration : heures affichées et boutons d'ouverture rapide.
  journee: ['08:00', '20:00'],
  matin: ['09:00', '12:00'],
  apresMidi: ['14:00', '17:00'],

  // Démo : au premier lancement, les 4 prochains samedis (6) sont ouverts matin et après-midi.
  // 0 = dimanche, 1 = lundi... nombre: 0 pour partir d'un agenda vide.
  depart: { jourDeSemaine: 6, nombre: 4 },
};
