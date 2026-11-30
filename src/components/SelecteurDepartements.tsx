/**
 * Sélecteur de départements pour la création d'un membre.
 *
 * Partagé par les deux formulaires de création — l'annuaire (MembresPage) et la
 * console (AccesPage) —, faute de quoi ils divergeraient comme le reste du
 * module l'a fait.
 *
 * Ce qu'il propose est borné au périmètre de celui qui crée : un admin de
 * département ne rattache que là où il est admin, l'API refusant le reste en
 * 403. Ce n'est donc pas un garde-fou, seulement la politesse de ne pas
 * proposer ce qui sera refusé.
 */

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Building2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { getDepartments, type Department } from '@/lib/departments';
import { isDepartmentScoped } from '@/lib/scope';
import { aplatirArbre } from '@/lib/arbreDepartements';

export default function SelecteurDepartements({
  value,
  onChange,
  erreur,
}: {
  value: number[];
  onChange: (ids: number[]) => void;
  erreur?: string;
}) {
  const { user } = useAuth();
  const { data: tous = [], isLoading } = useQuery({
    queryKey: ['departments'],
    queryFn: getDepartments,
    staleTime: 5 * 60 * 1000,
  });

  const proposables = useMemo(() => {
    const liste = tous as Department[];
    if (!isDepartmentScoped(user)) return liste;
    const perimetre = new Set(user?.admin_department_ids ?? []);
    return liste.filter(d => perimetre.has(d.id));
  }, [tous, user]);

  const lignes = useMemo(() => aplatirArbre(proposables), [proposables]);

  const basculer = (id: number) =>
    onChange(value.includes(id) ? value.filter(v => v !== id) : [...value, id]);

  return (
    <div>
      <p className="mb-1.5 block text-sm font-medium text-foreground">Départements</p>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Chargement…</p>
      ) : lignes.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucun département disponible</p>
      ) : (
        <div
          data-testid="selecteur-departements"
          className={`max-h-40 overflow-y-auto rounded-lg border bg-background divide-y divide-border ${
            erreur ? 'border-destructive' : 'border-input'
          }`}
        >
          {lignes.map(({ dept, niveau }) => (
            <label
              key={dept.id}
              className="flex items-center gap-2 px-3 py-1.5 text-sm text-foreground cursor-pointer hover:bg-muted/50"
              style={{ paddingLeft: `${12 + niveau * 16}px` }}
            >
              <input
                type="checkbox"
                checked={value.includes(dept.id)}
                onChange={() => basculer(dept.id)}
                className="accent-primary"
              />
              <Building2 size={13} className="text-muted-foreground shrink-0" />
              <span className="truncate">{dept.name}</span>
              <span className="text-[11px] text-muted-foreground/70 ml-auto shrink-0">{dept.code}</span>
            </label>
          ))}
        </div>
      )}

      {erreur ? (
        <p className="text-[11px] text-destructive mt-1">{erreur}</p>
      ) : (
        <p className="text-[11px] text-muted-foreground mt-1">
          Rattachement simple — il rend la personne visible dans le département, sans lui donner de droits.
        </p>
      )}
    </div>
  );
}
