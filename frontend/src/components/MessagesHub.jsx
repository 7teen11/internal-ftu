import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  ArrowLeft,
  AlertCircle,
  RefreshCw,
  Bookmark,
  UsersRound,
  User,
  Plus,
  Trash2,
  Files,
  MessageSquare
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { prefersReducedMotion } from '../utils/format';
import { uploadFileWithProgress } from '../utils/uploadHelper';
import ConversationList from './chat/ConversationList';
import ChatComposer from './chat/ChatComposer';
import MessageContent from './chat/MessageContent';
import MessageAttachment, { getMessageAttachments } from './chat/MessageAttachment';
import ImageLightbox from './ui/ImageLightbox';
import Modal from './ui/Modal';
import ConfirmModal from './ui/ConfirmModal';

export default function MessagesHub({ initialTarget, onUnreadTotalChange }) {
  const { user, roster, token } = useAuth();
  const { socket, onlineUsers, setActiveChatContext } = useSocket();

  const [savedConv, setSavedConv] = useState(null);
  const [conversations, setConversations] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [activeConv, setActiveConv] = useState(null);
  const [mobileShowThread, setMobileShowThread] = useState(Boolean(initialTarget));
  const [threadView, setThreadView] = useState('messages'); // 'messages' | 'files'
  const [messages, setMessages] = useState([]);
  const [historyError, setHistoryError] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgressMap, setUploadProgressMap] = useState({});
  const [sendError, setSendError] = useState(null);
  const [lightbox, setLightbox] = useState(null);

  // Group modals & admin confirm
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [selectedMembers, setSelectedMembers] = useState([]);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteMembers, setInviteMembers] = useState([]);
  const [confirmState, setConfirmState] = useState(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  const messagesEndRef = useRef(null);

  const fetchConversations = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch('/api/conversations', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) throw new Error('Unable to load conversations.');
      const data = await res.json();
      setSavedConv(data.saved);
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

  // Report live unread total whenever conversations state changes
  useEffect(() => {
    if (onUnreadTotalChange) {
      const total = conversations.reduce((acc, item) => acc + (item.unreadCount || 0), 0);
      onUnreadTotalChange(total);
    }
  }, [conversations, onUnreadTotalChange]);

  // Sync initialTarget (from Directory "Message" or Header notification click)
  useEffect(() => {
    if (!initialTarget) return;
    if (initialTarget.type === 'saved' && savedConv) {
      setActiveConv(savedConv);
      setMobileShowThread(true);
      return;
    }
    const found = conversations.find(
      (c) => c.type === initialTarget.type && c.id === initialTarget.id
    );
    if (found) {
      setActiveConv(found);
      setMobileShowThread(true);
    }
  }, [initialTarget, savedConv, conversations]);

  // Default selection on desktop if none selected yet
  useEffect(() => {
    if (!activeConv && savedConv) {
      setActiveConv(conversations[0] || savedConv);
    }
  }, [activeConv, savedConv, conversations]);

  // Keep activeConv metadata fresh when conversations list updates
  useEffect(() => {
    if (!activeConv) return;
    if (activeConv.type === 'saved' && savedConv) {
      setActiveConv(savedConv);
    } else {
      const updated = conversations.find((c) => c.key === activeConv.key);
      if (updated) setActiveConv(updated);
    }
  }, [savedConv, conversations]);

  // Sync activeChatContext for SocketContext chime silencing
  useEffect(() => {
    if (!activeConv) {
      setActiveChatContext(null);
      return;
    }
    if (activeConv.type === 'group') {
      setActiveChatContext({ type: 'group', id: activeConv.id });
    } else {
      setActiveChatContext({ type: 'direct', id: activeConv.id });
    }
    return () => setActiveChatContext(null);
  }, [activeConv?.key, setActiveChatContext]);

  const markAsRead = useCallback(
    async (conv) => {
      if (!conv || !token || conv.type === 'saved') return;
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

  // Fetch messages for active conversation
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
      const isSelfMsg = msg.sender_id === user.id && msg.recipient_id === user.id;
      const isForActive =
        activeConv &&
        ((isSelfMsg && activeConv.type === 'saved') ||
          (!isSelfMsg &&
            activeConv.type === 'direct' &&
            ((msg.sender_id === activeConv.id && msg.recipient_id === user.id) ||
              (msg.sender_id === user.id && msg.recipient_id === activeConv.id))));

      if (isForActive) {
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
        if (!isSelfMsg && msg.sender_id !== user.id) {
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

    const handleMessageDeleted = ({ message_id, group_id }) => {
      if (activeConv?.type === 'group' && activeConv.id === group_id) {
        setMessages((prev) => prev.filter((m) => m.id !== message_id));
      }
      fetchConversations();
    };

    const handleGroupDeleted = ({ group_id }) => {
      if (activeConv?.type === 'group' && activeConv.id === group_id) {
        setActiveConv(savedConv);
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
    socket.on('group_updated', handleGroupUpdated);
    socket.on('user_roster_updated', fetchConversations);

    return () => {
      socket.off('new_direct_message', handleNewDirect);
      socket.off('new_group_message', handleNewGroup);
      socket.off('message_deleted', handleMessageDeleted);
      socket.off('group_deleted', handleGroupDeleted);
      socket.off('group_updated', handleGroupUpdated);
      socket.off('user_roster_updated', fetchConversations);
    };
  }, [socket, activeConv, user.id, savedConv, fetchConversations, markAsRead]);

  useEffect(() => {
    if (threadView === 'messages') {
      messagesEndRef.current?.scrollIntoView({
        behavior: prefersReducedMotion() ? 'auto' : 'smooth'
      });
    }
  }, [messages, threadView]);

  const handleSelectConversation = (conv) => {
    setActiveConv(conv);
    setMobileShowThread(true);
    setSendError(null);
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
    try {
      const url =
        confirmState.type === 'message'
          ? `/api/admin/messages/${confirmState.id}`
          : `/api/admin/groups/${confirmState.id}`;
      const res = await fetch(url, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) throw new Error('Delete action failed.');
      setConfirmState(null);
    } catch (err) {
      setHistoryError(err.message);
    } finally {
      setConfirmLoading(false);
    }
  };

  const otherColleagues = useMemo(
    () => roster.filter((u) => u.id !== user.id),
    [roster, user.id]
  );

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
    activeConv?.type === 'direct' && onlineUsers.includes(activeConv.id);

  return (
    <div className="flex-1 flex h-full min-h-0 overflow-hidden bg-surface-canvas">
      {/* Left Unified Conversations List */}
      <div
        className={`${
          mobileShowThread ? 'hidden md:flex' : 'flex'
        } w-full md:w-80 border-r border-line flex-col shrink-0 min-h-0`}
      >
        <ConversationList
          saved={savedConv}
          items={conversations}
          activeKey={activeConv?.key}
          onlineUsers={onlineUsers}
          loading={loadingList}
          onSelect={handleSelectConversation}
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
            {/* Thread Header */}
            <div className="min-h-14 px-3 sm:px-4 py-2 bg-surface-base border-b border-line flex items-center justify-between gap-2 shrink-0 shadow-sm">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileShowThread(false)}
                  aria-label="Back to conversation list"
                  className="md:hidden min-h-[44px] min-w-[44px] -ml-1 flex items-center justify-center rounded-lg text-ink-secondary hover:bg-surface-subtle transition shrink-0"
                >
                  <ArrowLeft className="w-5 h-5" aria-hidden="true" />
                </button>

                {activeConv.type === 'saved' ? (
                  <div
                    aria-hidden="true"
                    className="w-9 h-9 rounded-xl bg-brand-600 text-white flex items-center justify-center shrink-0"
                  >
                    <Bookmark className="w-4 h-4" />
                  </div>
                ) : activeConv.type === 'group' ? (
                  <div
                    aria-hidden="true"
                    className="w-9 h-9 rounded-xl bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-200 flex items-center justify-center shrink-0"
                  >
                    <UsersRound className="w-4 h-4" />
                  </div>
                ) : (
                  <div className="relative shrink-0">
                    <div
                      aria-hidden="true"
                      className="w-9 h-9 rounded-full bg-brand-100 text-brand-900 dark:text-emerald-100 font-bold flex items-center justify-center text-xs"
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
                  <h2 className="text-sm font-bold text-ink-primary flex items-center gap-2 truncate">
                    <span className="truncate">{activeConv.name}</span>
                    {activeConv.type === 'direct' && activeConv.eid && (
                      <span className="hidden lg:inline text-xs px-1.5 py-0.5 rounded font-mono font-normal bg-surface-subtle text-ink-secondary border border-line shrink-0">
                        EID: {activeConv.eid}
                      </span>
                    )}
                  </h2>
                  <p className="text-xs text-ink-muted truncate">
                    {activeConv.type === 'saved'
                      ? 'Personal space • Notes, screenshots & files (< 50 MB)'
                      : activeConv.type === 'group'
                      ? `Peer Group • ${activeConv.memberIds?.length || 0} members`
                      : `${activeConv.shift} Shift • ${isPartnerOnline ? 'Online' : 'Offline'}`}
                  </p>
                </div>
              </div>

              {/* Right Header Controls: View Toggle + Group Actions */}
              <div className="flex items-center gap-1.5 shrink-0">
                <div
                  role="tablist"
                  aria-label="Thread view"
                  className="inline-flex p-0.5 bg-surface-subtle rounded-lg border border-line"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={threadView === 'messages'}
                    onClick={() => setThreadView('messages')}
                    className={`min-h-[32px] px-2.5 rounded-md text-xs font-semibold inline-flex items-center gap-1 transition ${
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
                    className={`min-h-[32px] px-2.5 rounded-md text-xs font-semibold inline-flex items-center gap-1 transition tabular-nums ${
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
                        setInviteMembers([]);
                        setShowInviteModal(true);
                      }}
                      aria-label="Invite colleagues to group"
                      title="Invite colleagues"
                      className="min-h-[36px] px-2.5 bg-brand-50 text-brand-700 dark:text-emerald-200 hover:bg-brand-100 border border-brand-200 rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition"
                    >
                      <Plus className="w-4 h-4" aria-hidden="true" />
                      <span className="hidden lg:inline">Invite</span>
                    </button>

                    {user?.role === 'Admin' && (
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmState({
                            type: 'group',
                            id: activeConv.id,
                            title: 'Delete Group Channel',
                            message: `Permanently delete "${activeConv.name}" and all its messages & uploaded files?`
                          })
                        }
                        aria-label={`Delete group ${activeConv.name}`}
                        title="Delete group"
                        className="min-h-[36px] min-w-[36px] px-2 bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-200 hover:bg-rose-100 border border-rose-200 dark:border-rose-800 rounded-lg inline-flex items-center justify-center transition"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    )}
                  </>
                )}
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
                  className="px-2.5 py-1 rounded bg-surface-base border border-line text-ink-primary font-medium inline-flex items-center gap-1"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  Retry
                </button>
              </div>
            )}

            {/* Thread Body: Chat Stream OR Files & Images View */}
            {threadView === 'files' ? (
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {sharedMediaMessages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-ink-muted text-sm text-center px-4">
                    <Files className="w-10 h-10 mb-2 opacity-50" aria-hidden="true" />
                    <p className="font-medium text-ink-secondary">No files or images shared yet</p>
                    <p className="text-xs text-ink-muted mt-1">
                      Drag &amp; drop files, paste screenshots (Ctrl+V), or click the paperclip below.
                    </p>
                  </div>
                ) : (
                  <div className="max-w-3xl mx-auto space-y-3">
                    {sharedMediaMessages.map((msg) => (
                      <div
                        key={msg.id}
                        className="bg-surface-base border border-line rounded-xl p-3.5 shadow-sm"
                      >
                        <div className="flex items-center justify-between text-xs text-ink-muted mb-1">
                          <span className="font-semibold text-ink-secondary">{msg.sender_name}</span>
                          <span className="tabular-nums">
                            {new Date(msg.created_at).toLocaleString([], {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit'
                            })}
                          </span>
                        </div>
                        <MessageAttachment
                          msg={msg}
                          isMe={false}
                          onEnlargeImage={(src, alt) => setLightbox({ src, alt })}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-3">
                {messages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-ink-muted text-sm text-center px-4">
                    {activeConv.type === 'saved' ? (
                      <>
                        <Bookmark className="w-10 h-10 mb-2 opacity-50" aria-hidden="true" />
                        <p className="font-medium text-ink-secondary">Your personal Saved Messages</p>
                        <p className="text-xs text-ink-muted mt-1 max-w-sm">
                          Store notes, formatted HTML snippets, pasted screenshots, and share any file under 50 MB across your sessions.
                        </p>
                      </>
                    ) : activeConv.type === 'group' ? (
                      <>
                        <UsersRound className="w-10 h-10 mb-2 opacity-50" aria-hidden="true" />
                        <p className="font-medium text-ink-secondary">Welcome to {activeConv.name}</p>
                        <p className="text-xs text-ink-muted mt-1">
                          All members can post formatted messages, paste images, and share files.
                        </p>
                      </>
                    ) : (
                      <>
                        <User className="w-10 h-10 mb-2 opacity-50" aria-hidden="true" />
                        <p className="font-medium text-ink-secondary">
                          Start a private conversation with {activeConv.name}
                        </p>
                        <p className="text-xs text-ink-muted mt-1">
                          Messages and files here are confidential between you two.
                        </p>
                      </>
                    )}
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isMe = msg.sender_id === user.id;

                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col group ${isMe ? 'items-end' : 'items-start'}`}
                      >
                        {activeConv.type === 'group' && !isMe && (
                          <span className="text-xs font-semibold text-ink-secondary mb-1 px-1">
                            {msg.sender_name}{' '}
                            <span className="font-mono font-normal text-ink-muted">
                              ({msg.sender_eid})
                            </span>
                          </span>
                        )}

                        <div className="flex items-center gap-1.5 max-w-[90%] sm:max-w-[78%]">
                          {activeConv.type === 'group' && user?.role === 'Admin' && (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmState({
                                  type: 'message',
                                  id: msg.id,
                                  title: 'Remove Message',
                                  message: 'Remove this message for all group members?'
                                })
                              }
                              aria-label={`Delete message from ${msg.sender_name || 'user'}`}
                              title="Admin: Delete message"
                              className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-md opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/60 transition shrink-0"
                            >
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          )}

                          <div
                            className={`rounded-2xl px-4 py-2.5 shadow-sm min-w-0 ${
                              isMe
                                ? 'bg-emerald-700 text-white rounded-br-sm'
                                : 'bg-surface-base border border-line text-ink-primary rounded-bl-sm'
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
                          </div>
                        </div>

                        <span className="text-[11px] text-ink-muted mt-1 px-1 tabular-nums">
                          {new Date(msg.created_at).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                        </span>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>
            )}

            <ChatComposer
              placeholder={
                activeConv.type === 'saved'
                  ? 'Write a note, paste a screenshot (Ctrl+V), or drop files...'
                  : `Message ${activeConv.name}... (Shift+Enter for new line)`
              }
              uploading={uploading}
              uploadProgressMap={uploadProgressMap}
              errorMessage={sendError}
              onClearError={() => setSendError(null)}
              onSend={handleSend}
            />
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-ink-muted text-sm p-4">
            Select a conversation to start messaging
          </div>
        )}
      </div>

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
              className="w-full text-base sm:text-sm p-2.5 bg-surface-subtle text-ink-primary placeholder:text-ink-muted border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-600/30 focus:border-brand-600"
              required
            />
          </div>

          <fieldset>
            <legend className="text-xs font-semibold text-ink-secondary block mb-1.5">
              Select Members
            </legend>
            <div className="max-h-48 overflow-y-auto border border-line rounded-lg divide-y divide-line-subtle p-1">
              {otherColleagues.map((emp) => {
                const isChecked = selectedMembers.includes(emp.id);
                return (
                  <label
                    key={emp.id}
                    className="min-h-[40px] flex items-center justify-between px-2.5 py-1.5 hover:bg-surface-subtle rounded cursor-pointer text-sm"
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
              className="min-h-[40px] px-4 py-2 text-sm font-medium text-ink-secondary hover:bg-surface-subtle rounded-lg border border-line transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!newGroupName.trim()}
              className="min-h-[40px] px-4 py-2 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-sm font-semibold rounded-lg shadow-sm transition"
            >
              Create Group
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
            <div className="max-h-56 overflow-y-auto border border-line rounded-lg divide-y divide-line-subtle p-1">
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
                      className="min-h-[40px] flex items-center justify-between px-2.5 py-1.5 hover:bg-surface-subtle rounded cursor-pointer text-sm"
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
              className="min-h-[40px] px-4 py-2 text-sm font-medium text-ink-secondary hover:bg-surface-subtle rounded-lg border border-line transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={inviteMembers.length === 0}
              className="min-h-[40px] px-4 py-2 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-sm font-semibold rounded-lg shadow-sm transition tabular-nums"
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
