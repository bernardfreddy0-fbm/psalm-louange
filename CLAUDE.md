# Psalm : consignes pour Claude Code

Psalm est une plateforme libre (AGPL-3.0) de gestion des équipes de louange :
planning, chants, déroulé de service, projection. Réponds et écris (commits,
commentaires, messages d'interface) **en français**.

## Stack

- **Front** : React 19 + TypeScript 5.9, Vite 8, Tailwind CSS 4, React Router 7,
  TanStack Query, Radix UI, Tiptap (éditeur), jsPDF / pdfjs (PDF).
- **Bureau** : Tauri (`src-tauri/`, Rust), dont le pont ProPresenter
  (`src-tauri/src/propresenter.rs`).
- **Tests** : Vitest (`src/__tests__/`), Playwright (`e2e/`, voir `e2e/README.md`).
- L'API est un service séparé, appelé via `VITE_API_URL` (`src/lib/apiClient.ts`).
- **Production** : conteneur Docker (nginx, `Dockerfile`, `nginx.conf`) déployé par
  **Coolify**, plus par Vercel. `/version.json` indique le commit en ligne. La CI
  ne déploie pas : une fusion dans `main` n'est en ligne qu'après le déploiement Coolify.

## Arborescence

- `src/pages/` : écrans ; `src/components/` : composants par domaine (`planning/`,
  `chants/`, `programme/`, `presence/`, `live/`…) et `ui/` pour les primitives.
- `src/lib/` : logique métier pure et testable (absences, planning, PDF, ICS…).
  Mets-y la logique, pas dans les composants.
- `src/contexts/` (authentification, thème), `src/hooks/`.
- `docs/design-system.md` : couleurs, typographie, composants. À respecter pour toute UI.

## Commandes

```bash
cp .env.example .env && npm install
npm run dev        # localhost:5173
npm run lint
npm run test       # Vitest
npm run build      # tsc -b + vite build
npm run e2e        # Playwright (build + preview sur :4173)
```

Avant de considérer une tâche finie : `npm run lint`, `npm run test`, `npm run build`.

## Règles du projet (voir CONTRIBUTING.md)

1. **Mesurer, jamais supposer.** Un correctif se prouve par un test qui échoue
   avant et passe après.
2. **Pas de nouvelle dette de lint.** La CI plafonne le nombre de problèmes ESLint
   (`PLAFOND` dans `.github/workflows/ci.yml`). Ne jamais relever ce plafond ;
   le baisser dans la même PR si tu corriges des avertissements.
3. **Aucun secret ni donnée personnelle** dans le dépôt, y compris dans les tests :
   données fictives uniquement (`example.invalid`).
4. **Les variables `VITE_*` finissent en clair dans le bundle public** : jamais de
   clé d'API côté front (la CI rejette toute clé Google dans `dist/`). Les appels
   à des services tiers passent par l'API.
5. **Respecter les patterns existants** avant d'en introduire de nouveaux.
6. Dans les tests, imports **relatifs**, pas d'alias `@/`.
7. Le test de contrat (`npm run e2e:contract`) interroge l'API réelle **en lecture
   seule** ; ne le lance pas sans raison et n'y ajoute jamais d'écriture.

## Outils Claude Code du dépôt

Pour toute nouvelle fonctionnalité, suis le skill `nouvelle-fonctionnalite` ;
pour un nouvel écran, `nouvel-ecran` (dans `.claude/skills/`).


`.claude/agents/` et `.claude/rules/` (repris d'ECC, voir `.claude/README.md`) :
agents de revue `typescript-reviewer`, `react-reviewer`, `rust-reviewer`,
`security-reviewer`, `code-reviewer`, plus `tdd-guide`, `e2e-runner` et
`react-build-resolver`. Des hooks (`.claude/settings.json`) bloquent
les secrets au commit, la hausse du plafond de lint, signalent les `console.log`
et lancent `tsc` en fin de réponse : corrige ce qu'ils remontent. En cas de conflit, **ce fichier et CONTRIBUTING.md
priment** sur les règles génériques d'ECC.
