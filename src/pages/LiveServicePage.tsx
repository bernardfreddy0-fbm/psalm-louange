import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { hasRole } from '@/lib/utils';
import { getSundays, type SundayBasic } from '@/lib/api';
import { useLiveService } from '@/hooks/useLiveService';
import { useElementTracker } from '@/hooks/useElementTracker';
import { useIsMobile } from '@/hooks/useIsMobile';
import { WidgetGrid } from '@/components/live/WidgetGrid';
import { RegieTopBar } from '@/components/live/RegieTopBar';
import { ServiceReportPanel } from '@/components/live/ServiceReportPanel';
// Enregistre les widgets (effets d'import) :
import '@/components/live/widgets/PresenceWidget';
import '@/components/live/widgets/NotesWidget';
import '@/components/live/widgets/LivestreamWidget';
import '@/components/live/widgets/AudienceWidget';
import '@/components/live/widgets/ServiceFeedWidget';

// ── Cockpit régie — centré sur le FLUX, plus sur un déroulé à suivre ──────────
//
// Sept widgets ont été retirés le 2026-08-21 : projection, ordre du service,
// checklist, minuteur, et — en cascade — déroulé, conducteur et « c'est à toi »,
// qui lisaient tous `live.sequences`.
//
// La raison n'est pas l'esthétique : `live_services` contenait ZÉRO ligne. Le
// module exigeait qu'une personne appuie sur Start, tienne la checklist, le
// minuteur et l'ordre du service PENDANT le culte. Il réclamait un opérateur au
// moment précis où il n'y en a pas. Ce qui reste s'observe tout seul.
//
// Les dispositions déjà enregistrées citent encore les widgets supprimés :
// `WidgetGrid` les ignore (`getWidget` renvoie undefined → `return null`), rien
// à migrer.
//
// Suite prévue — voir docs/passation/07-reprise-en-cloud.md §3.2 : le direct
// YouTube devient la source de vérité (état du culte, deux horloges, audience
// réelle) et une seule action humaine subsiste, le marqueur.
const REGIE_WIDGETS = [
  'servicefeed', 'notes',        // colonne gauche  — ce qui se passe, ce qu'on note
  'livestream', 'audience',      // colonne centre  — le flux et son public
  'presence',                    // colonne droite  — qui est arrivé
];

const REGIE_PRESET = [
  // i,               x, y,  w, h
  { i: 'servicefeed',  x: 0, y: 0,  w: 4, h: 8, minW: 3, minH: 4 },
  { i: 'notes',        x: 0, y: 8,  w: 4, h: 5, minW: 2, minH: 2 },

  { i: 'livestream',   x: 4, y: 0,  w: 4, h: 6, minW: 2, minH: 2 },
  { i: 'audience',     x: 4, y: 6,  w: 4, h: 7, minW: 2, minH: 2 },

  { i: 'presence',     x: 8, y: 0,  w: 4, h: 13, minW: 2, minH: 3 },
];

// Les trois widgets de la vue mobile faisaient TOUS partie des supprimés — elle
// serait restée vide. Sur téléphone, on garde ce qui se lit sans piloter.
const MOBILE_WIDGETS = ['livestream', 'presence', 'notes'];

// ⚠️ Le mobile a besoin de SA disposition. Sans préréglage, la grille répartit
// les widgets avec `x: (i * largeur) % 12` : les trois se retrouvent CÔTE À
// CÔTE sur douze colonnes, soit une trentaine de pixels chacune sur un
// téléphone. Constaté à l'écran le 2026-08-21 : « Présence » coupée à droite,
// bouton « Je suis là » inatteignable, « Notes » hors champ.
// Chaque widget occupe donc les douze colonnes, empilés.
const MOBILE_PRESET = [
  { i: 'livestream', x: 0, y: 0,  w: 12, h: 6, minW: 12, minH: 4 },
  { i: 'presence',   x: 0, y: 6,  w: 12, h: 9, minW: 12, minH: 5 },
  { i: 'notes',      x: 0, y: 15, w: 12, h: 5, minW: 12, minH: 3 },
];

export default function LiveServicePage() {
  const { sundayId: param } = useParams();
  const { user } = useAuth();
  const canPilot = hasRole(user?.role ?? '', ['dev', 'responsable_louange', 'conducteur_louange']);

  const [sundayId, setSundayId] = useState<number>(param ? Number(param) : 0);
  const [sunday, setSunday] = useState<SundayBasic | null>(null);
  useEffect(() => {
    if (sundayId && sunday) return;
    getSundays().then((rows) => {
      const today = new Date().toISOString().slice(0, 10);
      const next = rows.find((s) => s.date >= today) ?? rows[rows.length - 1];
      if (!next) return;
      setSunday(next);
      if (!sundayId) setSundayId(Number(next.id));
    }).catch(() => { /* ignore */ });
  }, [sundayId, sunday]);

  const live = useLiveService(sundayId);

  // Consigne chaque passage d'élément : c'est cette trace qui rend possible le
  // bilan « prévu vs réel ». Émis depuis le cockpit uniquement, seul endroit où
  // les transitions pilotées par l'horloge sont observables.
  const elementCourant = live.current?.elementId ?? null;
  const libelleCourant = useMemo(() => {
    if (!elementCourant) return '';
    const el = (live.sequences as Array<Record<string, unknown>>).find(x => x?.id === elementCourant);
    return (typeof el?.songTitle === 'string' && el.songTitle)
      || (typeof el?.label === 'string' && el.label) || '';
  }, [elementCourant, live.sequences]);
  useElementTracker({
    sundayId,
    elementId: elementCourant,
    label: libelleCourant,
    isLive: live.state?.status === 'live',
    enabled: canPilot,
  });

  // Jeu de widgets + clé de layout selon l'écran — RÉACTIF (la régie peut être
  // rebranchée sur un grand écran ; figer la valeur au montage était un bug).
  const isMobile = useIsMobile();
  const widgets = isMobile ? MOBILE_WIDGETS : REGIE_WIDGETS;
  // Clé versionnée : le cockpit régie a changé de jeu de widgets, les anciens
  // layouts enregistrés ne s'appliquent plus (chacun repart du preset fidèle).
  const layoutKey = isMobile ? 'mobile-v3' : 'regie-v2';

  // Cockpit sombre PERMANENT (le modèle est sombre quel que soit l'état du service).
  return (
    // Bord à bord : on annule exactement le padding d'AppLayout (p-4 lg:p-6,
    // pb-[84px] en mobile pour la barre de navigation) et on le réinjecte à
    // l'intérieur du panneau sombre → cockpit pleine largeur, comme le modèle.
    <div className="-mx-4 -mt-4 -mb-[84px] min-h-screen bg-slate-950 p-4 text-slate-100 lg:-mx-6 lg:-mt-6 lg:-mb-6 lg:p-6">
      <RegieTopBar live={live} sundayId={sundayId} sundayDate={sunday?.date} canPilot={canPilot} />

      {sundayId > 0 ? (
        <WidgetGrid
          widgetTypes={widgets}
          layoutKey={layoutKey}
          presetLayout={isMobile ? MOBILE_PRESET : REGIE_PRESET}
          live={live}
          sundayId={sundayId}
          canPilot={canPilot}
        />
      ) : (
        <p className="text-sm text-slate-500">Aucun dimanche sélectionné.</p>
      )}

      {live.state?.status === 'ended' && sundayId > 0 && canPilot && (
        <ServiceReportPanel sundayId={sundayId} sequences={live.sequences} />
      )}
    </div>
  );
}
