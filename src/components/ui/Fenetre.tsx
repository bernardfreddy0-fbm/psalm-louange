import { useEffect, useRef, useState, type ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';

/**
 * Fenêtre modale commune.
 *
 * L'audit d'accessibilité du 2026-11-29 (WCAG 2.1 AA) a trouvé les fenêtres du
 * planning construites à la main, chacune avec un `<div fixed>` : le focus
 * restait sur le bouton d'ouverture, Tab sortait de la fenêtre, Échap ne fermait
 * rien, et la plupart n'avaient ni `role="dialog"` ni titre lié. Ce composant
 * règle tout cela une fois, sur Radix (déjà utilisé par `ConfirmDialog`) :
 *
 *  - `role="dialog"`, `aria-modal`, titre relié par `aria-labelledby` ;
 *  - à l'ouverture, le focus va au PREMIER CHAMP du contenu (pas à la croix) ;
 *  - Tab et Maj+Tab restent dans la fenêtre ;
 *  - Échap, clic sur le fond ou croix ferment — sauf si `fermetureBloquee`
 *    (une action en cours qu'il ne faut pas interrompre) ;
 *  - à la fermeture, le focus revient au bouton qui l'avait ouverte — y compris
 *    quand la page retire la fenêtre du DOM au lieu de passer `open={false}`.
 *
 * Le fond défile si le contenu dépasse l'écran (zoom 200 %, téléphone).
 */

const LARGEURS = { sm: 'max-w-sm', md: 'max-w-md', lg: 'max-w-lg', '2xl': 'max-w-2xl' } as const;

const FOCUSABLE = 'input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

export function Fenetre({
  open, onClose, titre, icone, description, taille = 'md', alignement = 'centre', fermetureBloquee = false, pied, children,
}: {
  open: boolean;
  onClose: () => void;
  /** Nom accessible de la fenêtre, affiché en titre. */
  titre: ReactNode;
  icone?: ReactNode;
  /** Phrase d'explication, annoncée à l'ouverture par les lecteurs d'écran. */
  description?: ReactNode;
  taille?: keyof typeof LARGEURS;
  /** `haut` pour les longs contenus, qui défilent avec la page. */
  alignement?: 'centre' | 'haut';
  /** Pendant une action irréversible en cours : ni Échap, ni fond, ni croix. */
  fermetureBloquee?: boolean;
  /** Barre d'actions du bas (boutons). */
  pied?: ReactNode;
  children?: ReactNode;
}) {
  const corps = useRef<HTMLDivElement>(null);

  // Les pages affichent souvent la fenêtre par `{ouverte && <…/>}` : à la
  // fermeture elle est retirée du DOM d'un coup, et Radix n'a pas l'occasion de
  // rendre le focus. On mémorise donc l'élément actif AU PREMIER RENDU (avant que
  // Radix ne déplace le focus dans la fenêtre) et on le lui rend au démontage.
  const [declencheur] = useState<HTMLElement | null>(() =>
    typeof document === 'undefined' ? null : (document.activeElement as HTMLElement | null));
  useEffect(() => () => {
    if (declencheur && declencheur !== document.body && declencheur.isConnected) {
      requestAnimationFrame(() => declencheur.focus());
    }
  }, [declencheur]);

  return (
    <Dialog.Root open={open} onOpenChange={o => { if (!o && !fermetureBloquee) onClose(); }}>
      <Dialog.Portal>
        {/* Le fond porte le défilement : une fenêtre plus haute que l'écran reste lisible. */}
        <Dialog.Overlay
          className={`fixed inset-0 z-50 bg-black/50 overflow-y-auto p-4 flex justify-center ${alignement === 'haut' ? 'items-start' : 'items-center'}`}
        >
          <Dialog.Content
            {...(description ? {} : { 'aria-describedby': undefined })}
            aria-modal="true"
            onOpenAutoFocus={e => {
              // Premier champ ou bouton du CONTENU, pas la croix de l'en-tête.
              const cible = corps.current?.querySelector<HTMLElement>(FOCUSABLE);
              if (cible) { e.preventDefault(); cible.focus(); }
            }}
            onEscapeKeyDown={e => { if (fermetureBloquee) e.preventDefault(); }}
            onPointerDownOutside={e => { if (fermetureBloquee) e.preventDefault(); }}
            className={`relative w-full ${LARGEURS[taille]} ${alignement === 'haut' ? 'my-8' : ''} bg-card rounded-xl border border-border shadow-2xl focus:outline-none`}
          >
            <div className="flex items-center gap-2 px-5 py-4 border-b border-border">
              {icone && <span className="shrink-0 text-primary" aria-hidden>{icone}</span>}
              <Dialog.Title className="text-sm font-semibold text-foreground flex-1">{titre}</Dialog.Title>
              <Dialog.Close
                disabled={fermetureBloquee}
                aria-label="Fermer"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted disabled:opacity-40 touch-manipulation"
              >
                <X className="w-4 h-4" aria-hidden />
              </Dialog.Close>
            </div>
            {description && (
              <Dialog.Description className="px-5 pt-4 text-sm text-muted-foreground">{description}</Dialog.Description>
            )}
            <div ref={corps}>
              {children}
              {pied && <div className="flex flex-wrap justify-end gap-2 px-5 py-4 border-t border-border">{pied}</div>}
            </div>
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
