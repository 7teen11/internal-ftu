import React from 'react';
import { FileText, Download } from 'lucide-react';
import { formatFileSize } from '../../utils/format';

export function getMessageAttachments(msg) {
  if (Array.isArray(msg?.attachments) && msg.attachments.length > 0) {
    return msg.attachments;
  }
  if (msg?.file_path) {
    return [
      {
        file_path: msg.file_path,
        file_name: msg.file_name || 'attachment',
        file_size: msg.file_size || 0,
        file_mime: msg.file_mime || 'application/octet-stream'
      }
    ];
  }
  return [];
}

export default function MessageAttachment({ msg, isMe, onEnlargeImage }) {
  const attachments = getMessageAttachments(msg);
  if (attachments.length === 0) return null;

  const images = attachments.filter((a) => a.file_mime?.startsWith('image/'));
  const files = attachments.filter((a) => !a.file_mime?.startsWith('image/'));

  return (
    <div className="mt-2 space-y-2">
      {images.length > 0 && (
        <div
          className={`grid gap-2 ${
            images.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
          }`}
        >
          {images.map((img, idx) => (
            <div key={`${img.file_path}-${idx}`} className="min-w-0">
              <button
                type="button"
                onClick={() => onEnlargeImage(img.file_path, img.file_name || 'Attached image')}
                aria-label={`View full image ${img.file_name || 'attachment'}`}
                className="block w-full text-left group overflow-hidden rounded-lg focus-visible:ring-2 focus-visible:ring-brand-500"
              >
                <img
                  src={img.file_path}
                  alt={img.file_name || 'Attached image'}
                  loading="lazy"
                  decoding="async"
                  className={`${
                    images.length === 1 ? 'max-h-64 w-auto' : 'h-36 w-full object-cover'
                  } rounded-lg bg-slate-900/10 group-hover:opacity-95 transition`}
                />
              </button>
              <div
                className={`text-[11px] mt-1 flex items-center justify-between gap-2 tabular-nums ${
                  isMe ? 'text-emerald-100' : 'text-ink-muted'
                }`}
              >
                <span className="truncate">{img.file_name}</span>
                <span className="shrink-0">{formatFileSize(img.file_size)}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {files.length > 0 && (
        <div className="space-y-1.5">
          {files.map((file, idx) => (
            <a
              key={`${file.file_path}-${idx}`}
              href={file.file_path}
              download={file.file_name}
              className={`flex items-center gap-2.5 p-2.5 rounded-lg border transition ${
                isMe
                  ? 'bg-emerald-800/70 border-emerald-400/40 text-white hover:bg-emerald-800'
                  : 'bg-surface-subtle border-line text-ink-primary hover:bg-surface-canvas'
              }`}
            >
              <FileText
                className={`w-5 h-5 shrink-0 ${isMe ? 'text-emerald-100' : 'text-brand-600'}`}
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-xs truncate">{file.file_name}</p>
                <p className={`text-[11px] tabular-nums ${isMe ? 'text-emerald-100' : 'text-ink-muted'}`}>
                  {formatFileSize(file.file_size)}
                </p>
              </div>
              <Download className="w-4 h-4 shrink-0 opacity-85" aria-hidden="true" />
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
