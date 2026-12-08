import React, { useMemo, useState } from 'react';
import { AppShell } from '../components/AppShell';
import { CadenceBadge, StatusBadge, TierBadge } from '../components/Badges';
import { useCrm } from '../context/CrmContext';
import { diffDaysIso, formatIstShortDate } from '../shared/crmRules';
import { ClientViewModel, QualifyingCondition, TierCode } from '../types/crm';

type QueueFilterTab = 'ALL' | QualifyingCondition;

export const DailyCallListPage: React.FC = () => {
  const { callListQueue, todayIso, navigate } = useCrm();
  const [selectedOwner, setSelectedOwner] = useState<string>('ALL');
  const [selectedTier, setSelectedTier] = useState<'ALL' | TierCode>('ALL');
  const [search, setSearch] = useState<string>('');
  const [activeTab, setActiveTab] = useState<QueueFilterTab>('ALL');

  const owners = useMemo(() => {
    const set = new Set<string>();
    callListQueue.forEach((c) => {
      if (c.owner) set.add(c.owner);
    });
    return Array.from(set).sort();
  }, [callListQueue]);

  const baseFiltered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return callListQueue.filter((c) => {
      if (selectedOwner !== 'ALL' && c.owner !== selectedOwner) return false;
      if (selectedTier !== 'ALL' && c.tier !== selectedTier) return false;
      if (q) {
        const hay = `${c.callListNumber ?? ''} ${c.clientName} ${c.contactPerson} ${c.phone} ${c.cityState} ${c.sr}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [callListQueue, selectedOwner, selectedTier, search]);

  const tabCounts = useMemo(
    () => ({
      ALL: baseFiltered.length,
      OVERDUE: baseFiltered.filter((c) => c.qualifyingReasons.includes('OVERDUE')).length,
      'DUE TODAY': baseFiltered.filter((c) => c.qualifyingReasons.includes('DUE TODAY')).length,
      'NO DATE': baseFiltered.filter((c) => c.qualifyingReasons.includes('NO DATE')).length,
      'NEVER CONTACTED': baseFiltered.filter((c) => c.qualifyingReasons.includes('NEVER CONTACTED')).length,
      EXCEEDED: baseFiltered.filter((c) => c.qualifyingReasons.includes('EXCEEDED')).length,
    }),
    [baseFiltered]
  );

  const visibleRows = useMemo(() => {
    if (activeTab === 'ALL') return baseFiltered;
    return baseFiltered.filter((c) => c.qualifyingReasons.includes(activeTab));
  }, [baseFiltered, activeTab]);

  const renderDueDetail = (c: ClientViewModel) => {
    if (c.status === 'OVERDUE' && c.nextFollowUpDate) {
      const late = diffDaysIso(c.nextFollowUpDate, todayIso) ?? 1;
      return (
        <span className="font-mono text-mono-sm text-light-error tabular-nums whitespace-nowrap">
          {formatIstShortDate(c.nextFollowUpDate)} ({late}d late)
        </span>
      );
    }
    if (c.status === 'DUE TODAY') {
      return (
        <span className="font-mono text-mono-sm text-warning tabular-nums whitespace-nowrap">
          {formatIstShortDate(c.nextFollowUpDate)} (Today)
        </span>
      );
    }
    if (c.status === 'NO DATE') {
      return (
        <span className="font-mono text-mono-sm text-light-on-surface-variant whitespace-nowrap">
          No date set
        </span>
      );
    }
    return (
      <span className="font-mono text-mono-sm text-light-on-surface tabular-nums whitespace-nowrap">
        {formatIstShortDate(c.nextFollowUpDate)}
      </span>
    );
  };

  const tabs: { key: QueueFilterTab; label: string; badgeClass: string }[] = [
    { key: 'ALL', label: 'All Priority Calls', badgeClass: 'bg-brand-navy text-on-brand-navy' },
    { key: 'OVERDUE', label: 'Overdue', badgeClass: 'bg-light-error-container text-light-on-error-container' },
    { key: 'DUE TODAY', label: 'Due Today', badgeClass: 'bg-warning-container text-on-warning-container' },
    { key: 'NO DATE', label: 'No Date', badgeClass: 'bg-light-surface-container text-light-on-surface-variant' },
    { key: 'NEVER CONTACTED', label: 'Never Contacted', badgeClass: 'bg-light-surface-container text-light-on-surface-variant' },
    { key: 'EXCEEDED', label: 'Frequency Exceeded', badgeClass: 'bg-light-error-container text-light-on-error-container' },
  ];

  const headerRight = (
    <button
      type="button"
      onClick={() => navigate('log-interaction')}
      className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-brand-navy transition-colors whitespace-nowrap"
    >
      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
        call
      </span>
      <span>Log Interaction</span>
    </button>
  );

  return (
    <AppShell title="Daily Call List" headerRight={headerRight}>
      {/* Filters Bar */}
      <section className="bg-light-surface border border-light-outline-variant rounded-md p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="relative flex items-center">
          <span className="material-symbols-outlined text-[18px] text-light-on-surface-variant absolute left-3 pointer-events-none">
            search
          </span>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search clients by name, contact, phone or location"
            className="w-full rounded border border-light-outline-variant bg-light-surface pl-9 pr-3 py-2 text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary"
          />
        </label>

        <select
          aria-label="Filter by Account Owner"
          value={selectedOwner}
          onChange={(e) => setSelectedOwner(e.target.value)}
          className="rounded border border-light-outline-variant bg-light-surface px-3 py-2 text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary"
        >
          <option value="ALL">All Account Owners ({owners.length})</option>
          {owners.map((owner) => (
            <option key={owner} value={owner}>
              {owner}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by Client Tier"
          value={selectedTier}
          onChange={(e) => setSelectedTier(e.target.value as 'ALL' | TierCode)}
          className="rounded border border-light-outline-variant bg-light-surface px-3 py-2 text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary"
        >
          <option value="ALL">All Client Tiers</option>
          <option value="A">Tier A</option>
          <option value="B">Tier B</option>
          <option value="C">Tier C</option>
        </select>
      </section>

      {/* Deduplicated Queue Card */}
      <div className="bg-light-surface border border-light-outline-variant rounded-md overflow-hidden">
        <div
          role="tablist"
          aria-label="Daily call queues"
          className="flex overflow-x-auto border-b border-light-outline-variant px-2 bg-light-surface"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.key;
            const count = tabCounts[tab.key];
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex items-center gap-2 px-4 py-3 border-b-2 font-label text-label-md whitespace-nowrap transition-colors ${
                  active
                    ? 'border-light-primary text-light-primary'
                    : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                <span>{tab.label}</span>
                <span className={`px-1.5 py-0.5 rounded font-mono text-label-sm tabular-nums ${tab.badgeClass}`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="w-full overflow-x-auto">
          {visibleRows.length > 0 ? (
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="px-3 py-2.5 font-label text-label-md text-light-on-surface-variant">#</th>
                  <th className="px-3 py-2.5 font-label text-label-md text-light-on-surface-variant">Client &amp; Contact</th>
                  <th className="px-3 py-2.5 font-label text-label-md text-light-on-surface-variant">Client Tier</th>
                  <th className="px-3 py-2.5 font-label text-label-md text-light-on-surface-variant">Account Owner</th>
                  <th className="px-3 py-2.5 font-label text-label-md text-light-on-surface">Last Contact</th>
                  <th className="px-3 py-2.5 font-label text-label-md text-light-on-surface">Next Action</th>
                  <th className="px-3 py-2.5 font-label text-label-md text-light-on-surface">Next Follow-up</th>
                  <th className="px-3 py-2.5 font-label text-label-md text-light-on-surface">Follow-up Status &amp; Frequency</th>
                  <th className="px-3 py-2.5 font-label text-label-md text-light-on-surface text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {visibleRows.map((client) => (
                  <tr key={client.clientId} className="hover:bg-light-surface-container-low/50 transition-colors">
                    <td className="px-3 py-3 font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                      #{client.callListNumber}
                    </td>
                    <td className="px-3 py-3">
                      <button
                        type="button"
                        onClick={() => navigate('client-profile', client.clientId)}
                        className="text-left font-label text-label-lg text-light-on-surface hover:text-accent-blue hover:underline"
                      >
                        {client.clientName}
                      </button>
                      <div className="font-mono text-mono-sm text-light-on-surface-variant">
                        {client.contactPerson || '—'} · {client.phone || 'No phone'}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <TierBadge tier={client.tier} />
                    </td>
                    <td className="px-3 py-3 font-body text-body-md text-light-on-surface-variant whitespace-nowrap">
                      {client.owner}
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-mono text-mono-sm text-light-on-surface tabular-nums">
                        {formatIstShortDate(client.lastContactDate)}
                      </div>
                      <div className="font-body text-body-sm text-light-on-surface-variant truncate max-w-[180px]">
                        {client.lastCallOutcome || 'Never contacted'}
                      </div>
                    </td>
                    <td className="px-3 py-3 font-body text-body-sm text-light-on-surface max-w-xs">
                      {client.nextAction || '—'}
                    </td>
                    <td className="px-3 py-3">{renderDueDetail(client)}</td>
                    <td className="px-3 py-3">
                      <div className="flex flex-col gap-1 items-start">
                        <StatusBadge status={client.status} />
                        <CadenceBadge cadence={client.cadenceCheck} />
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => navigate('log-interaction', client.clientId)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-brand-navy"
                      >
                        {client.cadenceCheck === 'NEVER CONTACTED' ? 'Initial Call' : 'Log Call'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="p-8 text-center flex flex-col items-center gap-2">
              <p className="font-body text-body-md text-light-on-surface-variant">
                No clients in your daily follow-up queue match these filters.
              </p>
              {(selectedOwner !== 'ALL' || selectedTier !== 'ALL' || search) && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedOwner('ALL');
                    setSelectedTier('ALL');
                    setSearch('');
                    setActiveTab('ALL');
                  }}
                  className="font-label text-label-md text-accent-blue hover:underline"
                >
                  Reset Filters
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
};
