import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Lock, AlertCircle, Search, Sun, Moon, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import ShiftBadge from './ui/ShiftBadge';
import { filterRosterSuggestions, resolveExactEmployee } from '../utils/rosterSearch';

// shortcut: client-side autocomplete filters /api/auth/roster locally; move to server search if roster names must be hidden from Network tab
export default function LoginModal() {
  const { roster, login, sessionAlert } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [query, setQuery] = useState('');
  const [selectedUser, setSelectedUser] = useState(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const comboboxRef = useRef(null);
  const nameInputRef = useRef(null);
  const passwordInputRef = useRef(null);

  const suggestions = useMemo(
    () => (selectedUser ? [] : filterRosterSuggestions(roster, query, 6)),
    [roster, query, selectedUser]
  );

  const showSuggestions = dropdownOpen && !selectedUser && query.trim().length > 0;

  useEffect(() => {
    if (!showSuggestions) return;
    function handleClickOutside(event) {
      if (comboboxRef.current && !comboboxRef.current.contains(event.target)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showSuggestions]);

  const handleSelectEmployee = (emp) => {
    setSelectedUser(emp);
    setQuery(emp.name);
    setDropdownOpen(false);
    setActiveIndex(-1);
    setError(null);
    passwordInputRef.current?.focus();
  };

  const handleQueryChange = (e) => {
    const next = e.target.value;
    setQuery(next);
    setSelectedUser(null);
    setDropdownOpen(next.trim().length > 0);
    setActiveIndex(0);
    setError(null);
  };

  const handleClearName = () => {
    setQuery('');
    setSelectedUser(null);
    setDropdownOpen(false);
    setActiveIndex(-1);
    setError(null);
    nameInputRef.current?.focus();
  };

  const handleNameKeyDown = (e) => {
    if (!showSuggestions) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (suggestions.length > 0) {
        setActiveIndex((prev) => (prev + 1) % suggestions.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (suggestions.length > 0) {
        setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
      }
    } else if (e.key === 'Enter' && activeIndex >= 0 && suggestions[activeIndex]) {
      e.preventDefault();
      handleSelectEmployee(suggestions[activeIndex]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setDropdownOpen(false);
      setActiveIndex(-1);
    }
  };

  const resolvedUser = selectedUser || resolveExactEmployee(roster, query);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const targetUser = selectedUser || resolveExactEmployee(roster, query);

    if (!targetUser) {
      setError('Please select a valid employee name from the suggestions.');
      return;
    }
    if (!password.trim()) {
      setError('Please enter your password.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      await login(targetUser.name, password.trim());
    } catch (err) {
      setError(err.message || 'Login failed. Please check your password and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] w-full bg-surface-canvas flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="login-modal-title"
        className="bg-surface-base text-ink-primary rounded-2xl shadow-xl border border-line w-full max-w-md modal-enter"
      >
        {/* Header */}
        <div className="relative bg-emerald-800 dark:bg-emerald-950 p-6 text-white text-center rounded-t-2xl">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="absolute top-3 right-3 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-emerald-950/45 hover:bg-emerald-950/70 border border-white/20 text-white transition"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Moon className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
          <div
            aria-hidden="true"
            className="w-12 h-12 rounded-xl bg-emerald-950/50 border border-white/25 flex items-center justify-center mx-auto mb-3 text-white font-bold text-lg"
          >
            FTU
          </div>
          <h1 id="login-modal-title" className="text-xl font-bold">
            Internal Employee Portal
          </h1>
          <p className="text-xs text-emerald-50 mt-1">
            Enter your name and password to access the workspace
          </p>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
          {sessionAlert && (
            <div
              role="alert"
              className="p-3 bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 rounded-xl flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200"
            >
              <AlertCircle className="w-4 h-4 shrink-0 text-amber-700 dark:text-amber-400 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-semibold">Session Disconnected</p>
                <p className="mt-0.5">{sessionAlert}</p>
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3 bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-700 rounded-xl flex items-center gap-2.5 text-xs text-rose-800 dark:text-rose-200"
            >
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {/* Employee Name Autocomplete Combobox */}
          <div className="space-y-1.5" ref={comboboxRef}>
            <label htmlFor="login-employee-name" className="text-xs font-semibold text-ink-secondary block">
              Employee Name
            </label>
            <div className="relative">
              <Search
                className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none"
                aria-hidden="true"
              />
              <input
                ref={nameInputRef}
                id="login-employee-name"
                type="text"
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={showSuggestions}
                aria-controls="roster-suggestions"
                aria-activedescendant={
                  showSuggestions && activeIndex >= 0 && suggestions[activeIndex]
                    ? `roster-option-${suggestions[activeIndex].id}`
                    : undefined
                }
                placeholder="Type your name to search..."
                value={query}
                onChange={handleQueryChange}
                onFocus={() => {
                  if (!selectedUser && query.trim().length > 0) setDropdownOpen(true);
                }}
                onKeyDown={handleNameKeyDown}
                autoComplete="off"
                className="w-full pl-9 pr-10 py-2.5 text-base sm:text-sm bg-surface-subtle text-ink-primary placeholder:text-ink-muted border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-600/30 focus:border-brand-600 transition"
              />

              {query && (
                <button
                  type="button"
                  onClick={handleClearName}
                  aria-label="Clear employee name"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[34px] min-w-[34px] flex items-center justify-center rounded-md text-ink-muted hover:text-ink-primary hover:bg-surface-canvas transition"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              )}

              {/* Floating Autocomplete Suggestions (only visible when typing) */}
              {showSuggestions && (
                <div
                  id="roster-suggestions"
                  role="listbox"
                  aria-label="Matching employees"
                  className="absolute left-0 right-0 mt-1.5 max-h-60 overflow-y-auto bg-surface-elevated border border-line rounded-xl shadow-lg divide-y divide-line-subtle z-20"
                >
                  {suggestions.length === 0 ? (
                    <div className="p-3.5 text-center text-sm text-ink-muted">
                      No matching employee found
                    </div>
                  ) : (
                    suggestions.map((emp, index) => {
                      const isHighlighted = index === activeIndex;
                      return (
                        <button
                          key={emp.id}
                          id={`roster-option-${emp.id}`}
                          type="button"
                          role="option"
                          aria-selected={isHighlighted}
                          onMouseEnter={() => setActiveIndex(index)}
                          onClick={() => handleSelectEmployee(emp)}
                          className={`w-full min-h-[44px] px-3 py-2 text-left text-sm flex items-center justify-between gap-2 transition ${
                            isHighlighted
                              ? 'bg-brand-50 text-brand-900 dark:text-emerald-100 font-semibold'
                              : 'hover:bg-surface-subtle text-ink-primary'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              aria-hidden="true"
                              className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                                emp.role === 'Admin'
                                  ? 'bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-200'
                                  : 'bg-surface-subtle text-ink-secondary border border-line'
                              }`}
                            >
                              {emp.name.charAt(0)}
                            </div>
                            <span className="truncate">{emp.name}</span>
                          </div>
                          <ShiftBadge shift={emp.shift} className="shrink-0" />
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            {resolvedUser && (
              <div className="flex items-center justify-between text-xs text-brand-700 dark:text-emerald-300 pt-0.5">
                <span>
                  Verified: <strong>{resolvedUser.name}</strong>
                </span>
                <ShiftBadge shift={resolvedUser.shift} className="py-0 text-[11px]" />
              </div>
            )}
          </div>

          {/* Password Input */}
          <div className="space-y-1.5">
            <label htmlFor="login-password" className="text-xs font-semibold text-ink-secondary block">
              Password
            </label>
            <div className="relative">
              <Lock
                className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none"
                aria-hidden="true"
              />
              <input
                ref={passwordInputRef}
                id="login-password"
                type="password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={Boolean(error)}
                className="w-full pl-9 pr-3 py-2.5 text-base sm:text-sm bg-surface-subtle text-ink-primary placeholder:text-ink-muted border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-600/30 focus:border-brand-600 transition"
                autoComplete="current-password"
              />
            </div>
            <p className="text-xs text-ink-muted">
              Enter your assigned credential to authenticate.
            </p>
          </div>

          <button
            type="submit"
            disabled={loading || !resolvedUser || !password.trim()}
            className="w-full min-h-[44px] py-2.5 px-4 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white font-semibold text-sm rounded-xl shadow-sm transition"
          >
            {loading ? 'Authenticating...' : 'Sign In'}
          </button>
        </form>

        <div className="px-6 py-3 bg-surface-subtle border-t border-line text-center text-xs text-ink-muted rounded-b-2xl">
          Internal Communication Hub • Single Active Session Enforced
        </div>
      </div>
    </div>
  );
}
