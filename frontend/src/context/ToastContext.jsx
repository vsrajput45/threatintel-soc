import React, { createContext, useCallback, useContext, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';

const ToastContext = createContext({ addToast: () => {} });

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback((message, type = 'info', title = '') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, type, title }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const iconMap = {
    success: <CheckCircle2 className="h-4 w-4 text-[#00D68F] shrink-0" />,
    warning: <AlertTriangle className="h-4 w-4 text-[#FFB020] shrink-0" />,
    error: <XCircle className="h-4 w-4 text-[#FF4560] shrink-0" />,
    info: <Info className="h-4 w-4 text-[#00C8FF] shrink-0" />,
  };

  return (
    <ToastContext.Provider value={{ addToast }}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="true"
        className="fixed bottom-4 right-4 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            className="pointer-events-auto soc-glass rounded-xl p-3.5 shadow-2xl flex items-start gap-3 border border-[var(--border-subtle)]"
          >
            <div className="mt-0.5">{iconMap[toast.type] || iconMap.info}</div>
            <div className="flex-1 min-w-0">
              {toast.title && (
                <p className="text-xs font-semibold tracking-wide uppercase text-[var(--text-primary)]">
                  {toast.title}
                </p>
              )}
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed break-words">
                {toast.message}
              </p>
            </div>
            <button
              type="button"
              onClick={() => removeToast(toast.id)}
              aria-label="Dismiss notification"
              className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] p-0.5 rounded"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
