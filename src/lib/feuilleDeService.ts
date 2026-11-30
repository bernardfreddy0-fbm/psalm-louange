/**
 * Feuille de service — l'équipe d'un culte, poste par poste, telle qu'on
 * l'afficherait au pupitre : le dirigeant d'abord, puis les pôles dans l'ordre
 * du planning (`POLE_KEYS`), chacun avec ses personnes et leur réponse.
 *
 * Remplace sur le tableau de bord une rangée de pastilles d'initiales colorées,
 * qui ne disait ni qui, ni à quel poste. Logique pure : la page ne fait que
 * l'afficher.
 */

/**
 * Ordre et libellés des pôles : les mêmes que `POLE_KEYS` / `POLE_LABEL` de
 * `components/planning/planningTypes.ts`. Recopiés ici parce que ce fichier-là
 * importe le client HTTP, ce qui empêche une logique pure de le charger en test.
 */
const POLE_KEYS = [
  'choriste', 'piano', 'batterie', 'guitare_elec', 'guitare_acou',
  'basse', 'sonorisation', 'projection', 'video',
] as const;
const POLE_LABEL: Record<string, string> = {
  choriste: 'Choristes', piano: 'Piano', batterie: 'Batterie',
  guitare_elec: 'Guitare élec.', guitare_acou: 'Guitare acou.',
  basse: 'Basse', sonorisation: 'Sonorisation', projection: 'Projection', video: 'Vidéo',
};

export interface PersonneAuPoste {
  userId: string;
  nom: string;
  confirme: boolean;
}

export interface LigneFeuille {
  posteKey: string;
  poste: string;
  personnes: PersonneAuPoste[];
}

export interface FeuilleDeService {
  lignes: LigneFeuille[];
  /** Personnes distinctes affectées, dirigeant compris. */
  effectif: number;
  /** Personnes distinctes ayant confirmé, hors dirigeant (dont la réponse n'est pas suivie). */
  confirmes: number;
  /** Personnes distinctes dont la présence est suivie, hors dirigeant. */
  suivis: number;
}

interface ServiceSource {
  dirigeant_id?: string | null;
  dir_first?: string | null;
  dir_last?: string | null;
  assignments?: Record<string, { user_id: string; first_name?: string; last_name?: string; confirmed?: string | null }[]> | null;
}

const ORDRE = new Map<string, number>(POLE_KEYS.map((k, i) => [k, i]));

export function feuilleDeService(s: ServiceSource): FeuilleDeService {
  const lignes: LigneFeuille[] = [];
  const tous = new Set<string>();

  const nomDirigeant = `${s.dir_first ?? ''} ${s.dir_last ?? ''}`.trim();
  if (nomDirigeant) {
    const id = String(s.dirigeant_id ?? 'dirigeant');
    tous.add(id);
    lignes.push({ posteKey: 'dirigeant', poste: 'Dirigeant', personnes: [{ userId: id, nom: nomDirigeant, confirme: true }] });
  }

  const suivis = new Set<string>();
  const confirmes = new Set<string>();
  const poles = Object.entries(s.assignments ?? {})
    .filter(([cle, liste]) => cle !== 'dirigeant' && (liste?.length ?? 0) > 0)
    .sort(([a], [b]) => (ORDRE.get(a) ?? 99) - (ORDRE.get(b) ?? 99) || a.localeCompare(b));

  for (const [cle, liste] of poles) {
    const personnes = liste.map(p => {
      const userId = String(p.user_id);
      tous.add(userId);
      suivis.add(userId);
      const confirme = p.confirmed === '1';
      if (confirme) confirmes.add(userId);
      return { userId, nom: `${p.first_name ?? ''} ${p.last_name ?? ''}`.trim() || 'Membre', confirme };
    });
    lignes.push({ posteKey: cle, poste: POLE_LABEL[cle] ?? cle, personnes });
  }

  return { lignes, effectif: tous.size, confirmes: confirmes.size, suivis: suivis.size };
}
