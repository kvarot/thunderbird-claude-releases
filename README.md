# Rédiger avec Claude

Plugin Thunderbird : prépare une réponse dans ton style, boîte par boîte. Il n'envoie jamais de mail.

## Installer

1. `npm run construire` fabrique `dist/rediger-avec-claude-<version>.xpi`.
2. Thunderbird : menu, Modules complémentaires et thèmes, roue dentée, « Installer un module depuis un fichier ».
3. Réglages du plugin : clé API, « Enregistrer et tester », puis cocher les boîtes autorisées.
4. Pour chaque boîte : « Apprendre mon style », décocher les mails sensibles, envoyer, relire et enregistrer la fiche.

## Publier une version

Changer le numéro dans `manifest.json` et `package.json`, faire le commit, puis `npm run publier`. Les tests passent d'abord, puis le `.xpi` et `updates.json` partent dans le dépôt public `kvarot/thunderbird-claude-releases`. Thunderbird installe ensuite la mise à jour tout seul.

## Données

- Rien ne part avant un clic sur « Résumer », « Rédiger » ou « Envoyer à Claude ».
- Une boîte non cochée ne peut rien envoyer (`src/assistant.js`).
- Les pièces jointes ne sont jamais envoyées.
- Le plugin ne détecte pas les informations de patients : c'est à toi de ne pas cliquer.
- La clé API est gardée en clair dans le profil Thunderbird.

## Tester

- `npm test` : fonctions, blocage par boîte, erreurs de l'API.
- `node outils/essai-mise-a-jour.mjs` : une vieille version se remplace seule et garde ses réglages.
- `node outils/essai-thunderbird.mjs` : parcours complet dans un Thunderbird sans fenêtre, avec un profil jetable, des mails inventés et un faux serveur Claude.
