# Tests

## Ce que le projet exige

Psalm ne mesure pas de taux de couverture. La règle est celle de `CONTRIBUTING.md` :
**chaque comportement ajouté ou corrigé est prouvé par un test qui échoue avant
et passe après.**

- **Vitest** (`src/__tests__/`) : toute logique de `src/lib/`. Cas nominal,
  cas limites (vide, date en bord d'année, valeur manquante) et cas d'erreur.
- **Playwright** (`e2e/`, API simulée) : les parcours utilisateur importants.
  Voir l'agent `e2e-runner`.
- Pas de test d'intégration sur une base de données ici : l'API est un dépôt séparé.

## Test d'abord

1. Écrire le test (ROUGE).
2. Le lancer : il doit échouer.
3. Écrire le minimum pour le faire passer (VERT).
4. Le relancer : il doit passer.
5. Améliorer le code, tests toujours verts.

## Conventions

- Imports **relatifs** dans les tests (`../lib/...`), pas d'alias `@/`.
- Titres `describe` / `it` en français qui décrivent le comportement.
- Un commentaire en tête du fichier dit ce que le test verrouille.
- Données fictives uniquement (`@example.invalid`) ; dates explicites, jamais
  `new Date()` non figée.
- Structure Préparer / Agir / Vérifier.

## Quand un test échoue

Corrige le code, pas le test, sauf si le test est faux. Ne désactive jamais un
test pour obtenir une CI verte.
