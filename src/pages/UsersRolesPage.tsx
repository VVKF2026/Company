import React, { useState } from 'react';
import { AppShell } from '../components/AppShell';
import { useCrm } from '../context/CrmContext';
import { UserProfile, UserRole, UserStatus } from '../types/crm';

export const UsersRolesPage: React.FC = () => {
  const { currentUser, teamUsers, auditLogs, syncRuns, updateUserAccount } = useCrm();
  const [activeTab, setActiveTab] = useState<'users' | 'audit' | 'syncs'>('users');
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [roleDraft, setRoleDraft] = useState<UserRole>('Salesperson');
  const [ownerNameDraft, setOwnerNameDraft] = useState('');
  const [statusDraft, setStatusDraft] = useState<UserStatus>('active');
  const [saving, setSaving] = useState(false);

  const isAdmin = currentUser?.role === 'Admin';
  const isPrivileged = isAdmin || currentUser?.role === 'Manager';

  if (!isPrivileged) {
    return (
      <AppShell title="Users & Audit">
        <section className="bg-light-surface border border-light-outline-variant rounded-md p-8 text-center">
          <p className="font-body text-body-md text-light-on-surface-variant">
            Admin or Manager permissions are required to view team roles and audit trails.
          </p>
        </section>
      </AppShell>
    );
  }

  const openUserEditor = (user: UserProfile) => {
    setEditingUser(user);
    setRoleDraft(user.role);
    setOwnerNameDraft(user.ownerName);
    setStatusDraft(user.status);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setSaving(true);
    try {
      await updateUserAccount(editingUser, roleDraft, ownerNameDraft, statusDraft);
      setEditingUser(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell title="Users, Roles & Audit" maxWidthClass="max-w-6xl">
      <div className="bg-light-surface border border-light-outline-variant rounded-md overflow-hidden">
        <div role="tablist" className="flex border-b border-light-outline-variant px-2">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'users'}
            onClick={() => setActiveTab('users')}
            className={`px-4 py-3 border-b-2 font-label text-label-md ${
              activeTab === 'users'
                ? 'border-light-primary text-light-primary'
                : 'border-transparent text-light-on-surface-variant'
            }`}
          >
            Team Users ({teamUsers.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'audit'}
            onClick={() => setActiveTab('audit')}
            className={`px-4 py-3 border-b-2 font-label text-label-md ${
              activeTab === 'audit'
                ? 'border-light-primary text-light-primary'
                : 'border-transparent text-light-on-surface-variant'
            }`}
          >
            Audit Trail ({auditLogs.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'syncs'}
            onClick={() => setActiveTab('syncs')}
            className={`px-4 py-3 border-b-2 font-label text-label-md ${
              activeTab === 'syncs'
                ? 'border-light-primary text-light-primary'
                : 'border-transparent text-light-on-surface-variant'
            }`}
          >
            Data Sync Runs ({syncRuns.length})
          </button>
        </div>

        {activeTab === 'users' && (
          <div className="p-4 flex flex-col gap-4">
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Team members appear automatically when they sign in with Google. Assign their{' '}
              <strong>Role</strong> (Admin, Manager, Salesperson) and match their{' '}
              <strong>Assigned Account Owner</strong> name so Salespeople see only their assigned clients.
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th className="px-4 py-2.5 font-label text-label-md">User</th>
                    <th className="px-4 py-2.5 font-label text-label-md">Email</th>
                    <th className="px-4 py-2.5 font-label text-label-md">Assigned Account Owner</th>
                    <th className="px-4 py-2.5 font-label text-label-md">Role</th>
                    <th className="px-4 py-2.5 font-label text-label-md">Status</th>
                    {isAdmin && (
                      <th className="px-4 py-2.5 font-label text-label-md text-right">Manage</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {teamUsers.map((u) => (
                    <tr key={u.uid}>
                      <td className="px-4 py-3 font-label text-label-md text-light-on-surface">
                        {u.displayName}
                      </td>
                      <td className="px-4 py-3 font-mono text-mono-sm text-light-on-surface-variant">
                        {u.email}
                      </td>
                      <td className="px-4 py-3 font-body text-body-md text-light-on-surface">
                        {u.ownerName}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded-full font-label text-label-sm ${
                            u.role === 'Admin'
                              ? 'bg-brand-navy text-on-brand-navy'
                              : u.role === 'Manager'
                              ? 'bg-info-container text-on-info-container'
                              : 'bg-light-surface-container text-light-on-surface'
                          }`}
                        >
                          {u.role}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded-full font-label text-label-sm ${
                            u.status === 'active'
                              ? 'bg-success-container text-on-success-container'
                              : 'bg-light-error-container text-light-on-error-container'
                          }`}
                        >
                          {u.status}
                        </span>
                      </td>
                      {isAdmin && (
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => openUserEditor(u)}
                            className="font-label text-label-md text-accent-blue hover:underline"
                          >
                            Edit Role
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'audit' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="px-4 py-2.5 font-label text-label-md">Action</th>
                  <th className="px-4 py-2.5 font-label text-label-md">Entity</th>
                  <th className="px-4 py-2.5 font-label text-label-md">Actor</th>
                  <th className="px-4 py-2.5 font-label text-label-md">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {auditLogs.map((a) => (
                  <tr key={a.auditId}>
                    <td className="px-4 py-3 font-mono text-mono-sm text-brand-navy whitespace-nowrap">
                      {a.action}
                    </td>
                    <td className="px-4 py-3 font-mono text-mono-sm text-light-on-surface-variant whitespace-nowrap">
                      {a.entityType}/{a.entityId}
                    </td>
                    <td className="px-4 py-3 font-body text-body-sm text-light-on-surface-variant whitespace-nowrap">
                      {a.actorEmail}
                    </td>
                    <td className="px-4 py-3 font-body text-body-sm text-light-on-surface">{a.details}</td>
                  </tr>
                ))}
                {auditLogs.length === 0 && (
                  <tr>
                    <td colSpan={4} className="p-8 text-center font-body text-body-sm text-light-on-surface-variant">
                      No audit events logged yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'syncs' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="px-4 py-2.5 font-label text-label-md">Source Tab</th>
                  <th className="px-4 py-2.5 font-label text-label-md">Status</th>
                  <th className="px-4 py-2.5 font-label text-label-md text-right">Added</th>
                  <th className="px-4 py-2.5 font-label text-label-md text-right">Updated</th>
                  <th className="px-4 py-2.5 font-label text-label-md text-right">Archived</th>
                  <th className="px-4 py-2.5 font-label text-label-md text-right">Samples Skipped</th>
                  <th className="px-4 py-2.5 font-label text-label-md">Triggered By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {syncRuns.map((s) => (
                  <tr key={s.syncId}>
                    <td className="px-4 py-3 font-label text-label-md">{s.sheetTabName}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full font-label text-label-sm ${
                          s.status === 'success'
                            ? 'bg-success-container text-on-success-container'
                            : 'bg-light-error-container text-light-on-error-container'
                        }`}
                      >
                        {s.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-mono-sm text-right">{s.addedCount}</td>
                    <td className="px-4 py-3 font-mono text-mono-sm text-right">{s.updatedCount}</td>
                    <td className="px-4 py-3 font-mono text-mono-sm text-right">{s.archivedCount}</td>
                    <td className="px-4 py-3 font-mono text-mono-sm text-right">{s.skippedSampleCount}</td>
                    <td className="px-4 py-3 font-body text-body-sm text-light-on-surface-variant">
                      {s.triggeredByEmail}
                    </td>
                  </tr>
                ))}
                {syncRuns.length === 0 && (
                  <tr>
                    <td colSpan={7} className="p-8 text-center font-body text-body-sm text-light-on-surface-variant">
                      No data sync runs recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Edit User Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 bg-light-on-surface/50 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleSaveUser(e)}
            className="bg-light-surface border border-light-outline-variant rounded-md max-w-md w-full p-6 flex flex-col gap-4 shadow-xl"
          >
            <header className="border-b border-light-outline-variant pb-3">
              <h3 className="font-headline text-title-lg">Edit Team Permissions</h3>
              <p className="font-mono text-mono-sm text-light-on-surface-variant">{editingUser.email}</p>
            </header>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-sm">CRM Role</span>
              <select
                value={roleDraft}
                onChange={(e) => setRoleDraft(e.target.value as UserRole)}
                className="rounded border border-light-outline-variant px-3 py-2 text-body-md"
              >
                <option value="Admin">Admin (Full access, Data sync, Rules, Audit)</option>
                <option value="Manager">Manager (View all clients, Reports, Call logs)</option>
                <option value="Salesperson">Salesperson (Assigned clients &amp; Call logs)</option>
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-sm">Assigned Account Owner Name</span>
              <input
                type="text"
                required
                value={ownerNameDraft}
                onChange={(e) => setOwnerNameDraft(e.target.value)}
                className="rounded border border-light-outline-variant px-3 py-2 text-body-md"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-sm">Account Status</span>
              <select
                value={statusDraft}
                onChange={(e) => setStatusDraft(e.target.value as UserStatus)}
                className="rounded border border-light-outline-variant px-3 py-2 text-body-md"
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </label>

            <footer className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="px-3.5 py-1.5 rounded border border-light-outline-variant font-label text-label-md"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-1.5 rounded bg-brand-navy text-on-brand-navy font-label text-label-md"
              >
                {saving ? 'Saving...' : 'Save Role'}
              </button>
            </footer>
          </form>
        </div>
      )}
    </AppShell>
  );
};
