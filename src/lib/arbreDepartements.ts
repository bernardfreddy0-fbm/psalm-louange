/**
 * Mise à plat de l'arbre des départements pour l'affichage en liste.
 *
 * Ici plutôt que dans le composant : c'est une fonction pure, elle se teste
 * sans monter React, et le projet range déjà ce genre de logique dans `lib/`.
 *
 * Le type est générique et minimal — la forme suffit — pour que ce module
 * n'entraîne aucune dépendance vers la couche API.
 */

export interface NoeudDepartement {
  id: number;
  name: string;
  parent_id: number | null;
}

/** Ordonne l'arbre : chaque parent suivi de ses descendants, avec leur profondeur. */
export function aplatirArbre<T extends NoeudDepartement>(depts: T[]): { dept: T; niveau: number }[] {
  const enfantsDe = new Map<number, T[]>();
  for (const d of depts) {
    if (d.parent_id == null) continue;
    enfantsDe.set(d.parent_id, [...(enfantsDe.get(d.parent_id) ?? []), d]);
  }
  // Un département dont le parent est hors de la liste (périmètre restreint,
  // parent supprimé) serait invisible s'il n'était pas traité comme racine.
  const ids = new Set(depts.map(d => d.id));
  const racines = depts.filter(d => d.parent_id == null || !ids.has(d.parent_id));

  const sortie: { dept: T; niveau: number }[] = [];
  // L'API interdit qu'un département soit son propre parent, mais rien
  // n'empêche un cycle indirect (A → B → A) : sans ce garde, il figerait la
  // page en récursion infinie plutôt que d'afficher une liste imparfaite.
  const vus = new Set<number>();
  const parcourir = (liste: T[], niveau: number) => {
    for (const d of [...liste].sort((a, b) => a.name.localeCompare(b.name))) {
      if (vus.has(d.id)) continue;
      vus.add(d.id);
      sortie.push({ dept: d, niveau });
      parcourir(enfantsDe.get(d.id) ?? [], niveau + 1);
    }
  };
  parcourir(racines, 0);
  // Un département pris dans un cycle n'a aucune racine : le remonter à plat
  // plutôt que de le rendre impossible à cocher.
  for (const d of depts) if (!vus.has(d.id)) sortie.push({ dept: d, niveau: 0 });
  return sortie;
}
