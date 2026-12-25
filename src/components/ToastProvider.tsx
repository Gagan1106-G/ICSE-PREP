"use client";

import { createContext, useCallback, useContext, useState } from "react";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export type ToastTone = "success" | "info" | "warning" | "error";

interface ToastItem {
  id: string;
  title: string;
  description?: string;
  tone: ToastTone;
}

interface ToastContextValue {
  notify: (toast: Omit<ToastItem, "id">) => void;
}

const ToastContext = createContext<ToastContextValue>({
  notify: () => {}
});

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (toast: Omit<ToastItem, "id">) => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4800);
    },
    []
  );

  return (
    <ToastContext.Provider value={{ notify }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed right-4 top-16 z-50 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2.5 sm:top-20"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={cn(
              "pointer-events-auto flex items-start gap-3 rounded-2xl border p-3.5 shadow-glass backdrop-blur-xl animate-slide-in-right",
              t.tone === "success" && "border-emerald-200/80 bg-white/90 text-slate-900",
              t.tone === "info" && "border-brand-200/80 bg-white/90 text-slate-900",
              t.tone === "warning" && "border-amber-200/80 bg-amber-50/90 text-amber-950",
              t.tone === "error" && "border-rose-200/80 bg-rose-50/95 text-rose-950"
            )}
          >
            <span className="mt-0.5 shrink-0">
              {t.tone === "success" && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
              {t.tone === "info" && <Info className="h-4 w-4 text-brand-600" />}
              {t.tone === "warning" && <AlertTriangle className="h-4 w-4 text-amber-600" />}
              {t.tone === "error" && <XCircle className="h-4 w-4 text-rose-600" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold leading-snug">{t.title}</p>
              {t.description && (
                <p className="mt-0.5 text-[11px] leading-relaxed opacity-80">{t.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              className="rounded-lg p-1 opacity-60 transition hover:bg-slate-900/5 hover:opacity-100"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
