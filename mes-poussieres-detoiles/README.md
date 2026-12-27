# Mes Poussières d'Étoiles

Application iPhone et Android de l'école Montessori Poussières d'Étoiles (Les Houches).
Expo SDK 58, React Native, TypeScript, Supabase. Français et anglais.

## Les onglets

| Onglet | Contenu | Accès |
| --- | --- | --- |
| Accueil | Présentation de l'école, infos pratiques, contact | Tout le monde |
| Événements | Événements passés et à venir, journaux de l'école | Événements publics pour tous, journaux et reste après connexion |
| Équipe | Les adultes de l'école | Tout le monde |
| Parents | Agenda, messages privés à l'équipe, documents, compte | Compte accepté par un administrateur |
| Gestion | Demandes de compte, familles, équipe, signalements, import et export | Administrateurs |

## Lancer l'application

```
npm install
npx expo start
```

Sans fichier `.env.local`, l'application démarre en mode démonstration avec des comptes fictifs. L'écran « Se connecter » les liste.

La biométrie, les notifications et le calendrier du téléphone demandent une version de développement (`eas build --profile development`), pas Expo Go.

## Brancher Supabase

1. Créer un projet dans la région Paris (`eu-west-3`).
2. Lancer les fichiers de `supabase/migrations` dans l'ordre. Ne jamais lancer ceux de `supabase/tests` sur ce projet.
3. Dans Authentication, activer la confirmation de l'adresse mail et fixer 10 caractères au minimum pour le mot de passe.
4. Dans les modèles de mail « Confirm signup » et « Reset password », afficher le code avec `{{ .Token }}`. L'application attend un code, pas un lien.
5. Copier `.env.example` en `.env.local` et remplir l'adresse du projet et la clé « publishable ». La clé « secret » ne va jamais dans l'application.
6. Créer son compte dans l'application, puis se nommer administrateur depuis l'éditeur SQL : `select private.bootstrap_admin('adresse@exemple.fr');`

## Vérifier

```
npm run typecheck
npm run lint
npm test
npm run test:db    # PostgreSQL 15 ou plus, base jetable
```

## Règles à garder en tête

- La base contrôle les droits, pas l'application. Tout nouvel accès se teste dans `supabase/tests`.
- Un parent est relié à l'enfant, jamais à l'autre parent. Aucun écran ne montre l'un à l'autre.
- Un journal n'est jamais public : la base refuse. Un lien Canva reste ouvert à toute personne qui l'a, d'où la préférence pour le PDF.
- Les messages se lisent seulement par les fonctions SQL, pour inscrire au journal chaque lecture par la direction.
- Pour ajouter une langue : copier `src/i18n/fr.ts` et la partie française de `src/i18n/pages.ts`, traduire, puis l'ajouter dans `src/i18n/index.tsx`. TypeScript signale les textes oubliés.

## Pas encore fait

- L'envoi des notifications et des mails. La base prépare la file (`public.notifications`), le service d'envoi reste à écrire.
- Les pièces jointes dans les messages, les annonces à toute l'école, la conversation avec les deux parents.
- Les albums photos et le dépôt des papiers administratifs.
- Le code par mail sur un nouveau téléphone, le second facteur des administrateurs, la déconnexion à distance.
- La modification des pages publiques depuis l'application. Elles sont dans `src/i18n/pages.ts`.
