import { useQuery } from '@tanstack/react-query';
import {
  fetchNextSundays, fetchAEFVTeam, fetchAllMeta,
} from '@/lib/archivesMeta';
import { SundayHeroCard }  from '@/components/video/SundayHeroCard';
import { ProgrammeAlert }  from '@/components/video/ProgrammeAlert';
import { PipelineWidget }  from '@/components/video/PipelineWidget';
import { TeamAvatars }     from '@/components/video/TeamAvatars';

export default function VideoPage() {
  const { data: nextSundays = [] } = useQuery({
    queryKey: ['next-sundays'],
    queryFn:  fetchNextSundays,
  });

  const { data: team = [] } = useQuery({
    queryKey: ['aefv-team'],
    queryFn:  fetchAEFVTeam,
  });

  const { data: videos = [] } = useQuery({
    queryKey: ['video-meta-all'],
    queryFn:  fetchAllMeta,
  });

  const nextSunday = nextSundays[0] ?? null;

  const pipeline = {
    brut:       videos.filter(v => v.status === 'brut').length,
    montage:    videos.filter(v => v.status === 'montage').length,
    validation: videos.filter(v => v.status === 'validation').length,
    publie:     videos.filter(v => v.status === 'publie').length,
  };

  return (
    <div className="space-y-4">
      {/* Ligne 1 : hero + alerte */}
      <div className="grid gap-4 md:grid-cols-2">
        <SundayHeroCard sunday={nextSunday} />
        <div className="flex flex-col gap-4">
          <ProgrammeAlert sunday={nextSunday} />
          <TeamAvatars team={team} />
        </div>
      </div>

      {/* Ligne 2 : pipeline */}
      <PipelineWidget pipeline={pipeline} total={videos.length} />
    </div>
  );
}
