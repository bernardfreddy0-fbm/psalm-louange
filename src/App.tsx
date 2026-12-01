import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { ThemeProvider } from '@/contexts/ThemeContext';
import ThemePlateformeSync from '@/components/ThemePlateformeSync';
import { hasRole } from '@/lib/utils';
import { Toaster } from '@/components/ui/toast';
import { ErrorBoundary } from '@/components/ErrorBoundary';

// ── Chargement immédiat — toujours nécessaires dès le démarrage ───────────────
import AppLayout        from '@/components/AppLayout';
import LoginPage        from '@/pages/LoginPage';
import PwaInstallBanner from '@/components/PwaInstallBanner';

// ── Chargement différé — chaque page charge uniquement quand visitée ──────────
const DashboardPage       = lazy(() => import('@/pages/DashboardPage'));
const DispoPage           = lazy(() => import('@/pages/DispoPage'));
const MonPlanningPage     = lazy(() => import('@/pages/MonPlanningPage'));
const EvenementsPage      = lazy(() => import('@/pages/EvenementsPage'));
const ChantsProjectionPage = lazy(() => import('@/pages/ChantsProjectionPage'));
const ProfilPage          = lazy(() => import('@/pages/ProfilPage'));
const JournalPage         = lazy(() => import('@/pages/JournalPage'));
const ConfigurationPage   = lazy(() => import('@/pages/ConfigurationPage'));
const AccesConsolePage    = lazy(() => import('@/pages/AccesConsolePage'));
const NotFoundPage        = lazy(() => import('@/pages/NotFoundPage'));
const AbsencesPage        = lazy(() => import('@/pages/AbsencesPage'));
const ProgrammePage       = lazy(() => import('@/pages/ProgrammePage'));
const PlanningGestionPage = lazy(() => import('@/pages/PlanningGestionPage'));
const MembresPage         = lazy(() => import('@/pages/MembresPage'));
const RotationsPage       = lazy(() => import('@/pages/RotationsPage'));
// FeuilleChangtsPage fusionné dans ChantsProjectionPage
// ChatPage retiré — pas de besoin communauté pour l'instant
// ArchivesPage conservée sur disque mais retirée du routing.
//
// Modules MIS EN SOMMEIL le 2026-11-01 : Live (`LiveServicePage`, `components/live/`),
// AEFV (`Video*Page`, `ArchivesVideoPage`, `components/video/`) et Prédications
// (`PredicationsPage`). Aucun usage mesuré (`docs/passation/09`, §4) ; ils seront
// retravaillés. Leur code reste sur disque, débranché : ni route, ni lien, ni
// octet dans le bundle. Leurs anciennes adresses renvoient au tableau de bord
// (voir `MODULES_EN_SOMMEIL` plus bas). Pour en rebrancher un : rétablir son
// `lazy()`, sa route et son entrée dans `AppLayout`.
//
// Module Conducteur (`ConducteurPage`, éditeur du déroulé avec durées) MIS EN
// SOMMEIL le 2026-11-29 à la demande du porteur, même méthode. Les données du
// déroulé (`/runsheet`) restent servies et lues ailleurs (Programme, suppression
// d'un service) : seule la page est débranchée.
const ResetPasswordPage   = lazy(() => import('@/pages/ResetPasswordPage'));

// ── Fallback de chargement ────────────────────────────────────────────────────

/**
 * Squelette affiché pendant le téléchargement d'une page. Il n'apparaît
 * qu'après un court délai (`apparition-differee`, voir index.css) : au
 * rechargement, la page arrive presque toujours avant, et l'afficher quand même
 * faisait clignoter l'écran en gris.
 */
function PageLoader() {
  return (
    <div className="flex-1 p-4 lg:p-6 space-y-4 animate-pulse apparition-differee">
      <div className="h-8 w-48 bg-muted rounded-lg" />
      <div className="h-4 w-72 bg-muted/60 rounded-lg" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-6">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="h-28 bg-muted rounded-2xl" />
        ))}
      </div>
      <div className="h-64 bg-muted rounded-2xl mt-4" />
    </div>
  );
}

// ── Query client ──────────────────────────────────────────────────────────────

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 1000 * 60 * 5, retry: 1 },
  },
});

// ── Guards ────────────────────────────────────────────────────────────────────

function Spinner() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <Spinner />;
  if (!user) return <Navigate to="/connexion" replace />;
  return <>{children}</>;
}

function RequireRole({ roles, children }: { roles: string[]; children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <Spinner />;
  if (!user) return <Navigate to="/connexion" replace />;
  if (!hasRole(user.role || '', [...roles, 'dev'])) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function RequirePermission({ action, children }: { action: string; children: React.ReactNode }) {
  const { user, loading, hasPermission, permissionsLoading } = useAuth();
  if (loading || permissionsLoading) return <Spinner />;
  if (!user) return <Navigate to="/" replace />;
  if (!hasPermission(action)) return <Navigate to="/" replace />;
  return <>{children}</>;
}

// ── Routes ────────────────────────────────────────────────────────────────────

/** Anciennes adresses des modules en sommeil (Live, AEFV, Prédications, Conducteur). */
const MODULES_EN_SOMMEIL = [
  'conducteur',
  'live', 'live/*',
  'video', 'video/*',
  'archives', 'archives/*',
  'predications',
];

function AppRoutes() {
  return (
    <Routes>
      <Route path="/connexion" element={<LoginPage />} />
      <Route path="/reset-password" element={
        <Suspense fallback={<PageLoader />}><ResetPasswordPage /></Suspense>
      } />

      {/* PUBLIC — tableau de disponibilité de groupe. Hors RequireAuth :
          chacun ouvre le lien reçu dans le groupe WhatsApp, sans compte. */}
      <Route path="/dispo/:token" element={
        <Suspense fallback={<PageLoader />}><DispoPage /></Suspense>
      } />

      <Route
        element={
          <RequireAuth>
            <AppLayout />
          </RequireAuth>
        }
      >
        <Route index element={
          <ErrorBoundary pageName="Tableau de bord"><Suspense fallback={<PageLoader />}><DashboardPage /></Suspense></ErrorBoundary>
        } />
        <Route path="mon-planning" element={
          <ErrorBoundary pageName="Mon planning"><Suspense fallback={<PageLoader />}><MonPlanningPage /></Suspense></ErrorBoundary>
        } />
        <Route path="absences" element={
          <RequireRole roles={['responsable_louange', 'pasteur']}>
            <ErrorBoundary pageName="Absences"><Suspense fallback={<PageLoader />}><AbsencesPage /></Suspense></ErrorBoundary>
          </RequireRole>
        } />
        {/* Disponibilités, fusionnée dans Mon planning (« Mes absences », « Je ne
            peux plus ») — docs/passation/11-presence.md. */}
        <Route path="disponibilites" element={<Navigate to="/mon-planning" replace />} />
        {/* Route communauté retirée — pas de backend temps réel pour l'instant */}
        <Route path="evenements" element={
          <ErrorBoundary pageName="Événements"><Suspense fallback={<PageLoader />}><EvenementsPage /></Suspense></ErrorBoundary>
        } />
        <Route path="chants" element={
          <RequireRole roles={['projectionniste', 'responsable_louange', 'dirigeant', 'conducteur_louange']}>
            <ErrorBoundary pageName="Chants & Projection"><Suspense fallback={<PageLoader />}><ChantsProjectionPage /></Suspense></ErrorBoundary>
          </RequireRole>
        } />
        <Route path="programme" element={
          <ErrorBoundary pageName="Programme"><Suspense fallback={<PageLoader />}><ProgrammePage /></Suspense></ErrorBoundary>
        } />
        <Route path="planning-gestion" element={
          <RequirePermission action="planning_edit">
            <ErrorBoundary pageName="Gestion planning"><Suspense fallback={<PageLoader />}><PlanningGestionPage /></Suspense></ErrorBoundary>
          </RequirePermission>
        } />
        <Route path="membres" element={
          <ErrorBoundary pageName="Membres"><Suspense fallback={<PageLoader />}><MembresPage /></Suspense></ErrorBoundary>
        } />
        <Route path="rotations" element={
          <RequirePermission action="planning_edit">
            <ErrorBoundary pageName="Rotations"><Suspense fallback={<PageLoader />}><RotationsPage /></Suspense></ErrorBoundary>
          </RequirePermission>
        } />
        <Route path="profil" element={
          <ErrorBoundary pageName="Mon profil"><Suspense fallback={<PageLoader />}><ProfilPage /></Suspense></ErrorBoundary>
        } />
        {/* Fusionnés dans la console « Accès et rôles » */}
        <Route path="departements" element={<Navigate to="/acces" replace />} />
        <Route path="permissions" element={<Navigate to="/acces" replace />} />
        <Route path="journal" element={
          <RequirePermission action="config_edit">
            <ErrorBoundary pageName="Journal"><Suspense fallback={<PageLoader />}><JournalPage /></Suspense></ErrorBoundary>
          </RequirePermission>
        } />
        <Route path="configuration" element={
          <RequirePermission action="config_edit">
            <ErrorBoundary pageName="Configuration"><Suspense fallback={<PageLoader />}><ConfigurationPage /></Suspense></ErrorBoundary>
          </RequirePermission>
        } />
        <Route path="acces" element={
          <ErrorBoundary pageName="Accès et rôles"><Suspense fallback={<PageLoader />}><AccesConsolePage /></Suspense></ErrorBoundary>
        } />
        {/* feuille-chants — redirige vers /chants (module fusionné) */}
        <Route path="feuille-chants" element={<Navigate to="/chants" replace />} />
        <Route path="planning-complet" element={<Navigate to="/mon-planning" replace />} />
        {/* Modules en sommeil : un favori ou un raccourci ancien mène au tableau
            de bord, pas sur une page « introuvable ». */}
        {MODULES_EN_SOMMEIL.map(chemin => (
          <Route key={chemin} path={chemin} element={<Navigate to="/" replace />} />
        ))}
      </Route>

      <Route path="*" element={
        <Suspense fallback={<PageLoader />}><NotFoundPage /></Suspense>
      } />
    </Routes>
  );
}

// ── App root ──────────────────────────────────────────────────────────────────

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ThemeProvider>
          <ThemePlateformeSync />
          <BrowserRouter>
            <AppRoutes />
            <Toaster />
            <PwaInstallBanner />
          </BrowserRouter>
        </ThemeProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
