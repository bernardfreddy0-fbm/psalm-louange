# Site Map & Build Roadmap — PsalmMembre
> https://psalm.a-e-f.fr — Plateforme de gestion équipe Louange AEF

---

## 1. Sitemap

```
/                       → Dashboard (tableau de bord personnel)
/connexion              → Login (authentification)

── MEMBRE ──────────────────────────────────────────────────
/mon-planning           → Mon Planning (mes services à venir)
/disponibilites         → Mes Disponibilités (indiquer abs/dispo)
/profil                 → Mon Profil (infos perso + préférences)

── CULTE ───────────────────────────────────────────────────
/evenements             → Événements (calendrier général)
/chants                 → Bibliothèque de Chants (catalogue)
/conducteur             → Conducteur (fiche dirigeant du service)
/programme              → Programme du Culte (ordre du service)
/feuille-chants         → Feuille de Chants (projectionniste)

── ADMINISTRATION ──────────────────────────────────────────
/planning-gestion       → Gestion Planning (kanban assignation)  [responsable_louange]
/rotations              → Rotations & Équité (stats équilibrage)  [responsable_louange]
/absences               → Absences Membres (gestion absences)    [responsable_louange, pasteur]
/membres                → Membres (annuaire + gestion)
/predication            → Prédication (config sermons)           [config_view]
```

---

## 2. Pages détaillées

### / — Dashboard
**Rôle :** Hub personnel, vue d'ensemble rapide  
**Composants clés :**
- Identity card (avatar gradient + rôle + progression année)
- Next service spotlight (prochain service avec date, rôle, confirmation)
- 4 KPI cards (à venir / confirmés / à confirmer / passés) + progress rings
- Timeline des prochains services (dot timeline)
- Events sidebar + Quick actions
- Songs shelf (bibliothèque récente)

### /connexion — Login
**Rôle :** Authentification email/mot de passe  
**Composants clés :**
- Logo AEF + nom app
- Form email + password
- Submit button
- Error feedback

### /mon-planning — Mon Planning
**Rôle :** Vue personnelle de tous les services  
**Composants clés :**
- Tabs : À venir / Passés
- Cards service (date, rôle, dirigeant, confirmation)
- Bouton confirmer présence
- Filtre par mois

### /disponibilites — Disponibilités
**Rôle :** Déclarer disponibilités/absences futures  
**Composants clés :**
- Calendrier mensuel
- Modal ajout absence/dispo
- Liste des absences déclarées

### /profil — Profil
**Rôle :** Informations personnelles, préférences  
**Composants clés :**
- Avatar + initiales
- Formulaire infos (nom, email, téléphone)
- Préférences thème / couleur sidebar
- Badge rôle(s)

### /evenements — Événements
**Rôle :** Calendrier et gestion des événements de l'église  
**Composants clés :**
- Vue liste / calendrier
- Cards événement (date, titre, type)
- Modal création/édition

### /chants — Bibliothèque
**Rôle :** Catalogue de chants  
**Composants clés :**
- Search bar + filtres (tonalité, auteur)
- Grid de chants (titre, auteur, tonalité, tags)
- Modal détail chant

### /conducteur — Conducteur
**Rôle :** Fiche service du dirigeant (liste chants du dimanche)  
**Composants clés :**
- Sélecteur de date
- Liste ordonnée des chants avec tonalité
- Notes de service

### /programme — Programme du Culte
**Rôle :** Ordre du service complet  
**Composants clés :**
- Éditeur de programme (éléments drag & drop)
- Types : chant, prière, lecture, prédication, annonces
- Export PDF

### /feuille-chants — Feuille de Chants
**Rôle :** Vue projectionniste (affichage des chants)  
**Composants clés :**
- Affichage plein écran par chant
- Navigation prev/next
- Tonalité

### /planning-gestion — Gestion Planning
**Rôle :** Assignation de l'équipe sur les dimanches  
**Composants clés :**
- Kanban (colonnes=dimanches, lignes=rôles)
- Chips membres + popover picker
- Lock/unlock dimanche
- Régénération automatique (algo rotation)
- Stats + Config

### /rotations — Rotations & Équité
**Rôle :** Visualisation de l'équilibre des assignations  
**Composants clés :**
- Barres de fréquence par membre
- Heatmap des participations
- Filtres par rôle

### /absences — Absences Membres
**Rôle :** Vue admin des absences déclarées  
**Composants clés :**
- Tableau absences (membre, date, motif)
- Filtres par mois
- Badges statuts

### /membres — Membres
**Rôle :** Annuaire complet + gestion CRUD  
**Composants clés :**
- Search + filtre par rôle
- Cards membres (avatar, nom, rôle, statut)
- Modal édition
- Toggle actif/inactif

---

## 3. Build Roadmap

### Phase 0 — Design System (FAIT)
- [x] Tokens couleurs light/dark
- [x] Typographie Inter
- [x] Composants de base (button, card, badge, input, avatar)
- [x] Sidebar navigation
- [x] Dark mode

### Phase 1 — Core Pages (FAIT)
- [x] Login
- [x] Dashboard
- [x] Mon Planning
- [x] Disponibilités
- [x] Profil

### Phase 2 — Culte (FAIT)
- [x] Événements
- [x] Bibliothèque Chants
- [x] Conducteur
- [x] Programme du Culte
- [x] Feuille de Chants

### Phase 3 — Administration (FAIT)
- [x] Gestion Planning (Kanban)
- [x] Rotations & Équité
- [x] Absences Membres
- [x] Membres

### Phase 4 — Qualité & Polish (EN COURS)
- [ ] Redesign Dashboard haute qualité ✅
- [ ] Fix bugs Kanban (transparent popover, 0-bug) ✅
- [ ] Redesign global avec Stitch ← ICI
- [ ] Animations et micro-interactions
- [ ] Optimisation mobile responsive
- [ ] Tests E2E

### Phase 5 — Features avancées (À VENIR)
- [ ] Notifications push
- [ ] Messagerie interne (/chat en place, non branché)
- [ ] Export PDF Planning
- [ ] Mode hors-ligne (PWA)
- [ ] Multi-langues

---

## 4. Stack technique

```
Frontend    React 19 + TypeScript + Vite
Styling     Tailwind CSS + design tokens custom
Routing     React Router 7
Data        TanStack Query v5
Icons       Lucide React
API         Hono + Drizzle + PostgreSQL (dépôt séparé)
URL         https://psalm.a-e-f.fr
```

---

## 5. Prompt Stitch — Pages prioritaires

### Dashboard
```
Design a professional church worship team dashboard.
Dark sidebar navigation with logo. Main content: 
- Hero identity card with gradient avatar and role badge
- Next service spotlight card with date block
- 4 KPI cards with SVG progress rings (upcoming, confirmed, pending, past)
- Dot timeline of upcoming services
- Horizontal scrolling songs shelf
Colors: primary #1E3A8A (blue), dark mode default, Inter font.
Style: Linear/Vercel minimal, dense but clean.
```

### Planning Kanban
```
Design a worship team scheduling kanban board.
Columns = sundays (dates), rows = roles (Dirigeant, Choristes, Piano, Batterie, Guitare, Basse, Sonorisation, Projection, Vidéo).
Each cell has member chips with remove button.
Add member via circle + button opening a search popover.
Lock/unlock per column. Save button appears per column when dirty.
Sticky first column for role labels.
Colors: blue primary, role-colored chips (green=dirigeant, blue=choriste, orange=music, violet=tech).
```

### Membres
```
Design a church member directory page.
Search bar + role filter chips at top.
Grid of member cards: gradient avatar circle, full name, role badge, status indicator.
Hover shows action buttons (edit, toggle active).
Modal for editing member info with role selector.
```
