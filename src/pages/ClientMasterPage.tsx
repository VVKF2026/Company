import React, { useMemo, useState } from 'react';
import { AppShell } from '../components/AppShell';
import { CadenceBadge, StatusBadge, TierBadge } from '../components/Badges';
import { useCrm } from '../context/CrmContext';
import { CLIENT_TYPES, formatInr, formatIstShortDate } from '../shared/crmRules';
import { TierCode } from '../types/crm';

type SortField = 'sr' | 'clientName' | 'tier' | 'nextFollowUpDate' | 'daysSinceContact';

const STATUS_FILTER_OPTIONS: { value: string; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'OVERDUE', label: 'Overdue' },
  { value: 'DUE TODAY', label: 'Due Today' },
  { value: 'NO DATE', label: 'No Date' },
  { value: 'THIS WEEK', label: 'This Week' },
  { value: 'UPCOMING', label: 'Upcoming' },
  { value: 'EXCEEDED', label: 'Frequency Exceeded' },
  { value: 'NEVER CONTACTED', label: 'Never Contacted' },
];

export const ClientMasterPage: React.FC = () => {
  const { currentUser, clients, settings, navigate, exportCsvReport } = useCrm();
  const [search, setSearch] = useState('');
  const [tierFilter, setTierFilter] = useState<'ALL' | TierCode>('ALL');
  const [ownerFilter, setOwnerFilter] = useState('ALL');
  const [cityFilter, setCityFilter] = useState('ALL');
  const [clientTypeFilter, setClientTypeFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [showArchived, setShowArchived] = useState(false);

  const [sortField, setSortField] = useState<SortField>('sr');
  const [sortAsc, setSortAsc] = useState(true);
  const [pageSize, setPageSize] = useState(25);
  const [currentPage, setCurrentPage] = useState(1);

  const owners = useMemo(() => {
    const s = new Set<string>();
    clients.forEach((c) => {
      if (c.owner) s.add(c.owner);
    });
    return Array.from(s).sort();
  }, [clients]);

  const cities = useMemo(() => {
    const s = new Set<string>();
    clients.forEach((c) => {
      if (c.cityState) s.add(c.cityState);
    });
    return Array.from(s).sort();
  }, [clients]);

  const clientNaturalOrderMap = useMemo(() => {
    const map = new Map<string, number>();
    clients.forEach((c, idx) => {
      map.set(c.clientId, idx + 1);
    });
    return map;
  }, [clients]);

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = clients.filter((c) => {
      if (!showArchived && c.archived) return false;
      if (tierFilter !== 'ALL' && c.tier !== tierFilter) return false;
      if (ownerFilter !== 'ALL' && c.owner !== ownerFilter) return false;
      if (cityFilter !== 'ALL' && c.cityState !== cityFilter) return false;
      if (clientTypeFilter !== 'ALL' && c.clientType !== clientTypeFilter) return false;
      if (statusFilter !== 'ALL') {
        if (statusFilter === 'EXCEEDED' || statusFilter === 'NEVER CONTACTED') {
          if (c.cadenceCheck !== statusFilter) return false;
        } else if (c.status !== statusFilter) {
          return false;
        }
      }
      if (q) {
        const naturalOrder = clientNaturalOrderMap.get(c.clientId) ?? '';
        const hay = `${naturalOrder} ${c.sr} ${c.clientId} ${c.clientName} ${c.contactPerson} ${c.phone} ${c.cityState} ${c.clientType}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortField === 'sr') {
        const orderA = clientNaturalOrderMap.get(a.clientId) ?? 0;
        const orderB = clientNaturalOrderMap.get(b.clientId) ?? 0;
        cmp = orderA - orderB;
      } else if (sortField === 'clientName') {
        cmp = a.clientName.localeCompare(b.clientName);
      } else if (sortField === 'tier') {
        cmp = a.tier.localeCompare(b.tier);
      } else if (sortField === 'nextFollowUpDate') {
        cmp = (a.nextFollowUpDate || '9999-99-99').localeCompare(
          b.nextFollowUpDate || '9999-99-99'
        );
      } else if (sortField === 'daysSinceContact') {
        cmp = (a.daysSinceContact ?? -1) - (b.daysSinceContact ?? -1);
      }
      return sortAsc ? cmp : -cmp;
    });
  }, [
    clients,
    showArchived,
    tierFilter,
    ownerFilter,
    cityFilter,
    clientTypeFilter,
    statusFilter,
    search,
    sortField,
    sortAsc,
    clientNaturalOrderMap,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredClients.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const pageItems = filteredClients.slice(startIdx, startIdx + pageSize);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc((p) => !p);
    } else {
      setSortField(field);
      setSortAsc(true);
    }
    setCurrentPage(1);
  };

  const headerRight = (
    <>
      <button
        type="button"
        onClick={() => void exportCsvReport(filteredClients, 'vvk-client-directory')}
        disabled={filteredClients.length === 0}
        className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded border border-light-outline-variant bg-light-surface text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low disabled:opacity-50 whitespace-nowrap"
      >
        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
          download
        </span>
        <span>Export CSV</span>
      </button>
      {currentUser?.role === 'Admin' && (
        <button
          type="button"
          onClick={() => navigate('settings')}
          className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded border border-light-outline-variant bg-light-surface text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low whitespace-nowrap"
        >
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
            sync
          </span>
          <span>Sync Data Source</span>
        </button>
      )}
      <button
        type="button"
        onClick={() => navigate('log-interaction')}
        disabled={filteredClients.length === 0}
        className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-brand-navy disabled:opacity-50 transition-colors whitespace-nowrap"
      >
        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
          call
        </span>
        <span>Log Interaction</span>
      </button>
    </>
  );

  return (
    <AppShell title="Client Master" headerRight={headerRight}>
      {/* Filters & Integration Summary */}
      <section className="bg-light-surface border border-light-outline-variant rounded-md p-4 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-light-outline-variant">
          <div className="flex items-center gap-2 font-body text-body-sm text-light-on-surface-variant">
            <span className="material-symbols-outlined text-[16px] text-light-on-surface-variant" aria-hidden="true">
              lock
            </span>
            <span>
              Client Information is synced read-only from your connected directory · Follow-up Management is updated in the CRM
            </span>
          </div>
          <label className="inline-flex items-center gap-2 font-label text-label-md text-light-on-surface cursor-pointer">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => {
                setShowArchived(e.target.checked);
                setCurrentPage(1);
              }}
              className="rounded border-light-outline-variant"
            />
            <span>Show Archived</span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <label className="relative flex items-center lg:col-span-2">
            <span className="material-symbols-outlined text-[18px] text-light-on-surface-variant absolute left-3 pointer-events-none">
              search
            </span>
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search clients by name, contact, phone or location"
              className="w-full rounded border border-light-outline-variant bg-light-surface pl-9 pr-3 py-2 text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary"
            />
          </label>

          <select
            aria-label="Filter by Client Tier"
            value={tierFilter}
            onChange={(e) => {
              setTierFilter(e.target.value as 'ALL' | TierCode);
              setCurrentPage(1);
            }}
            className="rounded border border-light-outline-variant bg-light-surface px-3 py-2 text-body-md text-light-on-surface"
          >
            <option value="ALL">All Client Tiers</option>
            <option value="A">Tier A ({settings.tierCadenceDays.A}d interval)</option>
            <option value="B">Tier B ({settings.tierCadenceDays.B}d interval)</option>
            <option value="C">Tier C ({settings.tierCadenceDays.C}d interval)</option>
          </select>

          <select
            aria-label="Filter by Account Owner"
            value={ownerFilter}
            onChange={(e) => {
              setOwnerFilter(e.target.value);
              setCurrentPage(1);
            }}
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
            aria-label="Filter by Location"
            value={cityFilter}
            onChange={(e) => {
              setCityFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="rounded border border-light-outline-variant bg-light-surface px-3 py-2 text-body-md text-light-on-surface"
          >
            <option value="ALL">All Locations</option>
            {cities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by Client Type"
            value={clientTypeFilter}
            onChange={(e) => {
              setClientTypeFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="rounded border border-light-outline-variant bg-light-surface px-3 py-2 text-body-md text-light-on-surface"
          >
            <option value="ALL">All Client Types</option>
            {CLIENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-label text-label-sm text-light-on-surface-variant mr-1">
              Follow-up Status:
            </span>
            {STATUS_FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  setStatusFilter(opt.value);
                  setCurrentPage(1);
                }}
                className={`px-2.5 py-1 rounded font-label text-label-sm transition-colors ${
                  statusFilter === opt.value
                    ? 'bg-brand-navy text-on-brand-navy'
                    : 'bg-light-surface-container-low text-light-on-surface-variant hover:bg-light-surface-container'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
            {filteredClients.length} clients
          </span>
        </div>
      </section>

      {/* Client Directory Table */}
      <section className="bg-light-surface border border-light-outline-variant rounded-md overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-light-outline-variant">
                <th
                  colSpan={6}
                  className="px-3 py-2 bg-light-surface-container-low font-label text-label-sm text-light-on-surface-variant border-r border-light-outline-variant"
                >
                  Client Details
                </th>
                <th
                  colSpan={5}
                  className="px-3 py-2 bg-info-container/30 font-label text-label-sm text-on-info-container"
                >
                  Follow-up Overview
                </th>
              </tr>
              <tr className="bg-light-surface-container-low border-b border-light-outline-variant">
                <th className="px-3 py-2.5 font-label text-label-md text-light-on-surface-variant whitespace-nowrap">
                  <button type="button" onClick={() => toggleSort('sr')} className="inline-flex items-center gap-1">
                    <span>Ref #</span>
                  </button>
                </th>
                <th className="px-3 py-2.5 font-label text-label-md text-light-on-surface-variant whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort('clientName')}
                    className="inline-flex items-center gap-1"
                  >
                    <span>Client &amp; Location</span>
                  </button>
                </th>
                <th className="px-3 py-2.5 font-label text-label-md text-light-on-surface-variant whitespace-nowrap">
                  <button type="button" onClick={() => toggleSort('tier')}>Client Tier</button>
                </th>
                <th className="px-3 py-2.5 font-label text-label-md text-light-on-surface-variant whitespace-nowrap">
                  Account Owner
                </th>
                <th className="px-3 py-2.5 font-label text-label-md text-light-on-surface-variant whitespace-nowrap">
                  Contact Details
                </th>
                <th className="px-3 py-2.5 font-label text-label-md text-light-on-surface-variant whitespace-nowrap border-r border-light-outline-variant">
                  Last Order Details
                </th>
                <th className="px-3 py-2.5 font-label text-label-md text-light-on-surface whitespace-nowrap">
                  Last Contact
                </th>
                <th className="px-3 py-2.5 font-label text-label-md text-light-on-surface whitespace-nowrap">
                  <button type="button" onClick={() => toggleSort('nextFollowUpDate')}>
                    Next Follow-up
                  </button>
                </th>
                <th className="px-3 py-2.5 font-label text-label-md text-light-on-surface whitespace-nowrap">
                  Follow-up Status
                </th>
                <th className="px-3 py-2.5 font-label text-label-md text-light-on-surface whitespace-nowrap">
                  <button type="button" onClick={() => toggleSort('daysSinceContact')}>
                    Contact Frequency
                  </button>
                </th>
                <th className="px-3 py-2.5 font-label text-label-md text-light-on-surface text-right whitespace-nowrap">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {pageItems.map((c, index) => {
                const displayRefNumber = startIdx + index + 1;
                return (
                  <tr
                    key={c.clientId}
                    className={`hover:bg-light-surface-container-low/50 transition-colors ${
                      c.archived ? 'opacity-65' : ''
                    }`}
                  >
                    <td className="px-3 py-2.5 font-mono text-mono-sm text-light-on-surface-variant bg-light-surface-container-low/40 whitespace-nowrap tabular-nums">
                      {displayRefNumber}
                    </td>
                  <td className="px-3 py-2.5 bg-light-surface-container-low/40">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => navigate('client-profile', c.clientId)}
                        className="text-left font-label text-label-lg text-light-on-surface hover:text-accent-blue hover:underline"
                      >
                        {c.clientName}
                      </button>
                      {c.archived && (
                        <span className="px-1.5 py-0.5 rounded bg-light-surface-container font-label text-label-sm">
                          Archived
                        </span>
                      )}
                      {c.isSample && (
                        <span className="px-1.5 py-0.5 rounded bg-warning-container text-on-warning-container font-label text-label-sm">
                          Sample
                        </span>
                      )}
                    </div>
                    <div className="font-body text-body-sm text-light-on-surface-variant">
                      {c.cityState || '—'} · {c.clientType}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 bg-light-surface-container-low/40">
                    <TierBadge tier={c.tier} />
                  </td>
                  <td className="px-3 py-2.5 bg-light-surface-container-low/40 font-body text-body-md text-light-on-surface-variant whitespace-nowrap">
                    {c.owner}
                  </td>
                  <td className="px-3 py-2.5 bg-light-surface-container-low/40 whitespace-nowrap">
                    <div className="font-body text-body-md text-light-on-surface-variant">
                      {c.contactPerson || '—'}
                    </div>
                    <div className="font-mono text-mono-sm text-light-on-surface-variant">
                      {c.phone || '—'}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 bg-light-surface-container-low/40 border-r border-light-outline-variant whitespace-nowrap">
                    <div className="font-mono text-mono-sm text-light-on-surface-variant">
                      {formatIstShortDate(c.lastOrderDate)}
                    </div>
                    <div className="font-mono text-mono-sm text-light-on-surface tabular-nums">
                      {formatInr(c.lastOrderValue)}
                    </div>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="font-mono text-mono-sm text-light-on-surface tabular-nums">
                      {formatIstShortDate(c.lastContactDate)}
                    </div>
                    <div className="font-body text-body-sm text-light-on-surface-variant truncate max-w-[160px]">
                      {c.lastCallOutcome || '—'}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 font-mono text-mono-sm tabular-nums whitespace-nowrap">
                    {formatIstShortDate(c.nextFollowUpDate)}
                  </td>
                  <td className="px-3 py-2.5">
                    <StatusBadge status={c.status} />
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex flex-col gap-1 items-start">
                      <CadenceBadge cadence={c.cadenceCheck} />
                      <span className="font-mono text-label-sm text-light-on-surface-variant tabular-nums">
                        {c.daysSinceContact === null
                          ? '—'
                          : `${c.daysSinceContact}d / ${c.tierMaxDays}d`}
                      </span>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => navigate('client-profile', c.clientId)}
                        className="font-label text-label-md text-light-on-surface-variant hover:text-light-on-surface"
                      >
                        Profile
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate('log-interaction', c.clientId)}
                        className="font-label text-label-md text-accent-blue hover:underline"
                      >
                        Log Call
                      </button>
                    </div>
                  </td>
                </tr>
                );
              })}
              {pageItems.length === 0 && (
                <tr>
                  <td colSpan={11} className="px-4 py-10 text-center font-body text-body-md text-light-on-surface-variant">
                    {clients.length === 0
                      ? 'No client accounts synchronized yet.'
                      : 'No clients match the selected filters.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <footer className="px-4 py-3 border-t border-light-outline-variant flex flex-wrap items-center justify-between gap-3 bg-light-surface">
          <div className="flex items-center gap-3">
            <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
              Page {safePage} of {totalPages} ({filteredClients.length} clients)
            </span>
            <select
              aria-label="Rows per page"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="rounded border border-light-outline-variant bg-light-surface px-2 py-1 font-mono text-label-sm"
            >
              <option value={25}>25 / page</option>
              <option value={50}>50 / page</option>
              <option value={100}>100 / page</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="px-2.5 py-1 rounded border border-light-outline-variant font-label text-label-md disabled:opacity-50"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="px-2.5 py-1 rounded border border-light-outline-variant font-label text-label-md disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </footer>
      </section>
    </AppShell>
  );
};
