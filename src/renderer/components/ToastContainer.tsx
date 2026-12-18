import React from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useToastStore } from '../store/useToastStore';

export const ToastContainer: React.FC = () => {
  const toasts = useToastStore((s) => s.toasts);
  const dismissToast = useToastStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-24 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none"
      aria-live="polite"
      aria-relevant="additions"
    >
      {toasts.map((toast) => {
        const isError = toast.type === 'error';
        const isSuccess = toast.type === 'success';
        return (
          <div
            key={toast.id}
            role={isError ? 'alert' : 'status'}
            className={`animate-toast-enter pointer-events-auto flex items-start gap-2.5 rounded-lg px-3.5 py-2.5 text-sm shadow-[0_12px_28px_rgba(0,0,0,0.65)] border backdrop-blur-md ${
              isError
                ? 'bg-[#2a1717]/95 border-red-500/35 text-red-100'
                : isSuccess
                  ? 'bg-[#16271d]/95 border-[#1DB954]/35 text-white'
                  : 'bg-[#242424]/95 border-white/12 text-white'
            }`}
          >
            <span className="mt-0.5 shrink-0">
              {isError ? (
                <AlertCircle className="h-4 w-4 text-red-400" />
              ) : isSuccess ? (
                <CheckCircle2 className="h-4 w-4 text-[#1DB954]" />
              ) : (
                <Info className="h-4 w-4 text-[#b3b3b3]" />
              )}
            </span>

            <div className="min-w-0 flex-1 flex items-center justify-between gap-2">
              <span className="text-[13px] leading-snug break-words">{toast.message}</span>
              {toast.action && (
                <button
                  type="button"
                  onClick={() => {
                    toast.action?.onClick();
                    dismissToast(toast.id);
                  }}
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold transition-colors ${
                    isError
                      ? 'bg-red-500/20 text-red-200 hover:bg-red-500/35'
                      : 'bg-[#1DB954]/20 text-[#1DB954] hover:bg-[#1DB954]/35'
                  }`}
                >
                  {toast.action.label}
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Закрыть уведомление"
              className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[#b3b3b3] hover:bg-white/10 hover:text-white transition-colors"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
