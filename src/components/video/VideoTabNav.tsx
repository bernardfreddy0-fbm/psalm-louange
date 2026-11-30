import { NavLink } from 'react-router-dom';
import { LayoutDashboard, Calendar, Video, Users } from 'lucide-react';

const TABS = [
  { to: '/video',          label: 'Vue d\'ensemble', icon: LayoutDashboard, end: true },
  { to: '/video/planning', label: 'Planning',         icon: Calendar,        end: false },
  { to: '/video/archives', label: 'Archives',         icon: Video,           end: false },
  { to: '/video/equipe',   label: 'Équipe',           icon: Users,           end: false },
] as const;

export function VideoTabNav() {
  return (
    <nav className="flex gap-1 border-b border-border pb-0 mb-2">
      {TABS.map(tab => (
        <NavLink
          key={tab.to}
          to={tab.to}
          end={tab.end}
          className={({ isActive }) =>
            `flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-t-md transition-colors border-b-2 -mb-px
             ${isActive
               ? 'border-primary text-foreground'
               : 'border-transparent text-muted-foreground hover:text-foreground hover:border-border'
             }`
          }
        >
          <tab.icon className="w-3.5 h-3.5" />
          {tab.label}
        </NavLink>
      ))}
    </nav>
  );
}
