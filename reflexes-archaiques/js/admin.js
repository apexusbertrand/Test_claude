// Administration : ouvrir et fermer des créneaux, suivre les réservations.
(function () {
  'use strict';
  var T = Agenda.texte;
  var date = null;
  var $ = function (id) { return document.getElementById(id); };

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

  function dessinerDates(dates) {
    $('a-dates').textContent = '';
    dates.forEach(function (d) {
      var s = Agenda.etatDuJour(d);
      var nb = function (etat) { return s.filter(function (x) { return x.etat === etat && (etat === 'reserve' || !x.passe); }).length; };
      var o = nb('libre'), r = nb('reserve');
      $('a-dates').append(el('button', {
        type: 'button', 'aria-pressed': String(d === date), 'data-cle': d, clic: function () { date = d; dessiner(); },
      }, el('strong', { texte: T.jour(d) }), el('small', { texte: (o ? o + (o > 1 ? ' libres' : ' libre') : 'aucun libre') + (r ? ', ' + r + (r > 1 ? ' réservés' : ' réservé') : '') })));
    });
  }

  function dessinerRaccourcis(dates) {
    var bouton = function (cle, texte, action) { return el('button', { type: 'button', 'data-cle': cle, texte: texte, clic: action }); };
    var plage = function (p) { return p[0].replace(':00', 'h').replace(':', 'h').replace(/^0/, '') + '-' + p[1].replace(':00', 'h').replace(':', 'h').replace(/^0/, ''); };
    var ouverts = function (d) { return Agenda.etatDuJour(d).filter(function (s) { return s.etat !== 'ferme'; }).map(function (s) { return s.creneau; }); };
    var suivantes = dates.slice(dates.indexOf(date) + 1);
    $('a-raccourcis').textContent = '';
    $('a-raccourcis').append(
      bouton('matin', 'Ouvrir ' + plage(CONFIG.matin), function () { Agenda.ouvrir(Agenda.creneaux(date, CONFIG.matin)); }),
      bouton('apm', 'Ouvrir ' + plage(CONFIG.apresMidi), function () { Agenda.ouvrir(Agenda.creneaux(date, CONFIG.apresMidi)); }),
      bouton('fermer', 'Fermer les créneaux libres', function () { Agenda.fermer(ouverts(date)); }));
    if (suivantes.length) {
      $('a-raccourcis').append(bouton('copier', 'Ouvrir les mêmes heures sur les ' + suivantes.length + ' dates suivantes', function () {
        var heures = ouverts(date).map(function (c) { return c.slice(10); });
        Agenda.ouvrir(suivantes.reduce(function (l, d) { return l.concat(heures.map(function (h) { return d + h; })); }, []));
      }));
    }
  }

  function dessinerGrille() {
    var g = $('a-grille');
    g.textContent = '';
    g.setAttribute('aria-label', 'Créneaux du ' + T.jour(date));
    Agenda.etatDuJour(date).forEach(function (s) {
      var r = s.reservation;
      g.append(el('button', {
        type: 'button', class: s.etat, disabled: s.passe || Boolean(r), 'data-cle': s.creneau,
        'aria-pressed': r ? false : String(s.etat === 'libre'),
        clic: function () { (s.etat === 'libre' ? Agenda.fermer : Agenda.ouvrir)([s.creneau]); },
      }, el('strong', { texte: T.heure(s.creneau) }), el('small', { texte: r ? r.prenom + ' ' + r.nom : s.etat === 'libre' ? 'ouvert' : 'fermé' })));
    });
  }

  var STATUTS = { envoye: 'Mail envoyé', echec: "Mail non parti (erreur d'envoi)", demo: "Mail non envoyé (démo, envoi pas encore branché)", 'en cours': 'Mail en cours' };

  function dessinerReservations() {
    var zone = $('a-reservations'), liste = Agenda.reservationsAVenir();
    zone.textContent = '';
    if (!liste.length) { zone.append(el('p', { texte: "Aucune réservation pour l'instant." })); return; }
    liste.forEach(function (r) {
      var mail = Mail.reservation(r);
      zone.append(el('article', { class: 'a-resa' },
        el('h3', { texte: T.creneau(r.creneau) }),
        el('p', { class: 'a-qui', texte: r.prenom + ' ' + r.nom }),
        el('p', {}, el('a', { href: 'mailto:' + encodeURIComponent(r.email).replace('%40', '@'), texte: r.email }), ' · ', el('a', { href: 'tel:' + r.telephone.replace(/[^\d+]/g, ''), texte: r.telephone })),
        el('details', {}, el('summary', { texte: STATUTS[r.mail] || STATUTS.demo }), el('pre', { texte: 'À : ' + mail.destinataire + '\nObjet : ' + mail.sujet + '\n\n' + mail.texte.trim() })),
        el('button', {
          type: 'button', texte: 'Annuler cette réservation',
          clic: function () {
            if (confirm('Annuler le rendez-vous de ' + r.prenom + ' ' + r.nom + ' ?\nLe créneau redevient libre. Pensez à prévenir la personne, aucun mail ne lui est envoyé.')) Agenda.annuler(r.id);
          },
        })));
    });
  }

  function dessiner() {
    var actif = document.activeElement && document.activeElement.getAttribute('data-cle');
    var dates = Agenda.prochainesDates(CONFIG.datesAVenir);
    if (dates.indexOf(date) === -1) date = dates[0];
    dessinerDates(dates);
    dessinerRaccourcis(dates);
    dessinerGrille();
    dessinerReservations();
    var e = actif && document.querySelector('[data-cle="' + actif + '"]');
    if (e) e.focus({ preventScroll: true });
  }

  $('a-reinit').addEventListener('click', function () {
    if (confirm('Effacer toutes les réservations de la démo et revenir aux créneaux de départ ?')) Agenda.reinitialiser();
  });
  Agenda.abonner(dessiner);
  dessiner();
})();
