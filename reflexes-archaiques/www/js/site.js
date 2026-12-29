// Menu du téléphone, barre du bas, formulaire de contact et année du pied de page.

(() => {
  const bouton = document.querySelector('.menu-bouton');
  const ouvrir = (oui) => bouton.setAttribute('aria-expanded', String(oui));
  const ouvert = () => bouton.getAttribute('aria-expanded') === 'true';
  bouton.addEventListener('click', () => ouvrir(!ouvert()));
  document.addEventListener('click', (e) => { if (!bouton.contains(e.target)) ouvrir(false); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && ouvert()) { ouvrir(false); bouton.focus(); }
  });
})();

(() => {
  const barre = document.querySelector('.barre');
  const aLecran = new Set();
  const guetteur = new IntersectionObserver((entrees) => {
    entrees.forEach((e) => (e.isIntersecting ? aLecran.add(e.target) : aLecran.delete(e.target)));
    barre.classList.toggle('cachee', aLecran.size > 0);
  });
  document.querySelectorAll('.accueil .actions, #reservation, #contact, .pied').forEach((e) => guetteur.observe(e));
})();

(() => {
  const form = document.getElementById('formulaire-contact');
  const bouton = form.querySelector('button');
  const retour = form.querySelector('.retour');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    retour.textContent = '';
    const valeurs = valeursValides(form);
    if (!valeurs) return;
    bouton.disabled = true;
    retour.textContent = 'Envoi en cours...';
    const { ok } = await Serveur.appeler('message', valeurs);
    bouton.disabled = false;
    if (ok) {
      retour.textContent = 'Merci pour votre envoi !';
      form.reset();
      return;
    }
    // Rien n'est perdu : la messagerie du visiteur s'ouvre avec le message déjà rédigé.
    const { email } = CONFIG.cabinet;
    const adresse = `mailto:${email}?subject=${encodeURIComponent(valeurs.objet || 'Message depuis le site')}&body=${encodeURIComponent(valeurs.message.replaceAll('\n', '\r\n'))}`;
    retour.replaceChildren('Le message n’est pas parti. ', el('a', { href: adresse, texte: 'L’envoyer depuis ma messagerie' }));
  });
})();

document.getElementById('annee').textContent = new Date().getFullYear();
