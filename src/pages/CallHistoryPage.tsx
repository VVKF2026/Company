import React, { useMemo, useState } from 'react';
import { AppShell } from '../components/AppShell';
import { TierBadge } from '../components/Badges';
import { useCrm } from '../context/CrmContext';
import { CALL_TYPES, formatIstShortDate } from '../shared/crmRules';
import { CallLogDoc, CallType } from '../types/crm';

export const CallHistoryPage: React.FC = () => {
  const {
    currentUser,
    callLogs,
    clients,
    settings,
    navigate,
    editCallLog,
    deleteCallLog,
  } = useCrm();

  const [search, setSearch] = useState('');
  const [ownerFilter, setOwnerFilter] = useState('ALL');
  const [outcomeFilter, setOutcomeFilter] = useState('ALL');
  const [callTypeFilter, setCallTypeFilter] = useState('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Admin correction modal state
  const [editingLog, setEditingLog] = useState<CallLogDoc | null>(null);
  const [editCallType, setEditCallType] = useState<CallType>('Follow-up call');
  const [editOutcome, setEditOutcome] = useState('');
  const [editSummary, setEditSummary] = useState('');
  const [editNextAction, setEditNextAction] = useState('');
  const [editNextDate, setEditNextDate] = useState('');
  const [auditReason, setAuditReason] = useState('');
  const [modalMode, setModalMode] = useState<'edit' | 'delete'>('edit');
  const [busy, setBusy] = useState(false);

  const isAdmin = currentUser?.role === 'Admin';

  const owners = useMemo(() => {
    const s = new Set<string>();
    callLogs.forEach((l) => s.add(l.owner));
    clients.forEach((c) => s.add(c.owner));
    return Array.from(s).filter(Boolean).sort();
  }, [callLogs, clients]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return callLogs.filter((l) => {
      if (ownerFilter !== 'ALL' && l.owner !== ownerFilter) return false;
      if (outcomeFilter !== 'ALL' && l.outcome !== outcomeFilter) return false;
      if (callTypeFilter !== 'ALL' && l.callType !== callTypeFilter) return false;
      if (dateFrom && l.callDate < dateFrom) return false;
      if (dateTo && l.callDate > dateTo) return false;
      if (q) {
        const hay = `${l.clientName} ${l.discussionSummary} ${l.nextAction} ${l.owner}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [callLogs, ownerFilter, outcomeFilter, callTypeFilter, dateFrom, dateTo, search]);

  const openEditModal = (log: CallLogDoc, mode: 'edit' | 'delete') => {
    setEditingLog(log);
    setModalMode(mode);
    setEditCallType(log.callType);
    setEditOutcome(log.outcome);
    setEditSummary(log.discussionSummary);
    setEditNextAction(log.nextAction);
    setEditNextDate(log.nextFollowUpDate);
    setAuditReason('');
  };

  const handleConfirmModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLog || !auditReason.trim()) return;
    setBusy(true);
    try {
      if (modalMode === 'edit') {
        await editCallLog(
          editingLog,
          {
            callType: editCallType,
            outcome: editOutcome,
            discussionSummary: editSummary,
            nextAction: editNextAction,
            suggestedFollowUpDate: editingLog.suggestedFollowUpDate,
            nextFollowUpDate: editNextDate,
          },
          auditReason
        );
      } else {
        await deleteCallLog(editingLog, auditReason);
      }
      setEditingLog(null);
    } finally {
      setBusy(false);
    }
  };

  const headerRight = (
    <button
      type="button"
      onClick={() => navigate('log-interaction')}
      className="inline-flex items-center gap-2 px-3.5 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-brand-navy whitespace-nowrap"
    >
      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
        add_call
      </span>
      <span>Log Interaction</span>
    </button>
  );

  return (
    <AppShell title="Call History" headerRight={headerRight}>
      {/* Filters */}
      <section className="bg-light-surface border border-light-outline-variant rounded-md p-4 flex flex-col gap-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <label className="relative flex items-center lg:col-span-2">
            <span className="material-symbols-outlined text-[18px] text-light-on-surface-variant absolute left-3 pointer-events-none">
              search
            </span>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search clients, summary or next action"
              className="w-full rounded border border-light-outline-variant bg-light-surface pl-9 pr-3 py-2 text-body-md text-light-on-surface"
            />
          </label>

          <select
            aria-label="Filter by Account Owner"
            value={ownerFilter}
            onChange={(e) => setOwnerFilter(e.target.value)}
            className="rounded border border-light-outline-variant bg-light-surface px-3 py-2 text-body-md text-light-on-surface"
          >
            <option value="ALL">All Account Owners</option>
            {owners.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by Interaction Type"
            value={callTypeFilter}
            onChange={(e) => setCallTypeFilter(e.target.value)}
            className="rounded border border-light-outline-variant bg-light-surface px-3 py-2 text-body-md text-light-on-surface"
          >
            <option value="ALL">All Interaction Types</option>
            {CALL_TYPES.map((ct) => (
              <option key={ct} value={ct}>
                {ct}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by Outcome"
            value={outcomeFilter}
            onChange={(e) => setOutcomeFilter(e.target.value)}
            className="rounded border border-light-outline-variant bg-light-surface px-3 py-2 text-body-md text-light-on-surface lg:col-span-2"
          >
            <option value="ALL">All Call Outcomes</option>
            {settings.outcomeRules.map((r) => (
              <option key={r.outcome} value={r.outcome}>
                {r.outcome}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 font-label text-label-sm text-light-on-surface-variant">
              <span>From</span>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="rounded border border-light-outline-variant bg-light-surface px-2 py-1 font-mono text-mono-sm text-light-on-surface"
              />
            </label>
            <label className="inline-flex items-center gap-1.5 font-label text-label-sm text-light-on-surface-variant">
              <span>To</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="rounded border border-light-outline-variant bg-light-surface px-2 py-1 font-mono text-mono-sm text-light-on-surface"
              />
            </label>
          </div>
          <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
            {filteredLogs.length} interactions recorded
          </span>
        </div>
      </section>

      {/* Call Log Table */}
      <section className="bg-light-surface border border-light-outline-variant rounded-md overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th className="px-4 py-2.5 font-label text-label-md text-light-on-surface-variant">Date &amp; Time</th>
                <th className="px-4 py-2.5 font-label text-label-md text-light-on-surface-variant">Client</th>
                <th className="px-4 py-2.5 font-label text-label-md text-light-on-surface-variant">Account Owner</th>
                <th className="px-4 py-2.5 font-label text-label-md text-light-on-surface-variant">Interaction Type</th>
                <th className="px-4 py-2.5 font-label text-label-md text-light-on-surface-variant">Outcome</th>
                <th className="px-4 py-2.5 font-label text-label-md text-light-on-surface-variant">Summary &amp; Next Action</th>
                <th className="px-4 py-2.5 font-label text-label-md text-light-on-surface-variant">Next Follow-up</th>
                {isAdmin && (
                  <th className="px-4 py-2.5 font-label text-label-md text-light-on-surface-variant text-right">
                    Admin Actions
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {filteredLogs.map((log) => (
                <tr key={log.logId} className="hover:bg-light-surface-container-low/50">
                  <td className="px-4 py-3 font-mono text-mono-sm text-light-on-surface-variant whitespace-nowrap tabular-nums">
                    <div>{formatIstShortDate(log.callDate)}</div>
                    <div className="text-label-sm">{log.callTimestampIst.split('·')[1] ?? ''}</div>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => navigate('client-profile', log.clientId)}
                      className="text-left font-label text-label-lg text-light-on-surface hover:text-accent-blue hover:underline"
                    >
                      {log.clientName}
                    </button>
                    <div className="mt-0.5">
                      <TierBadge tier={log.tier} />
                    </div>
                  </td>
                  <td className="px-4 py-3 font-body text-body-md text-light-on-surface-variant whitespace-nowrap">
                    {log.owner}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className="px-2 py-0.5 rounded bg-light-surface-container font-label text-label-sm">
                      {log.callType}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-label text-label-md text-brand-navy">
                    {log.outcome}
                  </td>
                  <td className="px-4 py-3 max-w-md">
                    <p className="font-body text-body-sm text-light-on-surface">{log.discussionSummary}</p>
                    <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
                      <strong>Next Action:</strong> {log.nextAction}
                    </p>
                  </td>
                  <td className="px-4 py-3 font-mono text-mono-sm whitespace-nowrap tabular-nums">
                    {formatIstShortDate(log.nextFollowUpDate)}
                  </td>
                  {isAdmin && (
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(log, 'edit')}
                          className="font-label text-label-sm text-accent-blue hover:underline"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(log, 'delete')}
                          className="font-label text-label-sm text-light-error hover:underline"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
              {filteredLogs.length === 0 && (
                <tr>
                  <td
                    colSpan={isAdmin ? 8 : 7}
                    className="px-4 py-10 text-center font-body text-body-md text-light-on-surface-variant"
                  >
                    No historical interactions match these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Admin Correction / Delete Modal */}
      {editingLog && (
        <div className="fixed inset-0 z-50 bg-light-on-surface/50 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleConfirmModal(e)}
            className="bg-light-surface border border-light-outline-variant rounded-md max-w-lg w-full p-6 flex flex-col gap-4 shadow-xl"
          >
            <header className="flex items-center justify-between border-b border-light-outline-variant pb-3">
              <h3 className="font-headline text-title-lg text-light-on-surface">
                {modalMode === 'edit' ? 'Edit Interaction Record' : 'Delete Interaction Record'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingLog(null)}
                className="text-light-on-surface-variant hover:text-light-on-surface"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </header>

            {modalMode === 'edit' ? (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">Interaction Type</span>
                    <select
                      value={editCallType}
                      onChange={(e) => setEditCallType(e.target.value as CallType)}
                      className="rounded border border-light-outline-variant px-2.5 py-1.5 text-body-md"
                    >
                      {CALL_TYPES.map((ct) => (
                        <option key={ct} value={ct}>
                          {ct}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">Next Follow-up</span>
                    <input
                      type="date"
                      value={editNextDate}
                      onChange={(e) => setEditNextDate(e.target.value)}
                      className="rounded border border-light-outline-variant px-2.5 py-1.5 font-mono text-mono-sm"
                    />
                  </label>
                </div>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">Call Outcome</span>
                  <select
                    value={editOutcome}
                    onChange={(e) => setEditOutcome(e.target.value)}
                    className="rounded border border-light-outline-variant px-2.5 py-1.5 text-body-md"
                  >
                    {settings.outcomeRules.map((r) => (
                      <option key={r.outcome} value={r.outcome}>
                        {r.outcome}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">Discussion Summary</span>
                  <textarea
                    rows={3}
                    required
                    value={editSummary}
                    onChange={(e) => setEditSummary(e.target.value)}
                    className="rounded border border-light-outline-variant px-2.5 py-1.5 text-body-md"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">Next Action</span>
                  <input
                    type="text"
                    required
                    value={editNextAction}
                    onChange={(e) => setEditNextAction(e.target.value)}
                    className="rounded border border-light-outline-variant px-2.5 py-1.5 text-body-md"
                  />
                </label>
              </>
            ) : (
              <p className="font-body text-body-md text-light-on-surface">
                Permanently delete this interaction record for{' '}
                <strong>{editingLog.clientName}</strong> on{' '}
                {formatIstShortDate(editingLog.callDate)}? This adjustment is recorded in the Audit Trail.
              </p>
            )}

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-error">
                Audit Reason *
              </span>
              <input
                type="text"
                required
                value={auditReason}
                onChange={(e) => setAuditReason(e.target.value)}
                placeholder="Reason for administrative adjustment..."
                className="rounded border border-light-outline-variant px-2.5 py-1.5 text-body-md"
              />
            </label>

            <footer className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingLog(null)}
                className="px-3.5 py-1.5 rounded border border-light-outline-variant font-label text-label-md"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className={`px-4 py-1.5 rounded font-label text-label-md text-white ${
                  modalMode === 'delete' ? 'bg-light-error' : 'bg-brand-navy'
                }`}
              >
                {busy ? 'Saving...' : modalMode === 'delete' ? 'Delete Record' : 'Save Changes'}
              </button>
            </footer>
          </form>
        </div>
      )}
    </AppShell>
  );
};
