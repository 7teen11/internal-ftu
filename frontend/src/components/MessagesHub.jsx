import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  ArrowLeft,
  AlertCircle,
  RefreshCw,
  UsersRound,
  MessageSquare,
  MessageSquarePlus,
  Plus,
  Trash2,
  Files,
  Search,
  Pencil
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { prefersReducedMotion } from '../utils/format';
import { formatDateDivider } from '../utils/conversationHelpers';
import { uploadFileWithProgress } from '../utils/uploadHelper';
import ConversationList from './chat/ConversationList';
import ChatComposer from './chat/ChatComposer';
import MessageContent from './chat/MessageContent';
import MessageAttachment, { getMessageAttachments } from './chat/MessageAttachment';
import ImageLightbox from './ui/ImageLightbox';
import Modal from './ui/Modal';
import ConfirmModal from './ui/ConfirmModal';
import ShiftBadge from './ui/ShiftBadge';

export default function MessagesHub({ initialTarget, onClearTarget, onUnreadTotalChange }) {
  const { user, roster, token } = useAuth();
  const { socket, onlineUsers, setActiveChatContext } = useSocket();

  const [conversations, setConversations] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [activeConv, setActiveConv] = useState(null);
  const [mobileShowThread, setMobileShowThread] = useState(Boolean(initialTarget));
  const [threadView, setThreadView] = useState('messages');
  const [messages, setMessages] = useState([]);
  const [historyError, setHistoryError] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgressMap, setUploadProgressMap] = useState({});
  const [sendError, setSendError] = useState(null);
  const [lightbox, setLightbox] = useState(null);

  // Modals
  const [showNewDirect, setShowNewDirect] = useState(false);
  const [newDirectSearch, setNewDirectSearch] = useState('');
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [selectedMembers, setSelectedMembers] = useState([]);
  const [showRenameGroup, setShowRenameGroup] = useState(false);
  const [renameGroupName, setRenameGroupName] = useState('');
  const [renamingGroup, setRenamingGroup] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteMembers, setInviteMembers] = useState([]);
  const [confirmState, setConfirmState] = useState(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  const messagesEndRef = useRef(null);
  const didAutoSelectRef = useRef(false);

  const fetchConversations = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch('/api/conversations', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) throw new Error('Unable to load conversations.');
      const data = await res.json();
      setConversations(data.items || []);

      if (onUnreadTotalChange) {
        const total = (data.items || []).reduce((acc, item) => acc + (item.unreadCount || 0), 0);
        onUnreadTotalChange(total);
      }
    } catch (err) {
      console.error('Failed to load conversations:', err);
    } finally {
      setLoadingList(false);
    }
  }, [token, onUnreadTotalChange]);

  useEffect(() => {
    fetchConversations();
  }, [fetchConversations]);

  useEffect(() => {
    if (onUnreadTotalChange) {
      const total = conversations.reduce((acc, item) => acc + (item.unreadCount || 0), 0);
      onUnreadTotalChange(total);
    }
  }, [conversations, onUnreadTotalChange]);

  // Sync initialTarget once when navigated from Directory or Header notification, then clear it
  useEffect(() => {
    if (!initialTarget) return;
    const found = conversations.find(
      (c) => c.type === initialTarget.type && Number(c.id) === Number(initialTarget.id)
    );
    if (found) {
      setActiveConv(found);
      setMobileShowThread(true);
      didAutoSelectRef.current = true;
      if (onClearTarget) onClearTarget();
      return;
    }

    if (initialTarget.type === 'direct') {
      const emp = roster.find((u) => Number(u.id) === Number(initialTarget.id));
      if (emp) {
        setActiveConv({
          key: `direct:${emp.id}`,
          type: 'direct',
          id: emp.id,
          name: emp.name,
          isSelf: Number(emp.id) === Number(user.id),
          eid: emp.eid,
          shift: emp.shift,
          role: emp.role,
          unreadCount: 0
        });
        setMobileShowThread(true);
        didAutoSelectRef.current = true;
        if (onClearTarget) onClearTarget();
      }
    }
  }, [initialTarget, conversations, roster, user.id, onClearTarget]);

  // Auto-select first active conversation ONCE on initial load (never re-select after user deletes)
  useEffect(() => {
    if (!didAutoSelectRef.current && !activeConv && conversations.length > 0) {
      didAutoSelectRef.current = true;
      setActiveConv(conversations[0]);
    }
  }, [activeConv, conversations]);

  // Keep activeConv metadata fresh
  useEffect(() => {
    if (!activeConv) return;
    const updated = conversations.find((c) => c.key === activeConv.key);
    if (updated) setActiveConv(updated);
  }, [conversations]);

  useEffect(() => {
    if (!activeConv) {
      setActiveChatContext(null);
      return;
    }
    setActiveChatContext({ type: activeConv.type, id: activeConv.id });
    return () => setActiveChatContext(null);
  }, [activeConv?.key, setActiveChatContext]);

  const markAsRead = useCallback(
    async (conv) => {
      if (!conv || !token || conv.isSelf) return;
      setConversations((prev) =>
        prev.map((c) => (c.key === conv.key ? { ...c, unreadCount: 0 } : c))
      );
      try {
        await fetch('/api/conversations/read', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({ type: conv.type, id: conv.id })
        });
      } catch {}
    },
    [token]
  );

  const fetchMessages = useCallback(async () => {
    if (!activeConv || !token) return;
    setHistoryError(null);
    try {
      const url =
        activeConv.type === 'group'
          ? `/api/messages/group/${activeConv.id}`
          : `/api/messages/direct/${activeConv.id}`;
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) throw new Error('Unable to load message history.');
      const data = await res.json();
      setMessages(data);
      markAsRead(activeConv);
    } catch (err) {
      setHistoryError(err.message || 'Failed to load messages.');
    }
  }, [activeConv?.key, token, markAsRead]);

  useEffect(() => {
    setThreadView('messages');
    fetchMessages();
  }, [fetchMessages]);

  // Real-time socket listeners
  useEffect(() => {
    if (!socket) return;

    const handleNewDirect = (msg) => {
      const isForActive =
        activeConv?.type === 'direct' &&
        ((msg.sender_id === activeConv.id && msg.recipient_id === user.id) ||
          (msg.sender_id === user.id && msg.recipient_id === activeConv.id));

      if (isForActive) {
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
        if (msg.sender_id !== user.id) {
          markAsRead(activeConv);
        }
      }
      fetchConversations();
    };

    const handleNewGroup = (msg) => {
      const isForActive = activeConv?.type === 'group' && activeConv.id === msg.group_id;
      if (isForActive) {
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
        if (msg.sender_id !== user.id) {
          markAsRead(activeConv);
        }
      }
      fetchConversations();
    };

    const handleMessageDeleted = ({ message_id }) => {
      setMessages((prev) => prev.filter((m) => m.id !== message_id));
      fetchConversations();
    };

    const handleGroupDeleted = ({ group_id }) => {
      setConversations((prev) => prev.filter((c) => !(c.type === 'group' && Number(c.id) === Number(group_id))));
      if (activeConv?.type === 'group' && Number(activeConv.id) === Number(group_id)) {
        setActiveConv(null);
        setMessages([]);
        setMobileShowThread(false);
      }
      fetchConversations();
    };

    const handleConversationDeleted = ({ type, id }) => {
      setConversations((prev) => prev.filter((c) => !(c.type === type && Number(c.id) === Number(id))));
      if (activeConv && activeConv.type === type && Number(activeConv.id) === Number(id)) {
        setActiveConv(null);
        setMessages([]);
        setMobileShowThread(false);
      }
      fetchConversations();
    };

    const handleGroupUpdated = (group) => {
      socket.emit('join_group_room', { group_id: group.id });
      fetchConversations();
    };

    socket.on('new_direct_message', handleNewDirect);
    socket.on('new_group_message', handleNewGroup);
    socket.on('message_deleted', handleMessageDeleted);
    socket.on('group_deleted', handleGroupDeleted);
    socket.on('conversation_deleted', handleConversationDeleted);
    socket.on('group_updated', handleGroupUpdated);
    socket.on('user_roster_updated', fetchConversations);

    return () => {
      socket.off('new_direct_message', handleNewDirect);
      socket.off('new_group_message', handleNewGroup);
      socket.off('message_deleted', handleMessageDeleted);
      socket.off('group_deleted', handleGroupDeleted);
      socket.off('conversation_deleted', handleConversationDeleted);
      socket.off('group_updated', handleGroupUpdated);
      socket.off('user_roster_updated', fetchConversations);
    };
  }, [socket, activeConv, user.id, fetchConversations, markAsRead]);

  useEffect(() => {
    if (threadView === 'messages') {
      messagesEndRef.current?.scrollIntoView({
        behavior: prefersReducedMotion() ? 'auto' : 'smooth'
      });
    }
  }, [messages.length, threadView]);

  const handleSelectConversation = (conv) => {
    setActiveConv(conv);
    setMobileShowThread(true);
    setSendError(null);
  };

  const handleStartDirectFromPicker = (emp) => {
    setShowNewDirect(false);
    setNewDirectSearch('');
    const existing = conversations.find((c) => c.type === 'direct' && c.id === emp.id);
    if (existing) {
      handleSelectConversation(existing);
      return;
    }
    handleSelectConversation({
      key: `direct:${emp.id}`,
      type: 'direct',
      id: emp.id,
      name: emp.name,
      isSelf: emp.id === user.id,
      eid: emp.eid,
      shift: emp.shift,
      role: emp.role,
      unreadCount: 0
    });
  };

  const handleSend = async ({ content, contentHtml, files }) => {
    if (!activeConv || !socket) return false;

    setUploading(true);
    setSendError(null);
    setUploadProgressMap({});

    try {
      const uploadedAttachments = [];
      for (const item of files) {
        const meta = await uploadFileWithProgress(item.file, token, (pct) => {
          setUploadProgressMap((prev) => ({ ...prev, [item.id]: pct }));
        });
        uploadedAttachments.push(meta);
      }

      const payload = {
        content,
        content_html: contentHtml,
        attachments: uploadedAttachments
      };

      if (activeConv.type === 'group') {
        socket.emit('send_group_message', { group_id: activeConv.id, ...payload });
      } else {
        socket.emit('send_direct_message', { recipient_id: activeConv.id, ...payload });
      }

      return true;
    } catch (err) {
      setSendError(err.message || 'Failed to send message.');
      return false;
    } finally {
      setUploading(false);
      setUploadProgressMap({});
    }
  };

  const handleCreateGroup = async (e) => {
    e.preventDefault();
    if (!newGroupName.trim()) return;
    try {
      const res = await fetch('/api/groups', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ name: newGroupName.trim(), members: selectedMembers })
      });
      if (!res.ok) throw new Error('Failed to create group.');
      const created = await res.json();
      setShowCreateGroup(false);
      setNewGroupName('');
      setSelectedMembers([]);
      if (socket) socket.emit('join_group_room', { group_id: created.id });
      await fetchConversations();
      setActiveConv({
        key: `group:${created.id}`,
        type: 'group',
        id: created.id,
        name: created.name,
        memberIds: JSON.parse(created.members || '[]'),
        unreadCount: 0
      });
      setMobileShowThread(true);
    } catch (err) {
      setHistoryError(err.message || 'Group creation failed.');
    }
  };

  const handleRenameGroup = async (e) => {
    e.preventDefault();
    if (!activeConv || activeConv.type !== 'group' || !renameGroupName.trim()) return;
    setRenamingGroup(true);
    try {
      const res = await fetch(`/api/groups/${activeConv.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ name: renameGroupName.trim() })
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Failed to rename group.');
      }
      const updated = await res.json();
      setActiveConv((prev) => (prev && prev.id === updated.id ? { ...prev, name: updated.name } : prev));
      setShowRenameGroup(false);
      fetchConversations();
    } catch (err) {
      setHistoryError(err.message || 'Failed to rename group.');
    } finally {
      setRenamingGroup(false);
    }
  };

  const handleInviteMembers = async (e) => {
    e.preventDefault();
    if (!activeConv || activeConv.type !== 'group' || inviteMembers.length === 0) return;
    try {
      const res = await fetch(`/api/groups/${activeConv.id}/members`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ members: inviteMembers })
      });
      if (!res.ok) throw new Error('Failed to invite colleagues.');
      setShowInviteModal(false);
      setInviteMembers([]);
      fetchConversations();
    } catch (err) {
      setHistoryError(err.message);
    }
  };

  const handleConfirmAction = async () => {
    if (!confirmState) return;
    setConfirmLoading(true);
    setHistoryError(null);
    try {
      const url =
        confirmState.type === 'message'
          ? `/api/messages/${confirmState.id}`
          : `/api/conversations/${confirmState.convType}/${confirmState.id}`;
      const res = await fetch(url, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `Delete failed (HTTP ${res.status}).`);
      }
      if (confirmState.type === 'message') {
        setMessages((prev) => prev.filter((m) => Number(m.id) !== Number(confirmState.id)));
      } else {
        const delType = confirmState.convType;
        const delId = Number(confirmState.id);
        setConversations((prev) =>
          prev.filter((c) => !(c.type === delType && Number(c.id) === delId))
        );
        setActiveConv(null);
        setMessages([]);
        setMobileShowThread(false);
        if (onClearTarget) onClearTarget();
      }
      setConfirmState(null);
      await fetchConversations();
    } catch (err) {
      setConfirmState(null);
      setHistoryError(err.message || 'Delete action failed.');
    } finally {
      setConfirmLoading(false);
    }
  };

  const otherColleagues = useMemo(
    () => roster.filter((u) => u.id !== user.id),
    [roster, user.id]
  );

  // New Direct Message picker includes current user (You) + all colleagues
  const filteredDirectPicker = useMemo(() => {
    const q = newDirectSearch.trim().toLowerCase();
    const selfFirst = [
      ...roster.filter((u) => u.id === user.id),
      ...roster.filter((u) => u.id !== user.id)
    ];
    if (!q) return selfFirst;
    return selfFirst.filter(
      (emp) =>
        emp.name.toLowerCase().includes(q) ||
        (emp.eid || '').toLowerCase().includes(q) ||
        (emp.shift || '').toLowerCase().includes(q) ||
        (emp.id === user.id && 'you self me'.includes(q))
    );
  }, [roster, user.id, newDirectSearch]);

  const availableInvitees = useMemo(() => {
    if (!activeConv || activeConv.type !== 'group') return [];
    const existing = activeConv.memberIds || [];
    return roster.filter((u) => !existing.includes(u.id));
  }, [roster, activeConv]);

  const sharedMediaMessages = useMemo(
    () => messages.filter((m) => getMessageAttachments(m).length > 0),
    [messages]
  );

  const isPartnerOnline =
    activeConv?.type === 'direct' && !activeConv.isSelf && onlineUsers.includes(activeConv.id);

  return (
    <div className="flex-1 flex h-full min-h-0 overflow-hidden bg-surface-canvas">
      {/* Left Conversation List */}
      <div
        className={`${
          mobileShowThread ? 'hidden md:flex' : 'flex'
        } w-full md:w-[300px] lg:w-[320px] border-r border-line flex-col shrink-0 min-h-0`}
      >
        <ConversationList
          items={conversations}
          activeKey={activeConv?.key}
          onlineUsers={onlineUsers}
          loading={loadingList}
          onSelect={handleSelectConversation}
          onNewDirectChat={() => {
            setNewDirectSearch('');
            setShowNewDirect(true);
          }}
          onCreateGroup={() => setShowCreateGroup(true)}
        />
      </div>

      {/* Right Active Thread */}
      <div
        className={`${
          mobileShowThread ? 'flex' : 'hidden md:flex'
        } flex-1 flex-col bg-surface-canvas min-w-0 min-h-0`}
      >
        {activeConv ? (
          <>
            {/* Clean Thread Header */}
            <div className="min-h-[60px] px-4 sm:px-5 py-2.5 bg-surface-base border-b border-line flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileShowThread(false)}
                  aria-label="Back to conversation list"
                  className="md:hidden min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center rounded-xl text-ink-secondary hover:bg-surface-subtle transition shrink-0"
                >
                  <ArrowLeft className="w-5 h-5" aria-hidden="true" />
                </button>

                {activeConv.type === 'group' ? (
                  <div
                    aria-hidden="true"
                    className="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-200 flex items-center justify-center shrink-0"
                  >
                    <UsersRound className="w-5 h-5" />
                  </div>
                ) : (
                  <div className="relative shrink-0">
                    <div
                      aria-hidden="true"
                      className="w-10 h-10 rounded-full bg-brand-100 text-brand-900 dark:text-emerald-100 font-bold flex items-center justify-center text-sm"
                    >
                      {activeConv.name.charAt(0)}
                    </div>
                    {isPartnerOnline && (
                      <span
                        aria-hidden="true"
                        className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-surface-base"
                      />
                    )}
                  </div>
                )}

                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-bold text-ink-primary flex items-center gap-2 truncate">
                    <span className="truncate">
                      {activeConv.name}
                      {activeConv.isSelf && (
                        <span className="ml-1.5 text-xs font-normal text-ink-muted">(You)</span>
                      )}
                    </span>
                    {activeConv.type === 'direct' && activeConv.eid && (
                      <span className="hidden lg:inline text-[11px] px-2 py-0.5 rounded-md font-mono font-normal bg-surface-subtle text-ink-muted border border-line shrink-0">
                        {activeConv.eid}
                      </span>
                    )}
                  </h2>
                  <p className="text-xs text-ink-muted truncate">
                    {activeConv.isSelf
                      ? 'Personal messages & file sharing (< 50 MB)'
                      : activeConv.type === 'group'
                      ? `${activeConv.memberIds?.length || 0} members • Peer Group`
                      : `${activeConv.shift} Shift • ${isPartnerOnline ? 'Online' : 'Offline'}`}
                  </p>
                </div>
              </div>

              {/* Right Header Controls */}
              <div className="flex items-center gap-2 shrink-0">
                <div
                  role="tablist"
                  aria-label="Thread view"
                  className="inline-flex p-0.5 bg-surface-subtle rounded-xl border border-line"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={threadView === 'messages'}
                    onClick={() => setThreadView('messages')}
                    className={`min-h-[32px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition ${
                      threadView === 'messages'
                        ? 'bg-surface-base text-ink-primary shadow-sm'
                        : 'text-ink-muted hover:text-ink-primary'
                    }`}
                  >
                    <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Chat</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={threadView === 'files'}
                    onClick={() => setThreadView('files')}
                    className={`min-h-[32px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition tabular-nums ${
                      threadView === 'files'
                        ? 'bg-surface-base text-ink-primary shadow-sm'
                        : 'text-ink-muted hover:text-ink-primary'
                    }`}
                  >
                    <Files className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Files</span>
                    {sharedMediaMessages.length > 0 && (
                      <span className="text-[11px] opacity-80">({sharedMediaMessages.length})</span>
                    )}
                  </button>
                </div>

                {activeConv.type === 'group' && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setRenameGroupName(activeConv.name || '');
                        setShowRenameGroup(true);
                      }}
                      aria-label="Rename group"
                      title="Rename group"
                      className="min-h-[36px] min-w-[36px] px-2.5 bg-surface-subtle hover:bg-surface-canvas text-ink-secondary hover:text-ink-primary border border-line rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1 transition"
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      <span className="hidden xl:inline">Rename</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setInviteMembers([]);
                        setShowInviteModal(true);
                      }}
                      aria-label="Invite colleagues to group"
                      title="Invite colleagues"
                      className="min-h-[36px] px-3 bg-brand-50 text-brand-700 dark:text-emerald-200 hover:bg-brand-100 border border-brand-200 rounded-xl text-xs font-semibold inline-flex items-center gap-1 transition"
                    >
                      <Plus className="w-4 h-4" aria-hidden="true" />
                      <span className="hidden lg:inline">Invite</span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() =>
                    setConfirmState({
                      type: 'conversation',
                      convType: activeConv.type,
                      id: activeConv.id,
                      title:
                        activeConv.type === 'group'
                          ? user?.role === 'Admin'
                            ? 'Delete Group Channel'
                            : 'Delete Group Conversation'
                          : 'Delete Private Conversation',
                      message:
                        activeConv.type === 'group'
                          ? user?.role === 'Admin'
                            ? `Permanently delete "${activeConv.name}" and all its messages & uploaded files for everyone?`
                            : `Remove "${activeConv.name}" from your conversations? You will leave this group.`
                          : `Delete your private conversation with ${activeConv.name} and all its messages & files?`
                    })
                  }
                  aria-label={`Delete conversation ${activeConv.name}`}
                  title="Delete conversation"
                  className="min-h-[36px] min-w-[36px] px-2 bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-200 hover:bg-rose-100 border border-rose-200 dark:border-rose-800 rounded-xl inline-flex items-center justify-center transition"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {historyError && (
              <div
                role="alert"
                className="px-4 py-2 bg-rose-50 dark:bg-rose-950/60 border-b border-rose-200 dark:border-rose-800 flex items-center justify-between gap-2 text-xs text-rose-800 dark:text-rose-200 shrink-0"
              >
                <span className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  {historyError}
                </span>
                <button
                  type="button"
                  onClick={fetchMessages}
                  className="px-2.5 py-1 rounded-lg bg-surface-base border border-line text-ink-primary font-medium inline-flex items-center gap-1"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  Retry
                </button>
              </div>
            )}

            {/* Thread Body */}
            {threadView === 'files' ? (
              <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
                {sharedMediaMessages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-ink-muted text-sm text-center px-4">
                    <Files className="w-10 h-10 mb-2 opacity-40" aria-hidden="true" />
                    <p className="font-semibold text-ink-secondary">No files or images shared yet</p>
                    <p className="text-xs text-ink-muted mt-1">
                      Drop files here, paste screenshots (Ctrl+V), or click the paperclip below.
                    </p>
                  </div>
                ) : (
                  <div className="max-w-3xl mx-auto space-y-3">
                    {sharedMediaMessages.map((msg) => {
                      const canDeleteFileMsg =
                        Number(msg.sender_id) === Number(user.id) ||
                        (activeConv.type === 'group' && user?.role === 'Admin');
                      return (
                        <div
                          key={msg.id}
                          className="bg-surface-base border border-line rounded-2xl p-4 shadow-sm"
                        >
                          <div className="flex items-center justify-between text-xs text-ink-muted mb-1.5 gap-2">
                            <span className="font-semibold text-ink-secondary">{msg.sender_name}</span>
                            <div className="flex items-center gap-2">
                              <span className="tabular-nums">
                                {new Date(msg.created_at).toLocaleString([], {
                                  month: 'short',
                                  day: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit'
                                })}
                              </span>
                              {canDeleteFileMsg && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmState({
                                      type: 'message',
                                      id: msg.id,
                                      title: 'Delete Message',
                                      message: 'Permanently delete this message and its attached files?'
                                    })
                                  }
                                  aria-label="Delete file message"
                                  title="Delete message"
                                  className="min-h-[28px] min-w-[28px] flex items-center justify-center rounded-lg text-ink-muted hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/60 transition"
                                >
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          </div>
                          <MessageAttachment
                            msg={msg}
                            isMe={false}
                            onEnlargeImage={(src, alt) => setLightbox({ src, alt })}
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto px-3 py-4 sm:px-6 sm:py-5">
                <div className="max-w-4xl mx-auto">
                  {messages.length === 0 ? (
                    <div className="py-20 flex flex-col items-center justify-center text-ink-muted text-sm text-center px-4">
                      <MessageSquare className="w-10 h-10 mb-3 opacity-35" aria-hidden="true" />
                      <p className="font-semibold text-ink-secondary">
                        {activeConv.isSelf
                          ? `Personal space for ${activeConv.name}`
                          : activeConv.type === 'group'
                          ? `Welcome to ${activeConv.name}`
                          : `Start a conversation with ${activeConv.name}`}
                      </p>
                      <p className="text-xs text-ink-muted mt-1 max-w-sm leading-relaxed">
                        Send multi-line notes, formatted HTML, paste screenshots (Ctrl+V), or share any file under 50 MB.
                      </p>
                    </div>
                  ) : (
                    messages.map((msg, idx) => {
                      const prev = idx > 0 ? messages[idx - 1] : null;
                      const isMe = Number(msg.sender_id) === Number(user.id);
                      const canDelete = isMe || (activeConv.type === 'group' && user?.role === 'Admin');

                      const currentDay = formatDateDivider(msg.created_at);
                      const prevDay = prev ? formatDateDivider(prev.created_at) : null;
                      const showDateDivider = currentDay && currentDay !== prevDay;

                      const isSameSenderAsPrev =
                        prev &&
                        !showDateDivider &&
                        prev.sender_id === msg.sender_id &&
                        Math.abs(new Date(msg.created_at) - new Date(prev.created_at)) < 5 * 60 * 1000;

                      return (
                        <React.Fragment key={msg.id}>
                          {showDateDivider && (
                            <div className="my-5 flex items-center justify-center">
                              <span className="px-3 py-1 rounded-full bg-surface-base border border-line text-[11px] font-semibold text-ink-muted shadow-sm">
                                {currentDay}
                              </span>
                            </div>
                          )}

                          <div
                            className={`flex flex-col group ${isMe ? 'items-end' : 'items-start'} ${
                              isSameSenderAsPrev ? 'mt-1' : 'mt-4'
                            }`}
                          >
                            {activeConv.type === 'group' && !isMe && !isSameSenderAsPrev && (
                              <span className="text-xs font-semibold text-ink-secondary mb-1 pl-11">
                                {msg.sender_name}{' '}
                                <span className="font-mono font-normal text-ink-muted">
                                  ({msg.sender_eid})
                                </span>
                              </span>
                            )}

                            <div
                              className={`flex items-end gap-2 max-w-[92%] sm:max-w-[78%] ${
                                isMe ? 'flex-row' : 'flex-row'
                              }`}
                            >
                              {/* Incoming avatar (aligned at bottom of group) */}
                              {!isMe && (
                                <div className="w-8 shrink-0">
                                  {!isSameSenderAsPrev && (
                                    <div
                                      aria-hidden="true"
                                      className="w-8 h-8 rounded-full bg-surface-base border border-line flex items-center justify-center text-xs font-bold text-ink-secondary"
                                    >
                                      {(msg.sender_name || activeConv.name).charAt(0)}
                                    </div>
                                  )}
                                </div>
                              )}

                              {/* Delete button on left of outgoing bubble */}
                              {isMe && canDelete && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmState({
                                      type: 'message',
                                      id: msg.id,
                                      title: 'Delete Message',
                                      message: 'Permanently delete this message and any attached files?'
                                    })
                                  }
                                  aria-label="Delete message"
                                  title="Delete message"
                                  className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg opacity-70 hover:opacity-100 focus-visible:opacity-100 text-ink-muted hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/60 transition shrink-0"
                                >
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              )}

                              {/* Message Bubble */}
                              <div
                                className={`rounded-2xl px-4 py-2.5 shadow-sm min-w-0 ${
                                  isMe
                                    ? 'bg-emerald-700 text-white rounded-br-md'
                                    : 'bg-surface-base border border-line text-ink-primary rounded-bl-md'
                                }`}
                              >
                                <MessageContent
                                  content={msg.content}
                                  contentHtml={msg.content_html}
                                  isMe={isMe}
                                />
                                <MessageAttachment
                                  msg={msg}
                                  isMe={isMe}
                                  onEnlargeImage={(src, alt) => setLightbox({ src, alt })}
                                />
                                <div
                                  className={`text-[10.5px] mt-1 text-right tabular-nums ${
                                    isMe ? 'text-emerald-100/80' : 'text-ink-muted'
                                  }`}
                                >
                                  {new Date(msg.created_at).toLocaleTimeString([], {
                                    hour: '2-digit',
                                    minute: '2-digit'
                                  })}
                                </div>
                              </div>

                              {/* Admin delete button on right of incoming group bubble */}
                              {!isMe && canDelete && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmState({
                                      type: 'message',
                                      id: msg.id,
                                      title: 'Delete Message',
                                      message: 'Remove this message for all group members?'
                                    })
                                  }
                                  aria-label={`Delete message from ${msg.sender_name || 'user'}`}
                                  title="Delete message"
                                  className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg opacity-70 hover:opacity-100 focus-visible:opacity-100 text-ink-muted hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/60 transition shrink-0"
                                >
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          </div>
                        </React.Fragment>
                      );
                    })
                  )}
                  <div ref={messagesEndRef} />
                </div>
              </div>
            )}

            <ChatComposer
              placeholder={`Message ${activeConv.name}... (Shift+Enter for new line)`}
              uploading={uploading}
              uploadProgressMap={uploadProgressMap}
              errorMessage={sendError}
              onClearError={() => setSendError(null)}
              onSend={handleSend}
            />
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-ink-muted p-6 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-surface-base border border-line flex items-center justify-center shadow-sm">
              <MessageSquare className="w-6 h-6 text-brand-600" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <p className="text-base font-semibold text-ink-primary">No conversation selected</p>
              <p className="text-xs text-ink-muted max-w-xs">
                Pick an active chat on the left, or start a new private message or peer group.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setNewDirectSearch('');
                  setShowNewDirect(true);
                }}
                className="min-h-[40px] px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 shadow-sm transition"
              >
                <MessageSquarePlus className="w-4 h-4" aria-hidden="true" />
                <span>New Message</span>
              </button>
              <button
                type="button"
                onClick={() => setShowCreateGroup(true)}
                className="min-h-[40px] px-4 py-2 bg-surface-base hover:bg-surface-subtle text-ink-primary border border-line text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 transition"
              >
                <UsersRound className="w-4 h-4" aria-hidden="true" />
                <span>New Group</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modal: New Private Message (includes self + all colleagues) */}
      <Modal
        open={showNewDirect}
        onClose={() => setShowNewDirect(false)}
        title="New Private Message"
        titleId="new-direct-title"
        maxWidth="max-w-md"
      >
        <div className="p-4 space-y-3">
          <div className="relative">
            <Search
              className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              aria-label="Search employee by name or EID"
              placeholder="Search by name, EID, or your own account..."
              value={newDirectSearch}
              onChange={(e) => setNewDirectSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2.5 text-base sm:text-sm bg-surface-subtle text-ink-primary placeholder:text-ink-muted border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-600/30 focus:border-brand-600"
            />
          </div>

          <div className="max-h-72 overflow-y-auto border border-line rounded-xl divide-y divide-line-subtle">
            {filteredDirectPicker.length === 0 ? (
              <div className="p-6 text-center text-sm text-ink-muted">
                No matching employee found.
              </div>
            ) : (
              filteredDirectPicker.map((emp) => {
                const isSelf = emp.id === user.id;
                const isOnline = !isSelf && onlineUsers.includes(emp.id);
                return (
                  <button
                    key={emp.id}
                    type="button"
                    onClick={() => handleStartDirectFromPicker(emp)}
                    className="w-full min-h-[52px] px-3 py-2 text-left hover:bg-surface-subtle flex items-center justify-between gap-2 transition"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="relative shrink-0">
                        <div className="w-8 h-8 rounded-full bg-surface-subtle border border-line flex items-center justify-center text-xs font-bold text-ink-secondary">
                          {emp.name.charAt(0)}
                        </div>
                        {isOnline && (
                          <span className="absolute bottom-0 right-0 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-surface-base" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-ink-primary truncate">
                          {emp.name}{' '}
                          {isSelf && (
                            <span className="text-xs font-normal text-ink-muted">(You)</span>
                          )}
                        </p>
                        <p className="text-xs text-ink-muted font-mono tabular-nums">
                          EID: {emp.eid}
                        </p>
                      </div>
                    </div>
                    <ShiftBadge shift={emp.shift} className="shrink-0" />
                  </button>
                );
              })
            )}
          </div>
        </div>
      </Modal>

      {/* Modal: Create Peer Group */}
      <Modal
        open={showCreateGroup}
        onClose={() => setShowCreateGroup(false)}
        title="Create Peer Group"
        titleId="create-group-title"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreateGroup} className="p-5 space-y-4">
          <div>
            <label htmlFor="new-group-name" className="text-xs font-semibold text-ink-secondary block mb-1.5">
              Group Name
            </label>
            <input
              id="new-group-name"
              type="text"
              placeholder="e.g., Morning Handover, Shift Ops..."
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              className="w-full text-base sm:text-sm p-2.5 bg-surface-subtle text-ink-primary placeholder:text-ink-muted border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-600/30 focus:border-brand-600"
              required
            />
          </div>

          <fieldset>
            <legend className="text-xs font-semibold text-ink-secondary block mb-1.5">
              Select Members
            </legend>
            <div className="max-h-48 overflow-y-auto border border-line rounded-xl divide-y divide-line-subtle p-1">
              {otherColleagues.map((emp) => {
                const isChecked = selectedMembers.includes(emp.id);
                return (
                  <label
                    key={emp.id}
                    className="min-h-[40px] flex items-center justify-between px-2.5 py-1.5 hover:bg-surface-subtle rounded-lg cursor-pointer text-sm"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={(e) => {
                          setSelectedMembers((prev) =>
                            e.target.checked ? [...prev, emp.id] : prev.filter((id) => id !== emp.id)
                          );
                        }}
                        className="w-4 h-4 rounded text-brand-600 focus:ring-brand-600"
                      />
                      <span className="font-medium text-ink-primary truncate">{emp.name}</span>
                      <span className="text-xs font-mono text-ink-muted shrink-0">({emp.eid})</span>
                    </div>
                    <span className="text-xs text-ink-muted shrink-0 ml-2">{emp.shift}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreateGroup(false)}
              className="min-h-[40px] px-4 py-2 text-sm font-medium text-ink-secondary hover:bg-surface-subtle rounded-xl border border-line transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!newGroupName.trim()}
              className="min-h-[40px] px-4 py-2 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-sm font-semibold rounded-xl shadow-sm transition"
            >
              Create Group
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Rename Group */}
      <Modal
        open={showRenameGroup && activeConv?.type === 'group'}
        onClose={() => setShowRenameGroup(false)}
        title="Rename Group"
        titleId="rename-group-title"
        maxWidth="max-w-sm"
      >
        <form onSubmit={handleRenameGroup} className="p-5 space-y-4">
          <div>
            <label htmlFor="rename-group-input" className="text-xs font-semibold text-ink-secondary block mb-1.5">
              New Group Name
            </label>
            <input
              id="rename-group-input"
              type="text"
              placeholder="Enter group name..."
              value={renameGroupName}
              onChange={(e) => setRenameGroupName(e.target.value)}
              className="w-full text-base sm:text-sm p-2.5 bg-surface-subtle text-ink-primary placeholder:text-ink-muted border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-600/30 focus:border-brand-600"
              required
            />
          </div>

          <div className="pt-1 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowRenameGroup(false)}
              disabled={renamingGroup}
              className="min-h-[40px] px-4 py-2 text-sm font-medium text-ink-secondary hover:bg-surface-subtle rounded-xl border border-line transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={renamingGroup || !renameGroupName.trim()}
              className="min-h-[40px] px-4 py-2 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-sm font-semibold rounded-xl shadow-sm transition"
            >
              {renamingGroup ? 'Saving...' : 'Save Name'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Invite Members */}
      <Modal
        open={showInviteModal && activeConv?.type === 'group'}
        onClose={() => setShowInviteModal(false)}
        title={activeConv ? `Invite Colleagues to ${activeConv.name}` : 'Invite Colleagues'}
        titleId="invite-members-title"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleInviteMembers} className="p-5 space-y-4">
          <fieldset>
            <legend className="text-xs font-semibold text-ink-secondary block mb-1.5">
              Select Colleagues to Add
            </legend>
            <div className="max-h-56 overflow-y-auto border border-line rounded-xl divide-y divide-line-subtle p-1">
              {availableInvitees.length === 0 ? (
                <div className="p-4 text-center text-sm text-ink-muted">
                  All colleagues are already members of this group.
                </div>
              ) : (
                availableInvitees.map((emp) => {
                  const isChecked = inviteMembers.includes(emp.id);
                  return (
                    <label
                      key={emp.id}
                      className="min-h-[40px] flex items-center justify-between px-2.5 py-1.5 hover:bg-surface-subtle rounded-lg cursor-pointer text-sm"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            setInviteMembers((prev) =>
                              e.target.checked
                                ? [...prev, emp.id]
                                : prev.filter((id) => id !== emp.id)
                            );
                          }}
                          className="w-4 h-4 rounded text-brand-600 focus:ring-brand-600"
                        />
                        <span className="font-medium text-ink-primary truncate">{emp.name}</span>
                        <span className="text-xs font-mono text-ink-muted shrink-0">({emp.eid})</span>
                      </div>
                      <span className="text-xs text-ink-muted shrink-0 ml-2">{emp.shift}</span>
                    </label>
                  );
                })
              )}
            </div>
          </fieldset>

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowInviteModal(false)}
              className="min-h-[40px] px-4 py-2 text-sm font-medium text-ink-secondary hover:bg-surface-subtle rounded-xl border border-line transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={inviteMembers.length === 0}
              className="min-h-[40px] px-4 py-2 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-sm font-semibold rounded-xl shadow-sm transition tabular-nums"
            >
              Invite ({inviteMembers.length})
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(confirmState)}
        title={confirmState?.title || 'Confirm Action'}
        message={confirmState?.message || ''}
        confirmLabel="Delete"
        destructive
        loading={confirmLoading}
        onConfirm={handleConfirmAction}
        onCancel={() => setConfirmState(null)}
      />

      <ImageLightbox
        src={lightbox?.src}
        alt={lightbox?.alt}
        onClose={() => setLightbox(null)}
      />
    </div>
  );
}
