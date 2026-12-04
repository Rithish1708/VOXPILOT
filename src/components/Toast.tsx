import { CheckCircle2, AlertTriangle, XCircle, Info, X } from 'lucide-react';

export type ToastKind = 'success' | 'error' | 'warning' | 'info';

export interface Toast {
  id: number;
  kind: ToastKind;
  message: string;
}

const kindStyles: Record<ToastKind, { icon: typeof Info; bar: string }> = {
  success: { icon: CheckCircle2, bar: 'bg-emerald-500' },
  error: { icon: XCircle, bar: 'bg-red-500' },
  warning: { icon: AlertTriangle, bar: 'bg-amber-500' },
  info: { icon: Info, bar: 'bg-sky-500' },
};

export function ToastStack({ toasts, dismiss }: { toasts: Toast[]; dismiss: (id: number) => void }) {
  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 w-[calc(100%-2rem)] max-w-sm">
      {toasts.map((t) => {
        const { icon: Icon, bar } = kindStyles[t.kind];
        return (
          <div
            key={t.id}
            className="animate-fade-up flex items-start gap-3 bg-navy-800 border border-navy-600 rounded-xl shadow-xl shadow-black/40 p-3.5 pr-2.5"
          >
            <div className={`w-1 self-stretch rounded-full ${bar}`} />
            <Icon
              size={18}
              className={
                t.kind === 'success'
                  ? 'text-emerald-400 shrink-0 mt-0.5'
                  : t.kind === 'error'
                    ? 'text-red-400 shrink-0 mt-0.5'
                    : t.kind === 'warning'
                      ? 'text-amber-400 shrink-0 mt-0.5'
                      : 'text-sky-400 shrink-0 mt-0.5'
              }
            />
            <p className="text-sm text-slate-100 leading-snug flex-1">{t.message}</p>
            <button
              onClick={() => dismiss(t.id)}
              className="text-slate-500 hover:text-slate-300 transition-colors p-1"
              aria-label="Dismiss notification"
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export interface ToastApi {
  push: (kind: ToastKind, message: string) => void;
  dismiss: (id: number) => void;
}

export function makeToastApi(
  setToasts: React.Dispatch<React.SetStateAction<Toast[]>>,
): ToastApi {
  let counter = 0;
  return {
    push: (kind, message) => {
      const id = ++counter;
      setToasts((prev) => [...prev.slice(-4), { id, kind, message }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 6000);
    },
    dismiss: (id) => setToasts((prev) => prev.filter((t) => t.id !== id)),
  };
}

