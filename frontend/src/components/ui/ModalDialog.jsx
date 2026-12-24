import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

function useModalDialogSync(open, onClose, dialogRef) {
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, dialogRef]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      onClose?.();
    };

    const handleBackdropClick = (event) => {
      if ('closedBy' in HTMLDialogElement.prototype) return;
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const inside =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!inside) {
        dialog.close();
      }
    };

    dialog.addEventListener('close', handleClose);
    dialog.addEventListener('click', handleBackdropClick);
    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('click', handleBackdropClick);
    };
  }, [onClose, dialogRef]);
}

export function ModalDialog({ open, onClose, title, subtitle, children }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  useModalDialogSync(open, onClose, dialogRef);

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby={titleId}
      className="soc-dialog"
    >
      {open && (
        <div className="flex flex-col max-h-[88dvh]">
          <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-[var(--border-subtle)]">
            <div>
              <h2 id={titleId} className="text-base font-semibold text-[var(--text-primary)]">
                {title}
              </h2>
              {subtitle && (
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">{subtitle}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="Close dialog"
              className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--text-secondary)]/10 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="p-5 overflow-y-auto">{children}</div>
        </div>
      )}
    </dialog>
  );
}

export function SlideDrawer({ open, onClose, title, subtitle, headerExtra, children }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  useModalDialogSync(open, onClose, dialogRef);

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby={titleId}
      className="soc-drawer"
    >
      {open && (
        <div className="flex flex-col h-full">
          <div className="flex items-start justify-between gap-3 px-6 py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/50">
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="text-base font-semibold text-[var(--text-primary)] break-all font-mono-tabular">
                {title}
              </h2>
              {subtitle && (
                <p className="text-xs text-[var(--text-secondary)] mt-1">{subtitle}</p>
              )}
              {headerExtra && <div className="mt-2">{headerExtra}</div>}
            </div>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="Close investigation drawer"
              className="p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--text-secondary)]/10 transition-colors shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-6">{children}</div>
        </div>
      )}
    </dialog>
  );
}
