# Agents du dépôt

Les agents de Psalm sont dans `.claude/agents/` et s'appellent par leur nom
simple (sans préfixe `ecc:`) avec l'outil Agent :

| Agent | Rôle | Quand |
|-------|------|-------|
| `code-reviewer` | Relecture générale | Après avoir écrit du code |
| `typescript-reviewer` | Relecture TypeScript | Changement de `.ts` / `.tsx` |
| `react-reviewer` | Relecture React (hooks, rendu, accessibilité) | Changement de composant |
| `rust-reviewer` | Relecture Rust | Changement dans `src-tauri/` |
| `security-reviewer` | Sécurité | Authentification, données des membres, appels API, entrées utilisateur |
| `tdd-guide` | Test d'abord | Nouvelle fonctionnalité ou correctif |
| `e2e-runner` | Tests Playwright | Parcours utilisateur dans `e2e/` |
| `react-build-resolver` | Erreurs de build | `npm run build` échoue |

Pour le déroulé complet d'une fonctionnalité, suis le skill `nouvelle-fonctionnalite`
(et `nouvel-ecran` pour une page).

## Délégation

- Délègue seulement quand la tâche ne tient pas dans un seul contexte ou qu'une
  relecture indépendante apporte quelque chose.
- Lance en parallèle les tâches indépendantes.
- Si tu délègues, tu récupères et intègres les résultats avant de répondre :
  ne termine jamais en « j'attends les agents ».
