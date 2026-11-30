import { useState, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from '@/components/ui/toast';
import {
  getSundays, getRunsheet, saveRunsheet, publishRunsheet, updateRunsheetStartTime,
  type SundayBasic, type RunsheetItem,
} from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import {
  ClipboardList, Music, Clock, GripVertical, Plus, Trash2,
  Eye, EyeOff, Save, Loader2, Check,
} from 'lucide-react';

// ── Constants ─────────────────────────────────────────────────────────────────

const TYPE_COLORS: Record<string, string> = {
  chant:       'bg-blue-500/10 border-blue-500/20 text-blue-700 dark:text-blue-400',
  priere:      'bg-green-500/10 border-green-500/20 text-green-700 dark:text-green-400',
  predication: 'bg-orange-500/10 border-orange-500/20 text-orange-700 dark:text-orange-400',
  annonce:     'bg-purple-500/10 border-purple-500/20 text-purple-700 dark:text-purple-400',
  autre:       'bg-muted/50 border-border text-muted-foreground',
};

const TYPE_LABELS: Record<string, string> = {
  chant: 'Chant', priere: 'Prière', predication: 'Prédication',
  annonce: 'Annonce', autre: 'Autre',
};

const TYPE_KEYS = ['chant', 'priere', 'predication', 'annonce', 'autre'] as const;

// ── Helpers ───────────────────────────────────────────────────────────────────

function addMinutes(time: string, minutes: number): string {
  const [h, m] = time.split(':').map(Number);
  const total = h * 60 + m + minutes;
  return `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function isCurrentItem(startTime: string, offsetMinutes: number, durationMin: number): boolean {
  const now = new Date();
  const [h, m] = startTime.split(':').map(Number);
  const base = new Date(); base.setHours(h, m, 0, 0);
  const itemStart = new Date(base.getTime() + offsetMinutes * 60000);
  const itemEnd   = new Date(itemStart.getTime() + durationMin * 60000);
  return now >= itemStart && now < itemEnd;
}

function reorder<T>(arr: T[], from: number, to: number): T[] {
  const next = [...arr];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

// ── Empty item factory ────────────────────────────────────────────────────────

function emptyItem(): Omit<RunsheetItem, 'position'> {
  return { type: 'chant', title: '', duration_min: 5, notes: '' };
}

// ── Read-only item card ───────────────────────────────────────────────────────

function ItemCard({ item, time, isCurrent }: { item: RunsheetItem; time: string; isCurrent: boolean }) {
  return (
    <div className={`rounded-xl border p-4 transition-all ${
      isCurrent
        ? 'ring-2 ring-yellow-400 bg-yellow-400/10 border-yellow-400/40 shadow-md'
        : `bg-card ${TYPE_COLORS[item.type] || 'border-border'}`
    }`}>
      <div className="flex items-start gap-3">
        <div className="text-xs font-mono text-muted-foreground mt-0.5 w-12 shrink-0">{time}</div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            {item.type === 'chant' && <Music size={14} className="text-blue-500 shrink-0" />}
            <span className="font-medium text-sm">{item.title}</span>
            {isCurrent && (
              <span className="text-xs bg-yellow-400 text-yellow-900 px-2 py-0.5 rounded-full font-semibold">
                En cours
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 mt-1 flex-wrap">
            <span className={`text-xs px-2 py-0.5 rounded-full border ${TYPE_COLORS[item.type] || ''}`}>
              {TYPE_LABELS[item.type] || item.type}
            </span>
            <span className="text-xs text-muted-foreground">{item.duration_min} min</span>
          </div>
          {item.notes && <p className="text-xs text-muted-foreground mt-1 italic">{item.notes}</p>}
        </div>
      </div>
    </div>
  );
}

// ── Editable item row ─────────────────────────────────────────────────────────

interface EditableItemProps {
  item: RunsheetItem;
  time: string;
  index: number;
  dragIndex: number | null;
  onDragStart: (i: number) => void;
  onDragOver: (i: number) => void;
  onDrop: () => void;
  onChange: (i: number, field: keyof RunsheetItem, value: string | number) => void;
  onDelete: (i: number) => void;
}

function EditableItem({
  item, time, index, dragIndex,
  onDragStart, onDragOver, onDrop,
  onChange, onDelete,
}: EditableItemProps) {
  const isDragging = dragIndex === index;
  return (
    <div
      draggable
      onDragStart={() => onDragStart(index)}
      onDragOver={e => { e.preventDefault(); onDragOver(index); }}
      onDrop={onDrop}
      className={`bg-card rounded-xl border border-border p-3 transition-all ${isDragging ? 'opacity-40 scale-[0.98]' : ''}`}
    >
      <div className="flex items-start gap-2">
        {/* Drag handle */}
        <div className="mt-2 cursor-grab active:cursor-grabbing text-muted-foreground/30 hover:text-muted-foreground/60 shrink-0">
          <GripVertical size={16} />
        </div>

        {/* Time */}
        <div className="text-xs font-mono text-muted-foreground mt-2.5 w-11 shrink-0">{time}</div>

        {/* Fields */}
        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex gap-2 flex-wrap">
            <select
              value={item.type}
              onChange={e => onChange(index, 'type', e.target.value)}
              className="text-xs border border-border rounded-lg px-2 py-1 bg-card text-foreground focus:outline-none focus:ring-1 focus:ring-blue-400"
            >
              {TYPE_KEYS.map(t => (
                <option key={t} value={t}>{TYPE_LABELS[t]}</option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              max={120}
              value={item.duration_min}
              onChange={e => onChange(index, 'duration_min', Number(e.target.value))}
              className="w-16 text-xs border border-border rounded-lg px-2 py-1 bg-card text-foreground focus:outline-none focus:ring-1 focus:ring-blue-400"
              placeholder="min"
            />
            <span className="text-xs text-muted-foreground self-center">min</span>
          </div>
          <input
            type="text"
            value={item.title}
            onChange={e => onChange(index, 'title', e.target.value)}
            placeholder="Titre..."
            className="w-full text-sm border border-border rounded-lg px-2.5 py-1.5 bg-card text-foreground focus:outline-none focus:ring-1 focus:ring-blue-400"
          />
          <input
            type="text"
            value={item.notes ?? ''}
            onChange={e => onChange(index, 'notes', e.target.value)}
            placeholder="Notes (optionnel)..."
            className="w-full text-xs border border-border rounded-lg px-2.5 py-1.5 bg-card text-muted-foreground focus:outline-none focus:ring-1 focus:ring-blue-400"
          />
        </div>

        {/* Delete */}
        <button
          onClick={() => onDelete(index)}
          className="mt-1 p-1.5 rounded-lg text-muted-foreground/30 hover:text-red-400 hover:bg-destructive/10 transition-colors shrink-0"
        >
          <Trash2 size={14} />
        </button>
      </div>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function ConducteurPage() {
  const { hasPermission } = useAuth();
  const canEdit = hasPermission('planning_edit');
  const qc = useQueryClient();

  // Le choix de l'utilisateur ; tant qu'il n'y en a pas, le premier service à venir.
  const [choixId, setSelectedId] = useState<string>('');
  const [editMode, setEditMode] = useState(false);
  const [localItems, setLocalItems] = useState<RunsheetItem[]>([]);
  const [localStartTime, setLocalStartTime] = useState('10:00');
  const [isPublished, setIsPublished] = useState(false);
  const [saved, setSaved] = useState(false);
  const dragIndex = useRef<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);

  const { data: sundays = [] } = useQuery<SundayBasic[]>({
    queryKey: ['sundays', new Date().getFullYear()],
    queryFn: () => getSundays(new Date().getFullYear()),
    select: (data: SundayBasic[]) =>
      data.filter(s => s.date >= new Date().toISOString().slice(0, 10)).slice(0, 8),
  });

  // Dérivé plutôt que recopié dans un effet (react-hooks/set-state-in-effect).
  const selectedId = choixId || (sundays.length > 0 ? String(sundays[0].id) : '');

  const { data: runsheetData, isLoading } = useQuery({
    queryKey: ['runsheet', selectedId],
    queryFn: () => getRunsheet(selectedId),
    enabled: !!selectedId,
  });

  // Recaler la copie locale quand les données ou le service changent. Fait PENDANT
  // le rendu (motif React « ajuster l'état quand une valeur change »), et non plus
  // dans un effet qui provoquait un second rendu : même déclencheurs, même résultat.
  const [synchro, setSynchro] = useState<{ data: typeof runsheetData; id: string } | null>(null);
  if (!synchro || synchro.data !== runsheetData || synchro.id !== selectedId) {
    setSynchro({ data: runsheetData, id: selectedId });
    if (runsheetData) {
      setLocalItems(runsheetData.items.map((it, i) => ({ ...it, position: i })));
      setLocalStartTime(runsheetData.start_time || '10:00');
      setIsPublished(!!(runsheetData.items[0]?.is_published));
    } else {
      setLocalItems([]);
      setLocalStartTime('10:00');
      setIsPublished(false);
    }
    setEditMode(false);
    setSaved(false);
  }

  const saveMut = useMutation({
    mutationFn: async () => {
      const items = localItems.map((it, i) => ({ ...it, position: i }));
      await Promise.all([
        saveRunsheet(selectedId, items),
        updateRunsheetStartTime(selectedId, localStartTime),
      ]);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['runsheet', selectedId] });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    },
    onError: (err: Error) => toast.error('Erreur', err.message),
  });

  const publishMut = useMutation({
    mutationFn: (pub: boolean) => publishRunsheet(selectedId, pub),
    onSuccess: (_, pub) => {
      setIsPublished(pub);
      qc.invalidateQueries({ queryKey: ['runsheet', selectedId] });
    },
    onError: (err: Error) => toast.error('Erreur', err.message),
  });

  // Compute time offsets from localItems in edit mode, else from API items
  const displayItems = editMode ? localItems : (runsheetData?.items ?? []);
  const displayStartTime = editMode ? localStartTime : (runsheetData?.start_time ?? '10:00');
  const offsets: number[] = [];
  let running = 0;
  for (const item of displayItems) {
    offsets.push(running);
    running += item.duration_min || 0;
  }

  // Edit helpers
  function handleChange(i: number, field: keyof RunsheetItem, value: string | number) {
    setLocalItems(prev => prev.map((it, idx) => idx === i ? { ...it, [field]: value } : it));
  }

  function handleDelete(i: number) {
    setLocalItems(prev => prev.filter((_, idx) => idx !== i));
  }

  function handleAdd() {
    setLocalItems(prev => [...prev, { ...emptyItem(), position: prev.length }]);
  }

  function handleDragStart(i: number) { dragIndex.current = i; }
  function handleDragOver(i: number) { setDragOver(i); }
  function handleDrop() {
    if (dragIndex.current === null || dragOver === null) return;
    setLocalItems(prev => reorder(prev, dragIndex.current!, dragOver));
    dragIndex.current = null;
    setDragOver(null);
  }

  return (
    <div className="max-w-xl mx-auto space-y-4">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <ClipboardList size={24} /> Conducteur de Culte
          </h1>
          <p className="text-muted-foreground text-sm mt-1">Programme du service</p>
        </div>
        {canEdit && !isLoading && (
          <div className="flex items-center gap-2 shrink-0 mt-1">
            {/* Publish toggle */}
            <button
              onClick={() => publishMut.mutate(!isPublished)}
              disabled={publishMut.isPending}
              title={isPublished ? 'Dépublier' : 'Publier'}
              className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg font-medium border transition-colors ${
                isPublished
                  ? 'bg-green-500/10 text-green-700 dark:text-green-400 border-green-500/20 hover:bg-green-500/20'
                  : 'bg-card text-muted-foreground border-border hover:bg-muted/50'
              }`}
            >
              {publishMut.isPending
                ? <Loader2 size={12} className="animate-spin" />
                : isPublished ? <Eye size={12} /> : <EyeOff size={12} />
              }
              {isPublished ? 'Publié' : 'Non publié'}
            </button>

            {/* Edit / Save */}
            {!editMode ? (
              <button
                onClick={() => setEditMode(true)}
                className="text-xs px-3 py-1.5 rounded-lg font-medium bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-500/20 hover:bg-blue-500/20 transition-colors"
              >
                Modifier
              </button>
            ) : (
              <button
                onClick={() => saveMut.mutate()}
                disabled={saveMut.isPending}
                className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg font-medium bg-blue-600 text-white hover:bg-blue-700 transition-colors disabled:opacity-60"
              >
                {saveMut.isPending
                  ? <Loader2 size={12} className="animate-spin" />
                  : saved ? <Check size={12} /> : <Save size={12} />
                }
                {saved ? 'Enregistré' : 'Enregistrer'}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Sunday selector */}
      <select
        value={selectedId}
        onChange={e => setSelectedId(e.target.value)}
        className="w-full px-4 py-2.5 bg-card text-foreground border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
      >
        {sundays.map(s => (
          <option key={s.id} value={String(s.id)}>
            {new Date(s.date + 'T00:00:00').toLocaleDateString('fr-FR', {
              weekday: 'long', day: 'numeric', month: 'long',
            })}
            {s.label ? ` — ${s.label}` : ''}
          </option>
        ))}
      </select>

      {/* Start time (edit mode only) */}
      {editMode && (
        <div className="flex items-center gap-3 bg-card rounded-xl border border-border px-4 py-3">
          <Clock size={14} className="text-muted-foreground" />
          <span className="text-sm text-muted-foreground">Heure de début</span>
          <input
            type="time"
            value={localStartTime}
            onChange={e => setLocalStartTime(e.target.value)}
            className="ml-auto text-sm border border-border rounded-lg px-2 py-1 bg-card text-foreground focus:outline-none focus:ring-1 focus:ring-blue-400"
          />
        </div>
      )}

      {/* Content */}
      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="bg-card rounded-xl h-16 border border-border animate-pulse" />
          ))}
        </div>
      ) : displayItems.length === 0 && !editMode ? (
        <div className="bg-card rounded-xl border border-border p-8 text-center">
          <ClipboardList size={32} className="mx-auto mb-3 text-muted-foreground/30" />
          <p className="font-medium text-muted-foreground">
            {canEdit
              ? 'Aucun élément. Cliquez sur "Modifier" pour créer le conducteur.'
              : 'Le conducteur de ce dimanche n\'est pas encore disponible.'}
          </p>
          {!canEdit && (
            <p className="text-sm text-muted-foreground/70 mt-1">
              Revenez plus tard, le responsable louange le publiera avant le culte.
            </p>
          )}
        </div>
      ) : (
        <>
          {!editMode && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Clock size={14} />
              <span>Début à {displayStartTime} · Durée totale : {running} min</span>
            </div>
          )}

          <div className="space-y-2">
            {displayItems.map((item, index) => {
              const time = addMinutes(displayStartTime, offsets[index]);
              return editMode ? (
                <EditableItem
                  key={index}
                  item={item}
                  time={time}
                  index={index}
                  dragIndex={dragOver}
                  onDragStart={handleDragStart}
                  onDragOver={handleDragOver}
                  onDrop={handleDrop}
                  onChange={handleChange}
                  onDelete={handleDelete}
                />
              ) : (
                <ItemCard
                  key={index}
                  item={item}
                  time={time}
                  isCurrent={isCurrentItem(displayStartTime, offsets[index], item.duration_min)}
                />
              );
            })}
          </div>

          {/* Add item button (edit mode) */}
          {editMode && (
            <button
              onClick={handleAdd}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border-2 border-dashed border-border text-muted-foreground hover:border-blue-400 hover:text-blue-500 hover:bg-blue-500/10 transition-colors text-sm font-medium"
            >
              <Plus size={16} /> Ajouter un élément
            </button>
          )}
        </>
      )}
    </div>
  );
}
