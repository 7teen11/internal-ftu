import React, { useRef } from 'react';
import { Paperclip, Send, X, AlertCircle } from 'lucide-react';
import { formatFileSize } from '../../utils/format';

export default function ChatComposer({
  placeholder,
  inputText,
  onInputChange,
  selectedFile,
  onFileSelect,
  onFileClear,
  fileError,
  onFileError,
  uploading,
  onSubmit
}) {
  const fileInputRef = useRef(null);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size === 0) {
      onFileError('Empty (0-byte) files are not allowed.');
      onFileSelect(null);
      return;
    }

    if (file.size > 50 * 1024 * 1024) {
      onFileError('File exceeds the 50 MB limit (max 50.00 MB).');
      onFileSelect(null);
      return;
    }

    onFileError(null);
    onFileSelect(file);
  };

  const handleClearFile = () => {
    onFileClear();
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFormSubmit = async (e) => {
    await onSubmit(e);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="shrink-0">
      {selectedFile && (
        <div className="px-4 py-2 bg-brand-50 border-t border-brand-200 flex items-center justify-between gap-2 text-xs text-brand-900 dark:text-emerald-100">
          <div className="flex items-center gap-2 min-w-0">
            <Paperclip className="w-4 h-4 text-brand-600 dark:text-emerald-300 shrink-0" aria-hidden="true" />
            <span className="font-semibold truncate">{selectedFile.name}</span>
            <span className="text-xs text-brand-700 dark:text-emerald-200 shrink-0 tabular-nums">
              ({formatFileSize(selectedFile.size)})
            </span>
          </div>
          <button
            type="button"
            onClick={handleClearFile}
            aria-label="Remove attached file"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center text-ink-muted hover:text-rose-600 rounded-lg transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {fileError && (
        <div
          role="alert"
          className="px-4 py-2 bg-rose-50 dark:bg-rose-950/60 border-t border-rose-200 dark:border-rose-800 flex items-center gap-2 text-xs text-rose-800 dark:text-rose-200"
        >
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden="true" />
          <span>{fileError}</span>
        </div>
      )}

      <form
        onSubmit={handleFormSubmit}
        className="p-2.5 sm:p-3 bg-surface-base border-t border-line flex items-center gap-2"
      >
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileChange}
          aria-label="Attach file or image up to 50 MB"
          className="hidden"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          aria-label="Attach file or image (max 50 MB)"
          title="Attach file or image (max 50 MB)"
          className="min-h-[44px] min-w-[44px] md:min-h-[40px] md:min-w-[40px] flex items-center justify-center text-ink-muted hover:text-brand-600 hover:bg-surface-subtle rounded-lg transition"
        >
          <Paperclip className="w-5 h-5" />
        </button>

        <input
          type="text"
          aria-label={placeholder}
          placeholder={placeholder}
          value={inputText}
          onChange={(e) => onInputChange(e.target.value)}
          className="flex-1 min-w-0 text-base sm:text-sm py-2.5 px-3.5 bg-surface-subtle text-ink-primary placeholder:text-ink-muted border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-600/30 focus:border-brand-600 focus:bg-surface-base transition"
        />

        <button
          type="submit"
          disabled={uploading || (!inputText.trim() && !selectedFile)}
          aria-label="Send message"
          title="Send message"
          className="min-h-[44px] min-w-[44px] md:min-h-[40px] md:min-w-[40px] flex items-center justify-center bg-brand-600 hover:bg-brand-700 disabled:opacity-45 text-white rounded-lg transition shadow-sm"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
