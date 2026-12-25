import React, { useEffect, useMemo } from 'react';
import {
  Users,
  Megaphone,
  MessageSquare,
  UsersRound,
  Coffee,
  Shield,
  X
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';

export default function Sidebar({ activeTab, onSelectTab, mobileOpen, onCloseMobile }) {
  const { user } = useAuth();
  const { onlineUsers, notifications } = useSocket();

  const { unreadDirect, unreadGroup, unreadMustRead } = useMemo(() => {
    let direct = 0;
    let group = 0;
    let mustRead = 0;
    for (const n of notifications) {
      if (n.is_read) continue;
      if (n.type === 'DirectMessage') direct++;
      else if (n.type === 'GroupMessage') group++;
      else if (n.type === 'MustRead') mustRead++;
    }
    return { unreadDirect: direct, unreadGroup: group, unreadMustRead: mustRead };
  }, [notifications]);

  useEffect(() => {
    if (!mobileOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onCloseMobile();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const navItems = [
    { id: 'directory', label: 'EID Directory', icon: Users, badge: null, unread: 0 },
    { id: 'mustread', label: 'MustRead', icon: Megaphone, badge: 'Board', unread: unreadMustRead },
    { id: 'messages', label: 'Messages', icon: MessageSquare, badge: null, unread: unreadDirect },
    { id: 'groups', label: 'Group Chat', icon: UsersRound, badge: 'Peer', unread: unreadGroup }
  ];

  const renderSidebarContent = (isMobileDrawer = false) => (
    <div className="w-64 md:w-60 h-full bg-surface-rail text-slate-200 flex flex-col justify-between border-r border-slate-800">
      <div className="p-3 space-y-5 overflow-y-auto">
        {isMobileDrawer && (
          <div className="flex items-center justify-between px-2 pb-2 border-b border-slate-800">
            <span className="text-sm font-bold text-white">Navigation</span>
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        )}

        <nav aria-label="Workspace navigation" className="space-y-1">
          <div className="px-3 pb-1.5 text-xs font-semibold text-slate-400 uppercase tracking-wider">
            Workspace
          </div>
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full min-h-[42px] flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium transition ${
                  isActive
                    ? 'bg-emerald-700 text-white shadow-sm'
                    : 'text-slate-200 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {item.unread > 0 && (
                    <span className="px-1.5 py-0.5 text-xs font-bold bg-rose-600 text-white rounded-full leading-none tabular-nums">
                      {item.unread}
                    </span>
                  )}
                  {item.badge && (
                    <span
                      className={`text-xs px-1.5 py-0.5 rounded font-medium ${
                        isActive
                          ? 'bg-emerald-800 text-emerald-50'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </nav>

        {user?.role === 'Admin' && (
          <nav aria-label="Administration navigation" className="space-y-1 pt-3 border-t border-slate-800">
            <div className="px-3 pb-1.5 text-xs font-semibold text-purple-300 uppercase tracking-wider flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Administration</span>
            </div>
            <button
              type="button"
              onClick={() => onSelectTab('admin')}
              aria-current={activeTab === 'admin' ? 'page' : undefined}
              className={`w-full min-h-[42px] flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium transition ${
                activeTab === 'admin'
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'text-slate-200 hover:bg-slate-800 hover:text-purple-200'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Shield className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate">Admin Management</span>
              </div>
            </button>
          </nav>
        )}
      </div>

      {/* Footer: Secondary Relax link + Online status */}
      <div className="border-t border-slate-800 bg-slate-950/60">
        <div className="px-3 pt-2">
          <button
            type="button"
            onClick={() => onSelectTab('relax')}
            aria-current={activeTab === 'relax' ? 'page' : undefined}
            className={`w-full min-h-[38px] flex items-center justify-between px-3 py-1.5 rounded-lg text-xs font-medium transition ${
              activeTab === 'relax'
                ? 'bg-slate-800 text-white'
                : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
            }`}
          >
            <span className="flex items-center gap-2">
              <Coffee className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Relax Corner</span>
            </span>
            <span className="text-[11px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
              Preview
            </span>
          </button>
        </div>

        <div className="p-3 text-slate-300 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2 w-2" aria-hidden="true">
              <span className="animate-ping motion-reduce:animate-none absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
            </span>
            <span>Internal Network</span>
          </div>
          <span className="font-mono text-emerald-300 tabular-nums">
            {onlineUsers.length} online
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent rail */}
      <aside className="hidden md:flex shrink-0">{renderSidebarContent(false)}</aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 md:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Workspace navigation"
        >
          <div
            className="fixed inset-0 bg-slate-950/65 backdrop-blur-sm"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{renderSidebarContent(true)}</div>
        </div>
      )}
    </>
  );
}
