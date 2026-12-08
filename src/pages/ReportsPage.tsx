import React, { useMemo, useState } from 'react';
import { AppShell } from '../components/AppShell';
import { TierBadge } from '../components/Badges';
import { useCrm } from '../context/CrmContext';
import { addDaysIso } from '../shared/crmRules';
import { TierCode } from '../types/crm';

export const ReportsPage: React.FC = () => {
  const { clients, callLogs, settings, todayIso, exportCsvReport } = useCrm();
  const [dateFrom, setDateFrom] = useState(addDaysIso(todayIso, -30));
  const [dateTo, setDateTo] = useState(todayIso);

  const activeClients = useMemo(() => clients.filter((c) => !c.archived), [clients]);
  const thirtyDaysAgo = useMemo(() => addDaysIso(todayIso, -30), [todayIso]);

  const logsInRange = useMemo(
    () =>
      callLogs.filter(
        (l) => (!dateFrom || l.callDate >= dateFrom) && (!dateTo || l.callDate <= dateTo)
      ),
    [callLogs, dateFrom, dateTo]
  );

  const tierStats = useMemo(() => {
    return (['A', 'B', 'C'] as TierCode[]).map((tier) => {
      const group = activeClients.filter((c) => c.tier === tier);
      const contacted30d = group.filter(
        (c) => c.lastContactDate && c.lastContactDate >= thirtyDaysAgo
      ).length;
      const overdue = group.filter((c) => c.status === 'OVERDUE').length;
      const noDate = group.filter((c) => c.status === 'NO DATE').length;
      const exceeded = group.filter((c) => c.cadenceCheck === 'EXCEEDED').length;
      const compliant = group.filter((c) => c.cadenceCheck === 'OK').length;
      const compliancePct = group.length ? Math.round((compliant / group.length) * 100) : 0;

      return {
        tier,
        maxDays: settings.tierCadenceDays[tier],
        total: group.length,
        contacted30d,
        overdue,
        noDate,
        exceeded,
        compliancePct,
      };
    });
  }, [activeClients, settings.tierCadenceDays, thirtyDaysAgo]);

  const ownerStats = useMemo(() => {
    const map = new Map<string, typeof activeClients>();
    activeClients.forEach((c) => {
      const k = c.owner || 'Unassigned';
      const arr = map.get(k) ?? [];
      arr.push(c);
      map.set(k, arr);
    });

    return Array.from(map.entries())
      .map(([owner, list]) => ({
        owner,
        total: list.length,
        contacted30d: list.filter(
          (c) => c.lastContactDate && c.lastContactDate >= thirtyDaysAgo
        ).length,
        callsLogged: logsInRange.filter((l) => l.owner === owner).length,
        overdue: list.filter((c) => c.status === 'OVERDUE').length,
        noDate: list.filter((c) => c.status === 'NO DATE').length,
        neverContacted: list.filter((c) => c.cadenceCheck === 'NEVER CONTACTED').length,
      }))
      .sort((a, b) => b.total - a.total);
  }, [activeClients, logsInRange, thirtyDaysAgo]);

  const headerRight = (
    <button
      type="button"
      onClick={() => void exportCsvReport(activeClients, 'vvk-analytics-report')}
      disabled={activeClients.length === 0}
      className="inline-flex items-center gap-2 px-3.5 py-2 rounded bg-brand-navy text-on-brand-navy font-label text-label-md hover:bg-brand-navy-muted disabled:opacity-50"
    >
      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
        download
      </span>
      <span>Export Full CSV</span>
    </button>
  );

  return (
    <AppShell title="Reports & Analytics" headerRight={headerRight}>
      {/* Date Filter Bar */}
      <section className="bg-light-surface border border-light-outline-variant rounded-md p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-label text-label-md text-light-on-surface">
            Activity Period (Call Logs):
          </span>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="rounded border border-light-outline-variant px-2.5 py-1.5 font-mono text-mono-sm"
          />
          <span className="font-body text-body-sm text-light-on-surface-variant">to</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="rounded border border-light-outline-variant px-2.5 py-1.5 font-mono text-mono-sm"
          />
        </div>
        <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
          {logsInRange.length} calls logged in selected window
        </span>
      </section>

      {/* Tier Compliance Report */}
      <section className="bg-light-surface border border-light-outline-variant rounded-md overflow-hidden">
        <header className="px-5 py-4 border-b border-light-outline-variant">
          <h2 className="font-headline text-headline-sm text-light-on-surface">
            Client Tier Compliance &amp; 30-Day Contact Coverage
          </h2>
        </header>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th className="px-4 py-2.5 font-label text-label-md">Client Tier</th>
                <th className="px-4 py-2.5 font-label text-label-md text-right">Contact Frequency Limit</th>
                <th className="px-4 py-2.5 font-label text-label-md text-right">Total Clients</th>
                <th className="px-4 py-2.5 font-label text-label-md text-right">Contacted (30d)</th>
                <th className="px-4 py-2.5 font-label text-label-md text-right text-light-error">Overdue</th>
                <th className="px-4 py-2.5 font-label text-label-md text-right">No Date</th>
                <th className="px-4 py-2.5 font-label text-label-md text-right text-light-error">Frequency Exceeded</th>
                <th className="px-4 py-2.5 font-label text-label-md text-right">On-Schedule Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {tierStats.map((t) => (
                <tr key={t.tier}>
                  <td className="px-4 py-3">
                    <TierBadge tier={t.tier} />
                  </td>
                  <td className="px-4 py-3 font-mono text-mono-sm text-right">{t.maxDays}d</td>
                  <td className="px-4 py-3 font-mono text-mono-sm text-right">{t.total}</td>
                  <td className="px-4 py-3 font-mono text-mono-sm text-right text-success">
                    {t.contacted30d}
                  </td>
                  <td className="px-4 py-3 font-mono text-mono-sm text-right text-light-error">
                    {t.overdue}
                  </td>
                  <td className="px-4 py-3 font-mono text-mono-sm text-right">{t.noDate}</td>
                  <td className="px-4 py-3 font-mono text-mono-sm text-right text-light-error">
                    {t.exceeded}
                  </td>
                  <td className="px-4 py-3 font-mono text-mono-sm text-right font-semibold">
                    {t.compliancePct}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Owner Performance Report */}
      <section className="bg-light-surface border border-light-outline-variant rounded-md overflow-hidden">
        <header className="px-5 py-4 border-b border-light-outline-variant">
          <h2 className="font-headline text-headline-sm text-light-on-surface">
            Account Owner Activity &amp; Accountability
          </h2>
        </header>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th className="px-4 py-2.5 font-label text-label-md">Account Owner</th>
                <th className="px-4 py-2.5 font-label text-label-md text-right">Assigned Clients</th>
                <th className="px-4 py-2.5 font-label text-label-md text-right">Contacted (30d)</th>
                <th className="px-4 py-2.5 font-label text-label-md text-right">Calls Logged</th>
                <th className="px-4 py-2.5 font-label text-label-md text-right text-light-error">Overdue</th>
                <th className="px-4 py-2.5 font-label text-label-md text-right">No Date</th>
                <th className="px-4 py-2.5 font-label text-label-md text-right">Never Contacted</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {ownerStats.map((o) => (
                <tr key={o.owner}>
                  <td className="px-4 py-3 font-label text-label-md">{o.owner}</td>
                  <td className="px-4 py-3 font-mono text-mono-sm text-right">{o.total}</td>
                  <td className="px-4 py-3 font-mono text-mono-sm text-right text-success">
                    {o.contacted30d}
                  </td>
                  <td className="px-4 py-3 font-mono text-mono-sm text-right font-semibold">
                    {o.callsLogged}
                  </td>
                  <td className="px-4 py-3 font-mono text-mono-sm text-right text-light-error">
                    {o.overdue}
                  </td>
                  <td className="px-4 py-3 font-mono text-mono-sm text-right">{o.noDate}</td>
                  <td className="px-4 py-3 font-mono text-mono-sm text-right">{o.neverContacted}</td>
                </tr>
              ))}
              {ownerStats.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center font-body text-body-md text-light-on-surface-variant">
                    No account owner data available yet.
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
