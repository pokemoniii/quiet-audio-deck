import { create } from 'zustand';

export type ToastType = 'info' | 'success' | 'error';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastItem {
  id: string;
  message: string;
  type: ToastType;
  action?: ToastAction;
}

interface ToastOptions {
  action?: ToastAction;
  durationMs?: number;
}

interface ToastStore {
  toasts: ToastItem[];
  showToast: (message: string, type?: ToastType, options?: ToastOptions) => string;
  dismissToast: (id: string) => void;
}

const timers = new Map<string, ReturnType<typeof setTimeout>>();
let counter = 0;

function clearToastTimer(id: string): void {
  const timer = timers.get(id);
  if (timer) {
    clearTimeout(timer);
    timers.delete(id);
  }
}

export const useToastStore = create<ToastStore>((set) => ({
  toasts: [],

  showToast: (message, type = 'info', options) => {
    counter += 1;
    const id = `toast-${Date.now()}-${counter}`;
    const action = options?.action;
    const durationMs = options?.durationMs ?? (type === 'error' || action ? 5000 : 3500);

    const item: ToastItem = { id, message, type, action };
    set((s) => ({
      toasts: [...s.toasts.slice(-4), item],
    }));

    if (durationMs > 0) {
      const timer = setTimeout(() => {
        timers.delete(id);
        set((s) => ({
          toasts: s.toasts.filter((t) => t.id !== id),
        }));
      }, durationMs);
      timers.set(id, timer);
    }

    return id;
  },

  dismissToast: (id) => {
    clearToastTimer(id);
    set((s) => ({
      toasts: s.toasts.filter((t) => t.id !== id),
    }));
  },
}));
