import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { updateUserPreferences } from '@/lib/api';
import { normaliserCouleurSidebar } from '@/lib/preferencesTheme';

export type ThemeMode = 'light' | 'dark' | 'system';
export type NavLayout = 'expanded' | 'collapsed';

export interface ThemePreferences {
  mode: ThemeMode;
  /**
   * Couleur choisie par le membre, ou `null` pour suivre le thème de l'église.
   *
   * `null` n'est pas « pas de couleur » : c'est « celle du thème ». La barre
   * retombe alors sur `--color-sidebar`, que chaque thème définit (voir
   * `index.css`). Cf. `lib/preferencesTheme.ts` pour l'arbitrage.
   */
  sidebarColor: string | null;
  navLayout: NavLayout;
}

const DEFAULTS: ThemePreferences = {
  mode: 'light',
  sidebarColor: null,
  navLayout: 'expanded',
};

const LS_KEY = 'aef_theme_prefs';

interface ThemeContextValue {
  prefs: ThemePreferences;
  updatePrefs: (partial: Partial<ThemePreferences>) => void;
  /** Sauvegarde sur le serveur. Passer `override` pour éviter le stale-closure
   *  quand appelé juste après updatePrefs(). */
  savePrefsToServer: (override?: Partial<ThemePreferences>) => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}

function applyTheme(prefs: ThemePreferences) {
  const root = document.documentElement;
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const isDark = prefs.mode === 'dark' || (prefs.mode === 'system' && prefersDark);
  root.classList.toggle('dark', isDark);
  // On RETIRE la propriété quand aucune couleur n'est choisie, au lieu de poser
  // une valeur : c'est son absence qui laisse `.sidebar-gradient` retomber sur
  // `var(--color-sidebar)`, donc sur le thème de l'église. La poser à `null`
  // n'effacerait rien — `setProperty` sérialiserait la chaîne « null ».
  if (prefs.sidebarColor) {
    root.style.setProperty('--sidebar-color-override', prefs.sidebarColor);
  } else {
    root.style.removeProperty('--sidebar-color-override');
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [prefs, setPrefs] = useState<ThemePreferences>(() => {
    try {
      const stored = localStorage.getItem(LS_KEY);
      if (stored) {
        const lu = { ...DEFAULTS, ...JSON.parse(stored) };
        // Migration : l'ancien défaut `#1e3a6e` était aussi la pastille
        // « Bleu AEF ». Il est relu comme « jamais choisi », donc suivant le
        // thème (le raisonnement complet est dans `preferencesTheme.ts`).
        return { ...lu, sidebarColor: normaliserCouleurSidebar(lu.sidebarColor) };
      }
    } catch { /* localStorage indisponible ou JSON corrompu → défauts */ }
    return DEFAULTS;
  });

  useEffect(() => {
    applyTheme(prefs);
  }, [prefs]);

  const updatePrefs = useCallback((partial: Partial<ThemePreferences>) => {
    setPrefs(prev => {
      const next = { ...prev, ...partial };
      localStorage.setItem(LS_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const savePrefsToServer = useCallback(async (override?: Partial<ThemePreferences>) => {
    try {
      // Si override est fourni, on le fusionne avec prefs pour éviter le stale-closure
      // quand appelé immédiatement après updatePrefs()
      await updateUserPreferences(override ? { ...prefs, ...override } : prefs);
    } catch {
      // Silencieux — localStorage sert de fallback
    }
  }, [prefs]);

  return (
    <ThemeContext.Provider value={{ prefs, updatePrefs, savePrefsToServer }}>
      {children}
    </ThemeContext.Provider>
  );
}
