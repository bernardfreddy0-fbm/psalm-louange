import { useState } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { hasRole } from '@/lib/utils';
import { LiveBanner } from '@/components/LiveBanner';
import {
  LayoutDashboard, CalendarDays, Calendar,
  User, LogOut, Menu, X, Church,
  Ban, Sun, Moon, LayoutGrid,
  Users, BarChart2, FileText, Layers, ScrollText, Settings, ShieldCheck,
} from 'lucide-react';

const ROLE_DISPLAY: Record<string, string> = {
  pasteur:               'Pasteur',
  responsable_louange:   'Responsable Louange',
  choriste:              'Choriste',
  bassiste:              'Bassiste',
  batteur:               'Batteur',
  guitariste_electrique: 'Guitariste élec.',
  guitariste_acoustique: 'Guitariste acou.',
  pianiste:              'Pianiste',
  sonorisateur:          'Sonorisateur',
  projectionniste:       'Projectionniste',
  videaste:              'Vidéaste',
  dev:                   'Développeur',
};

function formatRole(role?: string | null): string {
  if (!role) return 'Membre';
  const primary = role.split(',')[0].trim();
  return ROLE_DISPLAY[primary] || primary.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

const pageTitles: Record<string, string> = {
  '/': 'Tableau de bord',
  '/mon-planning': 'Mon planning',
  '/absences': 'Absences des membres',
  '/chants': 'Chants & Projection',
  '/programme': 'Programme',
  '/planning-gestion': 'Gestion du planning',
  '/evenements': 'Événements',
  '/profil': 'Mon profil',
  '/membres': 'Membres',
  '/rotations': 'Rotations & équité',
};

function getSubtitle(pathname: string): string {
  if (pageTitles[pathname]) return pageTitles[pathname];
  return '';
}

interface NavItem { to: string; icon: React.ElementType; label: string }
interface NavSection { label: string; items: NavItem[] }

export default function AppLayout() {
  const { user, logout, hasPermission } = useAuth();
  const { prefs, updatePrefs } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  if (!user) return null;

  const role = user.role || '';
  const isDev = hasRole(role, ['dev']);
  const subtitle = getSubtitle(location.pathname);
  const isDark = prefs.mode === 'dark';

  const canAccessChants = hasRole(role, ['projectionniste', 'responsable_louange', 'dirigeant', 'conducteur_louange']) || isDev;

  const navSections: NavSection[] = [
    {
      label: 'Principal',
      items: [
        { to: '/', icon: LayoutDashboard, label: 'Tableau de bord' },
        ...(!hasPermission('planning_edit')
          ? [{ to: '/mon-planning', icon: CalendarDays, label: 'Mon planning' }]
          : []),
      ],
    },
    {
      label: 'Mon équipe',
      items: [
        { to: '/membres', icon: Users, label: 'Membres' },
      ],
    },
    {
      label: 'Culte',
      items: [
        { to: '/evenements', icon: Calendar, label: 'Événements' },
        { to: '/programme', icon: FileText, label: 'Programme' },
        ...(canAccessChants
          ? [{ to: '/chants', icon: Layers, label: 'Chants & Projection' }]
          : []),
      ],
    },
    ...(() => {
      const items: NavItem[] = [];
      if (hasPermission('planning_edit')) {
        items.push(
          { to: '/planning-gestion', icon: LayoutGrid, label: 'Gestion planning' },
          { to: '/rotations', icon: BarChart2, label: 'Rotations & équité' },
          { to: '/absences', icon: Ban, label: 'Absences membres' },
        );
      }
      const isAnyAdmin = !!user?.is_admin_general || (user?.admin_department_ids?.length ?? 0) > 0;
      if (isAnyAdmin) {
        items.push({ to: '/acces', icon: ShieldCheck, label: 'Accès et rôles' });
      }
      if (hasPermission('config_edit')) {
        items.push({ to: '/journal', icon: ScrollText, label: 'Journal' });
        items.push({ to: '/configuration', icon: Settings, label: 'Configuration' });
      }
      return items.length ? [{ label: 'Administration', items }] : [];
    })(),
    {
      label: 'Mon compte',
      items: [
        { to: '/profil', icon: User, label: 'Mon profil' },
      ],
    },
  ];

  const handleLogout = async () => { await logout(); navigate('/connexion'); };

  const userName = `${user.first_name} ${user.last_name || ''}`.trim();
  const userInitials = `${user.first_name?.[0] ?? ''}${user.last_name?.[0] ?? ''}`.toUpperCase();

  const isAdminPlanning = hasPermission('planning_edit');

  const mobileNavItems = [
    { to: '/', icon: LayoutDashboard, label: 'Accueil' },
    ...(isAdminPlanning
      ? [{ to: '/planning-gestion', icon: LayoutGrid, label: 'Planning' }]
      : [{ to: '/mon-planning', icon: CalendarDays, label: 'Planning' }]
    ),
    ...(isAdminPlanning
      ? [{ to: '/rotations', icon: BarChart2, label: 'Rotations' }]
      : [{ to: '/evenements', icon: Calendar, label: 'Événements' }]
    ),
    { to: '/profil', icon: User, label: 'Profil' },
  ];

  return (
    <div className="min-h-screen flex bg-background">

      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-foreground/30 z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* ── SIDEBAR ── */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-50 w-[240px] sidebar-gradient flex flex-col transform transition-transform duration-200 lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        // La surcharge n'est posée QUE si le membre a choisi sa couleur, et
        // seulement en mode clair. Sans elle, `.sidebar-gradient` retombe sur
        // `var(--color-sidebar)` — la barre du thème d'église, déclinaison
        // sombre comprise. En mode sombre, le choix personnel reste ignoré
        // (une couleur vive y jurerait), mais le noir n'est plus codé en dur :
        // il vient du thème.
        style={(!isDark && prefs.sidebarColor
          ? { '--sidebar-color-override': prefs.sidebarColor }
          : {}) as React.CSSProperties}
      >
        {/* Logo — le nom de l'église et une marque plate, l'or du thème sur le bleu
            nuit (`--connexion-accent` : la teinte claire, vérifiée lisible sur fond
            sombre de marque). */}
        <div className="h-16 px-5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-md border border-white/15 bg-white/5 flex items-center justify-center shrink-0">
              <Church size={16} strokeWidth={1.75} className="text-(color:--connexion-accent)" aria-hidden />
            </div>
            <div className="leading-tight">
              <p className="text-sm font-semibold text-white">Église AEF</p>
              <p className="text-xs text-white/60">Espace louange</p>
            </div>
          </div>
          <button className="lg:hidden w-9 h-9 -mr-2 rounded-md flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 transition-colors" onClick={() => setSidebarOpen(false)} aria-label="Fermer le menu">
            <X size={18} />
          </button>
        </div>

        {/* Nav */}
        <nav className="flex-1 overflow-y-auto px-3 pb-4" aria-label="Menu latéral">
          {navSections.map((section, i) => (
            <div key={section.label} className={i === 0 ? 'pt-2' : 'pt-6'}>
              <p className="px-3 pb-2 text-xs font-medium text-white/55">
                {section.label}
              </p>
              <div className="space-y-0.5">
                {section.items.map(item => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    onClick={() => setSidebarOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 h-9 px-3 rounded-md text-sm transition-colors ${
                        isActive
                          ? 'bg-white/12 text-white font-medium shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                          : 'text-white/75 hover:bg-white/8 hover:text-white'
                      }`
                    }
                  >
                    <item.icon size={16} strokeWidth={1.75} className="shrink-0" aria-hidden />
                    {item.label}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>

        {/* User footer */}
        <div className="px-3 py-3 border-t border-white/10 shrink-0">
          <div className="flex items-center gap-2.5 px-2 pb-2">
            <div className="w-8 h-8 rounded-full bg-white/12 flex items-center justify-center text-white text-xs font-medium shrink-0" aria-hidden>
              {userInitials}
            </div>
            <div className="flex-1 min-w-0 leading-tight">
              <p className="text-sm font-medium text-white truncate">{userName}</p>
              <p className="text-xs text-white/60 truncate">{formatRole(user.role)}</p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="flex items-center gap-2.5 h-9 px-3 rounded-md text-sm text-white/70 hover:text-white hover:bg-white/8 transition-colors w-full"
          >
            <LogOut size={16} strokeWidth={1.75} aria-hidden />
            Déconnexion
          </button>
        </div>
      </aside>

      {/* ── MAIN AREA ── */}
      <div className="flex-1 min-w-0 flex flex-col">

        {/* Header */}
        <header className="h-14 border-b border-border flex items-center px-4 lg:px-8 bg-card shrink-0">
          <button
            className="lg:hidden mr-3 text-foreground p-1 -ml-1 rounded-lg hover:bg-muted touch-manipulation"
            onClick={() => setSidebarOpen(true)}
            aria-label="Ouvrir le menu"
            aria-expanded={sidebarOpen}
          >
            <Menu size={22} />
          </button>
          <span className="text-sm font-medium text-foreground flex-1 truncate">{subtitle}</span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => updatePrefs({ mode: isDark ? 'light' : 'dark' })}
              title={isDark ? 'Mode clair' : 'Mode sombre'}
              aria-label={isDark ? 'Passer en mode clair' : 'Passer en mode sombre'}
              className="w-9 h-9 rounded-md flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors touch-manipulation"
            >
              {isDark ? <Sun size={16} strokeWidth={1.75} /> : <Moon size={16} strokeWidth={1.75} />}
            </button>
            <div className="w-8 h-8 rounded-full bg-muted border border-border flex items-center justify-center text-foreground text-xs font-medium shrink-0" aria-hidden>
              {userInitials}
            </div>
            <span className="hidden lg:block text-sm text-foreground font-medium">{userName}</span>
          </div>
        </header>

        {/* Page content */}
        <div className="flex-1 p-4 lg:px-8 lg:py-6 overflow-auto pb-[84px] lg:pb-6">
          <LiveBanner />
          <Outlet />
        </div>
      </div>

      {/* ── MOBILE BOTTOM NAV ── */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-card border-t border-border flex"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
        aria-label="Navigation principale"
      >
        {mobileNavItems.map(item => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={({ isActive }) =>
              `flex-1 flex flex-col items-center justify-center pt-2.5 pb-2 gap-1 min-h-[56px] transition-colors touch-manipulation relative ${
                isActive ? 'text-primary' : 'text-muted-foreground'
              }`
            }
          >
            {({ isActive }) => (
              <>
                {isActive && (
                  <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-primary" />
                )}
                <item.icon size={20} strokeWidth={1.75} aria-hidden />
                <span className="text-[11px] font-medium leading-none">{item.label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
