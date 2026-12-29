// Rédaction et envoi des mails au cabinet.
const Mail = {
  reservation(r) {
    const rdv = CONFIG.rendezVous.find((x) => x.id === r.rendezVous);
    return {
      type: 'reservation',
      destinataire: CONFIG.cabinet.email,
      repondreA: r.email,
      sujet: `Réservation : ${Dates.creneau(r.creneau)}, ${r.prenom} ${r.nom}`,
      texte: [
        'Nouvelle réservation depuis le site.',
        '',
        `Créneau : ${Dates.creneau(r.creneau)}`,
        `Rendez-vous : ${rdv.nom} (${rdv.prix})`,
        `Prénom : ${r.prenom}`,
        `Nom : ${r.nom}`,
        `E-mail : ${r.email}`,
        `Téléphone : ${r.telephone}`,
      ].join('\n'),
      donnees: { creneau: r.creneau, rendezVous: r.rendezVous, prenom: r.prenom, nom: r.nom, email: r.email, telephone: r.telephone },
    };
  },

  contact(d) {
    return {
      type: 'contact',
      destinataire: CONFIG.cabinet.email,
      repondreA: d.email,
      sujet: d.objet || 'Message depuis le site',
      texte: `De : ${d.nom} (${d.email})\n\n${d.message}`,
      donnees: d,
    };
  },

  // Renvoie 'envoye', 'echec' ou 'demo' (aucun webhook réglé). Ne lève jamais d'erreur.
  async envoyer(mail) {
    if (!CONFIG.webhookMail) return 'demo';
    try {
      const reponse = await fetch(CONFIG.webhookMail, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(mail),
        signal: AbortSignal.timeout(10000),
      });
      return reponse.ok ? 'envoye' : 'echec';
    } catch {
      return 'echec';
    }
  },

  // Lien qui ouvre la messagerie du visiteur avec le mail déjà rédigé.
  lien(mail, texte) {
    const corps = encodeURIComponent(mail.texte.replaceAll('\n', '\r\n'));
    return el('a', { href: `mailto:${mail.destinataire}?subject=${encodeURIComponent(mail.sujet)}&body=${corps}`, texte });
  },
};
