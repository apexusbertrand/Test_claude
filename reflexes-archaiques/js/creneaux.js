// Agenda : créneaux ouverts et réservations.
// Démo : tout est gardé dans ce navigateur (localStorage). Pour passer en production,
// il suffit de réécrire lire() et ecrire() vers une vraie base partagée.
//
// Un créneau est un texte « 2027-01-06T09:30 », à l'heure du cabinet (Europe/Paris).
window.Agenda = (function (config) {
  'use strict';
  var CLE = 'reflexes-archaiques-agenda-v1';
  var memoire = null; // repli si le navigateur refuse localStorage
  var abonnes = [];

  // ----- Dates -----
  var deuxChiffres = function (n) { return (n < 10 ? '0' : '') + n; };
  var minutes = function (h) { return +h.slice(0, 2) * 60 + +h.slice(3, 5); };
  var heure = function (m) { return deuxChiffres(Math.floor(m / 60)) + ':' + deuxChiffres(m % 60); };
  var enUTC = function (date) { return new Date(date + 'T00:00:00Z'); };

  function maintenant() {
    var p = {};
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Paris', hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    }).formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
    return p.year + '-' + p.month + '-' + p.day + 'T' + p.hour + ':' + p.minute;
  }

  function prochainesDates(nombre) {
    var dates = [];
    var d = enUTC(maintenant().slice(0, 10));
    for (var i = 0; i < 400 && dates.length < nombre; i++) {
      if (config.jours.indexOf(d.getUTCDay()) !== -1) dates.push(d.toISOString().slice(0, 10));
      d.setUTCDate(d.getUTCDate() + 1);
    }
    return dates;
  }

  // Tous les créneaux d'une plage : creneaux('2027-01-06', ['09:00', '12:00'])
  function creneaux(date, plage) {
    var liste = [];
    for (var m = minutes(plage[0]); m + config.dureeMinutes <= minutes(plage[1]); m += config.dureeMinutes) {
      liste.push(date + 'T' + heure(m));
    }
    return liste;
  }

  // ----- Textes -----
  var h = function (t) { return +t.slice(0, 2) + 'h' + t.slice(3, 5); };
  var texte = {
    jour: function (date) { return enUTC(date).toLocaleDateString('fr-FR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }); },
    jourComplet: function (date) { return enUTC(date).toLocaleDateString('fr-FR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); },
    morceaux: function (date) {
      var f = function (o) { o.timeZone = 'UTC'; return enUTC(date).toLocaleDateString('fr-FR', o); };
      return { semaine: f({ weekday: 'long' }), jour: f({ day: 'numeric' }), mois: f({ month: 'long' }) };
    },
    heure: function (c) { return h(c.slice(11)); },
    fin: function (c) { return h(heure(minutes(c.slice(11)) + config.dureeMinutes)); },
    creneau: function (c) { return texte.jourComplet(c.slice(0, 10)) + ', de ' + texte.heure(c) + ' à ' + texte.fin(c); },
    joursProposes: function () {
      var noms = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
      return config.jours.map(function (j) { return noms[j]; });
    },
  };

  // ----- Stockage -----
  function depart() {
    var ouverts = [];
    prochainesDates(config.datesOuvertesAuDepart).forEach(function (d) {
      ouverts = ouverts.concat(creneaux(d, config.matin), creneaux(d, config.apresMidi));
    });
    return { ouverts: ouverts, reservations: [] };
  }
  function lire() {
    var brut = null;
    try { brut = localStorage.getItem(CLE); } catch (e) { return memoire || (memoire = depart()); }
    if (brut) {
      try {
        var lu = JSON.parse(brut);
        if (Array.isArray(lu.ouverts) && Array.isArray(lu.reservations)) return lu;
      } catch (e) { /* contenu illisible : on repart de l'état de départ */ }
    }
    var d = depart();
    ecrire(d);
    return d;
  }
  function ecrire(d) {
    try { localStorage.setItem(CLE, JSON.stringify(d)); } catch (e) { memoire = d; }
  }
  function modifier(action) {
    var d = lire();
    var resultat = action(d);
    ecrire(d);
    prevenir();
    return resultat;
  }
  function prevenir() { abonnes.forEach(function (f) { f(); }); }
  // L'autre onglet (visiteur ou administration) se met à jour tout seul.
  addEventListener('storage', function (e) { if (e.key === CLE || e.key === null) prevenir(); });

  var reservationDe = function (d, c) { return d.reservations.find(function (r) { return r.creneau === c; }); };

  return {
    texte: texte,
    creneaux: creneaux,
    prochainesDates: prochainesDates,
    abonner: function (f) { abonnes.push(f); },

    // État de chaque créneau d'une date : 'ferme', 'libre', 'reserve' ; passe: true si l'heure est dépassée.
    etatDuJour: function (date) {
      var d = lire(), t = maintenant();
      var tous = creneaux(date, config.grille);
      d.ouverts.concat(d.reservations.map(function (r) { return r.creneau; })).forEach(function (c) {
        if (c.slice(0, 10) === date && tous.indexOf(c) === -1) tous.push(c);
      });
      return tous.sort().map(function (c) {
        var r = reservationDe(d, c);
        return { creneau: c, etat: r ? 'reserve' : d.ouverts.indexOf(c) !== -1 ? 'libre' : 'ferme', reservation: r, passe: c <= t };
      });
    },

    ouvrir: function (liste) {
      modifier(function (d) {
        var t = maintenant();
        liste.forEach(function (c) { if (c > t && d.ouverts.indexOf(c) === -1) d.ouverts.push(c); });
      });
    },
    // Un créneau déjà réservé ne se ferme pas : il faut d'abord annuler la réservation.
    fermer: function (liste) {
      modifier(function (d) {
        d.ouverts = d.ouverts.filter(function (c) { return liste.indexOf(c) === -1 || reservationDe(d, c); });
      });
    },

    // Relit l'agenda juste avant d'écrire : renvoie null si le créneau vient d'être pris ou fermé.
    reserver: function (c, personne) {
      return modifier(function (d) {
        if (d.ouverts.indexOf(c) === -1 || reservationDe(d, c) || c <= maintenant()) return null;
        var r = {
          id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), creneau: c,
          prenom: personne.prenom, nom: personne.nom, email: personne.email, telephone: personne.telephone,
          mail: 'en cours',
        };
        d.reservations.push(r);
        return r;
      });
    },
    noterMail: function (id, statut) {
      modifier(function (d) { d.reservations.forEach(function (r) { if (r.id === id) r.mail = statut; }); });
    },
    annuler: function (id) {
      modifier(function (d) { d.reservations = d.reservations.filter(function (r) { return r.id !== id; }); });
    },
    reservationsAVenir: function () {
      var jour = maintenant().slice(0, 10);
      return lire().reservations.filter(function (r) { return r.creneau.slice(0, 10) >= jour; })
        .sort(function (a, b) { return a.creneau < b.creneau ? -1 : 1; });
    },
    reinitialiser: function () { ecrire(depart()); prevenir(); },
  };
})(window.CONFIG);
