import React, { useEffect, useMemo, useState } from 'react';
import { AppShell } from '../components/AppShell';
import { CadenceBadge, StatusBadge, TierBadge } from '../components/Badges';
import { useCrm } from '../context/CrmContext';
import { formatInr, formatIstShortDate } from '../shared/crmRules';

export const ClientProfilePage: React.FC = () => {
  const { clients, selectedClientId, callLogs, navigate, updateClientNotes } = useCrm();

  const client = useMemo(
    () => clients.find((c) => c.clientId === selectedClientId) || clients[0],
    [clients, selectedClientId]
  );

  const clientIndex = useMemo(
    () => clients.findIndex((c) => c.clientId === client?.clientId),
    [clients, client?.clientId]
  );

  const displayRefNumber = client
    ? (client.sr && client.sr.trim()) || (clientIndex >= 0 ? `${clientIndex + 1}` : '1')
    : '—';

  const [notesDraft, setNotesDraft] = useState(client?.notes ?? '');
  const [savingNotes, setSavingNotes] = useState(false);

  useEffect(() => {
    setNotesDraft(client?.notes ?? '');
  }, [client?.clientId, client?.notes]);

  const clientLogs = useMemo(
    () => (client ? callLogs.filter((l) => l.clientId === client.clientId) : []),
    [callLogs, client]
  );

  const handleSaveNotes = async () => {
    if (!client) return;
    setSavingNotes(true);
    try {
      await updateClientNotes(client.clientId, notesDraft);
    } finally {
      setSavingNotes(false);
    }
  };

  if (!client) {
    return (
      <AppShell
        title="Client Profile"
        breadcrumbBack={{ label: 'Client Master', route: 'client-master' }}
      >
        <div className="bg-light-surface border border-light-outline-variant rounded-md p-8 text-center">
          <p className="font-body text-body-md text-light-on-surface-variant">
            Select a client from Client Master or Daily Call List to view their full profile.
          </p>
        </div>
      </AppShell>
    );
  }

  const headerRight = (
    <button
      type="button"
      onClick={() => navigate('log-interaction', client.clientId)}
      className="inline-flex items-center gap-2 px-3.5 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-brand-navy whitespace-nowrap"
    >
      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
        add_call
      </span>
      <span>Log Interaction</span>
    </button>
  );

  return (
    <AppShell
      title={client.clientName}
      breadcrumbBack={{ label: 'Client Master', route: 'client-master' }}
      headerRight={headerRight}
      maxWidthClass="max-w-5xl"
    >
      {/* Profile Status & Frequency Bar */}
      <section className="bg-light-surface border border-light-outline-variant rounded-md p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <TierBadge tier={client.tier} />
          <StatusBadge status={client.status} />
          <CadenceBadge cadence={client.cadenceCheck} />
          {client.callListNumber && (
            <span className="font-mono text-label-sm text-brand-navy">
              · Priority Queue #{client.callListNumber}
            </span>
          )}
          {client.archived && (
            <span className="font-label text-label-sm text-light-on-surface-variant">
              · Archived Account
            </span>
          )}
        </div>
        <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
          {client.daysSinceContact === null
            ? 'Never contacted'
            : `${client.daysSinceContact} days since last contact (Target: ${client.tierMaxDays}d)`}
        </span>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Client Information */}
        <section className="bg-light-surface border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
          <header className="flex items-center justify-between pb-3 border-b border-light-outline-variant">
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              Client Information
            </h2>
            <span className="inline-flex items-center gap-1 font-label text-label-sm text-light-on-surface-variant">
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                lock
              </span>
              Synced Read-only
            </span>
          </header>

          <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
            <div>
              <dt className="font-label text-label-sm text-light-on-surface-variant">Reference #</dt>
              <dd className="font-mono text-mono-sm text-light-on-surface">{displayRefNumber}</dd>
            </div>
            <div>
              <dt className="font-label text-label-sm text-light-on-surface-variant">Client Tier</dt>
              <dd className="font-body text-body-md text-light-on-surface">Tier {client.tier}</dd>
            </div>
            <div>
              <dt className="font-label text-label-sm text-light-on-surface-variant">Account Owner</dt>
              <dd className="font-body text-body-md text-light-on-surface">{client.owner}</dd>
            </div>
            <div>
              <dt className="font-label text-label-sm text-light-on-surface-variant">Contact Person</dt>
              <dd className="font-body text-body-md text-light-on-surface">{client.contactPerson || '—'}</dd>
            </div>
            <div>
              <dt className="font-label text-label-sm text-light-on-surface-variant">Phone / WhatsApp</dt>
              <dd className="font-mono text-mono-sm text-light-on-surface">{client.phone || '—'}</dd>
            </div>
            <div>
              <dt className="font-label text-label-sm text-light-on-surface-variant">Location</dt>
              <dd className="font-body text-body-md text-light-on-surface">{client.cityState || '—'}</dd>
            </div>
            <div>
              <dt className="font-label text-label-sm text-light-on-surface-variant">Client Type</dt>
              <dd className="font-body text-body-md text-light-on-surface">{client.clientType}</dd>
            </div>
            <div>
              <dt className="font-label text-label-sm text-light-on-surface-variant">Last Order Details</dt>
              <dd className="font-mono text-mono-sm text-light-on-surface tabular-nums">
                {formatIstShortDate(client.lastOrderDate)} · {formatInr(client.lastOrderValue)}
              </dd>
            </div>
          </dl>
        </section>

        {/* Follow-up Management */}
        <section className="bg-light-surface border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
          <header className="flex items-center justify-between pb-3 border-b border-light-outline-variant">
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              Follow-up Management
            </h2>
            <span className="font-label text-label-sm text-info">Active Schedule</span>
          </header>

          <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
            <div>
              <dt className="font-label text-label-sm text-light-on-surface-variant">Last Contact</dt>
              <dd className="font-mono text-mono-sm text-light-on-surface">
                {formatIstShortDate(client.lastContactDate)}
              </dd>
            </div>
            <div>
              <dt className="font-label text-label-sm text-light-on-surface-variant">Last Outcome</dt>
              <dd className="font-body text-body-md text-light-on-surface">
                {client.lastCallOutcome || 'Never contacted'}
              </dd>
            </div>
            <div>
              <dt className="font-label text-label-sm text-light-on-surface-variant">Suggested Follow-up</dt>
              <dd className="font-mono text-mono-sm text-light-on-surface">
                {formatIstShortDate(client.suggestedFollowUpDate)}
              </dd>
            </div>
            <div>
              <dt className="font-label text-label-sm text-light-on-surface-variant">Next Follow-up</dt>
              <dd className="font-mono text-mono-sm font-semibold text-brand-navy">
                {formatIstShortDate(client.nextFollowUpDate)}
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="font-label text-label-sm text-light-on-surface-variant">Next Action</dt>
              <dd className="font-body text-body-md text-light-on-surface">
                {client.nextAction || '—'}
              </dd>
            </div>
          </dl>

          <div className="pt-3 border-t border-light-outline-variant flex flex-col gap-2">
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-light-on-surface">
                Account Notes
              </span>
              <textarea
                rows={3}
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                placeholder="Record long-term client preferences, fabric specs, or payment notes..."
                className="w-full rounded border border-light-outline-variant bg-light-surface px-3 py-2 text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary"
              />
            </label>
            <div className="flex justify-end">
              <button
                type="button"
                disabled={savingNotes || notesDraft === client.notes}
                onClick={() => void handleSaveNotes()}
                className="px-3.5 py-1.5 rounded bg-brand-navy text-on-brand-navy font-label text-label-md disabled:opacity-50"
              >
                {savingNotes ? 'Saving...' : 'Save Notes'}
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Chronological Interaction History */}
      <section className="bg-light-surface border border-light-outline-variant rounded-md overflow-hidden">
        <header className="px-5 py-4 border-b border-light-outline-variant flex items-center justify-between">
          <div>
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              Interaction History ({clientLogs.length})
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Complete chronological record of calls, meetings, and client follow-ups
            </p>
          </div>
        </header>

        <div className="divide-y divide-light-outline-variant">
          {clientLogs.map((log) => (
            <article key={log.logId} className="p-4 flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-light-surface-container font-label text-label-sm text-light-on-surface">
                    {log.callType}
                  </span>
                  <span className="font-label text-label-md text-brand-navy">{log.outcome}</span>
                </div>
                <span className="font-mono text-mono-sm text-light-on-surface-variant">
                  {log.callTimestampIst} · {log.createdByEmail}
                </span>
              </div>
              <p className="font-body text-body-md text-light-on-surface">{log.discussionSummary}</p>
              <div className="flex flex-wrap items-center gap-4 font-body text-body-sm text-light-on-surface-variant">
                <span>
                  <strong className="font-label text-light-on-surface">Next Action:</strong>{' '}
                  {log.nextAction}
                </span>
                <span>
                  <strong className="font-label text-light-on-surface">Next Follow-up:</strong>{' '}
                  {formatIstShortDate(log.nextFollowUpDate)}
                </span>
              </div>
            </article>
          ))}
          {clientLogs.length === 0 && (
            <div className="p-8 text-center font-body text-body-md text-light-on-surface-variant">
              No interactions logged for this client yet.
            </div>
          )}
        </div>
      </section>
    </AppShell>
  );
};
