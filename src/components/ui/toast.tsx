import { useEffect, useState, useCallback } from 'react';
import * as T from '@radix-ui/react-toast';
import { CheckCircle, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';

// ── Types ──────────────────────────────────────────────────────────────────────

export type ToastVariant = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant?: ToastVariant;
  duration?: number;
}

type ToastInput = Omit<ToastItem, 'id'>;

// ── Global store (simple event-based, no React needed to dispatch) ────────────

type Listener = (toast: ToastItem) => void;
const listeners: Set<Listener> = new Set();

export function toast(input: ToastInput) {
  const item: ToastItem = { id: crypto.randomUUID(), duration: 4000, variant: 'info', ...input };
  listeners.forEach(fn => fn(item));
}

toast.success = (title: string, description?: string) =>
  toast({ title, description, variant: 'success' });

toast.error = (title: string, description?: string) =>
  toast({ title, description, variant: 'error', duration: 6000 });

toast.warning = (title: string, description?: string) =>
  toast({ title, description, variant: 'warning' });

toast.info = (title: string, description?: string) =>
  toast({ title, description, variant: 'info' });

// ── Hook ──────────────────────────────────────────────────────────────────────

export function useToast() {
  return { toast };
}

// ── Variant config ─────────────────────────────────────────────────────────────

const VARIANT_CONFIG = {
  success: {
    icon: CheckCircle,
    iconClass: 'text-emerald-500',
    barClass: 'bg-emerald-500',
    bgClass: 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60',
  },
  error: {
    icon: AlertCircle,
    iconClass: 'text-red-500',
    barClass: 'bg-red-500',
    bgClass: 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800/60',
  },
  warning: {
    icon: AlertTriangle,
    iconClass: 'text-amber-500',
    barClass: 'bg-amber-500',
    bgClass: 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60',
  },
  info: {
    icon: Info,
    iconClass: 'text-blue-500',
    barClass: 'bg-blue-500',
    bgClass: 'bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800/60',
  },
} satisfies Record<ToastVariant, { icon: typeof CheckCircle; iconClass: string; barClass: string; bgClass: string }>;

// ── Single Toast item ─────────────────────────────────────────────────────────

function ToastNotification({
  item,
  onDismiss,
}: {
  item: ToastItem;
  onDismiss: (id: string) => void;
}) {
  const cfg = VARIANT_CONFIG[item.variant ?? 'info'];
  const Icon = cfg.icon;

  return (
    <T.Root
      defaultOpen
      duration={item.duration}
      onOpenChange={open => { if (!open) onDismiss(item.id); }}
      className={`group relative flex items-start gap-3 p-4 pr-10 rounded-xl border shadow-lg shadow-black/10 max-w-sm w-full
        ${cfg.bgClass}
        data-[state=open]:animate-in data-[state=open]:slide-in-from-right-full data-[state=open]:fade-in-0
        data-[state=closed]:animate-out data-[state=closed]:slide-out-to-right-full data-[state=closed]:fade-out-0
        data-[swipe=move]:translate-x-[var(--radix-toast-swipe-move-x)]
        data-[swipe=cancel]:translate-x-0 data-[swipe=cancel]:transition-[transform_200ms_ease-out]
        data-[swipe=end]:animate-out data-[swipe=end]:slide-out-to-right-full
        transition-all duration-300`}
    >
      {/* Colored left bar */}
      <div className={`absolute left-0 top-3 bottom-3 w-0.5 rounded-full ${cfg.barClass}`} />

      <Icon size={16} className={`shrink-0 mt-0.5 ${cfg.iconClass}`} />

      <div className="flex-1 min-w-0">
        <T.Title className="text-sm font-semibold text-foreground leading-snug">
          {item.title}
        </T.Title>
        {item.description && (
          <T.Description className="text-xs text-muted-foreground mt-0.5 leading-snug">
            {item.description}
          </T.Description>
        )}
      </div>

      <T.Close asChild>
        <button className="absolute top-3 right-3 p-0.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-black/5 dark:hover:bg-white/5 transition-colors">
          <X size={13} />
        </button>
      </T.Close>
    </T.Root>
  );
}

// ── Toaster (mount once at app root) ─────────────────────────────────────────

export function Toaster() {
  const [items, setItems] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setItems(prev => prev.filter(t => t.id !== id));
  }, []);

  useEffect(() => {
    const handler: Listener = (item) => {
      setItems(prev => [item, ...prev].slice(0, 5)); // max 5 toasts
    };
    listeners.add(handler);
    return () => { listeners.delete(handler); };
  }, []);

  return (
    <T.Provider swipeDirection="right">
      {items.map(item => (
        <ToastNotification key={item.id} item={item} onDismiss={dismiss} />
      ))}
      <T.Viewport className="fixed top-4 right-4 z-[9999] flex flex-col gap-2 w-full max-w-sm outline-none" />
    </T.Provider>
  );
}
