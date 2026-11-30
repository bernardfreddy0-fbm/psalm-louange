import { useState, type ReactNode } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';

/**
 * Panneau repliable : en-tête cliquable (titre + chevron) qui révèle son contenu.
 * Gère son propre état d'ouverture (fermé par défaut).
 */
export function CollapsiblePanel({
  title,
  headerClassName = 'px-4 py-3',
  contentClassName = 'p-4',
  children,
}: {
  title: string;
  /** Padding de l'en-tête (par défaut `px-4 py-3`). */
  headerClassName?: string;
  /** Classes du conteneur de contenu (par défaut `p-4`). */
  contentClassName?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="border border-border rounded-xl overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        className={`w-full flex items-center justify-between text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors ${headerClassName}`}
      >
        <span>{title}</span>
        {open ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
      </button>
      {open && (
        <div className={`border-t border-border ${contentClassName}`}>
          {children}
        </div>
      )}
    </div>
  );
}
