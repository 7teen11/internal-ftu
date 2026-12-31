import React, { useState, useRef, useEffect } from 'react';
import {
  Bell,
  LogOut,
  ShieldCheck,
  Check,
  Trash2,
  Volume2,
  VolumeX,
  Menu,
  Sun,
  Moon
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { useTheme } from '../context/ThemeContext';
import ShiftBadge from './ui/ShiftBadge';

export default function Header({ onNavigate, mobileNavOpen, onToggleMobileNav }) {
  const { user, logout } = useAuth();
  const {
    notifications,
    unreadCount,
    markAllNotificationsRead,
    clearNotification,
    soundEnabled,
    setSoundEnabled
  } = useSocket();
  const { theme, toggleTheme } = useTheme();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    if (!dropdownOpen) return;

    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setDropdownOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [dropdownOpen]);

  const handleNotificationClick = (notif) => {
    if (notif.type === 'DirectMessage') {
      onNavigate('messages', { type: 'direct', id: notif.reference_id });
    } else if (notif.type === 'GroupMessage') {
      onNavigate('messages', { type: 'group', id: notif.reference_id });
    } else if (notif.type === 'MustRead') {
      onNavigate('mustread');
    }
    setDropdownOpen(false);
  };

  return (
    <header className="h-14 bg-surface-base border-b border-line px-3 sm:px-4 flex items-center justify-between gap-2 z-30 relative shrink-0 shadow-sm">
      {/* Left: Mobile Menu + Brand */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={onToggleMobileNav}
          aria-label="Toggle workspace navigation"
          aria-expanded={mobileNavOpen}
          className="md:hidden min-h-[44px] min-w-[44px] -ml-1 flex items-center justify-center rounded-lg text-ink-secondary hover:text-ink-primary hover:bg-surface-subtle transition"
        >
          <Menu className="w-5 h-5" aria-hidden="true" />
        </button>

        <div
          aria-hidden="true"
          className="w-8 h-8 rounded-lg bg-brand-600 flex items-center justify-center text-white font-bold text-xs tracking-wide shrink-0 shadow-sm"
        >
          FTU
        </div>
        <div className="min-w-0">
          <h1 className="text-sm sm:text-base font-bold text-ink-primary leading-tight truncate">
            FTU Internal
          </h1>
          <p className="hidden sm:block text-xs text-ink-muted leading-none mt-0.5 truncate">
            Internal Communication Hub
          </p>
        </div>
      </div>

      {/* Right controls: Theme, Bell & Profile */}
      <div className="flex items-center gap-1 sm:gap-2 shrink-0">
        {/* Dark / Light Theme Toggle */}
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          className="min-h-[44px] min-w-[44px] md:min-h-[36px] md:min-w-[36px] flex items-center justify-center rounded-lg text-ink-secondary hover:text-ink-primary hover:bg-surface-subtle transition"
        >
          {theme === 'dark' ? (
            <Sun className="w-5 h-5" aria-hidden="true" />
          ) : (
            <Moon className="w-5 h-5" aria-hidden="true" />
          )}
        </button>

        {/* Real-time Notification Bell */}
        <div className="relative" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => {
              const nextOpen = !dropdownOpen;
              setDropdownOpen(nextOpen);
              if (nextOpen && unreadCount > 0) {
                markAllNotificationsRead();
              }
            }}
            aria-label={
              unreadCount > 0
                ? `Notifications (${unreadCount} unread)`
                : 'Notifications'
            }
            aria-expanded={dropdownOpen}
            aria-haspopup="true"
            title="Notifications"
            className="min-h-[44px] min-w-[44px] md:min-h-[36px] md:min-w-[36px] flex items-center justify-center rounded-lg text-ink-secondary hover:text-ink-primary hover:bg-surface-subtle transition relative"
          >
            <Bell className="w-5 h-5" aria-hidden="true" />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 min-w-[18px] px-1 py-0.5 text-[11px] font-bold bg-rose-600 text-white rounded-full leading-none text-center tabular-nums animate-pulse motion-reduce:animate-none">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          {/* Notification Dropdown */}
          {dropdownOpen && (
            <div
              role="region"
              aria-label="Notifications list"
              className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-1.5rem)] bg-surface-elevated border border-line rounded-xl shadow-xl py-2 z-50 overflow-hidden"
            >
              <div className="px-3 py-2 border-b border-line flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink-secondary uppercase tracking-wider tabular-nums">
                  Notifications ({notifications.length})
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setSoundEnabled(!soundEnabled)}
                    aria-label={soundEnabled ? 'Mute notification chime' : 'Unmute notification chime'}
                    title={soundEnabled ? 'Sound chime enabled (click to mute)' : 'Sound chime muted (click to unmute)'}
                    className="min-h-[32px] min-w-[32px] flex items-center justify-center text-ink-muted hover:text-ink-primary hover:bg-surface-subtle rounded-md transition"
                  >
                    {soundEnabled ? (
                      <Volume2 className="w-4 h-4 text-brand-600" aria-hidden="true" />
                    ) : (
                      <VolumeX className="w-4 h-4 text-ink-muted" aria-hidden="true" />
                    )}
                  </button>
                  {notifications.length > 0 && (
                    <button
                      type="button"
                      onClick={markAllNotificationsRead}
                      className="min-h-[32px] px-2 text-xs text-brand-700 dark:text-emerald-300 hover:bg-surface-subtle rounded-md font-medium flex items-center gap-1 transition"
                    >
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Mark read</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="max-h-72 overflow-y-auto divide-y divide-line-subtle">
                {notifications.length === 0 ? (
                  <div className="py-8 px-4 text-center text-ink-muted text-sm">
                    No notifications yet
                  </div>
                ) : (
                  notifications.map((notif) => (
                    <div
                      key={notif.id}
                      className={`flex items-start justify-between gap-1 hover:bg-surface-subtle transition ${
                        !notif.is_read ? 'bg-brand-50/50' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleNotificationClick(notif)}
                        className="flex-1 min-w-0 text-left px-3 py-2.5 focus-visible:ring-inset"
                      >
                        <div className="flex items-center gap-1.5">
                          <span
                            aria-hidden="true"
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              notif.type === 'MustRead'
                                ? 'bg-amber-500'
                                : notif.type === 'GroupMessage'
                                ? 'bg-indigo-500'
                                : 'bg-brand-600'
                            }`}
                          />
                          <p className="text-xs font-semibold text-ink-primary line-clamp-1">
                            {notif.title}
                          </p>
                        </div>
                        <p className="text-xs text-ink-secondary line-clamp-2 mt-0.5">
                          {notif.body}
                        </p>
                        <span className="text-xs text-ink-muted mt-1 block tabular-nums">
                          {notif.created_at}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => clearNotification(notif.id)}
                        aria-label={`Dismiss notification: ${notif.title}`}
                        title="Dismiss"
                        className="min-h-[36px] min-w-[36px] mt-1 mr-1 flex items-center justify-center text-ink-muted hover:text-rose-600 hover:bg-surface-canvas rounded-md transition shrink-0"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* User Profile Info */}
        <div className="flex items-center gap-2 sm:gap-3 border-l border-line pl-2 sm:pl-3">
          <div className="flex items-center gap-2">
            <div
              aria-hidden="true"
              className="w-8 h-8 rounded-full bg-surface-subtle flex items-center justify-center text-ink-primary font-semibold text-xs border border-line shrink-0"
            >
              {user.name.charAt(0)}
            </div>
            <div className="hidden sm:block text-left">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-ink-primary max-w-[140px] truncate">
                  {user.name}
                </span>
                {user.role === 'Admin' && (
                  <span className="inline-flex items-center gap-0.5 text-xs px-1.5 py-0.5 bg-purple-100 dark:bg-purple-950/70 text-purple-800 dark:text-purple-200 font-semibold rounded border border-purple-200 dark:border-purple-700/70">
                    <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                    Admin
                  </span>
                )}
              </div>
              <div className="hidden lg:flex items-center gap-1.5 text-xs text-ink-muted mt-0.5">
                <span className="font-mono tabular-nums">EID: {user.eid}</span>
                <span aria-hidden="true">•</span>
                <ShiftBadge shift={user.shift} className="py-0 text-[11px]" />
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={logout}
            aria-label="Log out"
            title="Log out"
            className="min-h-[44px] min-w-[44px] md:min-h-[36px] md:min-w-[36px] flex items-center justify-center text-ink-muted hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-lg transition"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
}
