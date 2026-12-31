import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

export default function ImageLightbox({ src, alt = 'Enlarged image preview', onClose }) {
  const closeButtonRef = useRef(null);

  useEffect(() => {
    if (!src) return;
    closeButtonRef.current?.focus();

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [src, onClose]);

  if (!src) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={alt}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 z-50"
    >
      <div className="relative max-w-4xl max-h-[90dvh]">
        <img
          src={src}
          alt={alt}
          className="max-h-[85dvh] max-w-full rounded-xl object-contain shadow-2xl"
        />
        <button
          ref={closeButtonRef}
          type="button"
          onClick={onClose}
          aria-label="Close image preview"
          className="absolute top-3 right-3 min-h-[44px] min-w-[44px] flex items-center justify-center bg-slate-900/80 hover:bg-slate-900 text-white rounded-full border border-white/20 transition"
        >
          <X className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}
