import { type VideoStatus, STATUS_LABELS, STATUS_COLORS } from '@/lib/archivesMeta';

interface Props {
  status: VideoStatus;
  size?: 'sm' | 'md';
}

export function StatusBadge({ status, size = 'md' }: Props) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full font-medium
      ${size === 'sm' ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-xs'}
      ${STATUS_COLORS[status]}`}>
      <span className="w-1.5 h-1.5 rounded-full bg-current opacity-80" />
      {STATUS_LABELS[status]}
    </span>
  );
}
