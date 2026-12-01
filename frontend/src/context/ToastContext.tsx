'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

type ToastTone = 'success' | 'error' | 'info';
type ToastMessage = { id: number; message: string; tone: ToastTone; leaving?: boolean };
type ToastApi = { showToast: (message: string, tone?: ToastTone) => void; dismissToast: (id: number) => void };

const ToastContext = createContext<ToastApi | null>(null);

function ToastCard({ toast, onDismiss }: { toast: ToastMessage; onDismiss: (id: number) => void }) {
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => setLeaving(true), 4400);
    const removeTimer = window.setTimeout(() => onDismiss(toast.id), 5000);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(removeTimer);
    };
  }, [toast.id, onDismiss]);

  const tones: Record<ToastTone, string> = {
    success: 'border-emerald-200 bg-emerald-50 text-emerald-950',
    error: 'border-red-200 bg-red-50 text-red-950',
    info: 'border-sky-200 bg-sky-50 text-sky-950',
  };

  return (
    <div role={toast.tone === 'error' ? 'alert' : 'status'} className={`pointer-events-auto flex w-full items-start gap-3 rounded-2xl border px-4 py-3 shadow-xl backdrop-blur transition-all duration-600 ease-in-out ${leaving ? 'translate-y-1 opacity-0' : 'translate-y-0 opacity-100 animate-in slide-in-from-top-2'} ${tones[toast.tone]}`}>
      <span aria-hidden="true" className="mt-0.5 text-lg">{toast.tone === 'success' ? '✓' : toast.tone === 'error' ? '!' : '•'}</span>
      <p className="min-w-0 flex-1 text-sm font-semibold leading-6">{toast.message}</p>
      <button type="button" onClick={() => onDismiss(toast.id)} aria-label="بستن اعلان" className="rounded-lg px-2 py-1 text-lg leading-none opacity-60 transition hover:bg-black/5 hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-400">×</button>
    </div>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const nextId = useRef(0);
  const dismissToast = useCallback((id: number) => {
    setToasts(current => current.filter(item => item.id !== id));
  }, []);
  const showToast = useCallback((message: string, tone: ToastTone = 'success') => {
    const normalized = typeof message === 'string' ? message.replace(/\\s+/g, ' ').trim() : '';
    const safeMessage = normalized.length > 1 && normalized !== '[object Object]'
      ? normalized
      : tone === 'error' ? 'عملیات انجام نشد. لطفاً اطلاعات را بررسی کنید و دوباره تلاش کنید.' : 'عملیات با موفقیت انجام شد.';
    const id = ++nextId.current;
    setToasts(current => [...current.slice(-3), { id, message: safeMessage, tone }]);
  }, []);

  return (
    <ToastContext.Provider value={{ showToast, dismissToast }}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed left-4 right-4 top-20 z-[110] mx-auto flex max-w-md flex-col gap-2 sm:right-6 sm:left-auto sm:w-[min(26rem,calc(100vw-3rem))]">
        {toasts.map(toast => <ToastCard key={toast.id} toast={toast} onDismiss={dismissToast} />)}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const value = useContext(ToastContext);
  if (!value) throw new Error('useToast must be used inside ToastProvider');
  return value;
}
