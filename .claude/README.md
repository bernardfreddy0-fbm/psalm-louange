# Configuration Claude Code

Agents (`agents/`) et règles (`rules/`) repris de [affaan-m/ecc](https://github.com/affaan-m/ecc) (commit 4adeee6, licence MIT, voir `ECC-LICENSE`).
Sélection adaptée à la stack de Psalm : React + TypeScript (Vite), Rust (Tauri), tests Vitest/Playwright.

## Hooks (`hooks/`, déclarés dans `settings.json`)

Petits scripts Node autonomes, inspirés des hooks d'ECC mais réécrits pour Psalm
(le moteur de hooks d'ECC n'est pas embarqué). Rien n'est écrit hors du dépôt.

| Script | Quand | Effet |
|---|---|---|
| `protection-config.mjs` | avant Edit/Write | refuse de relever `PLAFOND` dans la CI ; demande confirmation avant de toucher à `eslint.config.js`, `tsconfig*.json`, `vitest.config.ts`, `playwright.config.ts` |
| `secrets-avant-commit.mjs` | avant `git commit` | refuse le commit si les lignes indexées contiennent une clé Google/AWS/GitHub/Slack, une clé `sk-…`, une clé privée ou un `.env` |
| `console-log.mjs` | après Edit/Write dans `src/` | signale `console.log` et `debugger` (hors tests) |
| `typecheck-fin.mjs` | fin de réponse | lance `tsc -p tsconfig.app.json --noEmit` si des `.ts`/`.tsx` ont changé (nécessite `npm install`) |

## Skills du projet (`skills/`)

| Skill | Quand |
|---|---|
| `nouvelle-fonctionnalite` | ajouter ou modifier un comportement : logique dans `src/lib/` testée d'abord, appel API, TanStack Query et invalidations, interface, E2E, vérifications |
| `nouvel-ecran` | ajouter une page : fichier de page, route et garde dans `App.tsx`, entrée de menu dans `AppLayout`, états chargement/erreur/vide, tests |
