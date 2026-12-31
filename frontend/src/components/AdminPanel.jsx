import React, { useState } from 'react';
import { Shield, UserPlus, Trash2, Users, AlertCircle, CheckCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import ShiftBadge from './ui/ShiftBadge';
import ConfirmModal from './ui/ConfirmModal';

export default function AdminPanel() {
  const { roster, token, refreshRoster } = useAuth();
  const [eid, setEid] = useState('');
  const [name, setName] = useState('');
  const [shift, setShift] = useState('Morning');
  const [role, setRole] = useState('User');
  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!eid.trim() || !name.trim()) return;

    setSubmitting(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          eid: eid.trim(),
          name: name.trim(),
          shift,
          role
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to create user');
      }

      setStatusMsg({ type: 'success', text: `Employee ${name} (${eid}) added successfully.` });
      setEid('');
      setName('');
      setShift('Morning');
      setRole('User');
      refreshRoster();
    } catch (err) {
      setStatusMsg({ type: 'error', text: err.message });
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/admin/users/${pendingDelete.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        setStatusMsg({ type: 'success', text: `Removed ${pendingDelete.name} from the system.` });
        setPendingDelete(null);
        refreshRoster();
      } else {
        const data = await res.json();
        throw new Error(data.error || 'Failed to delete employee');
      }
    } catch (err) {
      setStatusMsg({ type: 'error', text: err.message });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 overflow-y-auto bg-surface-canvas p-3 sm:p-6">
      <div className="max-w-4xl w-full mx-auto space-y-5">
        {/* Banner */}
        <div className="bg-surface-base p-4 sm:p-5 rounded-2xl border border-line shadow-sm flex items-center gap-3">
          <div
            aria-hidden="true"
            className="w-10 h-10 rounded-xl bg-purple-100 dark:bg-purple-950/70 text-purple-800 dark:text-purple-200 flex items-center justify-center shrink-0"
          >
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-ink-primary">
              Administration &amp; Governance
            </h2>
            <p className="text-xs sm:text-sm text-ink-muted">
              Provision employee accounts, assign shifts, and manage platform permissions
            </p>
          </div>
        </div>

        {statusMsg && (
          <div
            role={statusMsg.type === 'error' ? 'alert' : 'status'}
            className={`p-3.5 rounded-xl border flex items-center gap-2.5 text-sm ${
              statusMsg.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200'
                : 'bg-rose-50 dark:bg-rose-950/60 border-rose-300 dark:border-rose-700 text-rose-800 dark:text-rose-200'
            }`}
          >
            {statusMsg.type === 'success' ? (
              <CheckCircle className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden="true" />
            )}
            <span>{statusMsg.text}</span>
          </div>
        )}

        {/* Create Employee Form */}
        <div className="bg-surface-base p-4 sm:p-5 rounded-2xl border border-line shadow-sm space-y-4">
          <h3 className="text-xs font-bold text-ink-primary uppercase tracking-wider flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-brand-600" aria-hidden="true" />
            <span>Add New Employee</span>
          </h3>

          <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
            <div>
              <label htmlFor="admin-eid" className="text-xs font-semibold text-ink-secondary block mb-1.5">
                EID
              </label>
              <input
                id="admin-eid"
                type="text"
                placeholder="e.g. TA2401"
                value={eid}
                onChange={(e) => setEid(e.target.value)}
                className="w-full text-base sm:text-sm p-2.5 bg-surface-subtle text-ink-primary placeholder:text-ink-muted border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-600/30 focus:border-brand-600 font-mono"
                required
              />
            </div>

            <div>
              <label htmlFor="admin-name" className="text-xs font-semibold text-ink-secondary block mb-1.5">
                Full Name
              </label>
              <input
                id="admin-name"
                type="text"
                placeholder="e.g. David Miller"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full text-base sm:text-sm p-2.5 bg-surface-subtle text-ink-primary placeholder:text-ink-muted border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-600/30 focus:border-brand-600"
                required
              />
            </div>

            <div>
              <label htmlFor="admin-shift" className="text-xs font-semibold text-ink-secondary block mb-1.5">
                Shift
              </label>
              <select
                id="admin-shift"
                value={shift}
                onChange={(e) => setShift(e.target.value)}
                className="w-full text-base sm:text-sm p-2.5 bg-surface-subtle text-ink-primary border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-600/30 focus:border-brand-600"
              >
                <option value="Morning">Morning Shift</option>
                <option value="Swing">Swing Shift</option>
                <option value="Admin">Admin</option>
              </select>
            </div>

            <div>
              <label htmlFor="admin-role" className="text-xs font-semibold text-ink-secondary block mb-1.5">
                Role
              </label>
              <select
                id="admin-role"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="w-full text-base sm:text-sm p-2.5 bg-surface-subtle text-ink-primary border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-600/30 focus:border-brand-600"
              >
                <option value="User">User (Standard)</option>
                <option value="Admin">Admin</option>
              </select>
            </div>

            <div className="sm:col-span-2 lg:col-span-4 flex justify-end pt-1">
              <button
                type="submit"
                disabled={submitting || !eid.trim() || !name.trim()}
                className="min-h-[42px] px-4 py-2 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white font-semibold text-sm rounded-xl shadow-sm transition"
              >
                {submitting ? 'Creating...' : 'Provision Employee'}
              </button>
            </div>
          </form>
        </div>

        {/* Existing Accounts Management */}
        <div className="bg-surface-base rounded-2xl border border-line shadow-sm overflow-hidden">
          <div className="p-4 border-b border-line flex items-center justify-between">
            <h3 className="text-xs font-bold text-ink-primary uppercase tracking-wider flex items-center gap-2 tabular-nums">
              <Users className="w-4 h-4 text-purple-600 dark:text-purple-400" aria-hidden="true" />
              <span>Current System Users ({roster.length})</span>
            </h3>
          </div>

          <div className="max-h-96 overflow-auto">
            <table className="w-full min-w-[540px] text-left text-sm">
              <thead className="bg-surface-subtle border-b border-line sticky top-0 text-xs font-semibold text-ink-muted uppercase">
                <tr>
                  <th scope="col" className="py-2.5 px-4">Name</th>
                  <th scope="col" className="py-2.5 px-4">EID</th>
                  <th scope="col" className="py-2.5 px-4">Shift</th>
                  <th scope="col" className="py-2.5 px-4">Role</th>
                  <th scope="col" className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-subtle">
                {roster.map((emp) => {
                  const isProtected = (emp.eid || '').toUpperCase() === 'SUPERB22';
                  return (
                    <tr key={emp.id} className="hover:bg-surface-subtle/70 transition">
                      <td className="py-2.5 px-4 font-semibold text-ink-primary">{emp.name}</td>
                      <td className="py-2.5 px-4 font-mono text-xs text-ink-secondary tabular-nums">
                        {emp.eid}
                      </td>
                      <td className="py-2.5 px-4">
                        <ShiftBadge shift={emp.shift} />
                      </td>
                      <td className="py-2.5 px-4 text-xs text-ink-secondary">
                        {emp.role === 'Admin' ? (
                          <span className="font-semibold text-purple-700 dark:text-purple-300">
                            Admin
                          </span>
                        ) : (
                          'User'
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        {!isProtected ? (
                          <button
                            type="button"
                            onClick={() => setPendingDelete(emp)}
                            aria-label={`Delete employee ${emp.name} (${emp.eid})`}
                            title="Delete employee record"
                            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center text-ink-muted hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-lg transition"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        ) : (
                          <span className="text-xs text-ink-muted font-mono">Protected</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(pendingDelete)}
        title="Remove Employee Account"
        message={
          pendingDelete
            ? `Deactivate and remove ${pendingDelete.name} (${pendingDelete.eid}) from the system?`
            : ''
        }
        confirmLabel="Remove Employee"
        destructive
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
