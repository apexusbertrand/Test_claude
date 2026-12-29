// Accès à l'administration : un code reçu par mail, échangé contre un jeton gardé 60 jours sur cet appareil.
// Les adresses autorisées sont dans serveur/flux-administration.js.
const Acces = (() => {
  const CLE = 'reflexes-archaiques-acces';
  const ERREURS = {
    faux: 'Ce n’est pas le bon code.',
    perime: 'Ce code n’est plus valable. Demandez-en un nouveau.',
    trop: 'Trop de codes demandés. Réessayez dans une heure.',
    reseau: 'Le serveur ne répond pas. Réessayez dans un instant.',
  };
  const zone = document.getElementById('connexion');
  const espace = document.getElementById('espace');
  let memoire = lire();
  let entrer;

  function lire() {
    try { return JSON.parse(localStorage.getItem(CLE)) ?? {}; } catch { return {}; }
  }
  function garder(valeurs) {
    memoire = { ...memoire, ...valeurs };
    try { localStorage.setItem(CLE, JSON.stringify(memoire)); } catch { /* valable jusqu'à la fermeture de la page */ }
  }

  // Un seul champ par écran. envoyer() renvoie le code d'erreur, ou rien si tout va bien.
  function ecran({ texte, nom, libelle, attributs, bouton, envoyer, retourArriere }) {
    const retour = el('p', { class: 'erreur', role: 'alert' });
    const valider = el('button', { type: 'submit', class: 'btn', texte: bouton });
    const form = el('form', { novalidate: true },
      el('p', { texte }),
      el('div', { class: 'champ' },
        el('label', { for: nom, texte: libelle }),
        el('input', { id: nom, name: nom, required: true, 'aria-describedby': `${nom}-erreur`, ...attributs }),
        el('p', { class: 'erreur', id: `${nom}-erreur` })),
      retour, valider,
      retourArriere && el('button', { type: 'button', class: 'lien', texte: 'Demander un autre code', clic: demanderEmail }));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const valeurs = valeursValides(form);
      if (!valeurs || valider.disabled) return;
      valider.disabled = true;
      const erreur = await envoyer(valeurs[nom]);
      valider.disabled = false;
      retour.textContent = erreur ? ERREURS[erreur] ?? ERREURS.reseau : '';
    });
    zone.replaceChildren(el('h2', { id: 'titre-connexion', texte: 'Ouvrir l’administration' }), form);
    zone.hidden = false;
    espace.hidden = true;
  }

  function demanderEmail() {
    ecran({
      texte: 'Un code vous est envoyé par mail. Il n’y a pas de mot de passe à retenir.',
      nom: 'email', libelle: 'Votre e-mail', attributs: { type: 'email', autocomplete: 'email', value: memoire.email }, bouton: 'Recevoir un code',
      async envoyer(email) {
        const { erreur } = await Serveur.appeler('admin', { action: 'code', email });
        if (erreur) return erreur;
        garder({ email });
        demanderCode();
      },
    });
  }

  function demanderCode() {
    ecran({
      texte: `Si ${memoire.email} est bien l’adresse de l’administration, un code vient d’y être envoyé. Il est valable 10 minutes.`,
      nom: 'code', libelle: 'Le code à 8 chiffres', attributs: { inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 12 }, bouton: 'Ouvrir mon agenda', retourArriere: true,
      async envoyer(code) {
        const { jeton, erreur } = await Serveur.appeler('admin', { action: 'session', email: memoire.email, code });
        if (erreur) return erreur;
        garder({ jeton });
        ouvrir();
      },
    });
    zone.querySelector('input').focus();
  }

  function ouvrir() {
    zone.hidden = true;
    espace.hidden = false;
    entrer();
  }

  return {
    // Appelle suite() dès que l'accès est ouvert, tout de suite si cet appareil a déjà un jeton.
    demarrer(suite) {
      entrer = suite;
      if (memoire.jeton) ouvrir(); else demanderEmail();
    },
    async appeler(action, donnees) {
      const reponse = await Serveur.appeler('admin', { ...donnees, action, jeton: memoire.jeton });
      if (reponse.erreur === 'session') {
        garder({ jeton: '' });
        demanderEmail();
      }
      return reponse;
    },
    async quitter() {
      await this.appeler('quitter');
      garder({ jeton: '' });
      location.reload();
    },
  };
})();
