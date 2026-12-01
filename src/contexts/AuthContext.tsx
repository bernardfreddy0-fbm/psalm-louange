import { createContext, useContext, useState, useEffect, useCallback, useRef, type ReactNode } from 'react';
import { checkAuth, login as apiLogin, logout as apiLogout, getPermissions, type User } from '@/lib/api';
import { purgerJetonsHerites } from '@/lib/apiClient';
import { lireSessionMemorisee, memoriserSession, oublierSession, stockageOnglet } from '@/lib/sessionMemorisee';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  permissionsLoading: boolean;
  permissions: Record<string, string[]>;
  hasPermission: (action: string) => boolean;
  refreshPermissions: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  permissionsLoading: true,
  permissions: {},
  hasPermission: () => false,
  refreshPermissions: async () => {},
  login: async () => { throw new Error('Auth context unavailable'); },
  logout: async () => {},
});

const REFRESH_INTERVAL = 5 * 60 * 1000; // 5 min

/**
 * Session déjà connue de cet onglet (voir `lib/sessionMemorisee.ts`). Lue une
 * seule fois, au chargement du module : c'est elle qui évite l'écran vide puis
 * le squelette gris à chaque rechargement. L'API la confirme juste après.
 */
const sessionAuDemarrage = (() => {
  const stockage = stockageOnglet();
  return stockage ? lireSessionMemorisee(stockage) : null;
})();

function oublierSessionOnglet() {
  const stockage = stockageOnglet();
  if (stockage) oublierSession(stockage);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser]                     = useState<User | null>(sessionAuDemarrage?.user ?? null);
  const [loading, setLoading]               = useState(!sessionAuDemarrage);
  const [permissionsLoading, setPermLoad]   = useState(!sessionAuDemarrage);
  const [permissions, setPermissions]       = useState<Record<string, string[]>>(sessionAuDemarrage?.permissions ?? {});
  const intervalRef                         = useRef<ReturnType<typeof setInterval> | null>(null);

  const loadPermissions = useCallback(async () => {
    try {
      const data = await getPermissions();
      setPermissions(data.permissions || {});
    } catch {
      // Keep previous permissions on error — don't wipe them
    } finally {
      setPermLoad(false);
    }
  }, []);

  // Start/stop auto-refresh
  const startRefresh = useCallback(() => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    intervalRef.current = setInterval(loadPermissions, REFRESH_INTERVAL);
  }, [loadPermissions]);

  const stopRefresh = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  // Refresh on tab focus (user comes back after a while)
  useEffect(() => {
    const onFocus = () => { if (user) loadPermissions(); };
    document.addEventListener('visibilitychange', onFocus);
    return () => document.removeEventListener('visibilitychange', onFocus);
  }, [user, loadPermissions]);

  // Garde la session de l'onglet à jour, pour le prochain rechargement.
  useEffect(() => {
    const stockage = stockageOnglet();
    if (!stockage || loading || permissionsLoading) return;
    if (user) memoriserSession(stockage, user, permissions);
    else oublierSession(stockage);
  }, [user, permissions, loading, permissionsLoading]);

  // Session expirée (HTTP 401) → déconnexion automatique
  useEffect(() => {
    const onUnauthorized = () => {
      oublierSessionOnglet();
      stopRefresh();
      setUser(null);
      setPermissions({});
      setPermLoad(false);
      // Redirection gérée par <RequireAuth> qui détecte user === null
    };
    window.addEventListener('aef:unauthorized', onUnauthorized);
    return () => window.removeEventListener('aef:unauthorized', onUnauthorized);
  }, [stopRefresh]);

  // Boot: check auth then load permissions — setLoading(false) only AFTER permissions ready
  useEffect(() => {
    const init = async () => {
      try {
        // Avec une session mémorisée, l'écran est déjà affiché : cette
        // vérification tourne en arrière-plan et ne fait que confirmer ou
        // retirer la session.
        const u = await checkAuth();
        setUser(u);
        if (!u) {
          oublierSessionOnglet();
          setPermissions({});
        }
        if (u) {
          // Session établie : on peut retirer les copies locales des jetons,
          // héritées d'avant la bascule vers les cookies `httpOnly`. La purge
          // sonde elle-même que le cookie authentifie seul avant d'effacer.
          void purgerJetonsHerites();
          await loadPermissions();
          startRefresh();
        } else {
          setPermLoad(false);
        }
      } finally {
        setLoading(false);
      }
    };
    init();
    return () => stopRefresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hasPermission = useCallback((action: string): boolean => {
    if (!user) return false;
    // 1. Permission directe individuelle (style Active Directory)
    if (user.effective_permissions?.includes(action)) return true;
    // 2. Permission via le rôle (RBAC classique)
    const allowedRoles = permissions[action] || [];
    if (allowedRoles.length === 0) return false;
    return user.role.split(',').some(r => allowedRoles.includes(r.trim()));
  }, [user, permissions]);

  const login = async (email: string, password: string) => {
    const u = await apiLogin(email, password);
    setUser(u);
    setPermLoad(true);
    await loadPermissions();
    startRefresh();
  };

  const logout = async () => {
    oublierSessionOnglet();
    stopRefresh();
    await apiLogout();
    setUser(null);
    setPermissions({});
    setPermLoad(false);
  };

  return (
    <AuthContext.Provider value={{
      user, loading, permissionsLoading: permissionsLoading,
      permissions, hasPermission,
      refreshPermissions: loadPermissions,
      login, logout,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
