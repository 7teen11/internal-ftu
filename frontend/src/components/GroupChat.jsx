import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  UsersRound,
  Plus,
  Trash2,
  ArrowLeft,
  AlertCircle,
  RefreshCw
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { prefersReducedMotion, safeJsonParse } from '../utils/format';
import ChatComposer from './chat/ChatComposer';
import MessageAttachment from './chat/MessageAttachment';
import ImageLightbox from './ui/ImageLightbox';
import Modal from './ui/Modal';
import ConfirmModal from './ui/ConfirmModal';

function normalizeGroup(group) {
  return {
    ...group,
    memberIds: safeJsonParse(group.members, [])
  };
}

export default function GroupChat({ targetGroupId, onSelectGroup }) {
  const { user, roster, token } = useAuth();
  const { socket, setActiveChatContext } = useSocket();

  const [groups, setGroups] = useState([]);
  const [selectedGroupId, setSelectedGroupId] = useState(targetGroupId || null);
  const [mobileShowThread, setMobileShowThread] = useState(Boolean(targetGroupId));
  const [messages, setMessages] = useState([]);
  const [loadError, setLoadError] = useState(null);
  const [inputText, setInputText] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [fileError, setFileError] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [selectedMembers, setSelectedMembers] = useState([]);
  const [inviteMembers, setInviteMembers] = useState([]);
  const [lightbox, setLightbox] = useState(null);
  const [confirmState, setConfirmState] = useState(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  const messagesEndRef = useRef(null);

  const fetchGroups = useCallback(async () => {
    if (!token) return;
    setLoadError(null);
    try {
      const res = await fetch('/api/groups', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) throw new Error('Unable to load peer groups.');
      const data = await res.json();
      const normalized = data.map(normalizeGroup);
      setGroups(normalized);
      setSelectedGroupId((prev) => prev || normalized[0]?.id || null);
    } catch (err) {
      setLoadError(err.message || 'Failed to load groups.');
    }
  }, [token]);

  useEffect(() => {
    fetchGroups();
  }, [fetchGroups]);

  useEffect(() => {
    if (targetGroupId) {
      setSelectedGroupId(targetGroupId);
      setMobileShowThread(true);
    }
  }, [targetGroupId]);

  useEffect(() => {
    if (selectedGroupId) {
      setActiveChatContext({ type: 'group', id: selectedGroupId });
    }
    return () => setActiveChatContext(null);
  }, [selectedGroupId, setActiveChatContext]);

  const fetchMessages = useCallback(async () => {
    if (!selectedGroupId || !token) return;
    setLoadError(null);
    try {
      const res = await fetch(`/api/messages/group/${selectedGroupId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) throw new Error('Unable to load group messages.');
      const data = await res.json();
      setMessages(data);
    } catch (err) {
      setLoadError(err.message || 'Failed to load group messages.');
    }
  }, [selectedGroupId, token]);

  useEffect(() => {
    fetchMessages();
  }, [fetchMessages]);

  useEffect(() => {
    if (!socket) return;

    const handleNewGroupMessage = (msg) => {
      if (msg.group_id === selectedGroupId) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === msg.id)) return prev;
          return [...prev, msg];
        });
      }
    };

    const handleMessageDeleted = ({ message_id, group_id }) => {
      if (group_id === selectedGroupId) {
        setMessages((prev) => prev.filter((m) => m.id !== message_id));
      }
    };

    const handleGroupDeleted = ({ group_id }) => {
      setGroups((prev) => prev.filter((g) => g.id !== group_id));
      if (selectedGroupId === group_id) {
        setSelectedGroupId(null);
        setMessages([]);
        setMobileShowThread(false);
      }
    };

    const handleGroupUpdated = (updatedGroup) => {
      const normalized = normalizeGroup(updatedGroup);
      setGroups((prev) => {
        const exists = prev.some((g) => g.id === normalized.id);
        if (exists) {
          return prev.map((g) => (g.id === normalized.id ? normalized : g));
        }
        return [normalized, ...prev];
      });
      socket.emit('join_group_room', { group_id: normalized.id });
    };

    socket.on('new_group_message', handleNewGroupMessage);
    socket.on('message_deleted', handleMessageDeleted);
    socket.on('group_deleted', handleGroupDeleted);
    socket.on('group_updated', handleGroupUpdated);

    return () => {
      socket.off('new_group_message', handleNewGroupMessage);
      socket.off('message_deleted', handleMessageDeleted);
      socket.off('group_deleted', handleGroupDeleted);
      socket.off('group_updated', handleGroupUpdated);
    };
  }, [socket, selectedGroupId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: prefersReducedMotion() ? 'auto' : 'smooth'
    });
  }, [messages]);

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
        body: JSON.stringify({
          name: newGroupName.trim(),
          members: selectedMembers
        })
      });

      if (!res.ok) throw new Error('Failed to create group.');

      const created = normalizeGroup(await res.json());
      setGroups((prev) => [created, ...prev]);
      setSelectedGroupId(created.id);
      setMobileShowThread(true);
      setShowCreateModal(false);
      setNewGroupName('');
      setSelectedMembers([]);

      if (socket) {
        socket.emit('join_group_room', { group_id: created.id });
      }
    } catch (err) {
      setLoadError(err.message || 'Group creation failed.');
    }
  };

  const handleInviteMembers = async (e) => {
    e.preventDefault();
    if (!selectedGroupId || inviteMembers.length === 0) return;

    try {
      const res = await fetch(`/api/groups/${selectedGroupId}/members`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ members: inviteMembers })
      });

      if (!res.ok) throw new Error('Failed to invite members.');
      const updated = normalizeGroup(await res.json());
      setGroups((prev) => prev.map((g) => (g.id === updated.id ? updated : g)));
      setShowInviteModal(false);
      setInviteMembers([]);
    } catch (err) {
      setLoadError(err.message || 'Failed to invite members.');
    }
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!inputText.trim() && !selectedFile) return;
    if (!selectedGroupId || !socket) return;

    setUploading(true);
    let uploadedFileData = null;

    try {
      if (selectedFile) {
        const formData = new FormData();
        formData.append('file', selectedFile);

        const res = await fetch('/api/upload', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: formData
        });

        const uploadJson = await res.json();
        if (!res.ok) {
          throw new Error(uploadJson.error || 'File upload failed');
        }
        uploadedFileData = uploadJson;
      }

      socket.emit('send_group_message', {
        group_id: selectedGroupId,
        content: inputText.trim(),
        file_path: uploadedFileData?.file_path || null,
        file_name: uploadedFileData?.file_name || null,
        file_size: uploadedFileData?.file_size || null,
        file_mime: uploadedFileData?.file_mime || null
      });

      setInputText('');
      setSelectedFile(null);
      setFileError(null);
    } catch (err) {
      setFileError(err.message || 'Failed to send group message');
    } finally {
      setUploading(false);
    }
  };

  const handleConfirmAction = async () => {
    if (!confirmState) return;
    setConfirmLoading(true);
    try {
      if (confirmState.type === 'message') {
        const res = await fetch(`/api/admin/messages/${confirmState.id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` }
        });
        if (!res.ok) throw new Error('Failed to delete message.');
      } else if (confirmState.type === 'group') {
        const res = await fetch(`/api/admin/groups/${confirmState.id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` }
        });
        if (!res.ok) throw new Error('Failed to delete group.');
      }
      setConfirmState(null);
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setConfirmLoading(false);
    }
  };

  const currentGroup = useMemo(
    () => groups.find((g) => g.id === selectedGroupId),
    [groups, selectedGroupId]
  );

  const otherColleagues = useMemo(
    () => roster.filter((u) => u.id !== user.id),
    [roster, user.id]
  );

  const availableInvitees = useMemo(() => {
    if (!currentGroup) return [];
    const existing = currentGroup.memberIds || [];
    return roster.filter((u) => !existing.includes(u.id));
  }, [roster, currentGroup]);

  return (
    <div className="flex-1 flex h-full min-h-0 overflow-hidden bg-surface-canvas">
      {/* Left Groups Column */}
      <div
        className={`${
          mobileShowThread ? 'hidden md:flex' : 'flex'
        } w-full md:w-72 bg-surface-base border-r border-line flex-col shrink-0 min-h-0`}
      >
        <div className="p-3 border-b border-line flex items-center justify-between gap-2 shrink-0">
          <span className="text-xs font-semibold text-ink-secondary uppercase tracking-wider tabular-nums">
            Peer Groups ({groups.length})
          </span>
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="min-h-[36px] px-2.5 py-1.5 bg-brand-50 text-brand-700 dark:text-emerald-200 hover:bg-brand-100 border border-brand-200 rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>New</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-line-subtle">
          {groups.length === 0 ? (
            <div className="p-6 text-center text-sm text-ink-muted">
              No groups yet. Click &ldquo;New&rdquo; to establish a peer group.
            </div>
          ) : (
            groups.map((group) => {
              const isSelected = group.id === selectedGroupId;
              const memberCount = group.memberIds?.length || 0;

              return (
                <button
                  key={group.id}
                  type="button"
                  onClick={() => {
                    setSelectedGroupId(group.id);
                    setMobileShowThread(true);
                    if (onSelectGroup) onSelectGroup(group.id);
                  }}
                  aria-current={isSelected ? 'true' : undefined}
                  className={`w-full min-h-[56px] p-3 text-left flex items-center gap-3 transition ${
                    isSelected
                      ? 'bg-brand-50 text-brand-900 dark:text-emerald-100 font-medium'
                      : 'hover:bg-surface-subtle text-ink-primary'
                  }`}
                >
                  <div
                    aria-hidden="true"
                    className="w-9 h-9 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-200 flex items-center justify-center font-bold text-xs shrink-0"
                  >
                    <UsersRound className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <span className="text-sm font-semibold truncate block">{group.name}</span>
                    <p className="text-xs text-ink-muted mt-0.5 truncate tabular-nums">
                      {memberCount} member{memberCount === 1 ? '' : 's'} • Peer group
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right Group Chat Stream */}
      <div
        className={`${
          mobileShowThread ? 'flex' : 'hidden md:flex'
        } flex-1 flex-col bg-surface-canvas min-w-0 min-h-0`}
      >
        {currentGroup ? (
          <>
            {/* Header */}
            <div className="min-h-14 px-3 sm:px-4 py-2 bg-surface-base border-b border-line flex items-center justify-between gap-2 shrink-0 shadow-sm">
              <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileShowThread(false)}
                  aria-label="Back to group list"
                  className="md:hidden min-h-[44px] min-w-[44px] -ml-1 flex items-center justify-center rounded-lg text-ink-secondary hover:bg-surface-subtle transition shrink-0"
                >
                  <ArrowLeft className="w-5 h-5" aria-hidden="true" />
                </button>
                <div
                  aria-hidden="true"
                  className="w-9 h-9 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-200 font-bold flex items-center justify-center text-xs shrink-0"
                >
                  <UsersRound className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-ink-primary truncate">
                    {currentGroup.name}
                  </h2>
                  <p className="text-xs text-ink-muted truncate">
                    Peer Group • {currentGroup.memberIds?.length || 0} members
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setInviteMembers([]);
                    setShowInviteModal(true);
                  }}
                  aria-label="Invite colleagues to group"
                  className="min-h-[38px] px-2.5 sm:px-3 py-1.5 bg-brand-50 text-brand-700 dark:text-emerald-200 hover:bg-brand-100 border border-brand-200 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Invite</span>
                </button>

                {user?.role === 'Admin' && (
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmState({
                        type: 'group',
                        id: currentGroup.id,
                        title: 'Delete Group Channel',
                        message: `Permanently delete "${currentGroup.name}" and its message history for all members?`
                      })
                    }
                    aria-label={`Delete group ${currentGroup.name}`}
                    className="min-h-[38px] px-2.5 sm:px-3 py-1.5 bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-200 hover:bg-rose-100 dark:hover:bg-rose-950 border border-rose-200 dark:border-rose-800 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                    <span className="hidden sm:inline">Delete</span>
                  </button>
                )}
              </div>
            </div>

            {loadError && (
              <div
                role="alert"
                className="px-4 py-2.5 bg-rose-50 dark:bg-rose-950/60 border-b border-rose-200 dark:border-rose-800 flex items-center justify-between gap-2 text-xs text-rose-800 dark:text-rose-200 shrink-0"
              >
                <span className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  {loadError}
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

            {/* Messages Stream */}
            <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-3">
              {messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-ink-muted text-sm text-center px-4">
                  <UsersRound className="w-10 h-10 mb-2 opacity-50" aria-hidden="true" />
                  <p className="font-medium text-ink-secondary">Welcome to {currentGroup.name}</p>
                  <p className="text-xs text-ink-muted mt-1">
                    All members can send messages and share files here.
                  </p>
                </div>
              ) : (
                messages.map((msg) => {
                  const isMe = msg.sender_id === user.id;

                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col group ${isMe ? 'items-end' : 'items-start'}`}
                    >
                      {!isMe && (
                        <span className="text-xs font-semibold text-ink-secondary mb-1 px-1">
                          {msg.sender_name}{' '}
                          <span className="font-mono font-normal text-ink-muted">
                            ({msg.sender_eid})
                          </span>
                        </span>
                      )}

                      <div className="flex items-center gap-1.5 max-w-[90%] sm:max-w-[78%]">
                        {user?.role === 'Admin' && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmState({
                                type: 'message',
                                id: msg.id,
                                title: 'Remove Message',
                                message:
                                  'Remove this message for all group members? This cannot be undone.'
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
                          className={`rounded-2xl px-4 py-2.5 text-sm shadow-sm min-w-0 ${
                            isMe
                              ? 'bg-emerald-700 text-white rounded-br-sm'
                              : 'bg-surface-base border border-line text-ink-primary rounded-bl-sm'
                          }`}
                        >
                          {msg.content && (
                            <p className="whitespace-pre-wrap break-words leading-relaxed">
                              {msg.content}
                            </p>
                          )}

                          <MessageAttachment
                            msg={msg}
                            isMe={isMe}
                            onEnlargeImage={(src, alt) => setLightbox({ src, alt })}
                          />
                        </div>
                      </div>

                      <span className="text-xs text-ink-muted mt-1 px-1 tabular-nums">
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

            <ChatComposer
              placeholder={`Message ${currentGroup.name}...`}
              inputText={inputText}
              onInputChange={setInputText}
              selectedFile={selectedFile}
              onFileSelect={setSelectedFile}
              onFileClear={() => setSelectedFile(null)}
              fileError={fileError}
              onFileError={setFileError}
              uploading={uploading}
              onSubmit={handleSendMessage}
            />
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-ink-muted text-sm p-4 text-center">
            Select or create a peer group to start collaborating
          </div>
        )}
      </div>

      {/* Modal: Create Peer Group */}
      <Modal
        open={showCreateModal}
        onClose={() => setShowCreateModal(false)}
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
              placeholder="e.g., Morning Handover, Project Delta..."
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
                          if (e.target.checked) {
                            setSelectedMembers((prev) => [...prev, emp.id]);
                          } else {
                            setSelectedMembers((prev) => prev.filter((id) => id !== emp.id));
                          }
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
              onClick={() => setShowCreateModal(false)}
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
        open={showInviteModal && Boolean(currentGroup)}
        onClose={() => setShowInviteModal(false)}
        title={currentGroup ? `Invite Colleagues to ${currentGroup.name}` : 'Invite Colleagues'}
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
                            if (e.target.checked) {
                              setInviteMembers((prev) => [...prev, emp.id]);
                            } else {
                              setInviteMembers((prev) => prev.filter((id) => id !== emp.id));
                            }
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
