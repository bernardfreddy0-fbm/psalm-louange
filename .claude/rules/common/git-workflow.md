# Git

## Messages de commit

En français, comme l'historique du dépôt : une première ligne courte qui dit ce
qui change (« Absences : refuser une date de fin antérieure au début »), puis si
besoin un paragraphe qui explique pourquoi. Pas de préfixe imposé (`feat:`,
`fix:`…). Les lignes de signature que l'outil ajoute (`Co-Authored-By`…) sont
conservées.

## Branches et pull requests

- Branche depuis `main` : `feat/…`, `fix/…`, `docs/…` (`CONTRIBUTING.md`).
- Avant d'ouvrir une PR : `npm run lint`, `npm run test`, `npm run build`.
- Remplis le modèle `.github/PULL_REQUEST_TEMPLATE.md` : ce que change la PR,
  comment elle a été testée, vérifications. Lis tout le diff
  (`git diff main...HEAD`), pas seulement le dernier commit.
- Pousse avec `git push -u origin <branche>` pour une nouvelle branche.
