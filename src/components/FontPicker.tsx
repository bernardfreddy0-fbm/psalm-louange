import { useState, useRef, useEffect } from 'react';
import { ChevronDown, Type } from 'lucide-react';
import { AVAILABLE_FONTS, type FontDef } from '@/lib/fonts';
import { cn } from '@/lib/utils';

const CATEGORIES: { key: FontDef['category']; label: string }[] = [
  { key: 'sans',    label: 'Sans-serif' },
  { key: 'serif',   label: 'Serif' },
  { key: 'display', label: 'Display' },
];

interface FontPickerProps {
  value: string;
  onChange: (key: string) => void;
  /** Texte d'aperçu affiché dans chaque ligne de la liste */
  previewText?: string;
  className?: string;
}

export default function FontPicker({ value, onChange, previewText = 'Dimanche 19 Avril', className }: FontPickerProps) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<FontDef['category'] | 'all'>('all');
  const ref = useRef<HTMLDivElement>(null);

  const current = AVAILABLE_FONTS.find(f => f.key === value) ?? AVAILABLE_FONTS[0];

  // Fermer si clic en dehors
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const filtered = filter === 'all' ? AVAILABLE_FONTS : AVAILABLE_FONTS.filter(f => f.category === filter);

  return (
    <div ref={ref} className={cn('relative', className)}>
      {/* Bouton déclencheur */}
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border bg-card text-foreground text-xs hover:bg-muted transition-colors min-w-[160px]"
      >
        <Type className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
        <span className="flex-1 text-left truncate" style={{ fontFamily: current.css }}>
          {current.label}
        </span>
        <ChevronDown className={cn('w-3 h-3 text-muted-foreground transition-transform shrink-0', open && 'rotate-180')} />
      </button>

      {/* Dropdown */}
      {open && (
        <div className="absolute z-50 top-full mt-1 left-0 w-72 bg-card border border-border rounded-xl shadow-xl overflow-hidden">
          {/* Filtres catégories */}
          <div className="flex gap-1 p-2 border-b border-border bg-muted/30">
            <button
              onClick={() => setFilter('all')}
              className={cn('px-2.5 py-1 rounded-md text-[10px] font-semibold transition-colors',
                filter === 'all' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted')}
            >Toutes</button>
            {CATEGORIES.map(c => (
              <button
                key={c.key}
                onClick={() => setFilter(c.key)}
                className={cn('px-2.5 py-1 rounded-md text-[10px] font-semibold transition-colors',
                  filter === c.key ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted')}
              >{c.label}</button>
            ))}
          </div>

          {/* Liste de polices */}
          <div className="max-h-72 overflow-y-auto py-1">
            {filtered.map(font => {
              const selected = font.key === value;
              return (
                <button
                  key={font.key}
                  type="button"
                  onClick={() => { onChange(font.key); setOpen(false); }}
                  className={cn(
                    'w-full px-3 py-2.5 text-left transition-colors flex flex-col gap-0.5',
                    selected ? 'bg-primary/10 text-primary' : 'hover:bg-muted text-foreground'
                  )}
                >
                  {/* Nom de la police dans sa propre typographie */}
                  <span className="text-sm font-semibold leading-none" style={{ fontFamily: font.css }}>
                    {font.label}
                  </span>
                  {/* Aperçu du texte */}
                  <span className="text-[11px] text-muted-foreground leading-none mt-1" style={{ fontFamily: font.css }}>
                    {previewText}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
