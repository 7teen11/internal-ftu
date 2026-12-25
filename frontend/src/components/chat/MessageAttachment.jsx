import React from 'react';
import { FileText, Download } from 'lucide-react';
import { formatFileSize } from '../../utils/format';

export default function MessageAttachment({ msg, isMe, onEnlargeImage }) {
  if (!msg.file_path) return null;

  const isImage = msg.file_mime?.startsWith('image/');

  if (isImage) {
    return (
      <div className="mt-2">
        <button
          type="button"
          onClick={() => onEnlargeImage(msg.file_path, msg.file_name || 'Attached image')}
          aria-label={`View full image ${msg.file_name || 'attachment'}`}
          className="block text-left group overflow-hidden rounded-lg max-w-sm focus-visible:ring-2 focus-visible:ring-brand-500"
        >
          <img
            src={msg.file_path}
            alt={msg.file_name || 'Attached image'}
            loading="lazy"
            decoding="async"
            className="max-h-60 w-auto rounded-lg object-contain bg-slate-900/10 group-hover:opacity-95 transition"
          />
        </button>
        <div
          className={`text-xs mt-1 flex items-center justify-between gap-2 tabular-nums ${
            isMe ? 'text-emerald-100' : 'text-ink-muted'
          }`}
        >
          <span className="truncate">{msg.file_name}</span>
          <span className="shrink-0">{formatFileSize(msg.file_size)}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-2">
      <a
        href={msg.file_path}
        download={msg.file_name}
        className={`flex items-center gap-2.5 p-2.5 rounded-lg border transition ${
          isMe
            ? 'bg-emerald-700/70 border-emerald-400/50 text-white hover:bg-emerald-700'
            : 'bg-surface-subtle border-line text-ink-primary hover:bg-surface-canvas'
        }`}
      >
        <FileText
          className={`w-5 h-5 shrink-0 ${isMe ? 'text-emerald-100' : 'text-brand-600'}`}
          aria-hidden="true"
        />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-xs truncate">{msg.file_name}</p>
          <p className={`text-xs tabular-nums ${isMe ? 'text-emerald-100' : 'text-ink-muted'}`}>
            {formatFileSize(msg.file_size)}
          </p>
        </div>
        <Download className="w-4 h-4 shrink-0 opacity-85" aria-hidden="true" />
      </a>
    </div>
  );
}
