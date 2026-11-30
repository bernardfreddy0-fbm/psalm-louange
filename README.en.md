<p align="center">
  <img src="docs/banner.svg" alt="Psalm — the open-source platform for worship teams" width="100%">
</p>

<p align="center">
  <a href="LICENSE"><img alt="License AGPL-3.0" src="https://img.shields.io/badge/license-AGPL--3.0-1c2b52"></a>
  <a href="https://github.com/bernardfreddy0-fbm/psalm-louange/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/bernardfreddy0-fbm/psalm-louange/actions/workflows/ci.yml/badge.svg"></a>
  <img alt="React 19" src="https://img.shields.io/badge/React-19-1c2b52">
  <img alt="PWA" src="https://img.shields.io/badge/PWA-installable-1c2b52">
  <a href="CONTRIBUTING.md"><img alt="Contributions welcome" src="https://img.shields.io/badge/contributions-welcome-c9a54a"></a>
</p>

<p align="center">
  <a href="README.md">Français</a> · <b>English</b>
</p>

---

**Psalm** helps churches run their worship team: who serves on which Sunday, who is away,
which songs are sung, and how the service flows. Leaders plan, members confirm from their
phone, and the whole team sees the same information at the same time.

Psalm is not a prototype. Since 2026 it has run every Sunday for the worship team of the
AEF church in Lognes, France: about 80 volunteers, including musicians, singers, and sound,
video and projection technicians.

> The interface is in French today. Internationalisation (starting with English) is on the
> [roadmap](ROADMAP.md).

## Preview

<p align="center">
  <img src="docs/captures/tableau-de-bord-light.png" alt="Dashboard: next service and Sunday team" width="100%">
</p>

| Team planning | My schedule |
|---|---|
| ![Planning by Sunday and role](docs/captures/planning-gestion-light.png) | ![Confirm or decline your services](docs/captures/mon-planning-light.png) |
| **Song library** | **Service programme** |
| ![Song library with keys and song-sheet editor](docs/captures/chants-light.png) | ![Three-step service programme](docs/captures/programme-light.png) |

<sub>Screenshots generated against a mocked API with entirely fictional data.</sub>

## Features

- **Planning**: assign each Sunday role by role (leader, vocals, musicians, sound,
  projection, video) and track confirmations
- **Fair rotations**: statistics to spread services evenly across the team
- **Availability**: members declare absences ahead of time; planning takes them into account
- **Song library**: keys, chords, sheet music and audio links, usage history
- **Service programme**: build the order of service and export it as PDF
- **Sunday tools**: song sheets and projection (ProPresenter control), YouTube live tracking
- **Members and roles**: departments and fine-grained permissions per role
- **PWA**: installable on phones, notifications, dark theme, calendar export (iCal)

## Project status

| | |
|---|---|
| ✅ Front end (this repo) | Released under AGPL-3.0, tested (≈ 475 unit tests, Playwright e2e, CI) |
| ✅ API | [psalm-louange-api](https://github.com/bernardfreddy0-fbm/psalm-louange-api) (Hono, Drizzle, PostgreSQL), AGPL-3.0, with Docker Compose |
| 🚧 Multi-church | Per-church data isolation and self-service sign-up: see the [roadmap](ROADMAP.md) |

To install the whole of Psalm (database, storage, API and this interface) in one command,
follow the Docker Compose setup in [psalm-louange-api](https://github.com/bernardfreddy0-fbm/psalm-louange-api). Let us know whether your church
would be interested too: that is what sets the priorities.

## Getting started

Requires Node.js 20 or later.

```bash
git clone https://github.com/bernardfreddy0-fbm/psalm-louange.git
cd psalm-louange
npm install
cp .env.example .env      # your API URL
npm run dev

npm run test     # unit tests (Vitest)
npm run e2e      # end-to-end tests against a mocked API (Playwright)
```

## Contributing

Code, translations, documentation and feedback from churches are all welcome. Start with
[`CONTRIBUTING.md`](CONTRIBUTING.md) (in French; English-language issues and pull requests
are welcome too). Security issues: see [`SECURITY.md`](SECURITY.md).

## License

Psalm is free software under the **GNU AGPL v3 or later** ([`LICENSE`](LICENSE)).

© 2026 Freddy Bernard and Psalm contributors.
