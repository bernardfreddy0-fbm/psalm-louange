import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import GridLayoutBase, { type Layout } from 'react-grid-layout';
import 'react-grid-layout/css/styles.css';
import 'react-resizable/css/styles.css';
import { getWidget } from '@/components/live/widgetCatalog';
import { getLayout, putLayout } from '@/lib/live';
import type { UseLiveService } from '@/hooks/useLiveService';

// Mesure la largeur réelle du conteneur : sur un grand écran de régie, le cockpit
// doit occuper toute la place (une largeur codée en dur le brident).
/**
 * ⚠️ On N'UTILISE PAS `WidthProvider`.
 *
 * Mesuré en production le 2026-08-21 sur un écran de 538 px : la grille faisait
 * bien 506 px, mais chaque widget en faisait 1260 — la largeur calculée à
 * partir des 1280 px que `WidthProvider` utilise par défaut tant qu'il n'a pas
 * mesuré. Il ne mesurait jamais : déclencher un évènement `resize` ne changeait
 * rien non plus. Les widgets débordaient donc de l'écran, rognés, sur mobile
 * comme sur toute fenêtre plus étroite que 1280.
 *
 * On mesure nous-mêmes le conteneur avec un ResizeObserver et on passe `width`
 * explicitement. C'est déterministe et ça ne dépend plus du passage de `ref`
 * interne à la bibliothèque.
 */
function useLargeurConteneur() {
  const ref = useRef<HTMLDivElement | null>(null);
  const [largeur, setLargeur] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const maj = () => setLargeur(el.clientWidth);
    maj();
    const ro = new ResizeObserver(maj);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, largeur };
}

function localKey(layoutKey: string): string {
  return `live-layout-${layoutKey}`;
}

function loadLocal(layoutKey: string): Layout[] | null {
  try {
    const raw = localStorage.getItem(localKey(layoutKey));
    if (raw) return JSON.parse(raw) as Layout[];
  } catch { /* ignore */ }
  return null;
}

export function WidgetGrid({ widgetTypes, layoutKey = 'regie', live, sundayId, canPilot, presetLayout }: {
  widgetTypes: string[];
  layoutKey?: string;
  live: UseLiveService;
  sundayId: number;
  canPilot: boolean;
  /** Disposition « dessinée » (ex. cockpit régie). Prioritaire sur le flux automatique ;
   *  le layout serveur de l'utilisateur reste prioritaire sur elle. */
  presetLayout?: Layout[];
}) {
  const { ref: refConteneur, largeur } = useLargeurConteneur();

  const autoFlow: Layout[] = widgetTypes.map((type, i) => {
    const def = getWidget(type);
    const dl = def?.defaultLayout ?? { w: 3, h: 4 };
    return { i: type, x: (i * dl.w) % 12, y: Infinity, w: dl.w, h: dl.h, minW: dl.minW, minH: dl.minH };
  });
  const defaults: Layout[] = presetLayout && presetLayout.length > 0 ? presetLayout : autoFlow;

  // Layout initial : repli localStorage puis défauts. Le layout serveur (ci-dessous) écrase dès qu'il arrive.
  const [layout, setLayout] = useState<Layout[]>(() => loadLocal(layoutKey) ?? defaults);

  // Chargement du layout serveur (par utilisateur × clé d'écran).
  const serverLayout = useQuery({
    queryKey: ['dashboard-layout', layoutKey],
    queryFn: () => getLayout(layoutKey),
    staleTime: 60_000,
  });
  // N'adopter le layout enregistré que s'il COUVRE TOUS les widgets courants.
  // Sinon le preset fait foi : le jeu de widgets a changé depuis l'enregistrement
  // (sans ça, un ancien layout écrase le cockpit et les widgets neufs partent en vrac).
  const typesKey = widgetTypes.join(',');
  useEffect(() => {
    const l = serverLayout.data?.layout;
    if (!Array.isArray(l) || l.length === 0) return;
    const saved = new Set((l as Layout[]).map(x => x?.i));
    const coversAll = typesKey.split(',').every(t => saved.has(t));
    if (coversAll) setLayout(l as Layout[]);
  }, [serverLayout.data, typesKey]);

  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const onChange = (l: Layout[]) => {
    setLayout(l);
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      putLayout(layoutKey, l).catch(() => {
        try { localStorage.setItem(localKey(layoutKey), JSON.stringify(l)); } catch { /* ignore */ }
      });
    }, 800);
  };

  // Tant que la largeur n'est pas connue, on ne rend pas la grille : la rendre
  // à une largeur fausse produit exactement le débordement qu'on corrige ici.
  return (
    <div ref={refConteneur}>
      {largeur > 0 && (
      <GridLayoutBase className="layout" layout={layout} cols={12} rowHeight={40} width={largeur}
        onLayoutChange={onChange} draggableHandle=".widget-drag" isResizable isDraggable>
      {widgetTypes.map((type) => {
        const def = getWidget(type);
        if (!def) return null;
        const W = def.Component;
        return (
          <div key={type} className="rounded-xl border border-slate-800 bg-slate-900/60 overflow-hidden flex flex-col">
            <div className="widget-drag cursor-move flex items-center gap-1.5 px-2 py-1 text-[10px] uppercase tracking-widest text-slate-500 border-b border-slate-800 select-none">
              <span>{def.icon}</span><span>{def.title}</span>
            </div>
            <div className="flex-1 overflow-hidden">
              <W live={live} sundayId={sundayId} canPilot={canPilot} />
            </div>
          </div>
        );
      })}
      </GridLayoutBase>
      )}
    </div>
  );
}
