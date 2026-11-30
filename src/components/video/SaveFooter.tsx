import { Check, Loader2 } from 'lucide-react';

/** Pied de panneau avec état de sauvegarde + bouton « Sauvegarder ». */
export function SaveFooter({
  error, saved, isPending, onSave,
}: {
  error: unknown;
  saved: boolean;
  isPending: boolean;
  onSave: () => void;
}) {
  return (
    <div className="px-5 py-4 border-t border-border flex items-center justify-between gap-3">
      <div className="text-xs">
        {error != null && (
          <p className="text-destructive">{String(error)}</p>
        )}
        {saved && !isPending && (
          <p className="text-success flex items-center gap-1">
            <Check size={12} /> Sauvegardé
          </p>
        )}
      </div>
      <button
        onClick={onSave}
        disabled={isPending}
        className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-50 transition-colors"
      >
        {isPending ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
        Sauvegarder
      </button>
    </div>
  );
}
