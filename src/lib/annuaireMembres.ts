/**
 * Annuaire des membres — filtrage et comptage, sans React.
 *
 * Une seule définition des familles de rôles sert au filtre ET aux compteurs.
 * Avant, la page en avait deux : le compteur « Voix » ignorait les pasteurs que
 * le filtre « Voix » affichait, si bien que le chiffre annoncé et la liste
 * obtenue en cliquant ne concordaient pas.
 */

export const FAMILLES = {
  Voix: ['choriste', 'dirigeant', 'conducteur_louange', 'responsable_louange', 'pasteur'],
  Musique: ['pianiste', 'batteur', 'guitariste_electrique', 'guitariste_acoustique', 'bassiste'],
  Technique: ['sonorisateur', 'responsable_technique', 'projectionniste', 'videaste'],
} as const;

export type Famille = keyof typeof FAMILLES | 'Tous';
export const ORDRE_FAMILLES: Famille[] = ['Tous', 'Voix', 'Musique', 'Technique'];

export interface MembreAnnuaire {
  first_name: string;
  last_name: string;
  role: string;
}

export function parseRoles(role: string): string[] {
  if (!role) return [];
  return role.split(',').map(r => r.trim()).filter(Boolean);
}

function dansFamille(m: MembreAnnuaire, famille: Famille): boolean {
  if (famille === 'Tous') return true;
  const roles: readonly string[] = FAMILLES[famille];
  return parseRoles(m.role).some(r => roles.includes(r));
}

/** Membres de la famille dont le nom ou un rôle contient la recherche, triés par nom puis prénom. */
export function filtrerMembres<T extends MembreAnnuaire>(membres: T[], recherche: string, famille: Famille): T[] {
  const q = recherche.trim().toLowerCase();
  return membres
    .filter(m => dansFamille(m, famille))
    .filter(m => !q || `${m.first_name} ${m.last_name} ${parseRoles(m.role).join(' ')}`.toLowerCase().includes(q))
    .sort((a, b) => `${a.last_name} ${a.first_name}`.localeCompare(`${b.last_name} ${b.first_name}`));
}

/** Effectif de chaque famille : exactement ce que le filtre correspondant affiche, sans recherche. */
export function compterFamilles(membres: MembreAnnuaire[]): Record<Famille, number> {
  return {
    Tous: membres.length,
    Voix: membres.filter(m => dansFamille(m, 'Voix')).length,
    Musique: membres.filter(m => dansFamille(m, 'Musique')).length,
    Technique: membres.filter(m => dansFamille(m, 'Technique')).length,
  };
}
