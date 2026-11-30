# Harnais E2E

Trois couches, deux modes d'exécution.

| Fichier | Couche | Tape quoi | Tourne quand |
|---|---|---|---|
| `smoke.spec.ts` | Non authentifié | Rien (page de login) | Chaque PR |
| `authenticated.spec.ts` | Authentifié, API mockée | Rien | Chaque PR |
| `live-cockpit.spec.ts` | Authentifié, API mockée | Rien | Chaque PR |
| `contract.spec.ts` | Contrat | `api.a-e-f.fr` **en lecture seule** | Sur demande |

## Lancer

```bash
npm run e2e
```

```bash
npm run e2e:contract
```

Le premier construit l'app et la sert sur `localhost:4173` ; le second ne
construit rien (il n'utilise pas le navigateur) et interroge l'API réelle.

**Environnement sans egress** (agent cloud, image CI hermétique) : Playwright ne
peut pas télécharger la révision de Chromium qu'il épingle, alors que
l'environnement en fournit déjà une. Pointe-la —

```bash
PW_CHROMIUM_PATH=/opt/pw-browsers/chromium npm run e2e
```

Variable absente, rien ne change : Playwright reprend le navigateur qu'il gère
lui-même, ce que fait le CI.

## Pourquoi une API mockée

Le harnais fait pointer le build de test sur `http://localhost:4173/__mock-api`
(voir `playwright.config.ts`). C'est délibéré :

1. **Aucun test ne peut atteindre la production par accident.** Même une route
   oubliée par le mock tombe sur le serveur de preview local.
2. **Pas de CORS parasite.** L'app envoie un header `Authorization` ; en
   cross-origin, chaque appel mocké déclencherait un préflight. Le navigateur
   applique le contrôle CORS même aux réponses servies par `route.fulfill()`.
   Same-origin supprime tout ce bruit.
3. **Déterminisme.** Le déroulé de culte, la présence et les checklists existent
   toujours dans les fixtures — alors qu'en production aucun programme n'est
   enregistré, ce qui rendait le minuteur et l'ordre du service invérifiables.

À noter : `http://localhost:4173` n'est **pas** dans la liste d'origines
autorisées de l'API (`aef-api/src/index.ts` autorise `psalm.a-e-f.fr`,
`aefv.a-e-f.fr`, `localhost:5173`, `localhost:5174`). Un test authentifié tapant
la vraie API depuis le serveur de preview échouerait donc en CORS.

## Herméticité

`fixtures/hermetic.ts` coupe toute requête sortante vers un hôte non-local, et
`authenticated.spec.ts` **fait échouer la suite** si un nouvel appel externe
apparaît.

Ce garde-fou n'est pas théorique : au premier run complet, le harnais appelait
deux services **réels** —

- `https://api-push.a-e-f.fr` (via `usePushNotifications`), qui a fini par
  répondre HTTP 429 et rate-limiter la suite ;
- `https://www.googleapis.com/youtube/v3/…` avec la **vraie clé d'API**
  compilée dans le bundle, consommant du quota Google à chaque exécution.

Les deux sont désormais neutralisés au niveau du build (`VITE_PUSH_API_URL`
redirigée, `VITE_YOUTUBE_API_KEY` vide — tous les appels YouTube sont gardés par
`if (!YT_API_KEY)`).

Les polices Google (`fonts.googleapis.com`) sont bloquées elles aussi mais
comptabilisées à part : ce ne sont pas des appels de données, et l'app rend
correctement avec les polices de repli.

## Écrire un test authentifié

```ts
import { setupAuthenticatedPage } from './fixtures/mockApi';
import { SUNDAY_ID, liveResponse } from './fixtures/data';

const api = await setupAuthenticatedPage(page, {
  [`GET /live/${SUNDAY_ID}`]: liveResponse({ status: 'live' }),
});

await page.goto('/live');

// Les appels observés sont inspectables — utile pour prouver qu'une action
// d'écriture est bien partie.
expect(api.callsTo(`/live/${SUNDAY_ID}/start`)).toHaveLength(1);
```

- La session est posée en ajoutant les **cookies `httpOnly`** `aef_access` /
  `aef_refresh` au contexte du navigateur, avant le démarrage de l'app. C'est le
  mécanisme réel depuis la migration du 2026-08-08 ; `document.cookie` ne peut
  pas écrire un cookie `httpOnly`, seul Playwright le peut. On évite ainsi de
  rejouer le formulaire, protégé par un rate-limit de 5 tentatives / 5 minutes.
  **Le harnais n'écrit volontairement rien dans `localStorage`** : le front y lit
  encore un jeton hérité et enverrait alors un en-tête `Authorization`, c'est-à-dire
  le chemin déprécié. Un test (`la session passe par le COOKIE…`) vérifie qu'aucun
  `Authorization` ne part et que `localStorage` reste vide.
- Les routes se déclarent `'MÉTHODE /chemin'`. Un motif contenant des
  métacaractères est traité comme une expression régulière : `'GET /live/\\d+'`.
- Une route peut être une valeur, une fonction `(ctx) => valeur`, ou
  `respond(statut, corps)` pour un statut personnalisé.
- **Les routes non déclarées renvoient `[]`** et sont listées dans
  `api.unmatched`. Attention : `[]` est *truthy*. Un endpoint dont la forme
  réelle est un objet doit être déclaré explicitement — c'est ce qui a fait
  planter `ProgrammePage`, dont le garde `if (!runsheet)` laisse passer `[]`
  avant `runsheet.items.filter(…)`.

## Tests de contrat

Ils existent parce que les tests mockés prouvent que le frontend se comporte
bien face à une API *conforme*, sans jamais prouver que l'API réelle **est**
conforme. C'est exactement l'angle mort qui a laissé passer le bug CORS : la
méthode `PATCH` manquait de `allowMethods`, donc tous les `PATCH` du navigateur
échouaient en « Failed to fetch » — build vert, tests verts, fonctionnalité
morte en production.

Règles : **aucune écriture**, jamais. Opt-in via `E2E_CONTRACT=1`, pour que le
CI des PR reste hermétique et ne vire pas au rouge lors d'une indisponibilité de
la production.

### Couche authentifiée (facultative)

Sans identifiants, ces deux tests se skippent proprement. Pour les activer,
crée un `.env.e2e` à la racine (**gitignoré, ne jamais versionner**) :

```
E2E_EMAIL=ton.email@example.com
E2E_PASSWORD=...
```

Ils se contentent de vérifier que `login` → `/auth/me` → `/permissions` →
`/live/:id` répondent 200 avec la forme attendue. Aucune donnée n'est modifiée.

⚠️ Si tu veux les faire tourner en CI, il faut placer ces valeurs dans des
secrets GitHub. Un mot de passe personnel dans un secret CI donne à toute
personne pouvant modifier un workflow un moyen de l'exfiltrer — un compte de
test dédié à rôle limité est préférable.
