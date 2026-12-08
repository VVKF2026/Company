import React, { useMemo, useState } from 'react';
import { AppShell } from '../components/AppShell';
import { StatusBadge, TierBadge } from '../components/Badges';
import { useCrm } from '../context/CrmContext';
import { formatIstShortDate } from '../shared/crmRules';

export const FollowUpCalendarPage: React.FC = () => {
  const { clients, todayIso, navigate } = useCrm();
  const [selectedMonth, setSelectedMonth] = useState<string>(todayIso.slice(0, 7));
  const [selectedDay, setSelectedDay] = useState<string>(todayIso);
  const [ownerFilter, setOwnerFilter] = useState<string>('ALL');

  const activeClients = useMemo(
    () =>
      clients.filter(
        (c) => !c.archived && (ownerFilter === 'ALL' || c.owner === ownerFilter)
      ),
    [clients, ownerFilter]
  );

  const owners = useMemo(() => {
    const s = new Set<string>();
    clients.forEach((c) => {
      if (!c.archived && c.owner) s.add(c.owner);
    });
    return Array.from(s).sort();
  }, [clients]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, typeof activeClients>();
    for (const c of activeClients) {
      if (!c.nextFollowUpDate) continue;
      const list = map.get(c.nextFollowUpDate) ?? [];
      list.push(c);
      map.set(c.nextFollowUpDate, list);
    }
    return map;
  }, [activeClients]);

  const calendarDays = useMemo(() => {
    const [year, month] = selectedMonth.split('-').map(Number);
    const firstDay = new Date(Date.UTC(year, month - 1, 1));
    const startWeekday = firstDay.getUTCDay();
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();

    const cells: { iso: string | null; dayNum: number | null }[] = [];
    for (let i = 0; i < startWeekday; i += 1) {
      cells.push({ iso: null, dayNum: null });
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const iso = `${selectedMonth}-${String(d).padStart(2, '0')}`;
      cells.push({ iso, dayNum: d });
    }
    return cells;
  }, [selectedMonth]);

  const shiftMonth = (delta: number) => {
    const [y, m] = selectedMonth.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
    setSelectedMonth(dt.toISOString().slice(0, 7));
  };

  const monthLabel = useMemo(() => {
    const [y, m] = selectedMonth.split('-').map(Number);
    return new Intl.DateTimeFormat('en-US', {
      timeZone: 'UTC',
      month: 'long',
      year: 'numeric',
    }).format(new Date(Date.UTC(y, m - 1, 1)));
  }, [selectedMonth]);

  const selectedAgenda = eventsByDate.get(selectedDay) ?? [];

  const headerRight = (
    <select
      aria-label="Filter calendar by Account Owner"
      value={ownerFilter}
      onChange={(e) => setOwnerFilter(e.target.value)}
      className="rounded border border-light-outline-variant bg-light-surface px-3 py-1.5 text-body-md"
    >
      <option value="ALL">All Account Owners</option>
      {owners.map((o) => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
    </select>
  );

  return (
    <AppShell title="Follow-up Calendar" headerRight={headerRight}>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Month Grid */}
        <section className="lg:col-span-2 bg-light-surface border border-light-outline-variant rounded-md overflow-hidden">
          <header className="px-4 py-3 border-b border-light-outline-variant flex items-center justify-between">
            <h2 className="font-headline text-headline-sm text-light-on-surface">{monthLabel}</h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                className="p-1.5 rounded border border-light-outline-variant hover:bg-light-surface-container-low"
                aria-label="Previous month"
              >
                <span className="material-symbols-outlined text-[18px]">chevron_left</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedMonth(todayIso.slice(0, 7));
                  setSelectedDay(todayIso);
                }}
                className="px-2.5 py-1 rounded border border-light-outline-variant font-label text-label-sm"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                className="p-1.5 rounded border border-light-outline-variant hover:bg-light-surface-container-low"
                aria-label="Next month"
              >
                <span className="material-symbols-outlined text-[18px]">chevron_right</span>
              </button>
            </div>
          </header>

          <div className="grid grid-cols-7 border-b border-light-outline-variant bg-light-surface-container-low">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d} className="px-2 py-2 text-center font-label text-label-sm text-light-on-surface-variant">
                {d}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-light-outline-variant">
            {calendarDays.map((cell, idx) => {
              if (!cell.iso) {
                return <div key={`empty-${idx}`} className="min-h-[84px] bg-light-surface-container-low/40" />;
              }
              const dayEvents = eventsByDate.get(cell.iso) ?? [];
              const isToday = cell.iso === todayIso;
              const isSelected = cell.iso === selectedDay;

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => setSelectedDay(cell.iso!)}
                  className={`min-h-[84px] p-2 text-left flex flex-col justify-between transition-colors ${
                    isSelected
                      ? 'bg-info-container/40 ring-1 ring-inset ring-accent-blue'
                      : 'hover:bg-light-surface-container-low/60'
                  }`}
                >
                  <span
                    className={`font-mono text-label-sm w-6 h-6 rounded-full flex items-center justify-center ${
                      isToday
                        ? 'bg-brand-navy text-on-brand-navy font-bold'
                        : 'text-light-on-surface'
                    }`}
                  >
                    {cell.dayNum}
                  </span>
                  {dayEvents.length > 0 && (
                    <div className="flex flex-col gap-1 mt-1">
                      <span
                        className={`px-1.5 py-0.5 rounded font-mono text-label-sm tabular-nums ${
                          cell.iso < todayIso
                            ? 'bg-light-error-container text-light-on-error-container'
                            : cell.iso === todayIso
                            ? 'bg-warning-container text-on-warning-container'
                            : 'bg-success-container text-on-success-container'
                        }`}
                      >
                        {dayEvents.length} {dayEvents.length === 1 ? 'follow-up' : 'follow-ups'}
                      </span>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* Selected Day Agenda */}
        <aside className="bg-light-surface border border-light-outline-variant rounded-md overflow-hidden">
          <header className="px-4 py-3 border-b border-light-outline-variant">
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              {formatIstShortDate(selectedDay)}
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              {selectedAgenda.length} scheduled follow-ups
            </p>
          </header>

          <div className="divide-y divide-light-outline-variant">
            {selectedAgenda.map((c) => (
              <div key={c.clientId} className="p-4 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => navigate('client-profile', c.clientId)}
                    className="text-left font-label text-label-lg text-light-on-surface hover:text-accent-blue hover:underline"
                  >
                    {c.clientName}
                  </button>
                  <TierBadge tier={c.tier} />
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={c.status} />
                  <span className="font-body text-body-sm text-light-on-surface-variant">{c.owner}</span>
                </div>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  {c.nextAction || 'No next action scheduled'}
                </p>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => navigate('log-interaction', c.clientId)}
                    className="px-2.5 py-1 rounded bg-light-primary text-light-on-primary font-label text-label-sm"
                  >
                    Log Call
                  </button>
                </div>
              </div>
            ))}
            {selectedAgenda.length === 0 && (
              <div className="p-6 text-center font-body text-body-sm text-light-on-surface-variant">
                No follow-ups scheduled for this date.
              </div>
            )}
          </div>
        </aside>
      </div>
    </AppShell>
  );
};
