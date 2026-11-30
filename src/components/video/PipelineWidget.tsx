import type { VideoStatus } from '@/lib/archivesMeta';
import { STATUS_LABELS } from '@/lib/archivesMeta';

interface PipelineCounts {
  brut:       number;
  montage:    number;
  validation: number;
  publie:     number;
}

interface Props {
  pipeline: PipelineCounts;
  total:    number;
}

const PIPELINE_COLORS: Record<VideoStatus, { bar: string; label: string }> = {
  brut:       { bar: 'bg-blue-500',    label: 'text-blue-400' },
  montage:    { bar: 'bg-amber-500',   label: 'text-amber-400' },
  validation: { bar: 'bg-purple-500',  label: 'text-purple-400' },
  publie:     { bar: 'bg-emerald-500', label: 'text-emerald-400' },
};

export function PipelineWidget({ pipeline, total }: Props) {
  const statuses: VideoStatus[] = ['brut', 'montage', 'validation', 'publie'];

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <p className="text-xs text-muted-foreground uppercase tracking-wide font-medium mb-4">
        Pipeline post-production · {total} vidéo{total > 1 ? 's' : ''}
      </p>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {statuses.map(s => {
          const count = pipeline[s];
          const pct   = total > 0 ? Math.round((count / total) * 100) : 0;
          const c     = PIPELINE_COLORS[s];
          return (
            <div key={s}>
              <div className="flex justify-between items-center mb-1.5">
                <span className={`text-xs font-medium ${c.label}`}>{STATUS_LABELS[s]}</span>
                <span className="text-xs text-muted-foreground">{count}</span>
              </div>
              <div className="h-1.5 rounded-full bg-muted">
                <div
                  className={`h-full rounded-full transition-all ${c.bar}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
