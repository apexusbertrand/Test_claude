// Échanges avec le serveur : des flux n8n (copies dans serveur/, mode d'emploi dans CLAUDE.md).
const Serveur = {
  // Ne lève jamais d'erreur : renvoie la réponse, ou { erreur }, 'reseau' si le serveur ne répond pas.
  async appeler(chemin, corps) {
    const envoi = corps && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) };
    try {
      const reponse = await fetch(`${CONFIG.serveur}/${chemin}`, { ...envoi, signal: AbortSignal.timeout(15000) });
      const json = await reponse.json();
      return reponse.ok ? json : { erreur: json.erreur ?? 'reseau' };
    } catch {
      return { erreur: 'reseau' };
    }
  },
};
