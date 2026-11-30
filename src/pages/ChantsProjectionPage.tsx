import { useState, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getSundays, type SundayBasic } from '@/lib/api';
import { getNextSundayId } from '@/lib/dimanches';
import { SongLibraryPanel } from '@/components/chants/SongLibraryPanel';
import { DocumentEditor } from '@/components/chants/DocumentEditor';
import { type Song } from '@/lib/api';
import { Layers, BookOpen, ChevronLeft, ChevronRight } from 'lucide-react';

// ── ChantsProjectionPage ──────────────────────────────────────────────────────

function formatSundayLabel(s: SundayBasic): string {
  return new Date(s.date + 'T00:00:00').toLocaleDateString('fr-FR', {
    weekday: 'short', day: 'numeric', month: 'short',
  });
}

export default function ChantsProjectionPage() {
  const currentYear = new Date().getFullYear();
  // Le choix de l'utilisateur ; tant qu'il n'y en a pas, le prochain dimanche.
  const [choixSundayId, setSelectedSundayId] = useState<string | null>(null);
  const [selectedSong, setSelectedSong] = useState<Song | null>(null);
  const [usedSongIds, setUsedSongIds] = useState<Map<string, number>>(new Map());
  const [tab, setTab] = useState<'library' | 'doc'>('library');

  const { data: sundays = [] } = useQuery<SundayBasic[]>({
    queryKey: ['sundays', currentYear],
    queryFn: () => getSundays(currentYear),
    select: data => [...data].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()),
  });

  // Dérivé, et non recopié dans un effet : même résultat, sans rendu en cascade
  // (react-hooks/set-state-in-effect). Vider le choix ramène au prochain dimanche,
  // comme avant.
  const selectedSundayId = choixSundayId ?? getNextSundayId(sundays) ?? null;

  const selectedSunday = sundays.find(s => s.id === selectedSundayId);
  const selectedIdx = sundays.findIndex(s => s.id === selectedSundayId);

  const goNext = () => {
    if (selectedIdx < sundays.length - 1) setSelectedSundayId(sundays[selectedIdx + 1].id);
  };
  const goPrev = () => {
    if (selectedIdx > 0) setSelectedSundayId(sundays[selectedIdx - 1].id);
  };

  const handleInsertMobile = useCallback((song: Song) => {
    setSelectedSong(song);
    setTab('doc');
  }, []);

  const handleUsedSongsChange = useCallback((ids: Map<string, number>) => {
    setUsedSongIds(ids);
  }, []);

  return (
    <>
      <style>{`
        @media print {
          @page { size: A4 portrait; margin: 1.6cm 1.8cm; }
          header, aside, nav, footer,
          [data-sidebar], [role="navigation"],
          .no-print { display: none !important; }
          body { background: #fff !important; color: #000 !important; }
          /* Fond sombre de l'éditeur → blanc en impression */
          .ProseMirror {
            padding: 0 !important;
            background: #fff !important;
            color: #111 !important;
          }
          /* Paroles et texte libre en noir */
          .ProseMirror p, .ProseMirror span, .ProseMirror h1,
          .ProseMirror h2, .ProseMirror h3, .ProseMirror li {
            color: #111 !important;
          }
          /* Séparateurs : garder un trait visible */
          .ProseMirror hr {
            border-color: #ccc !important;
          }
        }
      `}</style>

      <div className="flex flex-col h-[calc(100vh-3.5rem)] -m-4 lg:-m-6">

        {/* ── Barre top ── */}
        <div className="flex items-center gap-3 px-4 py-2.5 bg-primary text-primary-foreground shrink-0 no-print">
          <Layers size={15} className="shrink-0" />
          <span className="font-semibold text-sm hidden sm:block">Chants & Projection</span>

          {/* Navigation dimanche */}
          <div className="flex items-center gap-1.5 ml-auto sm:ml-0">
            <button
              onClick={goPrev}
              disabled={selectedIdx <= 0}
              className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-white/10 disabled:opacity-30 transition-colors"
              aria-label="Dimanche précédent"
            >
              <ChevronLeft size={15} />
            </button>

            <select
              value={selectedSundayId || ''}
              onChange={e => setSelectedSundayId(e.target.value || null)}
              className="bg-white/10 text-white text-xs font-medium rounded-lg px-2.5 py-1.5 border border-white/20 focus:outline-none focus:ring-1 focus:ring-white/40 min-w-[160px]"
            >
              <option value="">— Choisir un dimanche —</option>
              {sundays.map(s => (
                <option key={s.id} value={s.id} className="text-foreground bg-card">
                  {formatSundayLabel(s)}{s.is_jeunesse ? ' · jeunesse' : ''}
                </option>
              ))}
            </select>

            <button
              onClick={goNext}
              disabled={selectedIdx >= sundays.length - 1}
              className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-white/10 disabled:opacity-30 transition-colors"
              aria-label="Dimanche suivant"
            >
              <ChevronRight size={15} />
            </button>
          </div>

          {selectedSunday?.label && (
            <span className="hidden lg:block text-xs text-primary-foreground/60 shrink-0 truncate max-w-[180px]">
              {selectedSunday.label}
            </span>
          )}
        </div>

        {/* ── Layout bureau >= 1024px : split ── */}
        <div className="hidden lg:flex flex-1 min-h-0">
          {/* Bibliothèque — 40% */}
          <div className="w-[40%] min-w-[280px] max-w-[420px] border-r border-border flex flex-col min-h-0 bg-card">
            <div className="px-4 py-2 border-b border-border bg-muted/30 shrink-0">
              <p className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1.5">
                <BookOpen size={11} /> Bibliothèque de chants
              </p>
            </div>
            <SongLibraryPanel
              usedSongIds={usedSongIds}
              onInsert={song => setSelectedSong(song)}
            />
          </div>

          {/* Éditeur — 60% */}
          <div className="flex-1 min-w-0 flex flex-col min-h-0">
            <DocumentEditor
              sundayId={selectedSundayId}
              selectedSong={selectedSong}
              onUsedSongsChange={handleUsedSongsChange}
            />
          </div>
        </div>

        {/* ── Layout tablette / mobile < 1024px : onglets ── */}
        <div className="lg:hidden flex flex-col flex-1 min-h-0">
          <div className="flex border-b border-border shrink-0 no-print bg-card">
            <button
              onClick={() => setTab('library')}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium transition-colors ${
                tab === 'library' ? 'text-primary border-b-2 border-primary' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <BookOpen size={13} /> Bibliothèque
            </button>
            <button
              onClick={() => setTab('doc')}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium transition-colors relative ${
                tab === 'doc' ? 'text-primary border-b-2 border-primary' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Layers size={13} /> Document
              {selectedSong && tab !== 'doc' && (
                <span className="absolute top-2 right-1/4 w-1.5 h-1.5 rounded-full bg-primary" />
              )}
            </button>
          </div>
          <div className="flex-1 min-h-0">
            {tab === 'library' ? (
              <SongLibraryPanel
                usedSongIds={usedSongIds}
                onInsert={handleInsertMobile}
              />
            ) : (
              <DocumentEditor
                sundayId={selectedSundayId}
                selectedSong={selectedSong}
                onUsedSongsChange={handleUsedSongsChange}
              />
            )}
          </div>
        </div>
      </div>
    </>
  );
}
