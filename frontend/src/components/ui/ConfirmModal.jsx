import React from 'react';
import Modal from './Modal';

export default function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  loading = false,
  onConfirm,
  onCancel
}) {
  return (
    <Modal open={open} onClose={onCancel} title={title} titleId="confirm-modal-title" maxWidth="max-w-sm">
      <div className="p-5 space-y-5">
        <p className="text-sm text-ink-secondary leading-relaxed">{message}</p>
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="min-h-[40px] px-4 py-2 text-sm font-medium text-ink-secondary hover:bg-surface-subtle rounded-lg border border-line transition"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`min-h-[40px] px-4 py-2 text-sm font-semibold text-white rounded-lg shadow-sm transition disabled:opacity-50 ${
              destructive
                ? 'bg-rose-600 hover:bg-rose-700'
                : 'bg-brand-600 hover:bg-brand-700'
            }`}
          >
            {loading ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}
