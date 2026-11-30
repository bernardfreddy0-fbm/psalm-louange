/**
 * Jeux de données déterministes pour les tests E2E authentifiés.
 *
 * Aucune donnée réelle : ni membre, ni email, ni identifiant de production.
 * Tout est inventé et stable dans le temps — un test qui échoue échoue à cause
 * du code, jamais parce que le dimanche a changé ou qu'un membre a été ajouté.
 */

/** Dimanche de référence du harnais. Toutes les dates en découlent. */
export const SUNDAY_ID = 4242;
export const SUNDAY_DATE = '2099-01-04'; // un dimanche, très loin dans le futur

/**
 * `LiveServicePage` choisit le premier dimanche dont `date >= aujourd'hui`.
 * Une date en 2099 garantit que c'est toujours celui-ci qui est retenu,
 * quelle que soit la date à laquelle la suite tourne.
 */
export const PLANNING = [
  { id: SUNDAY_ID, date: SUNDAY_DATE, label: 'Culte de test', is_jeunesse: false },
];

/**
 * Rôle `dev` : donne `canPilot` dans le cockpit régie et passe `RequireRole`,
 * ce qui permet d'exercer les contrôles pilote sans toucher la production.
 */
export const TEST_USER = {
  id: 'e2e-user-0001',
  first_name: 'Test',
  last_name: 'E2E',
  email: 'e2e@example.invalid',
  role: 'dev',
  is_admin_general: true,
  admin_department_ids: [1],
  member_department_ids: [1],
  effective_permissions: [
    'live_pilot',
    'live_projection',
    'live_notes_edit',
    'planning_view',
    'programme_culte_submit',
  ],
};

/**
 * Forme réelle de `GET /permissions` : `[{ permission_key, roles }]` où `roles`
 * est une chaîne CSV (cf. `getPermissions` dans src/lib/api.ts).
 */
export const PERMISSIONS = [
  { permission_key: 'live_pilot', roles: 'dev,responsable_louange,conducteur_louange' },
  { permission_key: 'live_projection', roles: 'dev,responsable_louange' },
  { permission_key: 'live_notes_edit', roles: 'dev,responsable_louange' },
  { permission_key: 'planning_view', roles: 'dev,membre,responsable_louange' },
  { permission_key: 'programme_culte_submit', roles: 'dev,responsable_louange,conducteur_louange' },
];

/**
 * Déroulé de culte complet : sections contiguës + durées.
 * C'est précisément ce qui manquait en production (aucun programme enregistré),
 * et donc ce qui rendait le minuteur, l'ordre du service et l'auto-track
 * invérifiables. Ici il existe toujours.
 */
export const SEQUENCES = [
  { id: 'el-1', type: 'annonce', label: 'Accueil', section: 'DÉBUT DU CULTE', durationSec: 300 },
  { id: 'el-2', type: 'chant', songId: 'song-1', songTitle: 'Je te loue', section: 'ADORATION', durationSec: 360 },
  { id: 'el-3', type: 'chant', songId: 'song-2', songTitle: 'Si ou we map viv', section: 'ADORATION', durationSec: 300 },
  { id: 'el-4', type: 'lecture', label: 'Ésaïe 40_29-31', section: 'PAROLE', durationSec: 240 },
  { id: 'el-5', type: 'predication', label: 'Message', person: 'Pasteur', section: 'PRÉDICATION', durationSec: 1800 },
  { id: 'el-6', type: 'priere', label: 'Prière finale', section: 'FIN', durationSec: 180 },
];

/**
 * `GET /runsheet/:sundayId` — forme réelle renvoyée par l'API :
 * `{ items, start_time }`, jamais un tableau nu.
 *
 * Elle DOIT figurer ici : `ProgrammePage` fait `runsheet.items.filter(…)` et
 * son garde ne teste que `!runsheet`. Un repli générique `[]` étant truthy,
 * il passe le garde et fait planter la page. La fixture doit donc être fidèle
 * au contrat, pas seulement « non vide ».
 */
export const RUNSHEET = {
  items: [
    { id: '1', position: 1, type: 'chant', title: 'Je te loue', duration_min: 6, song_id: 'song-1', is_published: true },
    { id: '2', position: 2, type: 'predication', title: 'Message', duration_min: 30, song_id: null, is_published: true },
  ],
  start_time: '10:00',
};

export const PRESENCE = {
  total: 6,
  present: 2,
  people: [
    { id: 'p1', name: 'Alice Test', department: 'Louange', present: true },
    { id: 'p2', name: 'Bob Test', department: 'Technique', present: true },
    { id: 'p3', name: 'Carol Test', department: 'Louange', present: false },
  ],
};

export const CHECKLISTS = [
  {
    departmentId: 1,
    departmentName: 'Technique',
    label: 'Avant le culte',
    items: [
      { id: 'chk-1', label: 'Vérifier les micros', recurring: true, done: false, doneBy: null },
      { id: 'chk-2', label: 'Lancer le direct YouTube', recurring: true, done: true, doneBy: 'Bob Test' },
    ],
  },
];

export interface LiveOverrides {
  status?: 'idle' | 'preparing' | 'live' | 'ended';
  startedAt?: number | null;
  driver?: 'projection' | 'manual' | 'clock';
  anchorElementId?: string | null;
  anchorAt?: number | null;
  pausedAt?: number | null;
  sequences?: unknown[];
  serverNow?: number;
}

/**
 * Réponse `GET /live/:sundayId`.
 *
 * `server_now` est passé explicitement pour que le décalage d'horloge calculé
 * par `useLiveService` soit nul et que les chronos soient reproductibles.
 */
export function liveResponse(overrides: LiveOverrides = {}) {
  const now = overrides.serverNow ?? Date.now();
  const sequences = overrides.sequences ?? SEQUENCES;
  const status = overrides.status ?? 'idle';

  return {
    sunday_id: SUNDAY_ID,
    server_now: now,
    state: {
      status,
      startedAt: overrides.startedAt ?? (status === 'live' ? now - 10 * 60 * 1000 : null),
      driver: overrides.driver ?? 'clock',
      anchorElementId: overrides.anchorElementId ?? null,
      anchorAt: overrides.anchorAt ?? null,
      projection: null,
      pausedAt: overrides.pausedAt ?? null,
    },
    sequences,
    // `current` est recalculé côté client par resolveCurrent ; le serveur le
    // renvoie aussi, on fournit une valeur cohérente pour ne pas mentir.
    current: { elementId: null, driver: overrides.driver ?? 'clock', index: null, startedAt: null },
    presence: PRESENCE,
    checklists: CHECKLISTS,
    notes: '',
  };
}
