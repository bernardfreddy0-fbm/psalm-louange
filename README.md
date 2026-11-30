# Psalm — la plateforme libre des équipes de louange

**Psalm** aide les églises à organiser leur équipe de louange : planning des cultes,
absences et disponibilités, bibliothèque de chants, déroulé du service, projection et
diffusion en direct. C'est une application web installable sur mobile (PWA).

Psalm est née sur le terrain. Depuis 2026, elle fait tourner chaque dimanche l'équipe de
louange de l'Église AEF de Lognes (France), avec environ 80 bénévoles.

> *English summary — Psalm is an open-source worship-team management platform (planning,
> availability, song library, service run-sheet, projection, live streaming). It runs in
> production for one French church and is being turned into a multi-church platform that
> any congregation can join or self-host. Contributions are welcome.*

## Pourquoi Psalm

Beaucoup d'églises, surtout francophones, coordonnent leurs musiciens avec des tableurs,
des PDF et des groupes WhatsApp. Les outils existants sont payants par utilisateur, en
anglais et propriétaires. Psalm veut être l'alternative **libre, francophone et
auto-hébergeable**, où chaque église garde la maîtrise de ses données.

## Fonctionnalités

- **Planning des dimanches** : affectation par pôle et par instrument, rotations,
  remplaçants, validation par les responsables
- **Absences et disponibilités** : chaque membre déclare ses indisponibilités, le planning
  en tient compte
- **Bibliothèque de chants** : tonalités, accords, partitions, liens audio et vidéo,
  historique d'utilisation
- **Déroulé du culte** : programme du service, feuille de chants, notes pastorales
- **Projection et direct** : pilotage ProPresenter, suivi du live YouTube, archives vidéo
- **Membres, départements et rôles** : permissions fines par rôle (conducteur de louange,
  sonorisateur, vidéaste…)
- **PWA** : installable sur téléphone, notifications, thème sombre

## Feuille de route

Psalm est aujourd'hui configurée pour une seule église. Le travail en cours la transforme
en plateforme **multi-église** : voir [`ROADMAP.md`](ROADMAP.md).

## Architecture

| Partie | Technologies |
|---|---|
| Front (ce dépôt) | React 19 · TypeScript · Vite · Tailwind · React Query 5 · React Router 7 · TipTap · jsPDF · PWA |
| API | Hono · Drizzle · PostgreSQL (dépôt séparé, publication prévue dans la feuille de route) |
| Régie (optionnel) | Coquille Tauri pour le poste de régie (`src-tauri/`) |

## Démarrer

Prérequis : Node.js 20 ou plus.

```bash
git clone https://github.com/bernardfreddy0-fbm/psalm-louange.git
cd psalm-louange
cp .env.example .env      # puis renseigner l'URL de ton API
npm install
npm run dev               # serveur de développement
```

Autres commandes :

```bash
npm run build    # vérification TypeScript + build de production
npm run test     # tests unitaires (Vitest)
npm run lint     # ESLint
npm run e2e      # tests de bout en bout (Playwright, API simulée)
```

Les tests e2e tournent sur une API simulée : ils ne demandent ni serveur ni compte. Voir
[`e2e/README.md`](e2e/README.md).

## Contribuer

Les contributions sont les bienvenues : code, traductions, retours d'églises qui veulent
tester. Commence par [`CONTRIBUTING.md`](CONTRIBUTING.md).

Tu as trouvé une faille de sécurité ? Ne l'ouvre pas en issue publique : suis
[`SECURITY.md`](SECURITY.md).

## Licence

Psalm est distribuée sous licence **GNU AGPL v3 ou ultérieure** — voir [`LICENSE`](LICENSE).
Tu peux l'utiliser, l'étudier, la modifier et la redistribuer librement. Si tu proposes une
version modifiée en ligne, tu dois en publier le code source sous la même licence.

© 2026 Freddy Bernard et les contributeurs de Psalm.
