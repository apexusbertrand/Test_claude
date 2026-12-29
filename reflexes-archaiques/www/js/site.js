// Menu du téléphone, barre du bas et formulaire de contact.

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
    const mail = Mail.contact(valeurs);
    const statut = await Mail.envoyer(mail);
    bouton.disabled = false;
    if (statut === 'envoye') {
      retour.textContent = 'Merci pour votre envoi !';
      form.reset();
      return;
    }
    retour.replaceChildren(statut === 'demo' ? 'Démo : le message ne part pas tout seul. ' : 'Le message n’est pas parti. ', Mail.lien(mail, 'L’envoyer depuis ma messagerie'));
  });
})();
