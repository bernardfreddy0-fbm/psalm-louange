import { ExternalLink } from 'lucide-react';

interface Props {
  title: string;
  videoId: string;
  doneCount: number;
  updatedAt: string | null | undefined;
}

export function VideoInfoCard({ title, videoId, doneCount, updatedAt }: Props) {
  return (
    <div className="bg-card border border-border rounded-xl p-4 space-y-2">
      {title && (
        <h1 className="text-sm font-bold text-foreground leading-snug">{title}</h1>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {doneCount === 5 ? (
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-success/15 text-success">
            ✓ Terminé
          </span>
        ) : doneCount > 0 ? (
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-warning/15 text-warning">
            En cours {doneCount}/5
          </span>
        ) : (
          <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
            Non commencé
          </span>
        )}
        <a
          href={`https://www.youtube.com/watch?v=${videoId}`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground transition-colors"
        >
          <ExternalLink size={11} />
          Voir sur YouTube
        </a>
      </div>
      {updatedAt && (
        <p className="text-[10px] text-muted-foreground">
          Dernière modification :{' '}
          {new Date(updatedAt).toLocaleDateString('fr-FR', {
            day: 'numeric', month: 'long', year: 'numeric',
            hour: '2-digit', minute: '2-digit',
          })}
        </p>
      )}
    </div>
  );
}
