import React, { useRef, useState, useEffect } from 'react';
import DOMPurify from 'dompurify';
import {
  Paperclip,
  Send,
  X,
  AlertCircle,
  Bold,
  Italic,
  Underline,
  List,
  ListOrdered,
  Code,
  Quote,
  Link2,
  Type,
  FileText,
  Upload
} from 'lucide-react';
import { formatFileSize } from '../../utils/format';
import { validatePendingFiles } from '../../utils/uploadHelper';

const PASTE_ALLOWED_TAGS = [
  'p',
  'br',
  'b',
  'strong',
  'i',
  'em',
  'u',
  's',
  'code',
  'pre',
  'blockquote',
  'ul',
  'ol',
  'li',
  'a',
  'h1',
  'h2',
  'h3',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td'
];

export default function ChatComposer({
  placeholder,
  uploading,
  uploadProgressMap = {},
  errorMessage,
  onClearError,
  onSend
}) {
  const editorRef = useRef(null);
  const fileInputRef = useRef(null);

  const [hasText, setHasText] = useState(false);
  const [showToolbar, setShowToolbar] = useState(false);
  const [pendingFiles, setPendingFiles] = useState([]);
  const [localError, setLocalError] = useState(null);
  const [dragging, setDragging] = useState(false);

  // Revoke object URLs on unmount
  const previewsRef = useRef([]);
  useEffect(() => {
    previewsRef.current = pendingFiles;
  }, [pendingFiles]);
  useEffect(() => {
    return () => {
      previewsRef.current.forEach((item) => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      });
    };
  }, []);

  const addFiles = (fileList) => {
    const { valid, errors } = validatePendingFiles(fileList, pendingFiles.length);
    if (errors.length > 0) {
      setLocalError(errors.join(' '));
    } else {
      setLocalError(null);
      if (onClearError) onClearError();
    }

    if (valid.length > 0) {
      const wrapped = valid.map((file) => ({
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        file,
        previewUrl: file.type?.startsWith('image/') ? URL.createObjectURL(file) : null
      }));
      setPendingFiles((prev) => [...prev, ...wrapped]);
    }
  };

  const removePendingFile = (id) => {
    setPendingFiles((prev) => {
      const target = prev.find((f) => f.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((f) => f.id !== id);
    });
  };

  const syncHasText = () => {
    const text = (editorRef.current?.innerText || '').trim();
    setHasText(text.length > 0);
  };

  const applyFormat = (cmd, value = null) => {
    editorRef.current?.focus();
    if (cmd === 'createLink') {
      const url = window.prompt('Enter URL (https://...):', 'https://');
      if (url && /^https?:\/\//i.test(url.trim())) {
        document.execCommand('createLink', false, url.trim());
      }
    } else if (cmd === 'code') {
      const selection = window.getSelection();
      const selectedText = selection?.toString() || '';
      if (selectedText) {
        const escaped = selectedText
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;');
        document.execCommand('insertHTML', false, `<code>${escaped}</code>`);
      }
    } else if (cmd === 'blockquote') {
      document.execCommand('formatBlock', false, 'blockquote');
    } else {
      document.execCommand(cmd, false, value);
    }
    syncHasText();
  };

  const handlePaste = (e) => {
    const clipboard = e.clipboardData;
    if (!clipboard) return;

    // 1. Extract pasted images (screenshots / copied images)
    const imageFiles = [];
    for (const item of Array.from(clipboard.items || [])) {
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const blob = item.getAsFile();
        if (blob) {
          const ext = blob.type.split('/')[1]?.replace('jpeg', 'jpg') || 'png';
          const named = new File([blob], `pasted-image-${Date.now()}.${ext}`, {
            type: blob.type
          });
          imageFiles.push(named);
        }
      }
    }

    if (imageFiles.length > 0) {
      e.preventDefault();
      addFiles(imageFiles);
      return;
    }

    // 2. Sanitize pasted HTML (Word / Web / Excel) cleanly
    const pastedHtml = clipboard.getData('text/html');
    if (pastedHtml) {
      e.preventDefault();
      const clean = DOMPurify.sanitize(pastedHtml, {
        ALLOWED_TAGS: PASTE_ALLOWED_TAGS,
        ALLOWED_ATTR: ['href']
      });
      document.execCommand('insertHTML', false, clean);
      syncHasText();
    }
  };

  const triggerSend = async () => {
    if (uploading) return;
    const rawHtml = editorRef.current?.innerHTML || '';
    const plainText = (editorRef.current?.innerText || '').trim();
    const hasRichTags = /<(b|strong|i|em|u|s|code|pre|blockquote|ul|ol|li|a|h1|h2|h3|table)\b/i.test(
      rawHtml
    );

    if (!plainText && pendingFiles.length === 0) return;

    const ok = await onSend({
      content: plainText,
      contentHtml: hasRichTags ? rawHtml : null,
      files: pendingFiles
    });

    if (ok) {
      if (editorRef.current) editorRef.current.innerHTML = '';
      setHasText(false);
      pendingFiles.forEach((item) => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      });
      setPendingFiles([]);
      setLocalError(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      triggerSend();
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer?.files?.length) {
      addFiles(e.dataTransfer.files);
    }
  };

  const displayError = localError || errorMessage;
  const canSend = !uploading && (hasText || pendingFiles.length > 0);

  return (
    <div
      className="shrink-0 relative bg-surface-base border-t border-line"
      onDragOver={(e) => {
        e.preventDefault();
        if (!dragging) setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setDragging(false);
      }}
      onDrop={handleDrop}
    >
      {/* Drag-and-drop overlay */}
      {dragging && (
        <div className="absolute inset-0 z-20 bg-brand-50/95 dark:bg-emerald-950/90 border-2 border-dashed border-brand-600 flex items-center justify-center gap-2 text-sm font-semibold text-brand-700 dark:text-emerald-200 pointer-events-none">
          <Upload className="w-5 h-5" aria-hidden="true" />
          <span>Drop files or images here (max 50 MB each)</span>
        </div>
      )}

      {/* Pending attachments tray */}
      {pendingFiles.length > 0 && (
        <div className="px-3 pt-2.5 pb-1.5 bg-surface-subtle/70 border-b border-line flex flex-wrap gap-2">
          {pendingFiles.map((item) => {
            const pct = uploadProgressMap[item.id];
            return (
              <div
                key={item.id}
                className="relative group flex items-center gap-2 p-1.5 pr-2 bg-surface-base border border-line rounded-xl max-w-[220px] shadow-sm"
              >
                {item.previewUrl ? (
                  <img
                    src={item.previewUrl}
                    alt={item.file.name}
                    className="w-10 h-10 rounded-lg object-cover shrink-0 border border-line"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-lg bg-surface-subtle border border-line flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4 text-brand-600" aria-hidden="true" />
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-ink-primary truncate">{item.file.name}</p>
                  <p className="text-[11px] text-ink-muted tabular-nums">
                    {typeof pct === 'number' ? `Uploading ${pct}%` : formatFileSize(item.file.size)}
                  </p>
                  {typeof pct === 'number' && (
                    <div className="h-1 w-full bg-surface-subtle rounded-full overflow-hidden mt-1">
                      <div
                        className="h-full bg-brand-600 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  )}
                </div>

                {!uploading && (
                  <button
                    type="button"
                    onClick={() => removePendingFile(item.id)}
                    aria-label={`Remove ${item.file.name}`}
                    className="min-h-[28px] min-w-[28px] flex items-center justify-center rounded-md text-ink-muted hover:text-rose-600 hover:bg-surface-subtle transition shrink-0"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Error banner */}
      {displayError && (
        <div
          role="alert"
          className="px-4 py-2 bg-rose-50 dark:bg-rose-950/60 border-b border-rose-200 dark:border-rose-800 flex items-center justify-between gap-2 text-xs text-rose-800 dark:text-rose-200"
        >
          <span className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden="true" />
            <span className="truncate">{displayError}</span>
          </span>
          <button
            type="button"
            onClick={() => {
              setLocalError(null);
              if (onClearError) onClearError();
            }}
            aria-label="Dismiss error"
            className="text-rose-700 dark:text-rose-300 hover:underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Collapsible Rich-Text Toolbar */}
      {showToolbar && (
        <div
          role="toolbar"
          aria-label="Text formatting"
          className="px-3 py-1.5 bg-surface-subtle/60 border-b border-line flex flex-wrap items-center gap-1"
        >
          {[
            { cmd: 'bold', icon: Bold, label: 'Bold' },
            { cmd: 'italic', icon: Italic, label: 'Italic' },
            { cmd: 'underline', icon: Underline, label: 'Underline' },
            { cmd: 'insertUnorderedList', icon: List, label: 'Bulleted list' },
            { cmd: 'insertOrderedList', icon: ListOrdered, label: 'Numbered list' },
            { cmd: 'code', icon: Code, label: 'Inline code' },
            { cmd: 'blockquote', icon: Quote, label: 'Quote' },
            { cmd: 'createLink', icon: Link2, label: 'Insert link' }
          ].map(({ cmd, icon: Icon, label }) => (
            <button
              key={cmd}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                applyFormat(cmd);
              }}
              aria-label={label}
              title={label}
              className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-md text-ink-secondary hover:text-ink-primary hover:bg-surface-base transition"
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          ))}
          <span className="ml-auto text-[11px] text-ink-muted hidden sm:inline">
            Shift+Enter for new line • Ctrl+V to paste images
          </span>
        </div>
      )}

      {/* Main composer row */}
      <div className="p-2.5 sm:p-3 flex items-end gap-1.5 sm:gap-2">
        <input
          type="file"
          multiple
          ref={fileInputRef}
          onChange={(e) => {
            if (e.target.files?.length) addFiles(e.target.files);
            e.target.value = '';
          }}
          aria-label="Attach files or images (max 50 MB each)"
          className="hidden"
        />

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          aria-label="Attach files or images (max 50 MB each)"
          title="Attach files or images (max 50 MB each)"
          className="min-h-[42px] min-w-[42px] md:min-h-[38px] md:min-w-[38px] flex items-center justify-center text-ink-muted hover:text-brand-600 hover:bg-surface-subtle rounded-lg transition shrink-0"
        >
          <Paperclip className="w-5 h-5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => setShowToolbar((prev) => !prev)}
          aria-label="Toggle rich text formatting toolbar"
          aria-pressed={showToolbar}
          title="Formatting toolbar"
          className={`min-h-[42px] min-w-[42px] md:min-h-[38px] md:min-w-[38px] flex items-center justify-center rounded-lg transition shrink-0 ${
            showToolbar
              ? 'bg-brand-50 text-brand-700 dark:text-emerald-200 border border-brand-200'
              : 'text-ink-muted hover:text-ink-primary hover:bg-surface-subtle'
          }`}
        >
          <Type className="w-4 h-4" aria-hidden="true" />
        </button>

        <div className="relative flex-1 min-w-0">
          {!hasText && (
            <div
              aria-hidden="true"
              className="absolute left-3.5 top-2.5 text-base sm:text-sm text-ink-muted pointer-events-none truncate right-3"
            >
              {placeholder}
            </div>
          )}
          <div
            ref={editorRef}
            role="textbox"
            aria-multiline="true"
            aria-label={placeholder}
            contentEditable={!uploading}
            suppressContentEditableWarning
            onInput={syncHasText}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            className="chat-rich-html min-h-[40px] max-h-40 overflow-y-auto w-full text-base sm:text-sm py-2 px-3.5 bg-surface-subtle text-ink-primary border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-600/30 focus:border-brand-600 focus:bg-surface-base transition whitespace-pre-wrap break-words"
          />
        </div>

        <button
          type="button"
          onClick={triggerSend}
          disabled={!canSend}
          aria-label="Send message"
          title="Send message (Enter)"
          className="min-h-[42px] min-w-[42px] md:min-h-[38px] md:min-w-[38px] flex items-center justify-center bg-brand-600 hover:bg-brand-700 disabled:opacity-45 text-white rounded-xl transition shadow-sm shrink-0"
        >
          <Send className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
