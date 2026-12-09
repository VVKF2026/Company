import React, { useState } from 'react';
import { AppShell } from '../components/AppShell';
import { CadenceBadge, StatusBadge, TierBadge } from '../components/Badges';
import { useCrm } from '../context/CrmContext';
import { DEFAULT_APP_SETTINGS, DEFAULT_OUTCOME_RULES } from '../shared/crmRules';

type SectionTab = 'architecture' | 'tables' | 'kpis' | 'tutorial' | 'outcomes';

export const TutorialPage: React.FC = () => {
  const { settings, navigate } = useCrm();
  const [activeTab, setActiveTab] = useState<SectionTab>('tutorial');

  const handlePrint = () => {
    window.print();
  };

  return (
    <AppShell
      title="System Tutorial & Operational Guide"
      headerRight={
        <div className="flex items-center gap-2">
          <a
            href="/Vijay_Vallabh_CRM_User_Tutorial_Guide.pdf"
            download="Vijay_Vallabh_CRM_User_Tutorial_Guide.pdf"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-brand-navy text-on-brand-navy font-label text-label-sm hover:bg-brand-navy-muted transition-colors shadow-sm"
            title="Download complete 6-page PDF manual"
          >
            <span className="material-symbols-outlined text-[16px]">picture_as_pdf</span>
            <span>Download Official PDF Guide</span>
          </a>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-light-outline-variant text-light-on-surface font-label text-label-sm hover:bg-light-surface-container-low transition-colors"
            title="Print or Save this guide as PDF"
          >
            <span className="material-symbols-outlined text-[16px]">print</span>
            <span className="hidden sm:inline">Print / Save PDF</span>
          </button>
        </div>
      }
    >
      <div className="p-4 sm:p-6 lg:p-8 flex flex-col gap-6 max-w-6xl mx-auto">
        {/* Banner with download prompt */}
        <section className="bg-brand-navy text-on-brand-navy p-6 rounded-lg shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="font-mono text-label-sm uppercase tracking-wider text-blue-300">
              Official Documentation &amp; Operational Training
            </span>
            <h2 className="font-headline text-headline-sm sm:text-headline-md text-white">
              Vijay Vallabh Knit Fab — CRM Handbook
            </h2>
            <p className="font-body text-body-sm text-slate-300 max-w-2xl">
              Complete reference manual covering basic calling workflows, KPI formulas, table data dictionaries, Google Sheets two-tier architecture, and admin procedures.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center gap-2.5 shrink-0 w-full sm:w-auto">
            <a
              href="/Vijay_Vallabh_CRM_User_Tutorial_Guide.pdf"
              download="Vijay_Vallabh_CRM_User_Tutorial_Guide.pdf"
              className="w-full sm:w-auto text-center px-4 py-2.5 rounded bg-white text-brand-navy font-label text-label-md font-semibold hover:bg-slate-100 transition-colors shadow"
            >
              Download PDF (6 Pages)
            </a>
          </div>
        </section>

        {/* Navigation Tabs */}
        <nav aria-label="Tutorial Sections" className="flex flex-wrap gap-2 border-b border-light-outline-variant pb-2">
          {[
            { id: 'tutorial', label: '1. Step-by-Step Tutorial', icon: 'school' },
            { id: 'tables', label: '2. Tables & Columns Dictionary', icon: 'table_chart' },
            { id: 'kpis', label: '3. KPIs & Badges Guide', icon: 'query_stats' },
            { id: 'architecture', label: '4. Two-Tier Architecture', icon: 'account_tree' },
            { id: 'outcomes', label: '5. Outcome Rules Matrix', icon: 'checklist' },
          ].map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as SectionTab)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded font-label text-label-md transition-colors ${
                  active
                    ? 'bg-light-primary-container text-light-on-primary-container font-semibold shadow-xs'
                    : 'text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-[18px]">{tab.icon}</span>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Tab 1: Step-by-Step Tutorial */}
        {activeTab === 'tutorial' && (
          <div className="flex flex-col gap-6">
            <section className="bg-light-surface border border-light-outline-variant rounded-md p-6 flex flex-col gap-4">
              <div className="border-b border-light-outline-variant pb-3">
                <span className="font-mono text-label-xs uppercase tracking-wider text-light-primary font-bold">
                  LEVEL 1: DAILY ROUTINE
                </span>
                <h3 className="font-headline text-title-lg text-light-on-surface mt-1">
                  Sales Representative Operational Workflow (Daily Calling Routine)
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Follow this straightforward 5-step process every morning to ensure 100% cadence compliance with zero forgotten accounts.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-brand-navy text-white flex items-center justify-center font-mono text-label-sm font-bold">
                      1
                    </span>
                    <h4 className="font-headline text-title-sm text-light-on-surface">
                      Open "Daily Call List"
                    </h4>
                  </div>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Navigate to <strong className="text-light-on-surface">Daily Call List</strong> from the sidebar. The queue is automatically prioritized by urgency (Overdue &gt; Due Today &gt; Never Contacted &gt; Cadence Exceeded). You do not need to look through spreadsheets.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate('daily-call-list')}
                    className="self-start mt-2 inline-flex items-center gap-1 font-label text-label-sm text-brand-navy hover:underline"
                  >
                    <span>Go to Daily Call List</span>
                    <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
                  </button>
                </div>

                <div className="p-4 rounded border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-brand-navy text-white flex items-center justify-center font-mono text-label-sm font-bold">
                      2
                    </span>
                    <h4 className="font-headline text-title-sm text-light-on-surface">
                      Review Context &amp; Dial Customer
                    </h4>
                  </div>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Click the customer name to view previous discussions, promised deliverables, and last order details. Click the phone number to trigger direct dialing on your phone.
                  </p>
                </div>

                <div className="p-4 rounded border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-brand-navy text-white flex items-center justify-center font-mono text-label-sm font-bold">
                      3
                    </span>
                    <h4 className="font-headline text-title-sm text-light-on-surface">
                      Click "Log Call" &amp; Pick Outcome
                    </h4>
                  </div>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Select your communication channel (Startup call, Follow-up call, Visit, WhatsApp). Pick one of the 8 standardized outcomes (e.g. "Interested - sample/quote needed").
                  </p>
                </div>

                <div className="p-4 rounded border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-brand-navy text-white flex items-center justify-center font-mono text-label-sm font-bold">
                      4
                    </span>
                    <h4 className="font-headline text-title-sm text-light-on-surface">
                      Add Discussion Notes &amp; Save
                    </h4>
                  </div>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Type a concise summary of what was discussed (e.g. yarn counts, fabric GSM, target delivery dates). The CRM auto-calculates the recommended Next Follow-up Date. Click <strong className="text-light-on-surface">"Save &amp; Complete Call"</strong>.
                  </p>
                </div>
              </div>

              <div className="p-4 rounded bg-emerald-50 border border-emerald-200 text-emerald-900 font-body text-body-sm flex items-start gap-2.5">
                <span className="material-symbols-outlined text-[20px] text-emerald-700 shrink-0">check_circle</span>
                <div>
                  <strong>Outcome of Logging:</strong> As soon as you save, the client is removed from today's active call queue, their Last Contact Date updates, and they are automatically scheduled on the Follow-up Calendar for their next contact date!
                </div>
              </div>
            </section>

            <section className="bg-light-surface border border-light-outline-variant rounded-md p-6 flex flex-col gap-4">
              <div className="border-b border-light-outline-variant pb-3">
                <span className="font-mono text-label-xs uppercase tracking-wider text-light-primary font-bold">
                  LEVEL 2 &amp; 3: MANAGEMENT &amp; ADMINISTRATION
                </span>
                <h3 className="font-headline text-title-lg text-light-on-surface mt-1">
                  Managerial Auditing &amp; Google Sheets Data Synchronization
                </h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-2">
                  <h4 className="font-headline text-title-sm text-light-on-surface flex items-center gap-2">
                    <span className="material-symbols-outlined text-light-primary text-[20px]">manage_search</span>
                    <span>For Supervisors &amp; Managers</span>
                  </h4>
                  <ul className="list-disc pl-5 font-body text-body-sm text-light-on-surface-variant space-y-1">
                    <li>Filter the <strong>Client Master</strong> by Account Owner to audit workload distribution.</li>
                    <li>Inspect <strong>Call History</strong> by outcome (e.g., filter all "Price objections" to adjust quote guidelines).</li>
                    <li>Open <strong>Reports</strong> to view conversion percentages and weekly contact rates.</li>
                    <li>Export formula-safe CSV reports for weekly sales reviews.</li>
                  </ul>
                </div>

                <div className="p-4 rounded border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-2">
                  <h4 className="font-headline text-title-sm text-light-on-surface flex items-center gap-2">
                    <span className="material-symbols-outlined text-light-primary text-[20px]">sync</span>
                    <span>For CRM Administrators</span>
                  </h4>
                  <ul className="list-disc pl-5 font-body text-body-sm text-light-on-surface-variant space-y-1">
                    <li>In <strong>Settings &amp; Sync</strong>, authenticate Google Sheets once using official OAuth.</li>
                    <li>Use <strong>Detect Tabs</strong> to find the active sheet (e.g., "Details for CRM").</li>
                    <li>Run <strong>Preview Sync</strong> to inspect changes, header exclusion, and sample rows before committing.</li>
                    <li>Commit synchronization: Client identity updates while all past call history remains intact!</li>
                  </ul>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* Tab 2: Tables & Columns Dictionary */}
        {activeTab === 'tables' && (
          <div className="flex flex-col gap-6">
            <section className="bg-light-surface border border-light-outline-variant rounded-md p-6 flex flex-col gap-4">
              <h3 className="font-headline text-title-lg text-light-on-surface">
                Client Master Table — Field &amp; Column Definitions
              </h3>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                The Client Master directory displays your complete customer base using professional business terminology, isolating technical Google Sheets references from daily operations.
              </p>

              <div className="overflow-x-auto border border-light-outline-variant rounded">
                <table className="w-full text-left font-body text-body-sm">
                  <thead className="bg-brand-navy text-on-brand-navy font-label text-label-md">
                    <tr>
                      <th className="p-3">Column Name</th>
                      <th className="p-3">Data Origin</th>
                      <th className="p-3">Business Meaning &amp; Function</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    <tr className="hover:bg-light-surface-container-low">
                      <td className="p-3 font-mono font-semibold text-brand-navy">Serial Ref #</td>
                      <td className="p-3 text-light-on-surface-variant">CRM Engine</td>
                      <td className="p-3">Sequential number starting from 1 (1, 2, 3...) based on the client list order. Guarantees every account has a permanent reference number even if the original source Sr No. was blank.</td>
                    </tr>
                    <tr className="hover:bg-light-surface-container-low">
                      <td className="p-3 font-semibold text-light-on-surface">Client &amp; Location</td>
                      <td className="p-3 text-light-on-surface-variant">Google Sheets (A:J)</td>
                      <td className="p-3">Company or brand name along with city and state (e.g. "Arvind Knitwear Mills · Surat, Gujarat"). Read-only from the master sheet.</td>
                    </tr>
                    <tr className="hover:bg-light-surface-container-low">
                      <td className="p-3 font-semibold text-light-on-surface">Client Tier</td>
                      <td className="p-3 text-light-on-surface-variant">Google Sheets (A:J)</td>
                      <td className="p-3">Client grade (Tier A, Tier B, Tier C). Determines maximum allowable gap between communications (Tier A: {settings.tierCadenceDays.A}d, Tier B: {settings.tierCadenceDays.B}d, Tier C: {settings.tierCadenceDays.C}d).</td>
                    </tr>
                    <tr className="hover:bg-light-surface-container-low">
                      <td className="p-3 font-semibold text-light-on-surface">Account Owner</td>
                      <td className="p-3 text-light-on-surface-variant">Sheets / CRM</td>
                      <td className="p-3">Designated sales representative or manager responsible for account relationship management.</td>
                    </tr>
                    <tr className="hover:bg-light-surface-container-low">
                      <td className="p-3 font-semibold text-light-on-surface">Contact Details</td>
                      <td className="p-3 text-light-on-surface-variant">Google Sheets (A:J)</td>
                      <td className="p-3">Primary contact person and mobile/phone number. Click to launch instant phone calling or WhatsApp message.</td>
                    </tr>
                    <tr className="hover:bg-light-surface-container-low">
                      <td className="p-3 font-semibold text-light-on-surface">Last Order Details</td>
                      <td className="p-3 text-light-on-surface-variant">Google Sheets (A:J)</td>
                      <td className="p-3">Date and value (in INR) of the most recent commercial transaction recorded in the business system.</td>
                    </tr>
                    <tr className="hover:bg-light-surface-container-low">
                      <td className="p-3 font-semibold text-light-on-surface">Follow-up Status</td>
                      <td className="p-3 text-light-on-surface-variant">CRM Follow-up (K:T)</td>
                      <td className="p-3">Current timeline status based on the scheduled next follow-up date: OVERDUE, DUE TODAY, THIS WEEK, UPCOMING, or NO DATE.</td>
                    </tr>
                    <tr className="hover:bg-light-surface-container-low">
                      <td className="p-3 font-semibold text-light-on-surface">Contact Frequency</td>
                      <td className="p-3 text-light-on-surface-variant">CRM Follow-up (K:T)</td>
                      <td className="p-3">Cadence health: OK (within tier limit), EXCEEDED (elapsed time exceeds tier threshold), or NEVER CONTACTED (account never reached).</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>

            <section className="bg-light-surface border border-light-outline-variant rounded-md p-6 flex flex-col gap-4">
              <h3 className="font-headline text-title-lg text-light-on-surface">
                Daily Call List &amp; Call History Tables
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="border border-light-outline-variant rounded p-4 bg-light-surface-container-low">
                  <h4 className="font-headline text-title-sm text-brand-navy mb-2">Daily Call List Columns</h4>
                  <ul className="space-y-1.5 font-body text-body-sm text-light-on-surface">
                    <li><strong>Queue #</strong>: Priority order for today's calling shift.</li>
                    <li><strong>Reason</strong>: Qualifying trigger (Overdue, Due Today, Exceeded, Never Contacted).</li>
                    <li><strong>Client &amp; Tier</strong>: Customer name with Tier A/B/C badge.</li>
                    <li><strong>Last Contact</strong>: Date and days elapsed since the client was last spoken with.</li>
                    <li><strong>Next Action</strong>: Promised task from previous call (e.g., "Send revised sample").</li>
                    <li><strong>Call Now</strong>: Instant launcher to open Log Interaction modal.</li>
                  </ul>
                </div>

                <div className="border border-light-outline-variant rounded p-4 bg-light-surface-container-low">
                  <h4 className="font-headline text-title-sm text-brand-navy mb-2">Call History Table Columns</h4>
                  <ul className="space-y-1.5 font-body text-body-sm text-light-on-surface">
                    <li><strong>Date &amp; Time (IST)</strong>: Exact timestamp when call occurred in Indian Standard Time.</li>
                    <li><strong>Channel Type</strong>: Startup call, Follow-up call, Visit, WhatsApp.</li>
                    <li><strong>Outcome</strong>: Business verdict (Interested, Callback, Objection, Order, etc.).</li>
                    <li><strong>Discussion Summary</strong>: Detailed notes of requirements and client feedback.</li>
                    <li><strong>Next Scheduled</strong>: Calculated future date for next conversation.</li>
                    <li><strong>Logged By</strong>: Name of the team member who held the call.</li>
                  </ul>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* Tab 3: KPIs & Badges Guide */}
        {activeTab === 'kpis' && (
          <div className="flex flex-col gap-6">
            <section className="bg-light-surface border border-light-outline-variant rounded-md p-6 flex flex-col gap-4">
              <h3 className="font-headline text-title-lg text-light-on-surface">
                Executive KPI Cards Explained
              </h3>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Every number on the top of the CRM Dashboard is computed automatically in real-time. Here is what each metric signifies:
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="p-4 rounded border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface-variant uppercase tracking-wider">
                    Total Managed Clients
                  </span>
                  <span className="font-mono text-headline-sm font-bold text-light-on-surface">
                    Total Active Directory
                  </span>
                  <p className="font-body text-body-xs text-light-on-surface-variant mt-1">
                    Count of all valid commercial accounts loaded into the CRM, excluding archived or sample accounts.
                  </p>
                </div>

                <div className="p-4 rounded border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface-variant uppercase tracking-wider">
                    Active Follow-up Pipeline
                  </span>
                  <span className="font-mono text-headline-sm font-bold text-brand-navy">
                    Scheduled Relationships
                  </span>
                  <p className="font-body text-body-xs text-light-on-surface-variant mt-1">
                    Clients with an active follow-up relationship who have a scheduled future date on the calendar.
                  </p>
                </div>

                <div className="p-4 rounded border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface-variant uppercase tracking-wider">
                    Daily Call Queue
                  </span>
                  <span className="font-mono text-headline-sm font-bold text-amber-600">
                    Immediate Call Targets
                  </span>
                  <p className="font-body text-body-xs text-light-on-surface-variant mt-1">
                    Clients who require contact today because they are Overdue, Due Today, Never Contacted, or have exceeded their tier cadence.
                  </p>
                </div>

                <div className="p-4 rounded border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface-variant uppercase tracking-wider">
                    Overdue Follow-ups
                  </span>
                  <span className="font-mono text-headline-sm font-bold text-red-600">
                    Past Commitment
                  </span>
                  <p className="font-body text-body-xs text-light-on-surface-variant mt-1">
                    Accounts whose agreed follow-up date has passed without an update. Must be cleared before shift end.
                  </p>
                </div>

                <div className="p-4 rounded border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface-variant uppercase tracking-wider">
                    Cadence Exceeded
                  </span>
                  <span className="font-mono text-headline-sm font-bold text-orange-600">
                    Max Gap Breached
                  </span>
                  <p className="font-body text-body-xs text-light-on-surface-variant mt-1">
                    Clients where days since last contact exceeds the tier limit (Tier A &gt; {settings.tierCadenceDays.A}d, Tier B &gt; {settings.tierCadenceDays.B}d, Tier C &gt; {settings.tierCadenceDays.C}d).
                  </p>
                </div>

                <div className="p-4 rounded border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface-variant uppercase tracking-wider">
                    Calls Completed Today
                  </span>
                  <span className="font-mono text-headline-sm font-bold text-emerald-600">
                    Shift Velocity
                  </span>
                  <p className="font-body text-body-xs text-light-on-surface-variant mt-1">
                    Total interactions logged across the organization since 00:00 AM Indian Standard Time today.
                  </p>
                </div>
              </div>
            </section>

            <section className="bg-light-surface border border-light-outline-variant rounded-md p-6 flex flex-col gap-4">
              <h3 className="font-headline text-title-lg text-light-on-surface">
                Status &amp; Cadence Badges Reference
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="border border-light-outline-variant rounded p-4 flex flex-col gap-3">
                  <h4 className="font-headline text-title-sm text-brand-navy">Follow-up Status Badges</h4>
                  <div className="space-y-2 font-body text-body-sm">
                    <div className="flex items-center gap-3">
                      <StatusBadge status="OVERDUE" />
                      <span>Scheduled date is earlier than today. High urgency!</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <StatusBadge status="DUE TODAY" />
                      <span>Scheduled for contact today. Priority calling list.</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <StatusBadge status="THIS WEEK" />
                      <span>Scheduled within the next 7 calendar days.</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <StatusBadge status="UPCOMING" />
                      <span>Scheduled &gt;7 days ahead. Account in good standing.</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <StatusBadge status="NO DATE" />
                      <span>No future date scheduled. System highlights for attention.</span>
                    </div>
                  </div>
                </div>

                <div className="border border-light-outline-variant rounded p-4 flex flex-col gap-3">
                  <h4 className="font-headline text-title-sm text-brand-navy">Cadence &amp; Tier Badges</h4>
                  <div className="space-y-2 font-body text-body-sm">
                    <div className="flex items-center gap-3">
                      <CadenceBadge cadence="OK" />
                      <span>Contact gap is within maximum allowed tier interval.</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <CadenceBadge cadence="EXCEEDED" />
                      <span>Contact gap exceeds tier policy. Triggers Daily Call List.</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <CadenceBadge cadence="NEVER CONTACTED" />
                      <span>New client who has not yet received an initial startup call.</span>
                    </div>
                    <div className="flex items-center gap-3 pt-2 border-t border-light-outline-variant">
                      <div className="flex gap-1.5">
                        <TierBadge tier="A" />
                        <TierBadge tier="B" />
                        <TierBadge tier="C" />
                      </div>
                      <span className="text-body-xs">Relationship Tier. Tier A = key account ({settings.tierCadenceDays.A}d limit), Tier B = medium ({settings.tierCadenceDays.B}d limit), Tier C = standard ({settings.tierCadenceDays.C}d limit).</span>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* Tab 4: Architecture */}
        {activeTab === 'architecture' && (
          <section className="bg-light-surface border border-light-outline-variant rounded-md p-6 flex flex-col gap-5">
            <h3 className="font-headline text-title-lg text-light-on-surface">
              Two-Tier Storage Architecture: Google Sheets Master vs CRM Database
            </h3>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              The CRM is deliberately built as a two-tier system to combine the familiarity and spreadsheet flexibility of Google Sheets with the speed, mobile usability, and audit controls of an enterprise CRM database.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
              <div className="p-5 rounded-lg border-2 border-dashed border-blue-300 bg-blue-50/50 flex flex-col gap-3">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-blue-700 text-[24px]">description</span>
                  <h4 className="font-headline text-title-md text-blue-900">
                    Google Sheets Master (Client Info, A:J)
                  </h4>
                </div>
                <span className="font-mono text-label-xs text-blue-800 uppercase tracking-wider font-bold">
                  Single Source of Truth for Identity
                </span>
                <p className="font-body text-body-sm text-blue-950">
                  Contains business registration data:
                </p>
                <ul className="list-disc pl-5 font-body text-body-sm text-blue-900 space-y-1">
                  <li>Serial Number &amp; Client / Company Name</li>
                  <li>Client Relationship Tier (A, B, C)</li>
                  <li>Assigned Account Owner</li>
                  <li>Contact Person, Phone Number, WhatsApp</li>
                  <li>City, State &amp; Client Business Type</li>
                  <li>Last Commercial Order Date &amp; Order Value</li>
                </ul>
                <div className="mt-auto pt-3 border-t border-blue-200 text-blue-800 text-body-xs">
                  <strong>Read-only safeguard:</strong> Field reps never need to edit or touch the master spreadsheet, preventing accidental formula deletions or column shifts.
                </div>
              </div>

              <div className="p-5 rounded-lg border-2 border-solid border-brand-navy bg-light-surface-container-low flex flex-col gap-3">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-brand-navy text-[24px]">database</span>
                  <h4 className="font-headline text-title-md text-brand-navy">
                    CRM Operational Database (Follow-up Store, K:T)
                  </h4>
                </div>
                <span className="font-mono text-label-xs text-brand-navy uppercase tracking-wider font-bold">
                  High-Speed Real-Time Operational Store
                </span>
                <p className="font-body text-body-sm text-light-on-surface">
                  Manages calling actions &amp; client relationship history:
                </p>
                <ul className="list-disc pl-5 font-body text-body-sm text-light-on-surface-variant space-y-1">
                  <li>Complete Call Logs with IST timestamps &amp; notes</li>
                  <li>Standardized outcome records &amp; next commitments</li>
                  <li>Dynamic Follow-up Status (Overdue, Due Today, etc.)</li>
                  <li>Cadence calculation &amp; compliance monitoring</li>
                  <li>Follow-up Calendar scheduling &amp; agenda tracking</li>
                  <li>Team audit logs and user role permissions</li>
                </ul>
                <div className="mt-auto pt-3 border-t border-light-outline-variant text-light-on-surface-variant text-body-xs">
                  <strong>Safe Sync:</strong> When an Admin runs a sync from Google Sheets, the CRM matches existing clients by stable ID. All call logs and scheduled follow-up dates are 100% preserved.
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Tab 5: Outcome Rules Matrix */}
        {activeTab === 'outcomes' && (
          <section className="bg-light-surface border border-light-outline-variant rounded-md p-6 flex flex-col gap-4">
            <h3 className="font-headline text-title-lg text-light-on-surface">
              Master Outcome Rules &amp; Follow-up Calculation Matrix
            </h3>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              When a sales representative selects an outcome while logging an interaction, the CRM automatically calculates the default follow-up date and suggests a next action item based on the following master rules:
            </p>

            <div className="overflow-x-auto border border-light-outline-variant rounded">
              <table className="w-full text-left font-body text-body-sm">
                <thead className="bg-brand-navy text-on-brand-navy font-label text-label-md">
                  <tr>
                    <th className="p-3">Outcome Name</th>
                    <th className="p-3">Default Gap</th>
                    <th className="p-3">Suggested Next Action</th>
                    <th className="p-3">Operational Purpose</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {settings.outcomeRules.map((rule, idx) => (
                    <tr key={rule.outcome} className={idx % 2 === 0 ? 'bg-white' : 'bg-light-surface-container-low'}>
                      <td className="p-3 font-semibold text-brand-navy">{rule.outcome}</td>
                      <td className="p-3 font-mono text-label-md font-bold text-light-primary">{rule.defaultDays} Days</td>
                      <td className="p-3 text-light-on-surface">{rule.suggestedNextAction}</td>
                      <td className="p-3 text-light-on-surface-variant text-body-xs">
                        {rule.defaultDays <= 3
                          ? 'High priority turnaround. Strike while interest is hot.'
                          : rule.defaultDays <= 14
                          ? 'Mid-term check-in for requirement generation.'
                          : rule.defaultDays <= 30
                          ? 'Monthly follow-up cadence.'
                          : 'Long-term dormant relationship re-check.'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="p-4 rounded bg-blue-50 border border-blue-200 text-blue-900 font-body text-body-sm">
              <strong>Need to customize outcome intervals?</strong> Administrators can fine-tune both the default days and the suggested next action strings directly under <strong className="text-brand-navy">Settings &amp; Sync &rarr; Follow-up Cadence &amp; Outcome Rules</strong>.
            </div>
          </section>
        )}
      </div>
    </AppShell>
  );
};
