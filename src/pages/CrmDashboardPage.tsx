import React, { useMemo } from 'react';
import { AppShell } from '../components/AppShell';
import { CadenceBadge, StatusBadge, TierBadge } from '../components/Badges';
import { useCrm } from '../context/CrmContext';
import { addDaysIso, formatIstShortDate } from '../shared/crmRules';
import { TierCode } from '../types/crm';

export const CrmDashboardPage: React.FC = () => {
  const {
    currentUser,
    clients,
    callListQueue,
    settings,
    todayIso,
    navigate,
    exportCsvReport,
  } = useCrm();

  const activeClients = useMemo(() => clients.filter((c) => !c.archived), [clients]);
  const totalClients = activeClients.length;

  const thirtyDaysAgoIso = useMemo(() => addDaysIso(todayIso, -30), [todayIso]);

  const metrics = useMemo(() => {
    const startupDone = activeClients.filter((c) => Boolean(c.lastContactDate)).length;
    const startupPct = totalClients > 0 ? Math.round((startupDone / totalClients) * 100) : 0;
    const neverContacted = activeClients.filter((c) => c.cadenceCheck === 'NEVER CONTACTED').length;
    const noDate = activeClients.filter((c) => c.status === 'NO DATE').length;
    const overdue = activeClients.filter((c) => c.status === 'OVERDUE').length;
    const dueToday = activeClients.filter((c) => c.status === 'DUE TODAY').length;
    const thisWeek = activeClients.filter((c) => c.status === 'THIS WEEK').length;
    const upcoming = activeClients.filter((c) => c.status === 'UPCOMING').length;
    const cadenceExceeded = activeClients.filter((c) => c.cadenceCheck === 'EXCEEDED').length;

    return {
      startupDone,
      startupPct,
      neverContacted,
      noDate,
      overdue,
      dueToday,
      thisWeek,
      upcoming,
      cadenceExceeded,
    };
  }, [activeClients, totalClients]);

  const tierBreakdown = useMemo(() => {
    const tiers: { tier: TierCode }[] = [{ tier: 'A' }, { tier: 'B' }, { tier: 'C' }];
    return tiers.map(({ tier }) => {
      const group = activeClients.filter((c) => c.tier === tier);
      const contacted30d = group.filter(
        (c) => c.lastContactDate && c.lastContactDate >= thirtyDaysAgoIso
      ).length;
      const overdue = group.filter((c) => c.status === 'OVERDUE').length;
      const noDate = group.filter((c) => c.status === 'NO DATE').length;
      const gapExceeded = group.filter((c) => c.cadenceCheck === 'EXCEEDED').length;
      return {
        tier,
        maxDays: settings.tierCadenceDays[tier],
        total: group.length,
        contacted30d,
        overdue,
        noDate,
        gapExceeded,
      };
    });
  }, [activeClients, settings.tierCadenceDays, thirtyDaysAgoIso]);

  const ownerBreakdown = useMemo(() => {
    const map = new Map<string, typeof activeClients>();
    for (const c of activeClients) {
      const key = c.owner || 'Unassigned';
      const arr = map.get(key) ?? [];
      arr.push(c);
      map.set(key, arr);
    }
    return Array.from(map.entries())
      .map(([owner, list]) => ({
        owner,
        total: list.length,
        contacted30d: list.filter(
          (c) => c.lastContactDate && c.lastContactDate >= thirtyDaysAgoIso
        ).length,
        overdue: list.filter((c) => c.status === 'OVERDUE').length,
        noDate: list.filter((c) => c.status === 'NO DATE').length,
        neverContacted: list.filter((c) => c.cadenceCheck === 'NEVER CONTACTED').length,
      }))
      .sort((a, b) => b.total - a.total);
  }, [activeClients, thirtyDaysAgoIso]);

  const outcomeCounts = useMemo(() => {
    return settings.outcomeRules.map((rule) => ({
      outcome: rule.outcome,
      count: activeClients.filter(
        (c) => c.lastCallOutcome.toLowerCase() === rule.outcome.toLowerCase()
      ).length,
    }));
  }, [activeClients, settings.outcomeRules]);

  const headerRight = (
    <>
      <button
        type="button"
        onClick={() => navigate('settings')}
        className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded border font-label text-label-sm whitespace-nowrap ${
          settings.lastSyncStatus === 'success'
            ? 'border-light-outline-variant bg-light-surface text-success'
            : 'border-light-outline-variant bg-light-surface text-light-on-surface-variant'
        }`}
      >
        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
          sync
        </span>
        <span>
          {settings.lastSyncAt ? `Data Synced · ${settings.lastSyncAt}` : 'Connect Data Source'}
        </span>
      </button>
      <button
        type="button"
        onClick={() => void exportCsvReport(activeClients, 'vvk-dashboard-clients')}
        disabled={activeClients.length === 0}
        className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded border border-light-outline-variant bg-light-surface text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low disabled:opacity-50 whitespace-nowrap"
      >
        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
          download
        </span>
        <span>Export CSV</span>
      </button>
      <button
        type="button"
        onClick={() => navigate('log-interaction')}
        disabled={activeClients.length === 0}
        className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-md sm:text-label-lg hover:bg-brand-navy disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
      >
        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
          call
        </span>
        <span>Log Interaction</span>
      </button>
    </>
  );

  return (
    <AppShell title="CRM Dashboard" headerRight={headerRight}>
      {/* Empty Onboarding Callout */}
      {clients.length === 0 && (
        <section className="bg-light-surface border border-light-outline-variant rounded-md p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="material-symbols-outlined text-[24px] text-accent-blue shrink-0 mt-0.5">
              hub
            </span>
            <div className="flex flex-col gap-1">
              <h2 className="font-headline text-title-lg text-light-on-surface">
                Connect Your Client Directory
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant">
                {currentUser?.role === 'Admin'
                  ? 'Import your live client directory from Google Sheets or upload a CSV file to preview and activate your CRM portfolio.'
                  : 'No client accounts have been synchronized for your portfolio yet. Ask your Workspace Administrator to synchronize client records and assign your Account Owner name.'}
              </p>
            </div>
          </div>
          {currentUser?.role === 'Admin' && (
            <button
              type="button"
              onClick={() => navigate('settings')}
              className="px-4 py-2 rounded bg-brand-navy text-on-brand-navy font-label text-label-lg hover:bg-brand-navy-muted whitespace-nowrap shrink-0"
            >
              Configure Data Sync
            </button>
          )}
        </section>
      )}

      {/* As-Of Date & Follow-up Status Summary */}
      <section className="flex flex-wrap items-center justify-between gap-3 bg-light-surface border border-light-outline-variant rounded-md px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-[18px] text-brand-navy" aria-hidden="true">
            schedule
          </span>
          <span className="font-label text-label-md text-light-on-surface">
            As of {formatIstShortDate(todayIso)} · India Standard Time
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-4 font-mono text-label-sm tabular-nums">
          <span className="text-light-error">Overdue: {metrics.overdue}</span>
          <span className="text-light-outline-variant" aria-hidden="true">·</span>
          <span className="text-light-on-surface-variant">No Date: {metrics.noDate}</span>
          <span className="text-light-outline-variant" aria-hidden="true">·</span>
          <span className="text-warning">Due Today: {metrics.dueToday}</span>
          <span className="text-light-outline-variant" aria-hidden="true">·</span>
          <span className="text-info">This Week: {metrics.thisWeek}</span>
          <span className="text-light-outline-variant" aria-hidden="true">·</span>
          <span className="text-success">Upcoming: {metrics.upcoming}</span>
        </div>
      </section>

      {/* 8 Executive KPI Cards */}
      <section
        aria-label="Follow-up overview metrics"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch"
      >
        <article className="bg-light-surface border border-light-outline-variant rounded-md p-4 flex flex-col justify-between gap-2">
          <header className="flex items-center justify-between gap-2">
            <h2 className="font-label text-label-md text-light-on-surface-variant">Total Clients</h2>
            <span className="material-symbols-outlined text-[18px] text-light-tertiary" aria-hidden="true">
              groups
            </span>
          </header>
          <div>
            <p className="font-headline text-headline-lg text-light-on-surface tabular-nums">
              {totalClients}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant">Active client accounts</p>
          </div>
        </article>

        <article className="bg-light-surface border border-light-outline-variant rounded-md p-4 flex flex-col justify-between gap-2">
          <header className="flex items-center justify-between gap-2">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              Initial Outreach Done
            </h2>
            <span className="material-symbols-outlined text-[18px] text-success" aria-hidden="true">
              task_alt
            </span>
          </header>
          <div className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between">
              <p className="font-headline text-headline-lg text-light-on-surface tabular-nums">
                {metrics.startupPct}%
              </p>
              <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                {metrics.startupDone}/{totalClients}
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-light-surface-container-high overflow-hidden">
              <div className="h-full bg-success rounded-full" style={{ width: `${metrics.startupPct}%` }} />
            </div>
          </div>
        </article>

        <button
          type="button"
          onClick={() => navigate('daily-call-list')}
          className="text-left bg-light-surface border border-light-outline-variant rounded-md p-4 flex flex-col justify-between gap-2 hover:border-light-error transition-colors"
        >
          <header className="flex items-center justify-between gap-2 w-full">
            <h2 className="font-label text-label-md text-light-error">Overdue Follow-ups</h2>
            <span className="material-symbols-outlined text-[18px] text-light-error" aria-hidden="true">
              warning
            </span>
          </header>
          <div>
            <p className="font-headline text-headline-lg text-light-error tabular-nums">
              {metrics.overdue}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant">Past scheduled follow-up</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate('daily-call-list')}
          className="text-left bg-light-surface border border-light-outline-variant rounded-md p-4 flex flex-col justify-between gap-2 hover:border-warning transition-colors"
        >
          <header className="flex items-center justify-between gap-2 w-full">
            <h2 className="font-label text-label-md text-warning">Due Today</h2>
            <span className="material-symbols-outlined text-[18px] text-warning" aria-hidden="true">
              today
            </span>
          </header>
          <div>
            <p className="font-headline text-headline-lg text-light-on-surface tabular-nums">
              {metrics.dueToday}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant">Scheduled for today</p>
          </div>
        </button>

        <article className="bg-light-surface border border-light-outline-variant rounded-md p-4 flex flex-col justify-between gap-2">
          <header className="flex items-center justify-between gap-2">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              Due Next 7 Days
            </h2>
            <span className="material-symbols-outlined text-[18px] text-info" aria-hidden="true">
              event_upcoming
            </span>
          </header>
          <div>
            <p className="font-headline text-headline-lg text-light-on-surface tabular-nums">
              {metrics.thisWeek}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant">Scheduled this week</p>
          </div>
        </article>

        <button
          type="button"
          onClick={() => navigate('daily-call-list')}
          className="text-left bg-light-surface border border-light-outline-variant rounded-md p-4 flex flex-col justify-between gap-2 hover:border-light-primary transition-colors"
        >
          <header className="flex items-center justify-between gap-2 w-full">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              No Follow-up Date
            </h2>
            <span className="material-symbols-outlined text-[18px] text-light-on-surface-variant" aria-hidden="true">
              event_busy
            </span>
          </header>
          <div>
            <p className="font-headline text-headline-lg text-light-on-surface tabular-nums">
              {metrics.noDate}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant">Requires follow-up date</p>
          </div>
        </button>

        <article className="bg-light-surface border border-light-outline-variant rounded-md p-4 flex flex-col justify-between gap-2">
          <header className="flex items-center justify-between gap-2">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              Never Contacted
            </h2>
            <span className="material-symbols-outlined text-[18px] text-light-on-surface-variant" aria-hidden="true">
              person_off
            </span>
          </header>
          <div>
            <p className="font-headline text-headline-lg text-light-on-surface tabular-nums">
              {metrics.neverContacted}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant">Pending initial call</p>
          </div>
        </article>

        <article className="bg-light-surface border border-light-outline-variant rounded-md p-4 flex flex-col justify-between gap-2">
          <header className="flex items-center justify-between gap-2">
            <h2 className="font-label text-label-md text-light-error">Contact Frequency Exceeded</h2>
            <span className="material-symbols-outlined text-[18px] text-light-error" aria-hidden="true">
              timer_off
            </span>
          </header>
          <div>
            <p className="font-headline text-headline-lg text-light-error tabular-nums">
              {metrics.cadenceExceeded}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Past tier contact interval
            </p>
          </div>
        </article>
      </section>

      {/* Client Tier Overview & Account Owner Performance */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <article className="bg-light-surface border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
          <header className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-headline text-headline-sm text-light-on-surface">
                Client Tier Overview
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                30-day contact coverage, overdue follow-ups &amp; frequency compliance
              </p>
            </div>
            <span className="font-mono text-label-sm text-light-on-surface-variant tabular-nums">
              {totalClients} active
            </span>
          </header>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="border-b border-light-outline-variant">
                <tr>
                  <th className="py-2 font-label text-label-sm text-light-on-surface-variant">Client Tier</th>
                  <th className="py-2 font-label text-label-sm text-light-on-surface-variant text-right">Clients</th>
                  <th className="py-2 font-label text-label-sm text-light-on-surface-variant text-right">30d Contacted</th>
                  <th className="py-2 font-label text-label-sm text-light-error text-right">Overdue</th>
                  <th className="py-2 font-label text-label-sm text-light-on-surface-variant text-right">No Date</th>
                  <th className="py-2 font-label text-label-sm text-light-error text-right">Freq. Exceeded</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {tierBreakdown.map((t) => (
                  <tr key={t.tier}>
                    <td className="py-2.5 pr-2">
                      <TierBadge tier={t.tier} labelSuffix={`${t.maxDays}d`} />
                    </td>
                    <td className="py-2.5 font-mono text-mono-sm text-right tabular-nums">{t.total}</td>
                    <td className="py-2.5 font-mono text-mono-sm text-right tabular-nums text-success">
                      {t.contacted30d}
                    </td>
                    <td className="py-2.5 font-mono text-mono-sm text-right tabular-nums text-light-error">
                      {t.overdue}
                    </td>
                    <td className="py-2.5 font-mono text-mono-sm text-right tabular-nums">{t.noDate}</td>
                    <td className="py-2.5 font-mono text-mono-sm text-right tabular-nums text-light-error">
                      {t.gapExceeded}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>

        <article className="bg-light-surface border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
          <header className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-headline text-headline-sm text-light-on-surface">
                Account Owner Performance
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Portfolio distribution across assigned account owners
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('reports')}
              className="font-label text-label-md text-accent-blue hover:underline whitespace-nowrap"
            >
              Full Report
            </button>
          </header>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="border-b border-light-outline-variant">
                <tr>
                  <th className="py-2 font-label text-label-sm text-light-on-surface-variant">Account Owner</th>
                  <th className="py-2 font-label text-label-sm text-light-on-surface-variant text-right">Clients</th>
                  <th className="py-2 font-label text-label-sm text-light-on-surface-variant text-right">30d</th>
                  <th className="py-2 font-label text-label-sm text-light-error text-right">Overdue</th>
                  <th className="py-2 font-label text-label-sm text-light-on-surface-variant text-right">No Date</th>
                  <th className="py-2 font-label text-label-sm text-light-on-surface-variant text-right">Never</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {ownerBreakdown.map((o) => (
                  <tr key={o.owner}>
                    <td className="py-2.5 pr-2 font-label text-label-md text-light-on-surface">{o.owner}</td>
                    <td className="py-2.5 font-mono text-mono-sm text-right tabular-nums">{o.total}</td>
                    <td className="py-2.5 font-mono text-mono-sm text-right tabular-nums text-success">
                      {o.contacted30d}
                    </td>
                    <td className="py-2.5 font-mono text-mono-sm text-right tabular-nums text-light-error">
                      {o.overdue}
                    </td>
                    <td className="py-2.5 font-mono text-mono-sm text-right tabular-nums">{o.noDate}</td>
                    <td className="py-2.5 font-mono text-mono-sm text-right tabular-nums">{o.neverContacted}</td>
                  </tr>
                ))}
                {ownerBreakdown.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-6 text-center font-body text-body-sm text-light-on-surface-variant">
                      No account owner assignments available yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </article>
      </section>

      {/* Current Client Outcomes */}
      <section className="bg-light-surface border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
        <header className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              Current Client Outcomes
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Distribution of active accounts by their latest recorded call outcome
            </p>
          </div>
        </header>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {outcomeCounts.map((item) => (
            <div
              key={item.outcome}
              className="p-3 rounded bg-light-surface-container-low border border-light-outline-variant flex items-center justify-between gap-3"
            >
              <span className="font-body text-body-sm text-light-on-surface">{item.outcome}</span>
              <span className="font-mono text-mono-sm font-semibold text-brand-navy tabular-nums shrink-0">
                {item.count}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Daily Call List Preview */}
      <section className="bg-light-surface border border-light-outline-variant rounded-md overflow-hidden">
        <header className="px-5 py-4 border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              Daily Call List Preview
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Prioritized queue of overdue, due-today, unscheduled, and frequency-exceeded accounts
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('daily-call-list')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-light-outline-variant text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low whitespace-nowrap"
          >
            <span>View All {callListQueue.length}</span>
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              arrow_forward
            </span>
          </button>
        </header>

        <div className="w-full overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th className="px-4 py-2.5 font-label text-label-md text-light-on-surface-variant">#</th>
                <th className="px-4 py-2.5 font-label text-label-md text-light-on-surface-variant">Client &amp; Location</th>
                <th className="px-4 py-2.5 font-label text-label-md text-light-on-surface-variant">Client Tier</th>
                <th className="px-4 py-2.5 font-label text-label-md text-light-on-surface-variant">Account Owner</th>
                <th className="px-4 py-2.5 font-label text-label-md text-light-on-surface">Follow-up Status</th>
                <th className="px-4 py-2.5 font-label text-label-md text-light-on-surface">Contact Frequency</th>
                <th className="px-4 py-2.5 font-label text-label-md text-light-on-surface">Next Follow-up</th>
                <th className="px-4 py-2.5 font-label text-label-md text-light-on-surface text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {callListQueue.slice(0, 6).map((client) => (
                <tr key={client.clientId} className="hover:bg-light-surface-container-low/60 transition-colors">
                  <td className="px-4 py-3 font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                    #{client.callListNumber}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => navigate('client-profile', client.clientId)}
                      className="text-left font-label text-label-lg text-light-on-surface hover:text-accent-blue hover:underline"
                    >
                      {client.clientName}
                    </button>
                    <div className="font-body text-body-sm text-light-on-surface-variant">
                      {client.cityState || '—'} · {client.contactPerson || '—'}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <TierBadge tier={client.tier} />
                  </td>
                  <td className="px-4 py-3 font-body text-body-md text-light-on-surface-variant whitespace-nowrap">
                    {client.owner}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={client.status} />
                  </td>
                  <td className="px-4 py-3">
                    <CadenceBadge cadence={client.cadenceCheck} />
                  </td>
                  <td className="px-4 py-3 font-mono text-mono-sm tabular-nums whitespace-nowrap">
                    {formatIstShortDate(client.nextFollowUpDate)}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => navigate('log-interaction', client.clientId)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-brand-navy"
                    >
                      Log Call
                    </button>
                  </td>
                </tr>
              ))}
              {callListQueue.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center font-body text-body-md text-light-on-surface-variant">
                    {activeClients.length === 0
                      ? 'Configure your data source in Settings & Sync to populate your Daily Call List.'
                      : 'All overdue, due-today, unscheduled, and frequency-exceeded follow-ups are cleared.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </AppShell>
  );
};
