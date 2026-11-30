import { User, FileText, Tag } from 'lucide-react';
import { CopyButton } from './CopyButton';
import { TagInput } from './TagInput';
import { CollapsiblePanel } from './CollapsiblePanel';

/** Onglet « Infos » : prédicateur, thème, tags + aperçu description générée. */
export function InfosTab({
  preacher, onPreacherChange,
  theme, onThemeChange,
  tags, onTagsChange,
  ytDesc,
}: {
  preacher: string;
  onPreacherChange: (v: string) => void;
  theme: string;
  onThemeChange: (v: string) => void;
  tags: string[];
  onTagsChange: (t: string[]) => void;
  ytDesc: string;
}) {
  return (
    <div className="p-5 space-y-5">
      <div className="space-y-1.5">
        <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
          <User size={11} /> Prédicateur
        </label>
        <input
          type="text"
          value={preacher}
          onChange={e => onPreacherChange(e.target.value)}
          placeholder="Nom du prédicateur…"
          className="w-full text-sm bg-muted border border-border rounded-lg px-3 py-2 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
        />
      </div>

      <div className="space-y-1.5">
        <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
          <FileText size={11} /> Thème / Titre de la prédication
        </label>
        <input
          type="text"
          value={theme}
          onChange={e => onThemeChange(e.target.value)}
          placeholder="Ex. : La grâce de Dieu…"
          className="w-full text-sm bg-muted border border-border rounded-lg px-3 py-2 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
        />
      </div>

      <div className="space-y-1.5">
        <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
          <Tag size={11} /> Tags YouTube
        </label>
        <TagInput tags={tags} onChange={onTagsChange} />
      </div>

      {/* Aperçu description générée */}
      <CollapsiblePanel
        title="Aperçu description générée"
        headerClassName="px-3 py-2.5"
        contentClassName="p-4 space-y-3"
      >
        <pre className="text-xs text-foreground/80 whitespace-pre-wrap font-sans leading-relaxed max-h-52 overflow-y-auto">
          {ytDesc}
        </pre>
        <CopyButton text={ytDesc} label="Copier pour YouTube" />
      </CollapsiblePanel>
    </div>
  );
}
