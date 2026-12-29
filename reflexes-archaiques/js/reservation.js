// Rubrique « Réserver un créneau » : une date, une heure, ses coordonnées.
(function () {
  'use strict';
  var app = document.getElementById('r-app');
  var T = Agenda.texte;
  var choix = { date: null, creneau: null };
  var saisie = { prenom: '', nom: '', email: '', telephone: '' };
  var confirmation = null; // { reservation, statut }
  var avis = '';

  var CHAMPS = [
    { nom: 'prenom', libelle: 'Prénom', type: 'text', auto: 'given-name', erreur: 'Indiquez votre prénom.', ok: Boolean },
    { nom: 'nom', libelle: 'Nom', type: 'text', auto: 'family-name', erreur: 'Indiquez votre nom.', ok: Boolean },
    { nom: 'email', libelle: 'E-mail', type: 'email', auto: 'email', erreur: 'Vérifiez votre adresse e-mail.', ok: Mail.emailValide },
    { nom: 'telephone', libelle: 'Téléphone', type: 'tel', auto: 'tel', erreur: 'Vérifiez votre numéro (10 chiffres).', ok: Mail.telephoneValide },
  ];

  // Petit fabricant d'éléments. Le texte passe toujours par textContent, jamais par du HTML.
  function el(balise, attributs) {
    var e = document.createElement(balise);
    Object.keys(attributs || {}).forEach(function (k) {
      if (k === 'texte') e.textContent = attributs[k];
      else if (k === 'clic') e.addEventListener('click', attributs[k]);
      else if (attributs[k] !== false) e.setAttribute(k, attributs[k] === true ? '' : attributs[k]);
    });
    Array.prototype.slice.call(arguments, 2).forEach(function (x) { if (x) e.append(x); });
    return e;
  }

  var visibles = function (date) { return Agenda.etatDuJour(date).filter(function (s) { return s.etat !== 'ferme' && !s.passe; }); };
  var libres = function (date) { return visibles(date).filter(function (s) { return s.etat === 'libre'; }); };

  function joursEnPhrase() {
    var j = T.joursProposes();
    return j.length === 1 ? 'un ' + j[0] : 'un ' + j.slice(0, -1).join(', un ') + ' ou un ' + j[j.length - 1];
  }
  document.getElementById('r-intro').textContent =
    'Choisissez ' + joursEnPhrase() + ', puis une heure. Chaque créneau dure ' + CONFIG.dureeMinutes + ' minutes.';

  function etapeDates(dates) {
    var liste = el('div', { class: 'r-dates', role: 'group', 'aria-label': 'Dates disponibles' });
    dates.forEach(function (date) {
      var m = T.morceaux(date), n = libres(date).length;
      liste.append(el('button', {
        type: 'button', class: 'r-date', 'aria-pressed': String(date === choix.date), 'data-cle': date,
        clic: function () { choix.date = date; choix.creneau = null; avis = ''; dessiner(date); },
      }, el('span', { texte: m.semaine }), el('strong', { texte: m.jour }), el('span', { texte: m.mois }),
      el('small', { texte: n === 0 ? 'complet' : n === 1 ? '1 créneau' : n + ' créneaux' })));
    });
    return liste;
  }

  function etapeHeures() {
    var bloc = el('div', { class: 'r-heures' });
    var slots = visibles(choix.date);
    [['Matin', function (c) { return c.slice(11) < '12:00'; }], ['Après-midi', function (c) { return c.slice(11) >= '12:00'; }]].forEach(function (p) {
      var ceux = slots.filter(function (s) { return p[1](s.creneau); });
      if (!ceux.length) return;
      var grille = el('div', { class: 'r-grille', role: 'group', 'aria-label': p[0] + ', ' + T.jour(choix.date) });
      ceux.forEach(function (s) {
        var pris = s.etat === 'reserve';
        grille.append(el('button', {
          type: 'button', class: 'r-heure', disabled: pris, 'aria-pressed': String(s.creneau === choix.creneau), 'data-cle': s.creneau,
          'aria-label': pris ? T.heure(s.creneau) + ', déjà réservé' : false, texte: T.heure(s.creneau),
          clic: function () { choix.creneau = s.creneau; avis = ''; dessiner('r-prenom'); },
        }));
      });
      bloc.append(el('h3', { texte: p[0] }), grille);
    });
    return bloc;
  }

  function etapeCoordonnees() {
    var form = el('form', { class: 'r-form', novalidate: true },
      el('h3', { texte: 'Vos coordonnées' }));
    var grille = el('div', { class: 'r-champs' });
    CHAMPS.forEach(function (c) {
      var id = 'r-' + c.nom;
      var input = el('input', { id: id, name: c.nom, type: c.type, autocomplete: c.auto, required: true, 'aria-describedby': id + '-err', 'data-cle': id });
      input.value = saisie[c.nom];
      input.addEventListener('input', function () {
        saisie[c.nom] = input.value;
        if (input.getAttribute('aria-invalid') === 'true' && c.ok(input.value.trim())) signaler(form, c, true);
      });
      grille.append(el('div', {}, el('label', { for: id, texte: c.libelle }), input, el('p', { class: 'r-erreur', id: id + '-err' })));
    });
    form.append(grille,
      el('button', { type: 'submit', class: 'r-valider', texte: 'Réserver le ' + T.jour(choix.creneau.slice(0, 10)) + ' à ' + T.heure(choix.creneau) }),
      el('p', { class: 'r-mention', texte: 'Ces coordonnées sont transmises à Audrey Marat pour gérer votre rendez-vous.' }));
    form.addEventListener('submit', valider);
    return form;
  }

  function signaler(form, champ, ok) {
    form.elements[champ.nom].setAttribute('aria-invalid', String(!ok));
    form.querySelector('#r-' + champ.nom + '-err').textContent = ok ? '' : champ.erreur;
  }

  function valider(e) {
    e.preventDefault();
    var form = e.target, personne = {}, premier = null;
    CHAMPS.forEach(function (c) {
      personne[c.nom] = form.elements[c.nom].value.trim();
      var ok = c.ok(personne[c.nom]);
      signaler(form, c, ok);
      if (!ok && !premier) premier = form.elements[c.nom];
    });
    if (premier) { premier.focus(); return; }

    var r = Agenda.reserver(choix.creneau, personne);
    if (!r) {
      avis = "Ce créneau vient d'être pris. Choisissez une autre heure.";
      choix.creneau = null;
      dessiner(choix.date);
      return;
    }
    confirmation = { reservation: r, statut: 'en cours' };
    choix.creneau = null;
    dessiner('r-confirmation');
    Mail.envoyer(Mail.reservation(r)).then(function (statut) {
      confirmation = confirmation && confirmation.reservation.id === r.id ? { reservation: r, statut: statut } : confirmation;
      Agenda.noterMail(r.id, statut);
    });
  }

  function ecranConfirmation() {
    var r = confirmation.reservation, mail = Mail.reservation(r), suite;
    if (confirmation.statut === 'envoye') {
      suite = el('p', { texte: 'Audrey Marat vient de recevoir votre réservation par mail.' });
    } else if (confirmation.statut === 'en cours') {
      suite = el('p', { texte: 'Envoi du mail à Audrey Marat...' });
    } else if (confirmation.statut === 'echec') {
      suite = el('p', {}, "Votre créneau est bien réservé, mais le mail n'est pas parti. Prévenez Audrey Marat par SMS au 0664679502, ou ", Mail.lien(mail, 'envoyez-lui ce mail'), '.');
    } else {
      suite = el('div', { class: 'r-demo' },
        el('p', { texte: "Démo : l'envoi automatique n'est pas encore branché. Voici le mail que recevra l'administrateur (" + mail.destinataire + ') :' }),
        el('pre', { texte: mail.sujet + '\n\n' + mail.texte.trim() }),
        el('p', {}, Mail.lien(mail, "L'envoyer depuis ma messagerie")));
    }
    return el('div', { class: 'r-confirmation', tabindex: '-1', 'data-cle': 'r-confirmation' },
      el('h3', { texte: "C'est réservé, " + r.prenom + '.' }),
      el('p', { class: 'r-quand', texte: T.creneau(r.creneau) }),
      el('p', { texte: 'Corpus santé, 7 place Edmond Desailloud, Chamonix' }),
      suite,
      el('button', { type: 'button', class: 'r-lien', texte: 'Réserver un autre créneau', clic: function () { confirmation = null; dessiner(choix.date); } }));
  }

  // Redessine la rubrique. « cible » : clé de l'élément qui reçoit le focus après coup.
  function dessiner(cible) {
    var actif = document.activeElement && app.contains(document.activeElement) ? document.activeElement.getAttribute('data-cle') : null;
    app.textContent = '';
    if (confirmation) {
      app.append(ecranConfirmation());
    } else {
      var dates = Agenda.prochainesDates(CONFIG.datesAVenir).filter(function (d) { return visibles(d).length; });
      if (!dates.length) {
        app.append(el('p', { class: 'r-vide' }, "Aucun créneau n'est ouvert pour le moment. Écrivez à ",
          el('a', { href: 'mailto:' + CONFIG.adminEmail, texte: CONFIG.adminEmail }), ' ou envoyez un SMS au 0664679502.'));
        return;
      }
      if (dates.indexOf(choix.date) === -1) {
        choix.date = dates.find(function (d) { return libres(d).length; }) || dates[0];
        choix.creneau = null;
      }
      if (choix.creneau && !libres(choix.date).some(function (s) { return s.creneau === choix.creneau; })) {
        choix.creneau = null;
        avis = "Ce créneau vient d'être pris. Choisissez une autre heure.";
      }
      app.append(etapeDates(dates));
      if (avis) app.append(el('p', { class: 'r-avis', role: 'alert', texte: avis }));
      app.append(etapeHeures());
      if (choix.creneau) app.append(etapeCoordonnees());
    }
    var cle = cible || actif;
    var e = cle && app.querySelector('[data-cle="' + cle + '"]');
    if (e) {
      e.focus({ preventScroll: true });
      if (cible && (cible === 'r-prenom' || cible === 'r-confirmation')) (e.closest('form') || e).scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }

  Agenda.abonner(function () { dessiner(); });
  dessiner();
})();
