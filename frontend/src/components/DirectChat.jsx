import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Search, User, ArrowLeft, AlertCircle, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { prefersReducedMotion } from '../utils/format';
import ChatComposer from './chat/ChatComposer';
import MessageAttachment from './chat/MessageAttachment';
import ImageLightbox from './ui/ImageLightbox';

export default function DirectChat({ targetUserId, onSelectUser }) {
  const { user, roster, token } = useAuth();
  const { socket, onlineUsers, setActiveChatContext } = useSocket();

  const [selectedPartnerId, setSelectedPartnerId] = useState(targetUserId || null);
  const [mobileShowThread, setMobileShowThread] = useState(Boolean(targetUserId));
  const [messages, setMessages] = useState([]);
  const [historyError, setHistoryError] = useState(null);
  const [inputText, setInputText] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [fileError, setFileError] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [searchUser, setSearchUser] = useState('');
  const [lightbox, setLightbox] = useState(null);

  const messagesEndRef = useRef(null);

  useEffect(() => {
    if (targetUserId) {
      setSelectedPartnerId(targetUserId);
      setMobileShowThread(true);
    } else if (!selectedPartnerId && roster.length > 0) {
      const other = roster.find((u) => u.id !== user.id);
      if (other) setSelectedPartnerId(other.id);
    }
  }, [targetUserId, roster, user.id, selectedPartnerId]);

  useEffect(() => {
    if (selectedPartnerId) {
      setActiveChatContext({ type: 'direct', id: selectedPartnerId });
    }
    return () => setActiveChatContext(null);
  }, [selectedPartnerId, setActiveChatContext]);

  const fetchHistory = useCallback(async () => {
    if (!selectedPartnerId || !token) return;
    setHistoryError(null);
    try {
      const res = await fetch(`/api/messages/direct/${selectedPartnerId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) throw new Error('Unable to load conversation history.');
      const data = await res.json();
      setMessages(data);
    } catch (err) {
      setHistoryError(err.message || 'Failed to load messages.');
    }
  }, [selectedPartnerId, token]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  useEffect(() => {
    if (!socket) return;

    const handleNewMessage = (msg) => {
      if (
        (msg.sender_id === selectedPartnerId && msg.recipient_id === user.id) ||
        (msg.sender_id === user.id && msg.recipient_id === selectedPartnerId)
      ) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === msg.id)) return prev;
          return [...prev, msg];
        });
      }
    };

    socket.on('new_direct_message', handleNewMessage);
    return () => socket.off('new_direct_message', handleNewMessage);
  }, [socket, selectedPartnerId, user.id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: prefersReducedMotion() ? 'auto' : 'smooth'
    });
  }, [messages]);

  const handlePartnerSelect = (partnerId) => {
    setSelectedPartnerId(partnerId);
    setMobileShowThread(true);
    if (onSelectUser) onSelectUser(partnerId);
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!inputText.trim() && !selectedFile) return;
    if (!selectedPartnerId || !socket) return;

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

      socket.emit('send_direct_message', {
        recipient_id: selectedPartnerId,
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
      setFileError(err.message || 'Failed to send message');
    } finally {
      setUploading(false);
    }
  };

  const partnerUser = useMemo(
    () => roster.find((u) => u.id === selectedPartnerId),
    [roster, selectedPartnerId]
  );

  const filteredColleagues = useMemo(() => {
    const q = searchUser.trim().toLowerCase();
    return roster
      .filter((u) => u.id !== user.id)
      .filter(
        (u) =>
          !q ||
          u.name.toLowerCase().includes(q) ||
          (u.eid || '').toLowerCase().includes(q) ||
          u.shift.toLowerCase().includes(q)
      );
  }, [roster, user.id, searchUser]);

  return (
    <div className="flex-1 flex h-full min-h-0 overflow-hidden bg-surface-canvas">
      {/* Left conversation list: full width on mobile when thread hidden, fixed w-72 on md+ */}
      <div
        className={`${
          mobileShowThread ? 'hidden md:flex' : 'flex'
        } w-full md:w-72 bg-surface-base border-r border-line flex-col shrink-0 min-h-0`}
      >
        <div className="p-3 border-b border-line shrink-0">
          <div className="relative">
            <Search
              className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <input
              type="text"
              aria-label="Search colleagues"
              placeholder="Search colleagues..."
              value={searchUser}
              onChange={(e) => setSearchUser(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-base sm:text-sm bg-surface-subtle text-ink-primary placeholder:text-ink-muted border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-600/30 focus:border-brand-600"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-line-subtle">
          {filteredColleagues.length === 0 ? (
            <div className="p-6 text-center text-sm text-ink-muted">
              No colleagues match your search.
            </div>
          ) : (
            filteredColleagues.map((colleague) => {
              const isSelected = colleague.id === selectedPartnerId;
              const isOnline = onlineUsers.includes(colleague.id);
              return (
                <button
                  key={colleague.id}
                  type="button"
                  onClick={() => handlePartnerSelect(colleague.id)}
                  aria-current={isSelected ? 'true' : undefined}
                  className={`w-full min-h-[56px] p-3 text-left flex items-center gap-3 transition ${
                    isSelected
                      ? 'bg-brand-50 text-brand-900 dark:text-emerald-100 font-medium'
                      : 'hover:bg-surface-subtle text-ink-primary'
                  }`}
                >
                  <div className="relative shrink-0">
                    <div
                      aria-hidden="true"
                      className="w-9 h-9 rounded-full bg-surface-subtle border border-line flex items-center justify-center font-bold text-xs text-ink-secondary"
                    >
                      {colleague.name.charAt(0)}
                    </div>
                    {isOnline && (
                      <span
                        aria-hidden="true"
                        className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-surface-base"
                      />
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold truncate">{colleague.name}</span>
                      <span className="text-xs font-mono text-ink-muted shrink-0 tabular-nums">
                        {colleague.eid}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-ink-muted mt-0.5">
                      <span className="truncate">{colleague.shift} Shift</span>
                      {isOnline && (
                        <span className="text-xs text-brand-700 dark:text-emerald-300 font-medium shrink-0">
                          Online
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right chat stream */}
      <div
        className={`${
          mobileShowThread ? 'flex' : 'hidden md:flex'
        } flex-1 flex-col bg-surface-canvas min-w-0 min-h-0`}
      >
        {partnerUser ? (
          <>
            {/* Chat Top Banner */}
            <div className="h-14 px-3 sm:px-4 bg-surface-base border-b border-line flex items-center justify-between gap-2 shrink-0 shadow-sm">
              <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileShowThread(false)}
                  aria-label="Back to colleague list"
                  className="md:hidden min-h-[44px] min-w-[44px] -ml-1 flex items-center justify-center rounded-lg text-ink-secondary hover:bg-surface-subtle transition shrink-0"
                >
                  <ArrowLeft className="w-5 h-5" aria-hidden="true" />
                </button>

                <div className="relative shrink-0">
                  <div
                    aria-hidden="true"
                    className="w-9 h-9 rounded-full bg-brand-100 text-brand-900 dark:text-emerald-100 font-bold flex items-center justify-center text-xs"
                  >
                    {partnerUser.name.charAt(0)}
                  </div>
                  {onlineUsers.includes(partnerUser.id) && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-surface-base"
                    />
                  )}
                </div>

                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-ink-primary flex items-center gap-2 truncate">
                    <span className="truncate">{partnerUser.name}</span>
                    <span className="hidden sm:inline text-xs px-1.5 py-0.5 rounded font-mono font-normal bg-surface-subtle text-ink-secondary border border-line shrink-0">
                      EID: {partnerUser.eid}
                    </span>
                  </h2>
                  <p className="text-xs text-ink-muted truncate">
                    {partnerUser.shift} Shift •{' '}
                    {onlineUsers.includes(partnerUser.id) ? (
                      <span className="text-brand-700 dark:text-emerald-300 font-medium">Online</span>
                    ) : (
                      'Offline'
                    )}
                  </p>
                </div>
              </div>
            </div>

            {historyError && (
              <div
                role="alert"
                className="px-4 py-2.5 bg-rose-50 dark:bg-rose-950/60 border-b border-rose-200 dark:border-rose-800 flex items-center justify-between gap-2 text-xs text-rose-800 dark:text-rose-200 shrink-0"
              >
                <span className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  {historyError}
                </span>
                <button
                  type="button"
                  onClick={fetchHistory}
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
                  <User className="w-10 h-10 mb-2 opacity-50" aria-hidden="true" />
                  <p className="font-medium text-ink-secondary">
                    Start a 1-on-1 conversation with {partnerUser.name}
                  </p>
                  <p className="text-xs text-ink-muted mt-1">
                    Messages and files here are private between you two.
                  </p>
                </div>
              ) : (
                messages.map((msg) => {
                  const isMe = msg.sender_id === user.id;

                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 py-2.5 text-sm shadow-sm ${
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
              placeholder={`Message ${partnerUser.name}...`}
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
            Select a colleague to start chatting
          </div>
        )}
      </div>

      <ImageLightbox
        src={lightbox?.src}
        alt={lightbox?.alt}
        onClose={() => setLightbox(null)}
      />
    </div>
  );
}
