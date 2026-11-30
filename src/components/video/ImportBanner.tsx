import { Sparkles, X } from 'lucide-react';

/** Bandeau signalant que des données ont été auto-importées depuis YouTube. */
export function ImportBanner({ onClose }: { onClose: () => void }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3 bg-primary/8 border border-primary/20 rounded-xl text-sm">
      <Sparkles size={16} className="text-primary shrink-0" />
      <p className="flex-1 text-foreground text-xs">
        <span className="font-semibold text-primary">Données importées</span> depuis la description YouTube existante — vérifiez et corrigez si nécessaire avant de sauvegarder.
      </p>
      <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors">
        <X size={14} />
      </button>
    </div>
  );
}
