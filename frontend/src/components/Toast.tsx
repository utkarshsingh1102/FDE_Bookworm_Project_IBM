import { AlertIcon, CheckIcon, CloseIcon } from './Icons';

export type ToastKind = 'info' | 'success' | 'error';
export interface ToastItem { id: number; message: string; kind: ToastKind }

const colors: Record<ToastKind, string> = {
  info: 'border-primary',
  success: 'border-ok',
  error: 'border-badge',
};

export function ToastViewport({ items, onDismiss }: { items: ToastItem[]; onDismiss: (id: number) => void }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4 sm:items-end sm:pr-6" aria-live="polite">
      {items.map((t) => (
        <div
          key={t.id}
          role={t.kind === 'error' ? 'alert' : 'status'}
          className={`pointer-events-auto flex w-full max-w-sm items-start gap-3 border-l-4 bg-surface px-4 py-3 text-sm text-fg shadow-lg ring-1 ring-line ${colors[t.kind]}`}
        >
          <span className={t.kind === 'error' ? 'text-badge' : t.kind === 'success' ? 'text-ok' : 'text-primary'}>
            {t.kind === 'error' ? <AlertIcon /> : <CheckIcon />}
          </span>
          <span className="flex-1">{t.message}</span>
          <button type="button" aria-label="Dismiss notification" className="text-muted hover:text-fg" onClick={() => onDismiss(t.id)}>
            <CloseIcon width={16} height={16} />
          </button>
        </div>
      ))}
    </div>
  );
}
