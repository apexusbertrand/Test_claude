// Outils partagés par le site et l'administration : éléments de page et formulaires.

// Crée un élément. Le texte passe toujours par textContent, jamais par du HTML.
function el(balise, { texte, clic, ...attributs } = {}, ...enfants) {
  const e = document.createElement(balise);
  if (texte !== undefined) e.textContent = texte;
  if (clic) e.addEventListener('click', clic);
  for (const [nom, valeur] of Object.entries(attributs)) {
    if (valeur !== false && valeur !== undefined) e.setAttribute(nom, valeur === true ? '' : valeur);
  }
  e.append(...enfants.filter(Boolean));
  return e;
}

// Remplace le contenu d'une zone. Le focus reste sur l'élément qui porte la même « data-cle ».
function remplacer(zone, ...enfants) {
  const cle = zone.contains(document.activeElement) ? document.activeElement.dataset.cle : null;
  zone.replaceChildren(...enfants.filter(Boolean));
  if (cle) zone.querySelector(`[data-cle="${cle}"]`)?.focus({ preventScroll: true });
}

// Règles des champs, par nom. Un champ absent de cette liste est libre.
const REGLES = {
  rendezVous: { valide: Boolean, message: 'Indiquez votre type de rendez-vous.' },
  prenom: { valide: Boolean, message: 'Indiquez votre prénom.' },
  nom: { valide: Boolean, message: 'Indiquez votre nom.' },
  email: { valide: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v), message: 'Vérifiez votre adresse e-mail.' },
  telephone: { valide: (v) => /^\+?\d{10,15}$/.test(v.replace(/[\s.\-()]/g, '')), message: 'Vérifiez votre numéro (10 chiffres).' },
  code: { valide: (v) => v.replace(/\D/g, '').length === 8, message: 'Le code a 8 chiffres.' },
};

// Affiche ou efface l'erreur d'un champ. Renvoie l'élément fautif, ou null.
function controler(form, nom) {
  const regle = REGLES[nom];
  if (!regle) return null;
  const valide = regle.valide(String(new FormData(form).get(nom) ?? '').trim());
  const champs = [...form.querySelectorAll(`[name="${nom}"]`)];
  champs.forEach((c) => c.setAttribute('aria-invalid', String(!valide)));
  champs[0].closest('.champ').querySelector('.erreur').textContent = valide ? '' : regle.message;
  return valide ? null : champs[0];
}

// Renvoie les valeurs saisies, ou null après avoir signalé les erreurs.
function valeursValides(form) {
  const noms = new Set([...form.elements].map((c) => c.name).filter(Boolean));
  const fautifs = [...noms].map((nom) => controler(form, nom)).filter(Boolean);
  if (fautifs.length) {
    fautifs[0].focus();
    return null;
  }
  return Object.fromEntries([...new FormData(form)].map(([nom, v]) => [nom, v.trim()]));
}

// Une erreur affichée disparaît dès que la saisie est bonne.
document.addEventListener('input', ({ target }) => {
  if (target.getAttribute('aria-invalid') === 'true') controler(target.form, target.name);
});
