import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

export default function Modal({
  open,
  onClose,
  title,
  titleId,
  maxWidth = 'max-w-md',
  children,
  showClose = true
}) {
  const dialogRef = useRef(null);
  const bodyRef = useRef(null);
  const previousFocusRef = useRef(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && onCloseRef.current) {
        e.stopPropagation();
        onCloseRef.current();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    const focusTimer = window.setTimeout(() => {
      const targetRoot = bodyRef.current || dialogRef.current;
      const focusable = targetRoot?.querySelector(
        'input:not([disabled]), textarea:not([disabled]), select:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (focusable) {
        focusable.focus();
      } else {
        dialogRef.current?.focus();
      }
    }, 0);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
        previousFocusRef.current.focus();
      }
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 z-50"
      onClick={(e) => {
        if (e.target === e.currentTarget && onCloseRef.current) onCloseRef.current();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`bg-surface-base text-ink-primary rounded-2xl shadow-2xl border border-line w-full ${maxWidth} overflow-hidden modal-enter max-h-[90dvh] flex flex-col`}
      >
        {title && (
          <div className="px-5 py-3.5 border-b border-line flex items-center justify-between gap-3 shrink-0">
            <h3 id={titleId} className="text-base font-bold text-ink-primary truncate">
              {title}
            </h3>
            {showClose && onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close dialog"
                className="min-h-[44px] min-w-[44px] md:min-h-[36px] md:min-w-[36px] -mr-2 flex items-center justify-center rounded-lg text-ink-muted hover:text-ink-primary hover:bg-surface-subtle transition"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        )}
        <div ref={bodyRef} className="overflow-y-auto">
          {children}
        </div>
      </div>
    </div>
  );
}
