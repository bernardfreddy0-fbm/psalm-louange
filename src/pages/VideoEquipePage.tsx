import { useQuery } from '@tanstack/react-query';
import { fetchAEFVTeam, type AEFVMember } from '@/lib/archivesMeta';
import { Phone, MessageCircle, Users } from 'lucide-react';

const ROLE_LABELS: Record<string, string> = {
  responsable_video:        'Responsable vidéo',
  referent_planning_video:  'Référent planning',
  referent_technique_video: 'Référent technique',
  videaste:                 'Vidéaste',
};

const ROLE_ORDER = ['responsable_video', 'referent_planning_video', 'referent_technique_video', 'videaste'];

function getAefvRole(m: AEFVMember): string {
  const roles = (m.role ?? '').split(',').map(r => r.trim());
  return roles.find(r => ROLE_LABELS[r]) ?? '';
}

const AVATAR_COLORS = [
  'from-indigo-500 to-purple-600',
  'from-blue-500 to-cyan-600',
  'from-emerald-500 to-teal-600',
  'from-amber-500 to-orange-600',
  'from-pink-500 to-rose-600',
];

function initials(m: AEFVMember) {
  return `${m.first_name[0] ?? ''}${m.last_name[0] ?? ''}`.toUpperCase();
}

export default function VideoEquipePage() {
  const { data: team = [], isLoading } = useQuery({
    queryKey: ['aefv-team'],
    queryFn:  fetchAEFVTeam,
  });

  const sorted = [...team].sort((a, b) => {
    const ra = ROLE_ORDER.indexOf(getAefvRole(a));
    const rb = ROLE_ORDER.indexOf(getAefvRole(b));
    return (ra === -1 ? 99 : ra) - (rb === -1 ? 99 : rb);
  });

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="h-24 rounded-xl bg-muted animate-pulse" />
        ))}
      </div>
    );
  }

  if (sorted.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 gap-3 text-muted-foreground">
        <Users className="w-10 h-10 opacity-30" />
        <p className="text-sm">Aucun membre AEFV trouvé</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {sorted.map((m, i) => {
        const role = getAefvRole(m);
        return (
          <div key={m.id} className="rounded-xl border border-border bg-card p-4 flex items-center gap-3">
            <div className={`w-12 h-12 rounded-full bg-gradient-to-br ${AVATAR_COLORS[i % AVATAR_COLORS.length]} flex items-center justify-center text-sm font-bold text-white shrink-0`}>
              {initials(m)}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-foreground">
                {m.first_name} {m.last_name}
              </p>
              {role && (
                <p className="text-xs text-muted-foreground">{ROLE_LABELS[role]}</p>
              )}
            </div>
            {m.phone && (
              <div className="flex gap-1 shrink-0">
                <a
                  href={`tel:${m.phone}`}
                  className="w-8 h-8 rounded-lg bg-muted hover:bg-muted/80 flex items-center justify-center transition-colors"
                  title="Appeler"
                >
                  <Phone className="w-4 h-4 text-muted-foreground" />
                </a>
                <a
                  href={`https://wa.me/${m.phone.replace(/\D/g, '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-8 h-8 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 flex items-center justify-center transition-colors"
                  title="WhatsApp"
                >
                  <MessageCircle className="w-4 h-4 text-emerald-500" />
                </a>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
