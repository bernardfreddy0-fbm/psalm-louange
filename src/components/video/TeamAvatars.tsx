import type { AEFVMember } from '@/lib/archivesMeta';

interface Props {
  team: AEFVMember[];
}

const ROLE_LABELS: Record<string, string> = {
  responsable_video:          'Responsable',
  referent_planning_video:    'Planning',
  referent_technique_video:   'Technique',
  videaste:                   'Vidéaste',
};

function initials(m: AEFVMember) {
  return `${m.first_name[0] ?? ''}${m.last_name[0] ?? ''}`.toUpperCase();
}

const AVATAR_COLORS = [
  'from-indigo-500 to-purple-600',
  'from-blue-500 to-cyan-600',
  'from-emerald-500 to-teal-600',
  'from-amber-500 to-orange-600',
  'from-pink-500 to-rose-600',
];

export function TeamAvatars({ team }: Props) {
  if (team.length === 0) return null;

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <p className="text-xs text-muted-foreground uppercase tracking-wide font-medium mb-3">
        Équipe vidéo
      </p>
      <div className="flex flex-wrap gap-4">
        {team.map((m, i) => {
          const roles = (m.role ?? '').split(',').map(r => r.trim());
          const aefvRole = roles.find(r => ROLE_LABELS[r]) ?? '';
          return (
            <div key={m.id} className="flex flex-col items-center gap-1.5">
              <div className={`w-10 h-10 rounded-full bg-gradient-to-br ${AVATAR_COLORS[i % AVATAR_COLORS.length]} flex items-center justify-center text-sm font-bold text-white`}>
                {initials(m)}
              </div>
              <p className="text-xs font-medium text-foreground text-center leading-tight">
                {m.first_name}
              </p>
              {aefvRole && (
                <p className="text-[10px] text-muted-foreground text-center">
                  {ROLE_LABELS[aefvRole]}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
