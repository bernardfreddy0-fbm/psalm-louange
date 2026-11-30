import { useQueryClient } from '@tanstack/react-query';
import { registerWidget, type LiveWidgetProps } from '@/components/live/widgetCatalog';
import { checkin } from '@/lib/live';

export function PresenceWidget({ live, sundayId }: LiveWidgetProps) {
  const qc = useQueryClient();
  const p = live.data?.presence;
  const toggle = async (present: boolean) => {
    await checkin(sundayId, present);
    qc.invalidateQueries({ queryKey: ['live', sundayId] });
  };
  return (
    <div className="p-3 text-sm flex flex-col h-full">
      <div className="text-2xl font-black">{p ? `${p.present}/${p.total}` : '—'}</div>
      <ul className="flex-1 overflow-auto mt-2 space-y-0.5">
        {p?.people.map(pers => (
          <li key={pers.user_id} className="text-xs flex items-center gap-1.5">
            <span className={'w-1.5 h-1.5 rounded-full ' + (pers.present ? 'bg-emerald-500' : 'bg-muted-foreground/40')} />
            {pers.name}<span className="text-muted-foreground"> · {pers.pole}</span>
          </li>
        ))}
      </ul>
      <div className="flex gap-2 mt-2">
        <button onClick={() => toggle(true)} className="flex-1 px-2 py-1 rounded-lg bg-emerald-600 text-white text-xs font-bold">Je suis là</button>
        <button onClick={() => toggle(false)} className="px-2 py-1 rounded-lg border text-xs">Absent</button>
      </div>
    </div>
  );
}

registerWidget({ type: 'presence', title: 'Présence', icon: '👥', defaultLayout: { w: 3, h: 5, minW: 2, minH: 3 }, Component: PresenceWidget });
