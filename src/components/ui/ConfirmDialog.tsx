import { useState, useCallback } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { AlertTriangle, Trash2, X } from 'lucide-react';

// ── Types ──────────────────────────────────────────────────────────────────────

interface ConfirmOptions {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning';
}

// ── Hook ──────────────────────────────────────────────────────────────────────

interface ConfirmState extends ConfirmOptions {
  open: boolean;
  resolve: ((value: boolean) => void) | null;
}

const DEFAULT_STATE: ConfirmState = {
  open: false, resolve: null, message: '',
  title: 'Confirmer', confirmLabel: 'Confirmer', cancelLabel: 'Annuler', variant: 'danger',
};

/**
 * Usage:
 *   const { confirm, ConfirmModal } = useConfirm();
 *   // Dans le JSX : <ConfirmModal />
 *   // Pour déclencher :
 *   const ok = await confirm({ message: 'Supprimer cet élément ?' });
 *   if (ok) { ...delete... }
 */
export function useConfirm() {
  const [state, setState] = useState<ConfirmState>(DEFAULT_STATE);

  const confirm = useCallback((options: ConfirmOptions): Promise<boolean> => {
    return new Promise(resolve => {
      setState({ ...DEFAULT_STATE, ...options, open: true, resolve });
    });
  }, []);

  const handleResponse = useCallback((value: boolean) => {
    state.resolve?.(value);
    setState(s => ({ ...s, open: false, resolve: null }));
  }, [state]);

  const ConfirmModal = () => (
    <Dialog.Root open={state.open} onOpenChange={open => { if (!open) handleResponse(false); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/50 z-50 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
        <Dialog.Content className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-full max-w-sm bg-card rounded-2xl border border-border shadow-2xl p-6 data-[state=open]:animate-in data-[state=open]:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:zoom-out-95">

          {/* Icon */}
          <div className={`w-12 h-12 rounded-xl flex items-center justify-center mx-auto mb-4 ${
            state.variant === 'danger' ? 'bg-destructive/10' : 'bg-amber-500/10'
          }`}>
            {state.variant === 'danger'
              ? <Trash2 size={20} className="text-destructive" />
              : <AlertTriangle size={20} className="text-amber-500" />
            }
          </div>

          {/* Text */}
          <Dialog.Title className="text-base font-bold text-foreground text-center mb-1">
            {state.title}
          </Dialog.Title>
          <Dialog.Description className="text-sm text-muted-foreground text-center mb-6">
            {state.message}
          </Dialog.Description>

          {/* Actions */}
          <div className="flex gap-3">
            <button
              onClick={() => handleResponse(false)}
              className="flex-1 py-2.5 rounded-xl text-sm font-medium bg-muted text-muted-foreground hover:text-foreground hover:bg-muted/80 transition-colors"
            >
              {state.cancelLabel}
            </button>
            <button
              onClick={() => handleResponse(true)}
              className={`flex-1 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                state.variant === 'danger'
                  ? 'bg-destructive text-destructive-foreground hover:opacity-90'
                  : 'bg-amber-500 text-white hover:opacity-90'
              }`}
            >
              {state.confirmLabel}
            </button>
          </div>

          {/* Close button */}
          <Dialog.Close asChild>
            <button
              onClick={() => handleResponse(false)}
              className="absolute top-4 right-4 p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              <X size={14} />
            </button>
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );

  return { confirm, ConfirmModal };
}
