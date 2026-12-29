// Assistant du chat : le widget n8n (@n8n/chat), chargé seulement quand le visiteur l'ouvre.
// Les réponses viennent du flux n8n, qui ne connaît que connaissance.md (voir chat/ et CLAUDE.md).
(() => {
  const { webhook, version, accueil } = CONFIG.chat;
  if (!webhook) return;

  const CDN = `https://cdn.jsdelivr.net/npm/@n8n/chat@${version}/dist/`;
  const page = document.documentElement;
  let widget; // promesse de la fenêtre du chat, créée au premier clic

  const bouton = el('button', { type: 'button', class: 'chat-bouton', 'aria-expanded': 'false', texte: 'Une question\u00a0?', clic: ouvrir });
  document.body.append(bouton);

  // Le bouton s'efface quand un formulaire arrive en bas de l'écran, pour ne couvrir ni un champ ni « Réserver ».
  const enBas = new Set();
  const guetteur = new IntersectionObserver((entrees) => {
    entrees.forEach((e) => (e.isIntersecting ? enBas.add(e.target) : enBas.delete(e.target)));
    bouton.classList.toggle('cachee', enBas.size > 0);
  }, { rootMargin: '-60% 0px 0px 0px' });
  document.querySelectorAll('.panneau').forEach((e) => guetteur.observe(e));

  async function charger() {
    const style = el('link', { rel: 'stylesheet', href: `${CDN}style.css` });
    const styleCharge = new Promise((ok, echec) => { style.onload = ok; style.onerror = echec; });
    document.head.append(style);
    const [{ createChat }] = await Promise.all([import(`${CDN}chat.bundle.es.js`), styleCharge]);

    createChat({
      webhookUrl: webhook,
      mode: 'window',
      loadPreviousSession: false, // rien ne reste sur l'appareil d'une visite à l'autre
      showWelcomeScreen: false,
      defaultLanguage: 'en',
      initialMessages: accueil,
      i18n: { en: { title: 'Une question ?', subtitle: 'Réflexes, rendez-vous, contact', footer: '', getStarted: 'Nouvelle conversation', inputPlaceholder: 'Votre question', closeButtonTooltip: 'Fermer' } },
      // Relu à chaque message : l'assistant ne propose que des créneaux encore libres.
      metadata: {
        get page() { return location.pathname; },
        get creneaux() { return Agenda.creneauxLibres(); },
      },
    });

    const racine = await element('#n8n-chat');
    const fenetre = await element('#n8n-chat .chat-window');
    fenetre.setAttribute('role', 'dialog');
    fenetre.setAttribute('aria-label', 'Assistant Réflexes archaïques');
    fenetre.append(el('button', { type: 'button', class: 'chat-fermer', 'aria-label': 'Fermer le chat', texte: '×', clic: fermer }));
    racine.addEventListener('click', suivreLien);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ouvert()) fermer(); });
    return fenetre;
  }

  // Le widget se dessine juste après createChat : on attend l'élément, 5 secondes au plus.
  async function element(selecteur) {
    for (let essai = 0; essai < 100; essai += 1) {
      const trouve = document.querySelector(selecteur);
      if (trouve) return trouve;
      await new Promise((ok) => { setTimeout(ok, 50); });
    }
    throw new Error(`${selecteur} introuvable`);
  }

  const ouvert = () => bouton.getAttribute('aria-expanded') === 'true';

  // Le bouton d'origine du widget est masqué : le nôtre clique dessus.
  function basculer(oui) {
    if (ouvert() === oui) return;
    document.querySelector('#n8n-chat .chat-window-toggle').click();
    bouton.setAttribute('aria-expanded', String(oui));
    page.classList.toggle('chat-ouvert', oui);
  }

  async function ouvrir() {
    bouton.disabled = true;
    bouton.setAttribute('aria-busy', 'true');
    if (Agenda.etat !== 'pret') Agenda.charger(); // l'assistant aura les créneaux libres avec la première question
    try {
      const fenetre = await (widget ??= charger());
      basculer(true);
      // Au doigt, on laisse lire l'accueil : le clavier ne s'ouvre que si le visiteur touche le champ.
      const cible = matchMedia('(pointer:fine)').matches ? await element('#n8n-chat textarea') : fenetre.querySelector('.chat-fermer');
      setTimeout(() => { if (ouvert()) cible.focus(); }, 50);
    } catch {
      widget = undefined; // chat injoignable : le visiteur garde le formulaire, le SMS et l'e-mail
      location.hash = '#contact';
    } finally {
      bouton.disabled = false;
      bouton.removeAttribute('aria-busy');
    }
  }

  function fermer() {
    basculer(false);
    bouton.focus({ preventScroll: true });
  }

  // Un lien de l'assistant vers la page ferme le chat et y mène. Un créneau ouvre le formulaire déjà rempli.
  function suivreLien(e) {
    const lien = e.target.closest('a[href]');
    if (!lien) return;
    const adresse = decodeURIComponent(lien.getAttribute('href'));
    if (/^(sms|mailto):/.test(adresse)) lien.removeAttribute('target');
    if (!adresse.startsWith('#')) return;
    e.preventDefault();
    fermer();
    if (adresse.startsWith('#creneau=')) Reservation.choisir(adresse.slice(9));
    else document.querySelector(adresse)?.scrollIntoView();
  }
})();
