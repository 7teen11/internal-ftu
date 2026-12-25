import React, { useState, useMemo } from 'react';
import { Search, MessageSquare, Shield, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import ShiftBadge from './ui/ShiftBadge';

export default function Directory({ onStartChat }) {
  const { user, roster } = useAuth();
  const { onlineUsers } = useSocket();
  const [search, setSearch] = useState('');
  const [shiftFilter, setShiftFilter] = useState('ALL');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return roster.filter((emp) => {
      const matchesSearch =
        !q ||
        emp.name.toLowerCase().includes(q) ||
        (emp.eid || '').toLowerCase().includes(q);
      const matchesShift =
        shiftFilter === 'ALL' || emp.shift.toUpperCase() === shiftFilter.toUpperCase();
      return matchesSearch && matchesShift;
    });
  }, [roster, search, shiftFilter]);

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 overflow-hidden bg-surface-canvas p-3 sm:p-6">
      <div className="max-w-5xl w-full mx-auto flex flex-col h-full min-h-0 gap-4">
        {/* Title and filter bar */}
        <div className="bg-surface-base p-4 sm:p-5 rounded-2xl border border-line shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-ink-primary flex items-center gap-2">
              <Users className="w-5 h-5 text-brand-600 shrink-0" aria-hidden="true" />
              <span>EID Employee Directory</span>
            </h2>
            <p className="text-xs sm:text-sm text-ink-muted mt-0.5 tabular-nums">
              Verified corporate roster • {roster.length} registered employees
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative flex-1 sm:w-64">
              <Search
                className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <input
                type="text"
                aria-label="Search employees by name or EID"
                placeholder="Search by name or EID..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-base sm:text-sm bg-surface-subtle text-ink-primary placeholder:text-ink-muted border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-600/30 focus:border-brand-600 transition"
              />
            </div>

            <select
              aria-label="Filter employees by shift"
              value={shiftFilter}
              onChange={(e) => setShiftFilter(e.target.value)}
              className="text-base sm:text-sm py-2 px-3 bg-surface-subtle text-ink-primary border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-600/30 focus:border-brand-600 transition"
            >
              <option value="ALL">All Shifts</option>
              <option value="MORNING">Morning Shift</option>
              <option value="SWING">Swing Shift</option>
              <option value="ADMIN">Admin</option>
            </select>
          </div>
        </div>

        {/* Directory Table */}
        <div className="flex-1 min-h-0 bg-surface-base rounded-2xl border border-line shadow-sm overflow-hidden flex flex-col">
          <div className="overflow-auto flex-1">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-surface-subtle border-b border-line sticky top-0 z-10 text-xs font-semibold text-ink-muted uppercase tracking-wider">
                <tr>
                  <th scope="col" className="py-3 px-4">Employee</th>
                  <th scope="col" className="py-3 px-4">EID</th>
                  <th scope="col" className="py-3 px-4">Shift</th>
                  <th scope="col" className="py-3 px-4">Role</th>
                  <th scope="col" className="py-3 px-4">Status</th>
                  <th scope="col" className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-subtle">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 px-4 text-center text-sm text-ink-muted">
                      No staff members match your current search or shift filter.
                    </td>
                  </tr>
                ) : (
                  filtered.map((emp) => {
                    const isOnline = onlineUsers.includes(emp.id);
                    const isSelf = emp.id === user.id;

                    return (
                      <tr key={emp.id} className="hover:bg-surface-subtle/70 transition">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <div
                              aria-hidden="true"
                              className="w-8 h-8 rounded-full bg-surface-subtle text-ink-primary flex items-center justify-center font-bold text-xs shrink-0 border border-line"
                            >
                              {emp.name.charAt(0)}
                            </div>
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-semibold text-ink-primary truncate">{emp.name}</span>
                              {isSelf && (
                                <span className="text-xs bg-surface-subtle text-ink-muted px-1.5 py-0.5 rounded border border-line font-normal shrink-0">
                                  You
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-xs font-medium text-ink-secondary tabular-nums">
                          {emp.eid}
                        </td>
                        <td className="py-3 px-4">
                          <ShiftBadge shift={emp.shift} />
                        </td>
                        <td className="py-3 px-4 text-xs text-ink-secondary">
                          {emp.role === 'Admin' ? (
                            <span className="inline-flex items-center gap-1 text-purple-700 dark:text-purple-300 font-semibold">
                              <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                              Admin
                            </span>
                          ) : (
                            'Staff'
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5">
                            <span
                              aria-hidden="true"
                              className={`w-2 h-2 rounded-full ${
                                isOnline ? 'bg-emerald-500' : 'bg-slate-400 dark:bg-slate-600'
                              }`}
                            />
                            <span className="text-xs text-ink-secondary">
                              {isOnline ? 'Online' : 'Offline'}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right">
                          {!isSelf && (
                            <button
                              type="button"
                              onClick={() => onStartChat(emp.id)}
                              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 bg-brand-50 hover:bg-brand-100 text-brand-700 dark:text-emerald-200 border border-brand-200 font-semibold text-xs rounded-lg transition"
                            >
                              <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Message</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-2.5 bg-surface-subtle border-t border-line text-xs text-ink-muted flex items-center justify-between gap-2 tabular-nums shrink-0">
            <span>
              Showing {filtered.length} of {roster.length} staff members
            </span>
            <span className="hidden sm:inline">Internal Enterprise Roster</span>
          </div>
        </div>
      </div>
    </div>
  );
}
