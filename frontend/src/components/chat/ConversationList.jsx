import React, { useMemo, useState } from 'react';
import { Search, MessageSquarePlus, UsersRound, X } from 'lucide-react';
import { filterConversations, formatConversationTime } from '../../utils/conversationHelpers';

const FILTER_TABS = [
  { id: 'all', label: 'All' },
  { id: 'direct', label: 'Private' },
  { id: 'group', label: 'Groups' }
];

export default function ConversationList({
  items,
  activeKey,
  onlineUsers,
  loading,
  onSelect,
  onNewDirectChat,
  onCreateGroup
}) {
  const [query, setQuery] = useState('');
  const [filterType, setFilterType] = useState('all');

  const filtered = useMemo(
    () => filterConversations(items, { filterType, query }),
    [items, filterType, query]
  );

  return (
    <div className="flex flex-col h-full min-h-0 bg-surface-base">
      {/* Header: Title + Primary Actions + Search + Filters */}
      <div className="px-4 pt-4 pb-3 border-b border-line space-y-3 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-ink-primary tracking-tight">Messages</h2>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onNewDirectChat}
              aria-label="New private message"
              title="New private message"
              className="min-h-[34px] px-2.5 bg-surface-subtle hover:bg-surface-canvas text-ink-primary border border-line rounded-xl inline-flex items-center gap-1.5 text-xs font-semibold transition"
            >
              <MessageSquarePlus className="w-3.5 h-3.5 text-brand-600" aria-hidden="true" />
              <span>New</span>
            </button>
            <button
              type="button"
              onClick={onCreateGroup}
              aria-label="Create new group"
              title="Create new group"
              className="min-h-[34px] px-2.5 bg-brand-50 hover:bg-brand-100 text-brand-700 dark:text-emerald-200 border border-brand-200 rounded-xl inline-flex items-center gap-1.5 text-xs font-semibold transition"
            >
              <UsersRound className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Group</span>
            </button>
          </div>
        </div>

        <div className="relative">
          <Search
            className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            aria-label="Search conversations"
            placeholder="Search conversations..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full pl-9 pr-8 py-2 text-base sm:text-sm bg-surface-subtle text-ink-primary placeholder:text-ink-muted border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-600/25 focus:border-brand-600 transition"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-ink-muted hover:text-ink-primary transition"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <div
          role="tablist"
          aria-label="Filter conversations"
          className="grid grid-cols-3 gap-1 p-1 bg-surface-subtle rounded-xl border border-line"
        >
          {FILTER_TABS.map((tab) => {
            const active = filterType === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilterType(tab.id)}
                className={`min-h-[30px] px-2 py-1 rounded-lg text-xs font-semibold transition ${
                  active
                    ? 'bg-surface-base text-ink-primary shadow-sm border border-line'
                    : 'text-ink-muted hover:text-ink-primary'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable active message threads */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {loading ? (
          <div className="p-2 space-y-2" aria-label="Loading conversations">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-16 rounded-xl bg-surface-subtle animate-pulse motion-reduce:animate-none"
              />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-4 py-12 text-center space-y-2">
            <p className="text-sm font-semibold text-ink-secondary">
              {query.trim() ? 'No matching messages' : 'No conversations yet'}
            </p>
            <p className="text-xs text-ink-muted leading-relaxed">
              {query.trim()
                ? 'Try a different keyword or click "New" to message anyone.'
                : 'Click "New" to message a colleague (or yourself) or "Group" to start a team chat.'}
            </p>
          </div>
        ) : (
          filtered.map((item) => {
            const isActive = activeKey === item.key;
            const isOnline = item.type === 'direct' && !item.isSelf && onlineUsers.includes(item.id);
            const timeLabel = formatConversationTime(item.updatedAt);

            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onSelect(item)}
                aria-current={isActive ? 'true' : undefined}
                className={`w-full min-h-[64px] px-3 py-2.5 rounded-xl text-left flex items-center gap-3 transition ${
                  isActive
                    ? 'bg-brand-50 text-brand-900 dark:text-emerald-100 ring-1 ring-brand-200 dark:ring-emerald-800'
                    : 'hover:bg-surface-subtle text-ink-primary'
                }`}
              >
                <div className="relative shrink-0">
                  {item.type === 'group' ? (
                    <div
                      aria-hidden="true"
                      className="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-200 flex items-center justify-center font-bold text-xs"
                    >
                      <UsersRound className="w-4 h-4" />
                    </div>
                  ) : (
                    <div
                      aria-hidden="true"
                      className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs border ${
                        isActive
                          ? 'bg-brand-600 text-white border-brand-600'
                          : 'bg-surface-subtle text-ink-secondary border-line'
                      }`}
                    >
                      {item.name.charAt(0)}
                    </div>
                  )}

                  {isOnline && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-surface-base"
                    />
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13.5px] font-semibold truncate">
                      {item.name}
                      {item.isSelf && (
                        <span className="ml-1.5 text-[11px] font-normal text-ink-muted">(You)</span>
                      )}
                    </span>
                    {timeLabel && (
                      <span className="text-[11px] text-ink-muted shrink-0 tabular-nums">
                        {timeLabel}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <p
                      className={`text-xs truncate ${
                        item.unreadCount > 0 ? 'font-semibold text-ink-primary' : 'text-ink-muted'
                      }`}
                    >
                      {item.lastMessage
                        ? item.type === 'group' && item.lastMessage.sender_name
                          ? `${item.lastMessage.sender_name.split(' ')[0]}: ${item.lastMessage.preview}`
                          : item.lastMessage.preview
                        : item.type === 'group'
                        ? `${item.memberIds?.length || 0} members`
                        : `${item.shift} Shift`}
                    </p>

                    {item.unreadCount > 0 && (
                      <span className="min-w-[20px] px-1.5 py-0.5 text-[11px] font-bold bg-rose-600 text-white rounded-full leading-none text-center tabular-nums shrink-0">
                        {item.unreadCount > 99 ? '99+' : item.unreadCount}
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
  );
}
