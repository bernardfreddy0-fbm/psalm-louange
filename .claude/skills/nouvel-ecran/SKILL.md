---
name: nouvel-ecran
description: Ajouter une nouvelle page (écran) à Psalm, avec sa route, ses droits d'accès, son entrée de menu, ses données et ses états de chargement, d'erreur et vide. À utiliser quand une fonctionnalité demande un nouvel écran ou une nouvelle URL.
---

# Ajouter un écran à Psalm

Pour la logique métier, l'API et les tests, suis aussi le skill
`nouvelle-fonctionnalite`. Celui-ci couvre ce qui est propre à une page.

## 1. Vérifier qu'il faut vraiment une page

Psalm a fusionné plusieurs écrans (Disponibilités dans Mon planning, Feuille de
chants dans Chants & Projection, Départements et Permissions dans Accès et rôles).
Avant de créer une page, demande-toi si un **onglet** ou un **panneau** d'un écran
existant suffit (voir les onglets de `src/pages/ConfigurationPage.tsx`).

## 2. Le fichier de page

`src/pages/<Nom>Page.tsx`, export **par défaut** (obligatoire pour `lazy()`).
La page assemble ; la logique va dans `src/lib/`, les morceaux d'interface dans
`src/components/<domaine>/`.

```tsx
import { useQuery } from '@tanstack/react-query';
import { getQuelqueChose } from '@/lib/api';

export default function NomPage() {
  const { data = [], isLoading, isError } = useQuery({
    queryKey: ['quelque-chose'],
    queryFn: getQuelqueChose,
  });

  return (
    <div>
      <div className="mb-5">
        <h1 className="text-lg font-bold text-foreground">Titre de l'écran</h1>
        <p className="text-xs text-muted-foreground mt-0.5">À quoi sert cet écran</p>
      </div>
      {isLoading ? (
        <div className="h-32 bg-muted rounded-2xl animate-pulse" />
      ) : isError ? (
        <p className="text-sm text-destructive">Impossible de charger les données. Réessaie dans un instant.</p>
      ) : data.length === 0 ? (
        <p className="text-sm text-muted-foreground">Rien pour l'instant.</p>
      ) : (
        /* contenu */ null
      )}
    </div>
  );
}
```

Prévois toujours les quatre états : chargement, erreur, vide, contenu.
`AppLayout` fournit déjà la marge, l'en-tête et la navigation : n'en ajoute pas.

## 3. La route dans `src/App.tsx`

1. Ajoute le `lazy()` avec les autres :
   `const NomPage = lazy(() => import('@/pages/NomPage'));`
2. Ajoute la route **à l'intérieur** de la route protégée par `AppLayout`,
   avec une URL en français en kebab-case (`/mon-ecran`), enveloppée comme
   les autres :

```tsx
<Route path="mon-ecran" element={
  <RequirePermission action="planning_edit">
    <ErrorBoundary pageName="Mon écran"><Suspense fallback={<PageLoader />}><NomPage /></Suspense></ErrorBoundary>
  </RequirePermission>
} />
```

3. Choisis le bon garde :
   - aucun : tout membre connecté ;
   - `RequireRole roles={[...]}` : réservé à des rôles (`dev` est toujours ajouté) ;
   - `RequirePermission action="..."` : réservé à une permission
     (`planning_edit`, `config_edit`, `members_manage`…). À préférer pour
     l'administration, car les permissions se règlent dans « Accès et rôles ».
   Le garde côté front n'est qu'un confort : l'API doit aussi refuser.
4. Si l'écran remplace une ancienne URL, garde l'ancienne avec
   `<Navigate to="/nouvelle" replace />` pour ne casser aucun lien.

## 4. L'entrée de menu dans `src/components/AppLayout.tsx`

- Menu latéral : ajoute `{ to, icon, label }` dans la bonne section
  (Principal, Mon équipe, Culte, Administration, Mon compte), avec une icône
  `lucide-react`. Conditionne l'entrée avec le **même** rôle ou la même
  permission que la route, sinon des membres verront un lien qui les renvoie
  à l'accueil.
- Barre du bas (mobile) : elle est volontairement limitée à quelques entrées ;
  n'y ajoute l'écran que s'il sert presque chaque semaine.

## 5. Interface

- Jetons du design system (`docs/design-system.md`) : `bg-card`, `border-border`,
  `text-foreground`, `text-muted-foreground`, `bg-primary text-primary-foreground`,
  `text-destructive`. Jamais de couleur hexadécimale en dur : le thème sombre
  et les thèmes de la plateforme en dépendent.
- Mobile d'abord : listes en une colonne, grilles avec `sm:` / `lg:`, pas
  d'action visible uniquement au survol, `overflow-x-auto` pour les tableaux.
- Fenêtres et dialogues : `Fenetre` (`@/components/ui/Fenetre`), confirmations
  avec `useConfirm()`, retours avec `toast`.
- Un seul `<h1>` par page ; boutons-icônes avec `aria-label`.

## 6. Tests

- Logique de la page : tests Vitest dans `src/__tests__/` (voir `nouvelle-fonctionnalite`).
- Ajoute `e2e/<ecran>.spec.ts` : la page s'ouvre via son URL avec
  `setupAuthenticatedPage(page, ROUTES)`, affiche son contenu à partir des
  réponses simulées, et un membre sans le droit est renvoyé à l'accueil.
  Modèle : `e2e/membres.spec.ts`.

## 7. Vérifier

```bash
npm run lint
npm run test
npm run build
npm run e2e
```

Puis ouvre l'écran (`npm run dev`, `/mon-ecran`) et contrôle : clair et sombre,
largeur téléphone et ordinateur, navigation au clavier, lien présent dans le
menu pour les bons rôles seulement.
