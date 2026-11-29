import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, Check, X } from 'lucide-react';

type Toast = { id: string; title: string; tone: 'ok' | 'err' | 'info' };

type ToastValue = {
  push: (title: string, tone?: Toast['tone']) => void;
};

const ToastContext = createContext<ToastValue>({ push: () => {} });

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((title: string, tone: Toast['tone'] = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, title, tone }]);
    window.setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3800);
  }, []);
  const value = useMemo(() => ({ push }), [push]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed top-4 left-1/2 z-[80] flex w-[min(92vw,420px)] -translate-x-1/2 flex-col gap-2">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="pointer-events-auto flex items-start gap-2 rounded-2xl border border-white/10 bg-[#1c1c24]/95 px-3 py-2.5 text-sm text-white shadow-2xl backdrop-blur"
            >
              {t.tone === 'err' ? <AlertCircle size={16} className="mt-0.5 shrink-0 text-rose-300" /> : <Check size={16} className="mt-0.5 shrink-0 text-cyan-300" />}
              <span className="flex-1 leading-snug">{t.title}</span>
              <button className="text-white/40 hover:text-white" onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))} aria-label="Dismiss">
                <X size={14} />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
