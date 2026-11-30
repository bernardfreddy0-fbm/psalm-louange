import { useMemo, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getLiveService, type LiveServiceResponse } from '@/lib/live';
import { useNow, computeOffset } from '@/hooks/useNow';
import {
  resolveCurrent, sequencesToTimeline, buildSongElementMap,
  type ResolveResult, type LiveState,
} from '@/lib/liveResolver';

export interface UseLiveService {
  isLoading: boolean;
  isError: boolean;
  data: LiveServiceResponse | undefined;
  state: LiveState | null;
  sequences: unknown[];
  current: ResolveResult | null;
  now: number;
  refetch: () => void;
}

export function useLiveService(sundayId: number, pollMs = 4000): UseLiveService {
  const query = useQuery({
    queryKey: ['live', sundayId],
    queryFn: () => getLiveService(sundayId),
    refetchInterval: pollMs,
    staleTime: pollMs - 1000,
    enabled: Number.isInteger(sundayId) && sundayId > 0,
  });

  // Offset figé à chaque réponse (évite la dérive de re-render).
  const offsetRef = useRef(0);
  if (query.data) offsetRef.current = computeOffset(query.data.server_now, Date.now());
  const now = useNow(offsetRef.current, 1000);

  const sequences = query.data?.sequences ?? [];
  const current = useMemo(() => {
    if (!query.data) return null;
    return resolveCurrent({
      state: query.data.state,
      timeline: sequencesToTimeline(sequences),
      songElementId: buildSongElementMap(sequences),
      now,
    });
  }, [query.data, sequences, now]);

  return {
    isLoading: query.isLoading,
    isError: query.isError,
    data: query.data,
    state: query.data?.state ?? null,
    sequences,
    current,
    now,
    refetch: query.refetch,
  };
}
