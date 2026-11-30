<p align="center">
  <img src="docs/banner.svg" alt="Psalm — la plateforme libre des équipes de louange" width="100%">
</p>

<p align="center">
  <a href="LICENSE"><img alt="Licence AGPL-3.0" src="https://img.shields.io/badge/licence-AGPL--3.0-1c2b52"></a>
  <a href="https://github.com/bernardfreddy0-fbm/psalm-louange/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/bernardfreddy0-fbm/psalm-louange/actions/workflows/ci.yml/badge.svg"></a>
  <img alt="React 19" src="https://img.shields.io/badge/React-19-1c2b52">
  <img alt="PWA" src="https://img.shields.io/badge/PWA-installable-1c2b52">
  <a href="CONTRIBUTING.md"><img alt="Contributions bienvenues" src="https://img.shields.io/badge/contributions-bienvenues-c9a54a"></a>
</p>

<p align="center">
  <b>Français</b> · <a href="README.en.md">English</a>
</p>

---

**Psalm** aide les églises à organiser leur équipe de louange : qui sert quel dimanche,
qui est absent, quels chants on chante, dans quel ordre se déroule le culte. Les
responsables planifient, les membres confirment depuis leur téléphone, et toute l'équipe
voit la même information au même moment.

Psalm n'est pas un prototype. Depuis 2026, elle fait tourner chaque dimanche l'équipe de
louange de l'Église AEF de Lognes (France) : environ 80 bénévoles, musiciens, choristes,
techniciens son, vidéo et projection.

## Aperçu

<p align="center">
  <img src="docs/captures/tableau-de-bord-light.png" alt="Tableau de bord : prochain service et équipe du dimanche" width="100%">
</p>

| Planning d'équipe | Mon planning |
|---|---|
| ![Gestion du planning : affectations par dimanche et par poste](docs/captures/planning-gestion-light.png) | ![Mon planning : confirmer ou décliner ses services](docs/captures/mon-planning-light.png) |
| **Bibliothèque de chants** | **Programme du culte** |
| ![Bibliothèque de chants avec tonalités et éditeur de feuille](docs/captures/chants-light.png) | ![Programme du culte en trois étapes](docs/captures/programme-light.png) |
| **Membres** | **Thème sombre** |
| ![Annuaire de l'équipe par pôle](docs/captures/membres-light.png) | ![Tableau de bord en thème sombre](docs/captures/tableau-de-bord-dark.png) |

<p align="center">
  <img src="docs/captures/mobile.png" alt="Psalm sur téléphone" width="260">
  <br><sub>Installable sur téléphone comme une application (PWA).</sub>
</p>

<sub>Captures générées avec une API simulée et des données entièrement fictives
(`CAPTURES=1 npx playwright test e2e/captures.spec.ts`).</sub>

## Ce que Psalm sait faire

**Pour les responsables**
- Planifier les dimanches poste par poste (dirigeant, chant, musiciens, son, projection,
  vidéo) et suivre les confirmations
- Répartir équitablement les services grâce aux rotations et aux statistiques
- Voir d'un coup d'œil les absences déclarées avant de planifier
- Préparer le programme du culte et l'exporter en PDF
- Gérer les membres, les départements et les droits d'accès par rôle

**Pour les membres**
- Confirmer ou décliner un service en un geste
- Déclarer ses absences à l'avance
- Ajouter ses services à son agenda (iCal)
- Retrouver les chants du dimanche avec tonalité, partition et lien audio

**Le jour du culte**
- Feuille de chants et projection, avec pilotage de ProPresenter
- Suivi du direct YouTube et archives vidéo

## État du projet

Psalm est **en production pour une église** et en cours de transformation en
**plateforme multi-église**.

| | |
|---|---|
| ✅ Front (ce dépôt) | Publié sous AGPL-3.0, testé (≈ 475 tests unitaires, tests e2e Playwright, CI) |
| ✅ API | [psalm-louange-api](https://github.com/bernardfreddy0-fbm/psalm-louange-api) (Hono, Drizzle, PostgreSQL), sous AGPL-3.0, avec Docker Compose |
| 🚧 Multi-église | Isolation des données par église, inscription autonome : voir la [feuille de route](ROADMAP.md) |

Pour installer Psalm en entier (base, stockage, API et cette interface) en une commande,
suis le Docker Compose du dépôt [psalm-louange-api](https://github.com/bernardfreddy0-fbm/psalm-louange-api). Dis-nous aussi si ton église
serait intéressée : c'est ce qui fixe les priorités.

## Démarrer

Prérequis : Node.js 20 ou plus.

```bash
git clone https://github.com/bernardfreddy0-fbm/psalm-louange.git
cd psalm-louange
npm install
cp .env.example .env      # URL de ton API
npm run dev
```

Sans API, la suite de tests fait tourner toute l'interface sur une API simulée :

```bash
npm run test     # tests unitaires (Vitest)
npm run e2e      # parcours complets dans un vrai navigateur (Playwright)
npm run build    # vérification TypeScript + build de production
```

## Architecture

```
┌──────────────────────────┐     HTTPS, cookies httpOnly     ┌───────────────────────┐
│  Psalm (ce dépôt)        │ ──────────────────────────────▶ │  API Psalm            │
│  React 19 · Vite · PWA   │                                 │  Hono · Drizzle       │
│  React Query · Tailwind  │ ◀────────────────────────────── │  PostgreSQL · MinIO   │
└──────────────────────────┘                                 └───────────────────────┘
          │
          └── Régie (optionnel) : coquille Tauri pour le poste de projection
```

| Dossier | Contenu |
|---|---|
| `src/pages/` | Les écrans de l'application |
| `src/components/` | Composants d'interface réutilisables |
| `src/lib/` | Logique métier pure, testée unitairement |
| `e2e/` | Tests de bout en bout et API simulée |
| `src-tauri/` | Application de bureau pour la régie |

## Sécurité et vie privée

Psalm gère des données personnelles de bénévoles. La session vit dans des cookies
`httpOnly` (aucun jeton lisible en JavaScript), les en-têtes de sécurité sont stricts et la
CI vérifie qu'aucune clé d'API ne se retrouve dans le code publié. Pour signaler une
faille : [`SECURITY.md`](SECURITY.md).

## Contribuer

Toutes les aides comptent : code, traductions, documentation, retours d'églises.
Commence par [`CONTRIBUTING.md`](CONTRIBUTING.md) et la [feuille de route](ROADMAP.md).
Ton église voudrait tester Psalm ? [Ouvre une issue](https://github.com/bernardfreddy0-fbm/psalm-louange/issues/new/choose).

## Licence

Psalm est un logiciel libre sous licence **GNU AGPL v3 ou ultérieure** ([`LICENSE`](LICENSE)).
Tu peux l'utiliser, l'étudier, la modifier et la redistribuer. Si tu proposes une version
modifiée en ligne, tu dois en publier le code source sous la même licence.

© 2026 Freddy Bernard et les contributeurs de Psalm.
