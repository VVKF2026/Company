import React, { useEffect, useMemo, useState } from 'react';
import { AppShell } from '../components/AppShell';
import { CadenceBadge, StatusBadge, TierBadge } from '../components/Badges';
import { useCrm } from '../context/CrmContext';
import {
  CALL_TYPES,
  computeSuggestedFollowUp,
  formatIstShortDate,
} from '../shared/crmRules';
import { CallType } from '../types/crm';

export const LogInteractionPage: React.FC = () => {
  const {
    clients,
    selectedClientId,
    settings,
    todayIso,
    logInteraction,
    navigate,
  } = useCrm();

  const activeClients = useMemo(() => clients.filter((c) => !c.archived), [clients]);

  const clientOrderMap = useMemo(() => {
    const map = new Map<string, number>();
    clients.forEach((c, idx) => {
      map.set(c.clientId, idx + 1);
    });
    return map;
  }, [clients]);

  const [clientId, setClientId] = useState<string>(
    selectedClientId || activeClients[0]?.clientId || ''
  );

  const selectedClient = useMemo(
    () => activeClients.find((c) => c.clientId === clientId) || activeClients[0],
    [activeClients, clientId]
  );

  const selectedClientSerial = selectedClient
    ? (clientOrderMap.get(selectedClient.clientId) ?? 1)
    : 1;

  const [callDate, setCallDate] = useState<string>(todayIso);
  const [callType, setCallType] = useState<CallType>('Follow-up call');
  const [outcome, setOutcome] = useState<string>(
    settings.outcomeRules[0]?.outcome ?? 'Interested - sample/quote needed'
  );
  const [discussionSummary, setDiscussionSummary] = useState<string>('');
  const [nextAction, setNextAction] = useState<string>('');
  const [nextFollowUpDate, setNextFollowUpDate] = useState<string>('');
  const [dateManuallyEdited, setDateManuallyEdited] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [nextActionError, setNextActionError] = useState<string>('');

  useEffect(() => {
    if (selectedClientId && activeClients.some((c) => c.clientId === selectedClientId)) {
      setClientId(selectedClientId);
    }
  }, [selectedClientId, activeClients]);

  useEffect(() => {
    if (selectedClient) {
      setCallType(
        selectedClient.cadenceCheck === 'NEVER CONTACTED' ? 'Startup call' : 'Follow-up call'
      );
    }
  }, [selectedClient?.clientId, selectedClient?.cadenceCheck]);

  const suggestion = useMemo(
    () => computeSuggestedFollowUp(callDate, outcome, settings.outcomeRules),
    [callDate, outcome, settings.outcomeRules]
  );

  useEffect(() => {
    if (!dateManuallyEdited && suggestion.suggestedFollowUpDate) {
      setNextFollowUpDate(suggestion.suggestedFollowUpDate);
    }
  }, [suggestion.suggestedFollowUpDate, dateManuallyEdited]);

  const isCallbackRequested = outcome.toLowerCase() === 'callback requested';

  const handleOutcomeChange = (nextOutcome: string) => {
    setOutcome(nextOutcome);
    setDateManuallyEdited(false);
    const calc = computeSuggestedFollowUp(callDate, nextOutcome, settings.outcomeRules);
    setNextFollowUpDate(calc.suggestedFollowUpDate);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClient) return;
    setErrors([]);
    const trimmedNextAction = nextAction.trim();
    if (!trimmedNextAction) {
      setNextActionError('Next Action is required before completing a call.');
    } else {
      setNextActionError('');
    }
    setSubmitting(true);
    try {
      const result = await logInteraction({
        clientId: selectedClient.clientId,
        callDate,
        callType,
        outcome,
        discussionSummary,
        nextAction: trimmedNextAction,
        nextFollowUpDate,
      });
      if (!result.ok) {
        const nextErrors = result.errors ?? ['Unable to save interaction.'];
        setErrors(nextErrors);
        const matchingNextActionErr = nextErrors.find((msg) =>
          msg.toLowerCase().includes('next action')
        );
        if (matchingNextActionErr) {
          setNextActionError(matchingNextActionErr);
        }
        return;
      }
      navigate('client-profile', selectedClient.clientId);
    } catch (err) {
      setErrors([err instanceof Error ? err.message : 'Failed to save interaction.']);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell
      title="Log Interaction"
      breadcrumbBack={{ label: 'Daily Call List', route: 'daily-call-list' }}
      maxWidthClass="max-w-4xl"
    >
      {activeClients.length === 0 ? (
        <section className="bg-light-surface border border-light-outline-variant rounded-md p-8 text-center">
          <p className="font-body text-body-md text-light-on-surface-variant">
            No active clients available. Synchronize your client directory in Settings &amp; Sync first.
          </p>
        </section>
      ) : (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          noValidate
          className="flex flex-col gap-6"
        >
          {/* Client Information Context */}
          <section className="bg-light-surface border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">
                  Select Customer (Customer #{selectedClientSerial}) *
                </span>
                <select
                  value={selectedClient?.clientId ?? ''}
                  onChange={(e) => setClientId(e.target.value)}
                  className="w-full rounded border border-light-outline-variant bg-light-surface px-3 py-2 text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                >
                  {activeClients.map((c, idx) => {
                    const serial = clientOrderMap.get(c.clientId) ?? (idx + 1);
                    return (
                      <option key={c.clientId} value={c.clientId}>
                        #{serial} · {c.clientName} ({c.owner})
                      </option>
                    );
                  })}
                </select>
              </label>

              {selectedClient && (
                <div className="flex flex-wrap items-center gap-2 pb-1">
                  <TierBadge tier={selectedClient.tier} />
                  <StatusBadge status={selectedClient.status} />
                  <CadenceBadge cadence={selectedClient.cadenceCheck} />
                </div>
              )}
            </div>

            {selectedClient && (
              <div className="p-3.5 rounded bg-light-surface-container-low border border-light-outline-variant grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div>
                  <span className="font-label text-label-sm text-light-on-surface-variant block">
                    Customer Ref #
                  </span>
                  <span className="font-mono text-label-md font-semibold text-brand-navy">
                    #{selectedClientSerial}
                  </span>
                </div>
                <div>
                  <span className="font-label text-label-sm text-light-on-surface-variant block">
                    Account Owner
                  </span>
                  <span className="font-body text-body-sm text-light-on-surface">
                    {selectedClient.owner}
                  </span>
                </div>
                <div>
                  <span className="font-label text-label-sm text-light-on-surface-variant block">
                    Contact Person
                  </span>
                  <span className="font-body text-body-sm text-light-on-surface">
                    {selectedClient.contactPerson || '—'}
                  </span>
                </div>
                <div>
                  <span className="font-label text-label-sm text-light-on-surface-variant block">
                    Phone / WhatsApp
                  </span>
                  <span className="font-mono text-mono-sm text-light-on-surface">
                    {selectedClient.phone || '—'}
                  </span>
                </div>
                <div>
                  <span className="font-label text-label-sm text-light-on-surface-variant block">
                    Location &amp; Type
                  </span>
                  <span className="font-body text-body-sm text-light-on-surface">
                    {selectedClient.cityState || '—'} · {selectedClient.clientType}
                  </span>
                </div>
              </div>
            )}
          </section>

          {/* Interaction Details */}
          <section className="bg-light-surface border border-light-outline-variant rounded-md p-5 flex flex-col gap-5">
            <header className="pb-3 border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-headline text-headline-sm text-light-on-surface">
                  Call Summary &amp; Follow-up Plan
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Every interaction requires a clear Next Action and Next Follow-up Date.
                </p>
              </div>
              <span className="font-mono text-label-sm text-light-on-surface-variant">
                IST: {formatIstShortDate(todayIso)}
              </span>
            </header>

            {errors.length > 0 && (
              <div
                role="alert"
                className="p-3 rounded bg-light-error-container text-light-on-error-container flex flex-col gap-1"
              >
                {errors.map((err) => (
                  <p key={err} className="font-body text-body-sm">
                    {err}
                  </p>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">
                  Interaction Date *
                </span>
                <input
                  type="date"
                  required
                  value={callDate}
                  onChange={(e) => setCallDate(e.target.value)}
                  className="rounded border border-light-outline-variant bg-light-surface px-3 py-2 font-mono text-mono-sm text-light-on-surface"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">
                  Interaction Type *
                </span>
                <select
                  value={callType}
                  onChange={(e) => setCallType(e.target.value as CallType)}
                  className="rounded border border-light-outline-variant bg-light-surface px-3 py-2 text-body-md text-light-on-surface"
                >
                  {CALL_TYPES.map((ct) => (
                    <option key={ct} value={ct}>
                      {ct}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">
                  Call Outcome *
                </span>
                <select
                  value={outcome}
                  onChange={(e) => handleOutcomeChange(e.target.value)}
                  className="rounded border border-light-outline-variant bg-light-surface px-3 py-2 text-body-md text-light-on-surface"
                >
                  {settings.outcomeRules.map((rule) => (
                    <option key={rule.outcome} value={rule.outcome}>
                      {rule.outcome} (+{rule.defaultDays}d)
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {isCallbackRequested && (
              <div className="p-3 rounded bg-warning-container text-on-warning-container flex items-center gap-2 font-body text-body-sm">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  event_note
                </span>
                <span>
                  <strong>Callback requested:</strong> Enter the exact promised callback date in
                  Next Follow-up below.
                </span>
              </div>
            )}

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-light-on-surface">
                Discussion Summary *
              </span>
              <textarea
                rows={3}
                required
                value={discussionSummary}
                onChange={(e) => setDiscussionSummary(e.target.value)}
                placeholder="Summarize fabric inquiry, pricing discussion, GSM/yarn requirements, or client feedback..."
                className="w-full rounded border border-light-outline-variant bg-light-surface px-3 py-2 text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="next-action-input" className="font-label text-label-md text-light-on-surface">
                  Next Action *
                </label>
                <input
                  id="next-action-input"
                  type="text"
                  required
                  aria-required="true"
                  aria-invalid={Boolean(nextActionError)}
                  aria-describedby={
                    [
                      nextActionError ? 'next-action-error' : '',
                      suggestion.suggestedNextAction ? 'next-action-suggestion' : '',
                    ]
                      .filter(Boolean)
                      .join(' ') || undefined
                  }
                  value={nextAction}
                  placeholder="Enter the next action..."
                  onChange={(e) => {
                    const val = e.target.value;
                    setNextAction(val);
                    if (nextActionError && val.trim()) {
                      setNextActionError('');
                    }
                  }}
                  className={`w-full rounded border bg-light-surface px-3 py-2 text-body-md text-light-on-surface focus:ring-1 ${
                    nextActionError
                      ? 'border-light-error focus:border-light-error focus:ring-light-error'
                      : 'border-light-outline-variant focus:border-light-primary focus:ring-light-primary'
                  }`}
                />
                {nextActionError && (
                  <p
                    id="next-action-error"
                    role="alert"
                    className="font-body text-label-sm text-light-error"
                  >
                    {nextActionError}
                  </p>
                )}
                {suggestion.suggestedNextAction && (
                  <p
                    id="next-action-suggestion"
                    className="font-body text-label-sm text-light-on-surface-variant flex items-start gap-1.5"
                  >
                    <span
                      className="material-symbols-outlined text-[15px] shrink-0 mt-0.5 text-accent-blue"
                      aria-hidden="true"
                    >
                      lightbulb
                    </span>
                    <span>
                      Suggested action (optional): {suggestion.suggestedNextAction}
                    </span>
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-light-on-surface-variant">
                    Suggested Follow-up
                  </span>
                  <div className="rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 font-mono text-mono-sm text-light-on-surface-variant">
                    {formatIstShortDate(suggestion.suggestedFollowUpDate)} (+
                    {suggestion.defaultDays}d)
                  </div>
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-light-on-surface">
                    Next Follow-up{settings.allowAuthorizedNoDateException ? '' : ' *'}
                  </span>
                  <input
                    type="date"
                    required={!settings.allowAuthorizedNoDateException}
                    value={nextFollowUpDate}
                    onChange={(e) => {
                      setNextFollowUpDate(e.target.value);
                      setDateManuallyEdited(true);
                    }}
                    className="rounded border border-light-outline-variant bg-light-surface px-3 py-2 font-mono text-mono-sm text-light-on-surface"
                  />
                </label>
              </div>
            </div>

            <footer className="pt-3 border-t border-light-outline-variant flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => navigate('daily-call-list')}
                className="px-4 py-2 rounded border border-light-outline-variant bg-light-surface font-label text-label-md text-light-on-surface hover:bg-light-surface-container-low"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-5 py-2 rounded bg-brand-navy text-on-brand-navy font-label text-label-lg hover:bg-brand-navy-muted disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  save
                </span>
                <span>{submitting ? 'Saving...' : 'Save Interaction & Schedule Follow-up'}</span>
              </button>
            </footer>
          </section>
        </form>
      )}
    </AppShell>
  );
};
