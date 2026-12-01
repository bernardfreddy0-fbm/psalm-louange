# Déroulé de développement

Le parcours détaillé est dans le skill `nouvelle-fonctionnalite` (et
`nouvel-ecran` pour une page). En résumé :

1. **Chercher l'existant** : `src/lib/`, `src/lib/api.ts`, `src/components/<domaine>/`.
   Réutilise avant d'écrire, et préfère une dépendance déjà présente dans
   `package.json` à une nouvelle. Une nouvelle dépendance se justifie dans la PR.
2. **Clarifier** : besoin flou ou plusieurs approches, propose-les et demande.
   Une donnée que l'API ne fournit pas se signale (l'API est un dépôt séparé).
3. **Test d'abord** : un test Vitest qui échoue, puis le code (agent `tdd-guide`).
4. **Relire** : agent `code-reviewer`, et `security-reviewer` dès que
   l'authentification, les données des membres ou l'API sont touchées.
5. **Vérifier** : `npm run lint`, `npm run test`, `npm run build`
   (et `npm run e2e` si un parcours a changé).
6. **Commiter et pousser** : voir `git-workflow.md`.
