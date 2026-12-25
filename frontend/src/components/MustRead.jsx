import React, { useState, useEffect, useCallback } from 'react';
import {
  Megaphone,
  Plus,
  Edit,
  Trash2,
  Shield,
  Calendar,
  CheckCircle2,
  AlertCircle,
  RefreshCw
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { safeJsonParse } from '../utils/format';
import Modal from './ui/Modal';
import ConfirmModal from './ui/ConfirmModal';

function normalizeAnnouncement(item) {
  return {
    ...item,
    acknowledgedList: safeJsonParse(item.acknowledged_by, [])
  };
}

export default function MustRead() {
  const { user, token } = useAuth();
  const { socket } = useSocket();

  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [showEditor, setShowEditor] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchAnnouncements = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch('/api/mustread', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) throw new Error('Unable to load announcements.');
      const data = await res.json();
      setAnnouncements(data.map(normalizeAnnouncement));
    } catch (err) {
      setLoadError(err.message || 'Failed to load MustRead feed.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (token) fetchAnnouncements();
  }, [token, fetchAnnouncements]);

  useEffect(() => {
    if (!socket) return;

    const handleNew = (announcement) => {
      setAnnouncements((prev) => {
        if (prev.some((a) => a.id === announcement.id)) return prev;
        return [normalizeAnnouncement(announcement), ...prev];
      });
    };

    const handleUpdate = (updated) => {
      setAnnouncements((prev) =>
        prev.map((a) => (a.id === updated.id ? normalizeAnnouncement(updated) : a))
      );
    };

    const handleDelete = ({ id }) => {
      setAnnouncements((prev) => prev.filter((a) => a.id !== id));
    };

    socket.on('new_mustread_announcement', handleNew);
    socket.on('mustread_updated', handleUpdate);
    socket.on('mustread_deleted', handleDelete);

    return () => {
      socket.off('new_mustread_announcement', handleNew);
      socket.off('mustread_updated', handleUpdate);
      socket.off('mustread_deleted', handleDelete);
    };
  }, [socket]);

  const handleOpenEditor = (item = null) => {
    setActionError(null);
    if (item) {
      setEditingId(item.id);
      setTitle(item.title);
      setContent(item.content);
    } else {
      setEditingId(null);
      setTitle('');
      setContent('');
    }
    setShowEditor(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;

    setSubmitting(true);
    setActionError(null);
    try {
      const url = editingId ? `/api/mustread/${editingId}` : '/api/mustread';
      const method = editingId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ title: title.trim(), content: content.trim() })
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || 'Failed to save announcement.');
      }

      const saved = normalizeAnnouncement(await res.json());
      if (editingId) {
        setAnnouncements((prev) => prev.map((a) => (a.id === editingId ? saved : a)));
      } else {
        setAnnouncements((prev) =>
          prev.some((a) => a.id === saved.id) ? prev : [saved, ...prev]
        );
      }
      setShowEditor(false);
    } catch (err) {
      setActionError(err.message || 'Failed to save announcement.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAcknowledge = async (id) => {
    setActionError(null);
    try {
      const res = await fetch(`/api/mustread/${id}/acknowledge`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) throw new Error('Could not record read receipt.');
      const updated = normalizeAnnouncement(await res.json());
      setAnnouncements((prev) => prev.map((a) => (a.id === id ? updated : a)));
    } catch (err) {
      setActionError(err.message || 'Failed to acknowledge notice.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/mustread/${pendingDelete.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) throw new Error('Failed to delete announcement.');
      setAnnouncements((prev) => prev.filter((a) => a.id !== pendingDelete.id));
      setPendingDelete(null);
    } catch (err) {
      setActionError(err.message || 'Failed to delete announcement.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 overflow-y-auto bg-surface-canvas p-3 sm:p-6">
      <div className="max-w-4xl w-full mx-auto space-y-5">
        {/* Header Banner */}
        <div className="bg-surface-base p-4 sm:p-5 rounded-2xl border border-line shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              aria-hidden="true"
              className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-200 flex items-center justify-center shrink-0"
            >
              <Megaphone className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-ink-primary">
                MustRead Bulletin Board
              </h2>
              <p className="text-xs sm:text-sm text-ink-muted">
                Official company announcements and shift directives
              </p>
            </div>
          </div>

          {user?.role === 'Admin' && (
            <button
              type="button"
              onClick={() => handleOpenEditor()}
              className="min-h-[42px] px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm rounded-xl shadow-sm inline-flex items-center justify-center gap-1.5 transition shrink-0"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Post Notice</span>
            </button>
          )}
        </div>

        {actionError && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-700 text-rose-800 dark:text-rose-200 text-sm flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{actionError}</span>
          </div>
        )}

        {/* Loading skeleton / Error / Empty / List */}
        {loading ? (
          <div className="space-y-4" aria-label="Loading announcements">
            {[1, 2].map((i) => (
              <div
                key={i}
                className="bg-surface-base p-5 rounded-2xl border border-line shadow-sm space-y-3 animate-pulse motion-reduce:animate-none"
              >
                <div className="h-5 w-2/5 bg-surface-subtle rounded" />
                <div className="h-4 w-full bg-surface-subtle rounded" />
                <div className="h-4 w-4/5 bg-surface-subtle rounded" />
              </div>
            ))}
          </div>
        ) : loadError ? (
          <div
            role="alert"
            className="bg-surface-base p-8 rounded-2xl border border-rose-300 dark:border-rose-800 text-center space-y-3"
          >
            <p className="text-sm text-rose-700 dark:text-rose-300 font-medium">{loadError}</p>
            <button
              type="button"
              onClick={fetchAnnouncements}
              className="min-h-[40px] px-4 py-2 bg-surface-subtle hover:bg-surface-canvas text-ink-primary border border-line rounded-lg text-sm font-medium inline-flex items-center gap-2 transition"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        ) : announcements.length === 0 ? (
          <div className="bg-surface-base p-10 rounded-2xl border border-line text-center space-y-2">
            <p className="text-sm font-medium text-ink-primary">No MustRead notices yet</p>
            <p className="text-xs text-ink-muted">
              {user?.role === 'Admin'
                ? 'Use "Post Notice" above to broadcast an announcement to all shifts.'
                : 'Official shift directives and company updates will appear here.'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {announcements.map((item) => {
              const ackList = item.acknowledgedList || [];
              const hasAcked = ackList.includes(user?.id);

              return (
                <article
                  key={item.id}
                  className="bg-surface-base p-5 rounded-2xl border border-line shadow-sm space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-base font-bold text-ink-primary leading-snug">
                      {item.title}
                    </h3>

                    {user?.role === 'Admin' && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleOpenEditor(item)}
                          aria-label={`Edit notice: ${item.title}`}
                          title="Edit notice"
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center text-ink-muted hover:text-brand-600 hover:bg-surface-subtle rounded-lg transition"
                        >
                          <Edit className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDelete(item)}
                          aria-label={`Delete notice: ${item.title}`}
                          title="Delete notice"
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center text-ink-muted hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-lg transition"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>

                  <p className="text-sm text-ink-secondary leading-relaxed whitespace-pre-wrap max-w-[72ch]">
                    {item.content}
                  </p>

                  <div className="pt-3 border-t border-line-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-ink-muted">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-700 font-semibold">
                        Official Notice
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Shield className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" aria-hidden="true" />
                        <span>Posted by {item.author_name}</span>
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{new Date(item.created_at).toLocaleDateString()}</span>
                      </span>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3">
                      <span className="text-xs text-ink-muted tabular-nums">
                        {ackList.length} read receipt{ackList.length === 1 ? '' : 's'}
                      </span>
                      <button
                        type="button"
                        onClick={() => !hasAcked && handleAcknowledge(item.id)}
                        disabled={hasAcked}
                        className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition ${
                          hasAcked
                            ? 'bg-brand-50 text-brand-700 dark:text-emerald-200 border border-brand-200 cursor-default'
                            : 'bg-surface-subtle hover:bg-brand-600 text-ink-primary hover:text-white border border-line'
                        }`}
                      >
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        <span>{hasAcked ? 'Acknowledged' : 'Acknowledge Read'}</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Editor Modal */}
      <Modal
        open={showEditor}
        onClose={() => setShowEditor(false)}
        title={editingId ? 'Edit MustRead Announcement' : 'Draft New Announcement'}
        titleId="mustread-editor-title"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSave} className="p-5 space-y-4">
          <div>
            <label htmlFor="mustread-title" className="text-xs font-semibold text-ink-secondary block mb-1.5">
              Title
            </label>
            <input
              id="mustread-title"
              type="text"
              placeholder="Notice title..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full text-base sm:text-sm p-2.5 bg-surface-subtle text-ink-primary placeholder:text-ink-muted border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-600/30 focus:border-brand-600"
              required
            />
          </div>

          <div>
            <label htmlFor="mustread-body" className="text-xs font-semibold text-ink-secondary block mb-1.5">
              Announcement Body
            </label>
            <textarea
              id="mustread-body"
              rows={5}
              placeholder="Write announcement details..."
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="w-full text-base sm:text-sm p-2.5 bg-surface-subtle text-ink-primary placeholder:text-ink-muted border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-600/30 focus:border-brand-600 resize-y"
              required
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowEditor(false)}
              className="min-h-[40px] px-4 py-2 text-sm font-medium text-ink-secondary hover:bg-surface-subtle rounded-lg border border-line transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !title.trim() || !content.trim()}
              className="min-h-[40px] px-4 py-2 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-sm font-semibold rounded-lg shadow-sm transition"
            >
              {submitting ? 'Broadcasting...' : 'Publish Notice'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(pendingDelete)}
        title="Delete Announcement"
        message={
          pendingDelete
            ? `Permanently delete "${pendingDelete.title}"? This action cannot be undone.`
            : ''
        }
        confirmLabel="Delete Notice"
        destructive
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
