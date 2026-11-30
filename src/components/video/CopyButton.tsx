import { useState } from 'react';
import { Copy, Check } from 'lucide-react';

/** Bouton « copier dans le presse-papier » avec retour visuel temporaire. */
export function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);

  function copy() {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  return (
    <button
      type="button"
      onClick={copy}
      className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg font-medium transition-colors ${
        copied
          ? 'bg-success/20 text-success'
          : 'bg-primary/10 text-primary hover:bg-primary/20'
      }`}
    >
      {copied ? <Check size={12} /> : <Copy size={12} />}
      {copied ? 'Copié !' : label}
    </button>
  );
}
