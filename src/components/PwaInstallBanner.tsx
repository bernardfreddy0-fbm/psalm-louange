/**
 * PwaInstallBanner — bandeau d'installation PWA
 *
 * S'affiche sur mobile quand le navigateur émet l'événement `beforeinstallprompt`
 * (Chrome/Edge Android). Sur iOS, affiche un guide manuel (Safari → Partager → Écran d'accueil).
 * Disparaît définitivement si l'utilisateur clique "Non merci" (localStorage).
 */
import { useState, useEffect } from 'react';
import { Download, X, Share } from 'lucide-react';

const DISMISSED_KEY = 'aef_pwa_install_dismissed';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function isIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

function isInStandaloneMode() {
  return window.matchMedia('(display-mode: standalone)').matches
    || ('standalone' in navigator && (navigator as Navigator & { standalone?: boolean }).standalone === true);
}

// Sur iOS Safari il n'y a pas d'événement beforeinstallprompt : le guide manuel
// est décidé dès le premier rendu (état initial), pas dans un effet.
function iosGuideEligible() {
  return isIos() && !isInStandaloneMode() && !localStorage.getItem(DISMISSED_KEY);
}

export default function PwaInstallBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosGuide]                      = useState(iosGuideEligible);
  const [visible, setVisible]               = useState(iosGuideEligible);

  useEffect(() => {
    // Ne rien afficher si déjà installé ou déjà refusé
    if (isInStandaloneMode()) return;
    if (localStorage.getItem(DISMISSED_KEY)) return;
    if (isIos()) return; // guide iOS géré via l'état initial

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setVisible(true);
    };

    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  function dismiss() {
    localStorage.setItem(DISMISSED_KEY, '1');
    setVisible(false);
  }

  async function install() {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setVisible(false);
    }
    setDeferredPrompt(null);
  }

  if (!visible) return null;

  return (
    <div
      className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-sm"
      role="banner"
      aria-label="Installer l'application"
    >
      <div className="bg-card border border-border rounded-2xl shadow-2xl p-4 flex flex-col gap-3">
        {/* Header */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
              <Download size={18} className="text-primary" />
            </div>
            <div>
              <p className="text-sm font-bold text-foreground leading-tight">Installer AEF Louange</p>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {showIosGuide
                  ? 'Accès rapide depuis ton écran d\'accueil'
                  : 'Application rapide, fonctionne hors ligne'}
              </p>
            </div>
          </div>
          <button
            onClick={dismiss}
            aria-label="Fermer"
            className="p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors shrink-0"
          >
            <X size={16} />
          </button>
        </div>

        {/* iOS guide */}
        {showIosGuide && (
          <div className="bg-muted/60 rounded-xl px-3 py-2.5 text-[11px] text-muted-foreground space-y-1">
            <p className="flex items-center gap-2">
              <Share size={13} className="text-primary shrink-0" />
              <span>Appuie sur <strong className="text-foreground">Partager</strong> dans la barre Safari</span>
            </p>
            <p className="pl-[21px]">
              puis <strong className="text-foreground">Sur l'écran d'accueil</strong> <span className="text-base">＋</span>
            </p>
          </div>
        )}

        {/* Actions */}
        {!showIosGuide && (
          <div className="flex gap-2">
            <button
              onClick={dismiss}
              className="flex-1 py-2 rounded-xl text-sm font-medium text-muted-foreground hover:text-foreground bg-muted hover:bg-muted/80 transition-colors"
            >
              Non merci
            </button>
            <button
              onClick={install}
              className="flex-1 py-2 rounded-xl text-sm font-medium bg-primary text-primary-foreground hover:opacity-90 transition-opacity"
            >
              Installer
            </button>
          </div>
        )}

        {showIosGuide && (
          <button
            onClick={dismiss}
            className="w-full py-2 rounded-xl text-sm font-medium text-muted-foreground hover:text-foreground bg-muted hover:bg-muted/80 transition-colors"
          >
            Compris
          </button>
        )}
      </div>
    </div>
  );
}
