// Rédaction et envoi des mails à l'administrateur.
window.Mail = (function (config) {
  'use strict';

  function reservation(r) {
    return {
      type: 'reservation',
      destinataire: config.adminEmail,
      repondreA: r.email,
      sujet: 'Réservation : ' + Agenda.texte.jourComplet(r.creneau.slice(0, 10)) + ' à ' + Agenda.texte.heure(r.creneau) + ', ' + r.prenom + ' ' + r.nom,
      texte: 'Nouvelle réservation depuis le site.\n\n' +
        'Créneau : ' + Agenda.texte.creneau(r.creneau) + '\n' +
        'Prénom : ' + r.prenom + '\n' +
        'Nom : ' + r.nom + '\n' +
        'E-mail : ' + r.email + '\n' +
        'Téléphone : ' + r.telephone + '\n',
      donnees: { creneau: r.creneau, prenom: r.prenom, nom: r.nom, email: r.email, telephone: r.telephone },
    };
  }

  function contact(d) {
    return {
      type: 'contact',
      destinataire: config.adminEmail,
      repondreA: d.email,
      sujet: d.objet || 'Message depuis le site',
      texte: 'De : ' + d.nom + ' (' + d.email + ')\n\n' + d.message + '\n',
      donnees: d,
    };
  }

  // Renvoie toujours une promesse résolue : 'envoye', 'echec' ou 'demo' (aucun webhook réglé).
  function envoyer(mail) {
    if (!config.webhookMail) return Promise.resolve('demo');
    var arret = new AbortController();
    var minuteur = setTimeout(function () { arret.abort(); }, 10000);
    return fetch(config.webhookMail, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(mail),
      signal: arret.signal,
    }).then(function (r) { return r.ok ? 'envoye' : 'echec'; }, function () { return 'echec'; })
      .finally(function () { clearTimeout(minuteur); });
  }

  // Lien qui ouvre la messagerie du visiteur avec le mail déjà rédigé.
  function lien(mail, libelle) {
    var a = document.createElement('a');
    a.href = 'mailto:' + mail.destinataire + '?subject=' + encodeURIComponent(mail.sujet) + '&body=' + encodeURIComponent(mail.texte.replace(/\n/g, '\r\n'));
    a.textContent = libelle;
    return a;
  }

  return {
    reservation: reservation,
    contact: contact,
    envoyer: envoyer,
    lien: lien,
    emailValide: function (e) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e); },
    telephoneValide: function (t) { return /^\+?\d{10,15}$/.test(t.replace(/[\s.\-()]/g, '')); },
  };
})(window.CONFIG);
