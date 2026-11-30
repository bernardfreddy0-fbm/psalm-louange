---
name: nouvelle-fonctionnalite
description: Parcours standard pour ajouter ou modifier une fonctionnalité de Psalm (logique métier, API, interface, tests). À utiliser dès qu'on demande d'ajouter, d'étendre ou de corriger un comportement de l'application, avant d'écrire du code.
---

# Ajouter une fonctionnalité à Psalm

Suis ces étapes dans l'ordre. Ne saute pas les tests : la règle n° 1 du projet
est « mesurer, jamais supposer ».

## 1. Comprendre avant de coder

- Reformule le besoin en une ou deux phrases : qui (rôle : `responsable_louange`,
  `pasteur`, `projectionniste`, membre…), fait quoi, sur quel écran.
- Cherche l'existant : `src/lib/` (logique), `src/lib/api.ts` (appels API),
  `src/components/<domaine>/`, `src/pages/`. Beaucoup de fonctions existent déjà
  (dates locales, libellés de service, absences, équité…). Réutilise-les.
- Vérifie que la fonctionnalité ne touche pas un **module en sommeil** (Live,
  AEFV/vidéo, Prédications, Conducteur ; voir le commentaire en tête de
  `src/App.tsx`). Ne le rebranche pas sans demande explicite.
- Si l'API ne fournit pas la donnée nécessaire, **arrête-toi et signale-le** :
  l'API est un dépôt séparé. N'invente pas d'endpoint.
- Besoin flou ou plusieurs approches possibles : propose-les et demande avant de coder.

## 2. Logique métier dans `src/lib/`, test d'abord

Toute règle de calcul (filtrage, tri, dates, conflits, droits…) va dans une
fonction **pure** de `src/lib/<nom>.ts`, pas dans un composant.

1. Écris d'abord le test dans `src/__tests__/<nom>.test.ts` :
   - imports **relatifs** (`../lib/<nom>`), jamais `@/` ;
   - en tête, un commentaire qui explique le comportement ou le bug verrouillé ;
   - `describe` / `it` en français, décrivant le comportement attendu ;
   - données fictives uniquement (`@example.invalid`, prénoms inventés) ;
   - dates explicites (`'2026-10-04'`), jamais `new Date()` sans la figer.
2. Lance `npx vitest run src/__tests__/<nom>.test.ts` : il doit **échouer**.
3. Implémente le minimum pour le faire passer, puis relance.

Modèle : `src/__tests__/libelleService.test.ts`.

## 3. Accès à l'API

- Ajoute la fonction dans `src/lib/api.ts`, à côté de son domaine, avec
  `apiFetch<T>(chemin, { method, json })` de `src/lib/apiClient.ts`.
  Ne fais jamais de `fetch` direct : `apiFetch` gère jetons, rafraîchissement et erreurs.
- Type la réponse brute de l'API et convertis-la vers le type de l'application
  (voir `getEvents` qui transforme `/planning`).
- Aucune clé d'API côté front : tout service tiers passe par l'API Psalm.

## 4. Données dans les composants (TanStack Query)

- Lecture : `useQuery({ queryKey: [...], queryFn })`. Réutilise les clés
  existantes pour une même donnée (`['full-planning']`, `['sundays', annee]`…).
- Écriture : `useMutation`, puis invalide **toutes** les vues concernées.
  Pour les services, appelle `invaliderServices(qc)` (`src/lib/invaliderServices.ts`) ;
  pour les membres, `invaliderMembres(qc)`. Si tu crées une nouvelle clé pour
  une donnée déjà lue ailleurs, ajoute-la à ces fonctions plutôt que dans l'appelant.
- Retours utilisateur : `toast.success(...)` / `toast({ title, variant: 'error' })`
  depuis `@/components/ui/toast` ; confirmation destructive avec `useConfirm()`
  de `@/components/ui/ConfirmDialog`.

## 5. Interface

- Composant dans `src/components/<domaine>/` ; nouvelle page : skill `nouvel-ecran`.
- Respecte `docs/design-system.md` : utilise les classes à jetons (`bg-card`,
  `text-foreground`, `text-muted-foreground`, `border-border`, `bg-primary`),
  jamais de couleurs en dur. Vérifie le **thème sombre**.
- Mobile d'abord : rien ne doit dépendre du survol, cibles tactiles suffisantes.
- Accessibilité : vrais `<button>` / `<a>`, `aria-label` sur les boutons-icônes,
  libellés reliés aux champs, fenêtres fermables avec Échap (`Fenetre`).
- Textes en français, simples, pour des bénévoles non techniciens.
- Restriction d'accès : réutilise `hasPermission(action)` / `hasRole` du
  contexte d'authentification, comme les écrans existants.

## 6. Test E2E si le parcours compte

Pour un parcours utilisateur important (créer, modifier, supprimer, naviguer) :
ajoute `e2e/<parcours>.spec.ts` avec `setupAuthenticatedPage(page, ROUTES)`
de `e2e/fixtures/mockApi.ts` et des réponses API simulées. Cherche les éléments
par rôle et nom (`getByRole('button', { name: … })`). Modèle : `e2e/membres.spec.ts`.
Ne touche jamais à `e2e/contract.spec.ts` pour écrire dans l'API réelle.

## 7. Vérifier avant de dire « fini »

```bash
npm run lint
npm run test
npm run build
```

- Le nombre de problèmes ESLint ne doit pas augmenter (`PLAFOND` dans
  `.github/workflows/ci.yml`) ; si tu en corriges, baisse le plafond.
- Si l'interface a changé, lance l'app (`npm run dev`) ou `npm run e2e` et
  vérifie l'écran, en clair et en sombre, sur mobile et ordinateur.
- Résume : ce qui a changé, les tests ajoutés, ce qui n'a pas pu être vérifié.
