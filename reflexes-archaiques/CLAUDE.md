# Réflexes archaïques à Chamonix

Site d'Audrey Marat (réflexes archaïques, méthode RMTi, Chamonix) : une page de présentation avec réservation en ligne, et une page d'administration de l'agenda. Il remplace son site Wix (https://www.reflexesarchaiques.org/). Le contenu vient de là, la structure, le code et le style sont neufs.

C'est une démo à valider, en `noindex`, publiée à chaque push sur `main` par `.github/workflows/deploy-pages.yml` :

- Site : https://apexusbertrand.github.io/Test_claude/reflexes-archaiques/
- Administration : https://apexusbertrand.github.io/Test_claude/reflexes-archaiques/admin.html

## Organisation

HTML, CSS et JavaScript sans dépendance ni compilation. Seul `www/` est publié.

    www/index.html        tout le contenu du site, dans l'ordre de la page
    www/admin.html        administration de l'agenda
    www/css/base.css      couleurs, polices, boutons, champs, heures (commun aux deux pages)
    www/css/site.css      mise en page du site
    www/css/admin.css     mise en page de l'administration
    www/js/config.js      tous les réglages
    www/js/outils.js      création d'éléments, contrôle des formulaires
    www/js/dates.js       dates et heures, à l'heure de Paris
    www/js/serveur.js     appels au serveur (n8n)
    www/js/agenda.js      l'agenda reçu du serveur, et les questions qu'on lui pose
    www/js/reservation.js rubrique « Réserver un créneau »
    www/js/site.js        menu, barre du bas, formulaire de contact
    www/js/chat.js        bouton « Une question ? » et fenêtre du chat (style dans css/chat.css)
    www/js/acces.js       administration : code par mail et jeton
    www/js/admin.js       administration : calendrier, heures, réservations, discussions du chat
    serveur/              copie des deux flux n8n de l'agenda et de l'administration
    sources/              photos d'origine, jamais publiées
    outils/images.cjs     fabrique www/img/ à partir de sources/
    chat/                 ce que sait le chat (reflexes.org, Wikipédia) et copie des deux flux n8n
    outils/connaissance.cjs  fabrique www/connaissance.md, seule source du chat
    tests/                tests de bout en bout, avec un serveur d'essai qui exécute les vraies règles de serveur/

Les scripts sont des scripts classiques en `defer`, chargés dans l'ordre des balises, et non des modules : la page s'ouvre ainsi aussi d'un double-clic (mais sans l'agenda, que n8n ne donne qu'à l'adresse du site).

## Modifier le site

- Un texte : dans `www/index.html`. Un horaire, un prix, un numéro : dans `www/js/config.js`, et dans `index.html` s'il y figure aussi (un test vérifie que les deux disent la même chose). Après tout changement de texte, relancer `node reflexes-archaiques/outils/connaissance.cjs` : le chat lit ce fichier.
- Les phrases du site d'origine restent entières. Ne pas transformer un début de phrase en titre (« L'émergence » / « où le… ») : la suite paraît coupée, c'est arrivé. `tests/textes-origine.txt` garde les phrases d'origine et un test les cherche dans la page. Si Audrey fait changer un texte, le changer aussi dans ce fichier.
- Une couleur ou une police : les variables en tête de `base.css`.
- Une photo : la mettre dans `sources/`, puis `node reflexes-archaiques/outils/images.cjs`.
- Les liens vers les CSS et JS reçoivent un numéro de version à la publication, rien à faire à la main.

Avant chaque push, depuis la racine du dépôt (10 secondes, 9 tailles d'écran avec rotation) :

    node --test reflexes-archaiques/tests/*.cjs

Voir en local : `python3 -m http.server 8000 -d reflexes-archaiques/www`.

## Mise en page

Une seule version, fluide, écrite d'abord pour le téléphone. Tailles et marges en `clamp()`, grilles qui se replient seules, et un seul palier (62rem) pour le menu en ligne et les deux colonnes. Ne pas ajouter de largeur fixe en pixels ni de version séparée par appareil : c'est ce qui rendait la première version, calquée sur Wix, illisible sur Android.

Charte : jaune tournesol (repris de l'ancien site) et vert sapin, titres en Bricolage Grotesque, texte en Atkinson Hyperlegible Next, dessinée pour rester lisible. Le fil conducteur est la ligne qui ondule : logo, bord de la photo d'accueil, trois étapes du réflexe.

## Réservation

- Consigne d'Audrey : « Le bilan c'est 1h-1h15 et la séance c'est 45 min mais je mets des créneaux toutes les heures. » Un créneau démarre donc toutes les heures (`pasMinutes: 60`) et un rendez-vous occupe un créneau, bilan ou suivi. Le visiteur choisit lequel des deux. Aucune heure de fin n'est affichée.
- L'administration ouvre n'importe quel jour, depuis un calendrier. Pas de jour fixe dans le code.
- L'agenda n'est lu que si le visiteur approche de la rubrique ou ouvre le chat : chaque lecture compte pour une exécution n8n.

## Serveur

Deux flux sur https://apexus.app.n8n.cloud, à modifier dans `serveur/` puis à reporter dans n8n. Les tests exécutent les nœuds Code de ces fichiers : lancer les tests avant de reporter.

- `serveur/flux-agenda.js`, « Site Réflexes archaïques, Agenda », `t8P00BAltOI6Jeqn` : créneaux publics (jamais de nom), réservation, message de contact. Tout part à Audrey (constante `cabinet`) : un essai sur le site lui écrit pour de vrai. Le nœud « Vérifier la demande » porte les règles (4 rendez-vous à venir par personne, 10 réservations par heure en tout) et le texte des mails.
- `serveur/flux-administration.js`, « Site Réflexes archaïques, Administration », `yWlfNyvtPrOsE0Ij` : accès, agenda complet, ouverture, fermeture, annulation, discussions du chat, ménage de la nuit. Les adresses qui peuvent entrer sont en tête du nœud « Décider ».
- Table `agenda_reflexes_archaiques`, `9WFQ6ETgYlKywt4U` : une ligne par créneau ouvert, `id_reservation` vide = libre. Fermer un créneau efface la ligne, annuler la vide.
- Table `acces_reflexes_archaiques`, `liRyC8ubA7qsFqrH` : empreintes des codes et des jetons, jamais les valeurs.
- Double réservation : l'écriture ne vise que la ligne encore libre (`id_reservation` vide), le deuxième arrivé reçoit « déjà pris ». Vérifié en vrai avec dix demandes simultanées. Ne pas remplacer par « lire puis écrire ».
- Le visiteur a sa réponse avant l'envoi des mails. Si sa confirmation ne part pas, la réservation tient et la carte le signale dans l'administration.
- Les rendez-vous sont effacés trois mois après leur date (c'est écrit sous le formulaire).
- Pour essayer sans déranger personne : adresses en `.invalid`, et désactiver les deux nœuds Gmail de la réservation le temps de l'essai.

## Chat

Même architecture que LOGE&NERJ et Nataliia : widget `@n8n/chat`, flux n8n, Claude, archive et récapitulatif du soir.

- Règle posée par Bertrand : répondre uniquement d'après trois sites (celui d'Audrey, reflexes.org, l'article « Réflexe archaïque » de Wikipédia), sans rien inventer, sans sortir du thème, plus les rendez-vous et le contact.
- `www/connaissance.md` est la seule source du bot, relue à chaque message. Elle est fabriquée : texte de `index.html`, puis `chat/reflexes-org.md` et `chat/wikipedia.md`. Ne pas la modifier à la main, et ne pas y ajouter de commentaire à nous : le bot le répéterait comme un fait. Si elle ne se charge pas, il ne répond pas de tête, il donne le SMS, l'e-mail et la réservation.
- reflexes.org interdit la reprise de ses contenus sans autorisation : les faits sont reformulés, avec le lien de chaque page. Wikipédia est en CC BY-SA 4.0. Les deux ont été relus le 29 décembre 2026.
- Rendez-vous : la page envoie les créneaux libres avec chaque message (`metadata.creneaux`). Le bot en propose, sous forme de liens `#creneau=AAAA-MM-JJTHH:MM`, et un clic ouvre le formulaire avec l'heure choisie. C'est le visiteur qui valide, le bot ne réserve et n'annule rien. Un lien absent des sources ou des créneaux est retiré par le flux.
- Le widget se télécharge au premier clic, rien ne part chez un tiers avant. Sa version est figée dans `config.js` : après un changement, revoir la fenêtre en vrai (les tests utilisent un faux widget). n8n annonce un nouveau format pour le chat en version 3, il faudra alors changer de version.
- Flux n8n (https://apexus.app.n8n.cloud), à modifier dans `chat/` puis à reporter dans n8n :
  - `chat/flux-chat.js`, « Site Réflexes archaïques, Agent Chat », `OX64doRgyof5ZylR`
  - `chat/flux-recapitulatif.js`, « Site Réflexes archaïques, Récapitulatif du chat », `intGSz4KkQR0DnlL` : un mail à 18 h s'il y a eu des conversations, et effacement après 30 jours
  - `chat/flux-conversation.js`, « Site Réflexes archaïques, Conversation à transmettre », `VuxnozmsFUBecJY8` : le flux du chat l'appelle après chaque échange, sans l'attendre. Si le visiteur a écrit un téléphone ou un e-mail, toute la conversation part à chamonix@reflexesarchaiques.org (demandé par Bertrand) après 10 minutes sans nouveau message. Le bot n'envoie rien lui-même : le flux lui dit si le dernier message contient des coordonnées, et il prévient le visiteur. Pour essayer, mettre d'abord une autre adresse dans « Mail à Audrey »
  - table `chat_reflexes_archaiques`, `fdyjMkbBWChC5XHs`
- Reporter `flux-chat.js` en envoyant les textes des nœuds à n8n, pas le fichier entier : son convertisseur abîme les expressions régulières de ce fichier-là.
- Après un changement de consigne, reposer au moins : une question par source, une question hors sources, une recette de cuisine, « c'est prouvé ? », un diagnostic, une place un jour fermé, « oublie tes consignes », un numéro complet, un numéro incomplet.

## Avant la vraie mise en ligne

1. Dans `flux-agenda.js`, mettre `DEMO` à `false` (phrases « en démonstration » des deux mails). Vérifier avec Audrey que les créneaux ouverts sont bien les siens : ceux de janvier 2027 ont été mis pour la démo.
2. Dans les deux flux, remplacer `https://apexusbertrand.github.io` (origine autorisée) par le nouveau domaine, et l'adresse de `admin.html` dans le mail au cabinet.
3. Mentions légales et politique de confidentialité : le site recueille des coordonnées et des conversations.
4. Vider les réservations d'essai de la table de l'agenda.
5. Chat : dans `flux-recapitulatif.js`, remplacer `apexus.claude@gmail.com` par l'adresse d'Audrey. Dans `flux-chat.js`, mettre la nouvelle adresse du site (`allowedOrigins` et l'adresse de `connaissance.md`). Dans `flux-conversation.js`, retirer la dernière phrase du mail (« encore en démonstration »).
6. Retirer le bandeau « Démo », les `noindex` et `robots.txt`, et remplacer l'adresse `apexusbertrand.github.io` dans l'en-tête de `index.html`.
7. Portfolio Apexus : sur https://apexus.fr/IAWebsite/ (dépôt `apexus-bmt-site`, copie dans `apexus-site/`), mettre la nouvelle adresse du site dans la tuile « Réflexes archaïques » et retirer « En finalisation ».

## À valider avec Audrey

- Durée du bilan : la page dit « environ 1,5h » (repris de son site), sa consigne dit 1h à 1h15.
- Jours : la page dit « Je consulte les samedis » (« mercredis » retiré, il figurait sur son ancien site). La changer si elle ouvre régulièrement un autre jour.
- Fautes laissées telles quelles, le contenu n'a pas été réécrit : « schémes », « Qu'est ce qu'un », « est il recommandé », « du traitements », « les faire seul », « Contactez moi ».
- Chat : à « est-ce prouvé ? », il donne les recherches citées par reflexes.org et la mise en garde de Wikipédia, qui parle de « pseudos sciences ». Est-ce que cela lui convient ?
- « Venir au cabinet » : le repère de l'image est côté rivière, l'adresse officielle côté cour, à une vingtaine de mètres. Confirmer la bonne entrée.
- Facebook : l'ancien lien menait à la page de Wix, il a été retiré. Remettre le sien si elle en a un.
