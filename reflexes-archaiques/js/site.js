// Comportements repris du site d'origine : parallaxe, menu, actions rapides, formulaire de contact.
(function () {
  'use strict';

  // La photo d'accueil glisse à 20 % de la vitesse de défilement (bureau seulement).
  var cadre = document.querySelector('.photo-pleine');
  var photo = cadre.querySelector('img');
  var bureau = matchMedia('(min-width:980px)');
  var prevu = false;
  function placer() {
    prevu = false;
    photo.style.transform = bureau.matches ? 'translateY(' + (-0.8 * cadre.getBoundingClientRect().top) + 'px)' : '';
  }
  function demander() { if (!prevu) { prevu = true; requestAnimationFrame(placer); } }
  addEventListener('scroll', demander, { passive: true });
  addEventListener('resize', demander);
  addEventListener('load', placer);
  placer();

  // Panneau qui s'ouvre et se ferme (menu et actions rapides).
  function panneau(bouton, elements, liens) {
    function etat(ouvert) {
      elements.forEach(function (e) { e.hidden = !ouvert; });
      bouton.setAttribute('aria-expanded', String(ouvert));
    }
    bouton.addEventListener('click', function () { etat(bouton.getAttribute('aria-expanded') !== 'true'); });
    liens.forEach(function (l) { l.addEventListener('click', function () { etat(false); }); });
    addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && bouton.getAttribute('aria-expanded') === 'true') { etat(false); bouton.focus(); }
    });
  }
  var tous = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  panneau(document.querySelector('.burger'), tous('.menu'), tous('.menu a, .menu-fermer'));
  panneau(document.querySelector('.actions-bouton'), tous('.actions-voile, .actions-liste'), tous('.actions-liste a, .actions-voile'));

  // La bulle « Réserver » s'efface quand la rubrique est à l'écran.
  var bulle = document.querySelector('.bulle-reserver');
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (v) { bulle.classList.toggle('discret', v[0].isIntersecting); })
      .observe(document.getElementById('reservation'));
  }

  // Formulaire de contact.
  var form = document.getElementById('f-contact');
  var retour = form.querySelector('.retour');
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var d = { nom: form.nom.value.trim(), email: form.email.value.trim(), objet: form.objet.value.trim(), message: form.message.value.trim() };
    var nomOk = d.nom !== '', emailOk = Mail.emailValide(d.email);
    form.nom.setAttribute('aria-invalid', String(!nomOk));
    form.email.setAttribute('aria-invalid', String(!emailOk));
    if (!nomOk || !emailOk) {
      retour.textContent = !nomOk ? 'Indiquez votre nom.' : 'Vérifiez votre adresse e-mail.';
      (nomOk ? form.email : form.nom).focus();
      return;
    }
    var bouton = form.querySelector('button');
    bouton.disabled = true;
    retour.textContent = 'Envoi en cours...';
    var mail = Mail.contact(d);
    Mail.envoyer(mail).then(function (statut) {
      bouton.disabled = false;
      retour.textContent = '';
      if (statut === 'envoye') {
        retour.textContent = 'Merci pour votre envoi !';
        form.reset();
        return;
      }
      retour.append(statut === 'demo' ? 'Démo : le message ne part pas tout seul. ' : "Le message n'est pas parti. ", Mail.lien(mail, "L'envoyer depuis ma messagerie"));
    });
  });
})();
