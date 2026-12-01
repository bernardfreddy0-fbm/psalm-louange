# IA-TACHES — équipe Psalm

Règles : une seule tâche par nuit, la première non cochée ; une branche `ia/psalm/AAAA-MM-JJ` ; une PR en brouillon ;
`npm run lint`, `npm test` et `npm run build` verts avant la PR. Dépôt PUBLIC : aucune donnée de membre, aucun nom réel,
aucun secret, aucune info interne. Jamais de fusion, jamais de déploiement.

## Maintenance (en continu)

- [ ] **M1. Failles de dépendances** — `npm audit` signale 27 failles (1 critique : `cross-spawn`, 11 hautes dont `vite`, `react-router`, `zod`).
      Appliquer les correctifs **sans changement de version majeure** (`npm audit fix`, pas `--force`), vérifier tests + build, lister dans la PR ce qui reste.
- [ ] **M2. Dépendances en retard** — 28 paquets ont une version plus récente. Mettre à jour uniquement les mises à jour mineures/correctives, un lot par PR.
- [ ] **M3. Avertissements du lint et de TypeScript** — corriger ceux qui sont simples, sans changer le comportement.
- [ ] **M4. Tests unitaires manquants** — 2 fichiers de test unitaire pour ~200 fichiers source (les 17 scénarios Playwright de `e2e/` couvrent déjà les parcours). Ajouter des tests unitaires aux fonctions utilitaires de `src/` (dates, formats, calculs), sans toucher au code testé.
- [ ] **M5. TODO/FIXME** — 2 marqueurs dans le code : les traiter ou les expliquer dans la PR.
- [ ] **M6. Types `any`** — 2 fichiers de `src/` en utilisent : les remplacer par des types précis.
- [ ] **M7. Hors ligne (`public/sw.js`)** — vérifier que le cache du service worker change de version à chaque build, pour que les membres ne restent pas sur une ancienne version. Rapport dans la PR, correction seulement si simple.
- [ ] **M8. README anglais** — aligner `README.en.md` sur `README.md` (le français fait foi).

## Qualité (une PR par point, comportement inchangé)

- [ ] **Q1. Accessibilité** — étendre le test `e2e/accessibilite-planning.spec.ts` aux autres pages principales (connexion, membres, programme) et lister les défauts trouvés ; corriger seulement les simples (textes alternatifs, libellés de boutons, contrastes).
- [ ] **Q2. Gros fichiers** — `AccesPage.tsx` (1 460 lignes), `ProgrammePage.tsx` (1 449), `lib/api.ts` (1 079) : **d'abord** proposer un plan de découpage dans la PR, sans le faire ; le découpage ne part qu'après accord.
- [ ] **Q3. Poids de l'appli** — mesurer la taille du build et proposer des chargements différés (`React.lazy`) pour les pages lourdes, avec avant/après dans la PR.

## Améliorations repérées (à cocher par l'utilisateur pour les autoriser)

- [ ] **A1. Documentation d'auto-hébergement Docker** (feuille de route, phase 2) — le `Dockerfile` et `nginx.conf` existent ; écrire le guide.
- [ ] **A2. Internationalisation, étape 1** (phase 2) — repérer les textes en dur et proposer la structure de traduction, sans tout traduire.
- [ ] **A3. « Good first issues »** (phase 3) — proposer 5 petites issues bien décrites (texte dans la PR ; l'utilisateur les publie lui-même).

## Exclu pour l'équipe IA

- Isolation multi-église, rôles et RGPD (phase 1 et 3) : touchent la sécurité des données, à concevoir avec l'utilisateur.
- `src-tauri/`, `.github/`, `Dockerfile` en dehors de A1, `.env*`.
- La « maintenance de toute la plateforme » hors Psalm revient aux équipes API (`aef-api`) et Administration (`aef-admin-vps`), avec le même modèle de fichier.
