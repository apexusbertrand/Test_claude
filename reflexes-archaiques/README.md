# Réflexes archaïques à Chamonix

Reprise du site reflexesarchaiques.org (Audrey Marat), avec une rubrique de réservation en plus. Version 1, démo.

HTML, CSS et JavaScript sans dépendance ni compilation.

## Voir la démo

En ligne, déployée à chaque push sur `main` par `.github/workflows/deploy-pages.yml` :

- Site et réservation : https://apexusbertrand.github.io/Test_claude/reflexes-archaiques/
- Administration : https://apexusbertrand.github.io/Test_claude/reflexes-archaiques/admin.html

En local, ouvrir `index.html` dans un navigateur, ou :

    cd reflexes-archaiques
    python3 -m http.server 8000

- Site et réservation : http://localhost:8000
- Administration : http://localhost:8000/admin.html

Garder les deux pages ouvertes côte à côte dans le même navigateur : une réservation apparaît aussitôt dans l'administration, et un créneau ouvert ou fermé change aussitôt sur le site.

## Ce que fait la v1

Côté visiteur : choisir un mercredi, choisir une heure (créneaux de 30 minutes), laisser prénom, nom, e-mail et téléphone, valider. Le créneau n'est plus réservable ensuite.

Côté administrateur : ouvrir ou fermer chaque demi-heure, ouvrir une matinée ou un après-midi, recopier les mêmes heures sur les dates suivantes, voir et annuler les réservations.

Au premier lancement, les 4 prochains mercredis sont ouverts de 9h à 12h et de 14h à 17h. Ces heures sont un exemple.

## Réglages

Tout est dans `js/config.js` : jours proposés (ajouter `6` pour les samedis), durée, plages horaires, adresse de l'administrateur, envoi du mail.

## Ce qui manque avant une vraie mise en ligne

1. Une base partagée. L'agenda est gardé dans le navigateur (`localStorage`) : une réservation faite sur un autre appareil n'arrive pas chez l'administrateur. Seules `lire()` et `ecrire()` dans `js/creneaux.js` touchent au stockage. Avec une vraie base, le refus d'une double réservation doit être fait côté serveur.
2. L'envoi du mail. Tant que `webhookMail` est vide, le mail est affiché à l'écran et le visiteur peut l'envoyer depuis sa messagerie. Une fois l'URL d'un webhook renseignée (n8n par exemple), chaque réservation et chaque message de contact y est envoyé en POST :

       { "type": "reservation", "destinataire": "...", "repondreA": "...", "sujet": "...", "texte": "...", "donnees": { "creneau": "2027-01-06T09:30", "prenom": "...", "nom": "...", "email": "...", "telephone": "..." } }

   Le webhook doit fixer lui-même le destinataire et ne pas reprendre celui du message, sinon n'importe qui pourrait s'en servir pour envoyer des mails. Il doit aussi autoriser l'origine du site (CORS).
3. Un mot de passe sur `admin.html`.
4. Mentions légales et politique de confidentialité, puisque le site recueille des coordonnées.
5. Retirer `noindex` (`index.html`) et le blocage de `robots.txt`.

## Écarts avec le site d'origine

- Police des titres : l'original utilise une Baskerville de Monotype dont la licence passe par Wix. Elle est remplacée par Baskervville (licence libre, voir `fonts/`), réglée pour garder les mêmes largeurs et les mêmes coupures de ligne. Les deux autres polices, Wix Madefor Display et Playfair Display, sont les mêmes que sur l'original.
- Mise en page sur téléphone et tablette (moins de 980 px) : l'original fige une page de 320 px et l'agrandit, ce qui donne un texte énorme et des lignes très courtes. Elle est refaite à la largeur réelle de l'écran, avec les mêmes contenus, couleurs et photos. Le grand vide noir avant le pied de page disparaît aussi.
- La bulle « Contactez-nous » ouvrait la messagerie instantanée de Wix. Elle mène au formulaire de contact.
- Boutons Phone et Email sur téléphone : les liens étaient vides, ils utilisent maintenant le numéro et l'adresse du site.
- Ajouts : la rubrique « Réserver un créneau », sa bulle et son entrée dans le menu du téléphone.

Laissés comme sur l'original : le lien Facebook, qui pointe vers la page de Wix (https://www.facebook.com/wix), et la mention « Créé avec Wix.com » du pied de page.
