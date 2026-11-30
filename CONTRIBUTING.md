# Contribuer à Psalm

Merci de vouloir aider ! Toutes les contributions comptent : code, documentation,
traductions, tests, retours d'utilisation.

## Avant de commencer

- Lis le [code de conduite](CODE_OF_CONDUCT.md).
- Pour un changement important, ouvre d'abord une issue pour en discuter.
- Les tâches ouvertes sont listées dans les issues et dans [`ROADMAP.md`](ROADMAP.md).

## Installer le projet

```bash
cp .env.example .env
npm install
npm run dev
```

## Proposer une modification

1. Forke le dépôt et crée une branche depuis `main` (`feat/…`, `fix/…`, `docs/…`).
2. Fais des commits courts et clairs.
3. Vérifie avant d'ouvrir la pull request :
   ```bash
   npm run lint
   npm run test
   npm run build
   ```
4. Ouvre la pull request en décrivant le problème, la solution et comment tu l'as testée.

## Règles du projet

1. **Mesurer, jamais supposer.** Un correctif se prouve par un test qui échoue avant et
   passe après.
2. **Pas de nouvelle dette de lint.** La CI refuse toute PR qui augmente le nombre
   d'avertissements.
3. **Aucun secret ni aucune donnée personnelle dans le dépôt** : pas de clé d'API, pas de
   mot de passe, pas de vraies données de membres, même dans les tests. Utilise des
   données fictives (`example.invalid`).
4. **Respecter les patterns existants** avant d'en introduire de nouveaux.
5. Les imports dans les tests sont relatifs, pas en alias `@/`.

## Signaler un bug

Ouvre une issue avec le modèle « Bug » : étapes pour reproduire, résultat attendu,
résultat obtenu, navigateur et appareil.

## Licence des contributions

En contribuant, tu acceptes que ta contribution soit publiée sous la licence du projet
(GNU AGPL v3 ou ultérieure).
