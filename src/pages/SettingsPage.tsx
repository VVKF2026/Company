import React, { useEffect, useRef, useState } from 'react';
import { AppShell } from '../components/AppShell';
import { useCrm } from '../context/CrmContext';
import { extractSpreadsheetId } from '../shared/crmRules';
import { OutcomeRule, SheetSyncPreview, SpreadsheetTestResult } from '../types/crm';

function parseDelimitedText(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i];
    if (inQuotes) {
      if (ch === '"') {
        if (normalized[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function pickBestTab(tabs: string[], currentTab: string): string {
  const trimmed = currentTab.trim();
  if (trimmed) {
    const exact = tabs.find((t) => t === trimmed);
    if (exact) return exact;
    const ci = tabs.find((t) => t.trim().toLowerCase() === trimmed.toLowerCase());
    if (ci) return ci;
  }
  return (
    tabs.find((t) => t.trim().toLowerCase() === 'details for crm') ||
    tabs.find((t) => t.toLowerCase().includes('details for crm')) ||
    tabs.find((t) => t.toLowerCase().includes('client tracker')) ||
    tabs[0] ||
    trimmed
  );
}

export const SettingsPage: React.FC = () => {
  const {
    currentUser,
    settings,
    sheetsAuth,
    refreshSheetsStatus,
    reconnectGoogleSheets,
    testSpreadsheetConnection,
    fetchSheetMetadata,
    previewSheetSync,
    commitSheetSync,
    saveSettings,
    showToast,
    syncStatus,
    syncSummary,
    syncError: ctxSyncError,
    nextSyncCountdown,
    runOneClickSync,
    clearSyncSummary,
  } = useCrm();

  const isAdmin = currentUser?.role === 'Admin';

  // Google Sheets sync form state
  const [sheetInput, setSheetInput] = useState(settings.spreadsheetId);
  const [sheetTabName, setSheetTabName] = useState(settings.sheetTabName || 'Details for CRM');
  const [detectedSpreadsheetName, setDetectedSpreadsheetName] = useState(settings.spreadsheetName || '');
  const [availableTabs, setAvailableTabs] = useState<string[]>([]);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncBusy, setSyncBusy] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [testResult, setTestResult] = useState<SpreadsheetTestResult | null>(null);
  const [preview, setPreview] = useState<SheetSyncPreview | null>(null);
  const [includeSampleRows, setIncludeSampleRows] = useState(false);
  const [autoSyncEnabled, setAutoSyncEnabled] = useState(settings.autoSyncEnabled ?? true);

  // Track last applied server settings so user edits are never overwritten unexpectedly
  const lastAppliedSettingsRef = useRef<{ spreadsheetId: string; sheetTabName: string }>({
    spreadsheetId: '',
    sheetTabName: '',
  });

  // Rules & Preferences state
  const [tierA, setTierA] = useState(settings.tierCadenceDays.A);
  const [tierB, setTierB] = useState(settings.tierCadenceDays.B);
  const [tierC, setTierC] = useState(settings.tierCadenceDays.C);
  const [outcomeRules, setOutcomeRules] = useState<OutcomeRule[]>(settings.outcomeRules);
  const [dailyDigest, setDailyDigest] = useState(settings.dailyDigestEnabled);
  const [highlightCadence, setHighlightCadence] = useState(settings.highlightCadenceExceeded);
  const [allowNoDateException, setAllowNoDateException] = useState(
    settings.allowAuthorizedNoDateException
  );
  const [savingRules, setSavingRules] = useState(false);

  useEffect(() => {
    const prev = lastAppliedSettingsRef.current;
    if (settings.spreadsheetId && settings.spreadsheetId !== prev.spreadsheetId) {
      setSheetInput(settings.spreadsheetId);
      prev.spreadsheetId = settings.spreadsheetId;
    }
    if (settings.sheetTabName && settings.sheetTabName !== prev.sheetTabName) {
      setSheetTabName(settings.sheetTabName);
      prev.sheetTabName = settings.sheetTabName;
    }
    if (settings.spreadsheetName) {
      setDetectedSpreadsheetName(settings.spreadsheetName);
    }
    setAutoSyncEnabled(settings.autoSyncEnabled ?? true);
    setTierA(settings.tierCadenceDays.A);
    setTierB(settings.tierCadenceDays.B);
    setTierC(settings.tierCadenceDays.C);
    setOutcomeRules(settings.outcomeRules);
    setDailyDigest(settings.dailyDigestEnabled);
    setHighlightCadence(settings.highlightCadenceExceeded);
    setAllowNoDateException(settings.allowAuthorizedNoDateException);
  }, [settings]);

  // Verify backend Google Sheets authorization status whenever Admin opens Settings
  useEffect(() => {
    if (isAdmin) {
      void refreshSheetsStatus(false);
    }
  }, [isAdmin, refreshSheetsStatus]);

  const handleToggleAutoSync = async (enabled: boolean) => {
    if (!isAdmin) return;
    setAutoSyncEnabled(enabled);
    try {
      await saveSettings({
        ...settings,
        autoSyncEnabled: enabled,
      });
      showToast(
        enabled
          ? 'Automatic synchronization enabled (checks on CRM open and every 15 min).'
          : 'Automatic synchronization turned off.'
      );
    } catch {
      showToast('Failed to update auto-sync setting.');
    }
  };

  const persistSpreadsheetConfigIfChanged = async (
    spreadsheetIdOrUrl: string,
    spreadsheetName: string,
    tabName: string
  ) => {
    if (!isAdmin) return;
    const normalizedId = extractSpreadsheetId(spreadsheetIdOrUrl) || spreadsheetIdOrUrl.trim();
    const normalizedTab = tabName.trim();
    if (!normalizedId) return;
    if (
      normalizedId === settings.spreadsheetId &&
      normalizedTab === settings.sheetTabName &&
      (!spreadsheetName || spreadsheetName === settings.spreadsheetName)
    ) {
      return;
    }
    await saveSettings({
      ...settings,
      spreadsheetId: normalizedId,
      spreadsheetName: spreadsheetName || settings.spreadsheetName,
      sheetTabName: normalizedTab || settings.sheetTabName,
    });
  };

  const handleReconnect = async () => {
    setSyncError(null);
    setTestResult(null);
    setAuthBusy(true);
    try {
      const result = await reconnectGoogleSheets({
        spreadsheetIdOrUrl: sheetInput,
        sheetTabName,
      });

      if (!result.connected) {
        setSyncError(
          result.error || 'Google Sheets authorization was not completed. Please try again.'
        );
        return;
      }

      if (result.testResult) {
        setTestResult(result.testResult);
        if (result.testResult.tabs.length > 0) {
          setAvailableTabs(result.testResult.tabs);
          const bestTab = pickBestTab(result.testResult.tabs, sheetTabName);
          if (bestTab) setSheetTabName(bestTab);
        }
        if (result.testResult.spreadsheetName) {
          setDetectedSpreadsheetName(result.testResult.spreadsheetName);
        }
        if (!result.testResult.ok && result.testResult.error) {
          setSyncError(result.testResult.error);
        } else if (result.testResult.ok) {
          await persistSpreadsheetConfigIfChanged(
            sheetInput,
            result.testResult.spreadsheetName,
            result.testResult.testedTabName || sheetTabName
          );
        }
      }
    } catch (err) {
      setSyncError(
        err instanceof Error ? err.message : 'Unable to complete Google Sheets authorization.'
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleTestConnection = async () => {
    setSyncError(null);
    setTestResult(null);
    setSyncBusy(true);
    try {
      if (!sheetsAuth.connected) {
        const reauth = await reconnectGoogleSheets({
          spreadsheetIdOrUrl: sheetInput,
          sheetTabName,
        });
        if (!reauth.connected) {
          setSyncError(
            reauth.error || 'Google Sheets authorization is required before testing access.'
          );
          return;
        }
        if (reauth.testResult) {
          setTestResult(reauth.testResult);
          let resolvedTab = sheetTabName;
          if (reauth.testResult.tabs.length > 0) {
            setAvailableTabs(reauth.testResult.tabs);
            const bestTab = pickBestTab(reauth.testResult.tabs, sheetTabName);
            if (bestTab) {
              resolvedTab = bestTab;
              setSheetTabName(bestTab);
            }
          }
          if (reauth.testResult.spreadsheetName) {
            setDetectedSpreadsheetName(reauth.testResult.spreadsheetName);
          }
          if (!reauth.testResult.ok && reauth.testResult.error) {
            setSyncError(reauth.testResult.error);
          } else if (reauth.testResult.ok) {
            await persistSpreadsheetConfigIfChanged(
              sheetInput,
              reauth.testResult.spreadsheetName,
              reauth.testResult.testedTabName || resolvedTab
            );
          }
          return;
        }
      }

      const res = await testSpreadsheetConnection(sheetInput, sheetTabName);
      setTestResult(res);
      let resolvedTab = sheetTabName;
      if (res.tabs.length > 0) {
        setAvailableTabs(res.tabs);
        const bestTab = pickBestTab(res.tabs, sheetTabName);
        if (bestTab) {
          resolvedTab = bestTab;
          setSheetTabName(bestTab);
        }
      }
      if (res.spreadsheetName) {
        setDetectedSpreadsheetName(res.spreadsheetName);
      }
      if (!res.ok && res.error) {
        setSyncError(res.error);
      } else if (res.ok) {
        showToast(
          `Verified "${res.spreadsheetName}" · Tab "${res.testedTabName}" (${res.sampleRowCount} preview rows).`
        );
        await persistSpreadsheetConfigIfChanged(
          sheetInput,
          res.spreadsheetName,
          res.testedTabName || resolvedTab
        );
      }
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Spreadsheet access test failed.');
    } finally {
      setSyncBusy(false);
    }
  };

  const handleLoadTabs = async () => {
    setSyncError(null);
    setTestResult(null);
    setSyncBusy(true);
    try {
      const meta = await fetchSheetMetadata(sheetInput);
      setAvailableTabs(meta.tabs);
      setDetectedSpreadsheetName(meta.spreadsheetName);
      const preferred = pickBestTab(meta.tabs, sheetTabName);
      if (preferred) {
        setSheetTabName(preferred);
      }
      showToast(`Connected to "${meta.spreadsheetName}" (${meta.tabs.length} tabs found).`);
      await persistSpreadsheetConfigIfChanged(
        sheetInput,
        meta.spreadsheetName,
        preferred || sheetTabName
      );
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Unable to fetch spreadsheet tabs.');
    } finally {
      setSyncBusy(false);
    }
  };

  const handlePreviewGoogleSheet = async () => {
    setSyncError(null);
    setSyncBusy(true);
    try {
      const res = await previewSheetSync({
        spreadsheetIdOrUrl: sheetInput,
        sheetTabName,
        spreadsheetName: detectedSpreadsheetName || settings.spreadsheetName,
      });
      setPreview(res);
      setDetectedSpreadsheetName(res.spreadsheetName);
      setIncludeSampleRows(false);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Preview failed.');
    } finally {
      setSyncBusy(false);
    }
  };

  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSyncError(null);
    setSyncBusy(true);
    try {
      const text = await file.text();
      const rows = parseDelimitedText(text);
      const res = await previewSheetSync({
        spreadsheetIdOrUrl: sheetInput || 'csv-migration',
        spreadsheetName: file.name,
        sheetTabName: sheetTabName || 'Details for CRM',
        csvRows: rows,
      });
      setPreview(res);
      setIncludeSampleRows(false);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'CSV parsing failed.');
    } finally {
      setSyncBusy(false);
      e.target.value = '';
    }
  };

  const handleConfirmSync = async () => {
    if (!preview) return;
    setSyncError(null);
    setSyncBusy(true);
    try {
      await commitSheetSync(preview, includeSampleRows);
      setPreview(null);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Failed to commit sync.');
    } finally {
      setSyncBusy(false);
    }
  };

  const handleSaveRules = async () => {
    setSavingRules(true);
    try {
      const normalizedSheetId = extractSpreadsheetId(sheetInput) || sheetInput.trim();
      await saveSettings({
        ...settings,
        spreadsheetId: normalizedSheetId,
        spreadsheetName: detectedSpreadsheetName || settings.spreadsheetName,
        sheetTabName: sheetTabName.trim() || settings.sheetTabName,
        tierCadenceDays: {
          A: Math.max(1, Number(tierA) || 14),
          B: Math.max(1, Number(tierB) || 45),
          C: Math.max(1, Number(tierC) || 90),
        },
        outcomeRules: outcomeRules.map((r) => ({
          outcome: r.outcome.trim(),
          defaultDays: Math.max(0, Number(r.defaultDays) || 1),
          suggestedNextAction: r.suggestedNextAction.trim(),
        })),
        dailyDigestEnabled: dailyDigest,
        highlightCadenceExceeded: highlightCadence,
        allowAuthorizedNoDateException: allowNoDateException,
        autoSyncEnabled: autoSyncEnabled,
        autoSyncIntervalMinutes: 15,
      });
    } finally {
      setSavingRules(false);
    }
  };

  const updateOutcomeRule = (
    idx: number,
    field: 'defaultDays' | 'suggestedNextAction',
    value: string | number
  ) => {
    setOutcomeRules((prev) =>
      prev.map((rule, i) => (i === idx ? { ...rule, [field]: value } : rule))
    );
  };

  const headerRight = isAdmin ? (
    <button
      type="button"
      disabled={savingRules}
      onClick={() => void handleSaveRules()}
      className="inline-flex items-center gap-2 px-3.5 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-brand-navy disabled:opacity-50 whitespace-nowrap"
    >
      <span>{savingRules ? 'Saving...' : 'Save Rules & Preferences'}</span>
    </button>
  ) : undefined;

  const statusBadge = (() => {
    switch (sheetsAuth.status) {
      case 'connected':
        return {
          label: 'Connected',
          classes: 'bg-success-container text-on-success-container',
          buttonLabel: 'Refresh Google Connection',
          buttonClasses:
            'border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low',
        };
      case 'expired':
        return {
          label: 'Authorization Expired',
          classes: 'bg-light-error-container text-light-on-error-container',
          buttonLabel: 'Reconnect Google Sheets',
          buttonClasses:
            'border-brand-navy bg-brand-navy text-on-brand-navy hover:bg-brand-navy-muted',
        };
      case 'insufficient_scope':
        return {
          label: 'Permission Missing',
          classes: 'bg-warning-container text-on-warning-container',
          buttonLabel: 'Reconnect Google Sheets',
          buttonClasses:
            'border-brand-navy bg-brand-navy text-on-brand-navy hover:bg-brand-navy-muted',
        };
      case 'checking':
        return {
          label: 'Checking Session...',
          classes: 'bg-light-surface-container text-light-on-surface-variant',
          buttonLabel: 'Connect Google Sheets',
          buttonClasses:
            'border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low',
        };
      default:
        return {
          label: 'Not Connected',
          classes: 'bg-warning-container text-on-warning-container',
          buttonLabel: 'Connect Google Sheets',
          buttonClasses:
            'border-brand-navy bg-brand-navy text-on-brand-navy hover:bg-brand-navy-muted',
        };
    }
  })();

  return (
    <AppShell title="Settings & Data Integration" headerRight={headerRight} maxWidthClass="max-w-5xl">
      {/* 1. Automated & 1-Click Synchronization */}
      <section className="bg-light-surface border border-light-outline-variant rounded-md p-5 flex flex-col gap-4 shadow-xs">
        <header className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-light-outline-variant">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-headline text-headline-sm text-light-on-surface">
                Google Sheets Synchronization &amp; Automation
              </h2>
              <span
                className={`px-2.5 py-0.5 rounded-full font-label text-label-sm inline-flex items-center gap-1.5 ${
                  syncStatus === 'syncing'
                    ? 'bg-info-container text-on-info-container'
                    : syncStatus === 'error'
                    ? 'bg-light-error-container text-light-on-error-container'
                    : syncStatus === 'success'
                    ? 'bg-success-container text-on-success-container'
                    : 'bg-light-surface-container text-light-on-surface-variant'
                }`}
              >
                <span
                  className={`material-symbols-outlined text-[15px] ${
                    syncStatus === 'syncing' ? 'animate-spin' : ''
                  }`}
                >
                  {syncStatus === 'syncing'
                    ? 'sync'
                    : syncStatus === 'error'
                    ? 'error'
                    : syncStatus === 'success'
                    ? 'check_circle'
                    : 'cloud_sync'}
                </span>
                <span>
                  {syncStatus === 'syncing'
                    ? 'Syncing with Google Sheets...'
                    : syncStatus === 'error'
                    ? 'Sync Failed'
                    : syncStatus === 'success'
                    ? 'Sync Successful'
                    : 'Ready / Idle'}
                </span>
              </span>
            </div>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Synchronize client records directly from Google Sheets in 1 click or enable automatic periodic checks.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isAdmin && (
              <button
                type="button"
                disabled={syncStatus === 'syncing' || !settings.spreadsheetId}
                onClick={() => void runOneClickSync({ interactive: true })}
                className={`px-4 py-2 rounded font-label text-label-md transition-all inline-flex items-center gap-2 shadow-xs ${
                  syncStatus === 'syncing'
                    ? 'bg-light-surface-container text-light-on-surface-variant cursor-wait'
                    : 'bg-brand-navy text-on-brand-navy hover:bg-brand-navy-muted'
                }`}
                title="1-Click synchronize latest records from Google Sheets"
              >
                <span
                  className={`material-symbols-outlined text-[18px] ${
                    syncStatus === 'syncing' ? 'animate-spin text-accent-blue' : ''
                  }`}
                >
                  sync
                </span>
                <span>{syncStatus === 'syncing' ? 'Syncing...' : 'Sync Now (1-Click)'}</span>
              </button>
            )}
          </div>
        </header>

        {/* Sync Controls & Auto-Sync Settings Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Auto-Sync Toggle Card */}
          <div className="p-4 rounded border border-light-outline-variant bg-light-surface-container-low flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="font-label text-label-md text-light-on-surface block">
                  Automatic Synchronization
                </span>
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  Checks for Google Sheets updates when Admin opens the CRM and periodically every 15 minutes while CRM is open.
                </span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer shrink-0 mt-0.5">
                <input
                  type="checkbox"
                  disabled={!isAdmin}
                  checked={autoSyncEnabled}
                  onChange={(e) => void handleToggleAutoSync(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-light-outline-variant peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-success"></div>
              </label>
            </div>

            <div className="pt-2 border-t border-light-outline-variant/60 flex flex-wrap items-center justify-between text-label-sm font-mono text-light-on-surface-variant">
              <span>
                Status:{' '}
                <strong className={autoSyncEnabled ? 'text-success' : 'text-light-on-surface-variant'}>
                  {autoSyncEnabled ? 'ENABLED (Every 15 min)' : 'OFF'}
                </strong>
              </span>
              {autoSyncEnabled && (
                <span>
                  Next check:{' '}
                  <strong className="text-light-on-surface">
                    {nextSyncCountdown || '~15m'}
                  </strong>
                </span>
              )}
            </div>
          </div>

          {/* Sync Status & Info Card */}
          <div className="p-4 rounded border border-light-outline-variant bg-light-surface-container-low flex flex-col justify-between gap-2.5">
            <div>
              <span className="font-label text-label-md text-light-on-surface block">
                Last Synchronization Status
              </span>
              <p className="font-mono text-mono-sm text-light-on-surface mt-1 truncate">
                {settings.lastSyncAt ? settings.lastSyncAt : 'Never synchronized'}
              </p>
              <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5 line-clamp-2">
                {settings.lastSyncMessage || 'No sync activity recorded yet.'}
              </p>
            </div>

            <div className="pt-2 border-t border-light-outline-variant/60 flex flex-wrap items-center justify-between text-body-sm">
              <span className="text-light-on-surface-variant">
                Target Sheet:{' '}
                <strong className="font-label text-light-on-surface">
                  {detectedSpreadsheetName || settings.spreadsheetName || 'Details for CRM'}
                </strong>
              </span>
              <span className="font-mono text-label-sm px-2 py-0.5 rounded bg-light-surface border border-light-outline-variant">
                Tab: {sheetTabName || 'Details for CRM'}
              </span>
            </div>
          </div>
        </div>

        {/* Sync Summary Result Banner (if just completed) */}
        {syncSummary && (
          <div className="p-3.5 rounded border border-success/40 bg-success-container/20 flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-label text-label-md text-light-on-surface">
                <span className="material-symbols-outlined text-[18px] text-success">
                  cloud_done
                </span>
                <span>Last 1-Click Sync Completed ({syncSummary.completedAtIst})</span>
              </div>
              <button
                type="button"
                onClick={clearSyncSummary}
                className="text-light-on-surface-variant hover:text-light-on-surface text-label-sm font-label"
              >
                Dismiss
              </button>
            </div>
            <p className="font-body text-body-sm text-light-on-surface">
              {syncSummary.message}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center pt-1">
              <div className="p-2 rounded bg-light-surface border border-light-outline-variant">
                <span className="font-headline text-headline-sm text-success block">+{syncSummary.addedCount}</span>
                <span className="font-label text-label-sm text-light-on-surface-variant">New</span>
              </div>
              <div className="p-2 rounded bg-light-surface border border-light-outline-variant">
                <span className="font-headline text-headline-sm text-accent-blue block">~{syncSummary.updatedCount}</span>
                <span className="font-label text-label-sm text-light-on-surface-variant">Updated</span>
              </div>
              <div className="p-2 rounded bg-light-surface border border-light-outline-variant">
                <span className="font-headline text-headline-sm text-light-on-surface block">={syncSummary.unchangedCount}</span>
                <span className="font-label text-label-sm text-light-on-surface-variant">Unchanged</span>
              </div>
              <div className="p-2 rounded bg-light-surface border border-light-outline-variant">
                <span className="font-headline text-headline-sm text-warning block">-{syncSummary.archivedCount}</span>
                <span className="font-label text-label-sm text-light-on-surface-variant">Archived</span>
              </div>
            </div>
          </div>
        )}

        {/* Technical Architecture Notice */}
        <div className="p-3.5 rounded bg-light-surface-container border border-light-outline-variant/80 text-body-sm flex flex-col gap-1.5">
          <div className="flex items-center gap-1.5 font-label text-label-sm text-light-on-surface">
            <span className="material-symbols-outlined text-[16px] text-accent-blue">info</span>
            <span>Zero-Cost Serverless Sync Architecture</span>
          </div>
          <p className="font-body text-label-sm text-light-on-surface-variant leading-relaxed">
            Automatic synchronization runs while an Admin has this CRM open in a browser tab. To prevent duplicate database writes and preserve Firebase Spark free-tier quotas, the system checks for differences first and only executes writes when actual source cell changes occur.
          </p>
          <p className="font-body text-label-sm text-light-on-surface-variant leading-relaxed">
            <strong>Unattended background sync (when browser is closed):</strong> Because Netlify is static hosting and paid Cloud Run is strictly disabled to avoid billing, browser timers sleep when all windows are closed. For 100% free background sync when your computer is off, you can install a free Google Apps Script onEdit trigger in your Google Sheet.
          </p>
        </div>
      </section>

      {/* 2. Advanced Source Connection & Manual Configuration */}
      <section className="bg-light-surface border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
        <header className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-light-outline-variant">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-headline text-headline-sm text-light-on-surface">
                Advanced Source Connection &amp; Tab Mapping
              </h2>
              <span className="px-2 py-0.5 rounded bg-light-surface-container text-light-on-surface-variant font-label text-label-sm">
                Google Sheets · Read-only Master Source
              </span>
              <span className={`px-2 py-0.5 rounded font-label text-label-sm ${statusBadge.classes}`}>
                {statusBadge.label}
              </span>
            </div>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              {sheetsAuth.message}
            </p>
            {sheetsAuth.connected && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-body-sm font-body text-light-on-surface-variant">
                <span>
                  Authorized account:{' '}
                  <strong className="font-label text-light-on-surface">
                    {sheetsAuth.accountEmail || currentUser?.email}
                  </strong>
                </span>
                <span>
                  Scope:{' '}
                  <strong className="font-label text-light-on-surface">
                    Read-only Sheets verified
                  </strong>
                </span>
                <span>
                  Credential store:{' '}
                  <strong className="font-label text-light-on-surface">
                    Backend memory + encrypted HttpOnly cookie
                  </strong>
                </span>
                {sheetsAuth.expiresInMinutes !== null && (
                  <span>
                    Session remaining:{' '}
                    <strong className="font-mono text-mono-sm text-light-on-surface">
                      ~{sheetsAuth.expiresInMinutes} min
                    </strong>
                  </span>
                )}
              </div>
            )}
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Last sync:{' '}
              <span className="font-mono text-mono-sm text-light-on-surface">
                {settings.lastSyncAt || 'Never'} — {settings.lastSyncMessage}
              </span>
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {isAdmin && (
              <button
                type="button"
                disabled={authBusy || syncBusy}
                onClick={() => void handleReconnect()}
                className={`px-3.5 py-2 rounded border font-label text-label-sm transition-colors disabled:opacity-50 ${statusBadge.buttonClasses}`}
              >
                {authBusy ? 'Authorizing...' : statusBadge.buttonLabel}
              </button>
            )}
          </div>
        </header>

        {syncError && (
          <div
            role="alert"
            className="p-3.5 rounded bg-light-error-container text-light-on-error-container font-body text-body-sm flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2 flex-1 min-w-0">
              <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5" aria-hidden="true">
                error
              </span>
              <span>{syncError}</span>
            </div>
            {isAdmin && !sheetsAuth.connected && (
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void handleReconnect()}
                className="px-3 py-1.5 rounded bg-brand-navy text-on-brand-navy font-label text-label-sm shrink-0 hover:bg-brand-navy-muted"
              >
                Reconnect Google Sheets
              </button>
            )}
          </div>
        )}

        {testResult && (
          <div
            className={`p-3.5 rounded border text-body-sm flex flex-col gap-2 ${
              testResult.ok
                ? 'bg-success-container/35 border-success text-light-on-surface'
                : 'bg-warning-container/40 border-warning text-light-on-surface'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-label text-label-md">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  {testResult.ok ? 'verified' : 'warning'}
                </span>
                <span>
                  {testResult.ok
                    ? `Spreadsheet & Worksheet Verified: ${testResult.spreadsheetName}`
                    : `Connection Test Attention Needed`}
                </span>
              </div>
              {testResult.testedTabName && (
                <span className="px-2 py-0.5 rounded bg-light-surface border border-light-outline-variant font-mono text-mono-sm">
                  Tab: {testResult.testedTabName}
                </span>
              )}
            </div>
            {testResult.ok ? (
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Successfully read worksheet <strong>{testResult.testedTabName}</strong> ({testResult.sampleRowCount}{' '}
                sample rows checked
                {testResult.headersDetected.length > 0
                  ? ` · Headers: ${testResult.headersDetected.slice(0, 5).join(', ')}`
                  : ''}
                ).
              </p>
            ) : (
              <p className="font-body text-body-sm text-light-on-surface-variant">
                {testResult.error}
              </p>
            )}
            {testResult.tabs.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="font-label text-label-sm text-light-on-surface-variant mr-1">
                  Available Tabs:
                </span>
                {testResult.tabs.map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => {
                      setSheetTabName(tab);
                      setSyncError(null);
                    }}
                    className={`px-2 py-0.5 rounded border font-label text-label-sm transition-colors ${
                      tab.trim().toLowerCase() === sheetTabName.trim().toLowerCase()
                        ? 'bg-brand-navy text-on-brand-navy border-brand-navy'
                        : 'bg-light-surface border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {isAdmin ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
              <label className="flex flex-col gap-1.5 sm:col-span-2">
                <span className="font-label text-label-md text-light-on-surface">
                  Google Sheet URL or Spreadsheet ID
                </span>
                <input
                  type="text"
                  value={sheetInput}
                  onChange={(e) => {
                    setSheetInput(e.target.value);
                    setSyncError(null);
                  }}
                  placeholder="https://docs.google.com/spreadsheets/d/..."
                  className="rounded border border-light-outline-variant bg-light-surface px-3 py-2 font-mono text-mono-sm text-light-on-surface"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">
                  Worksheet Tab
                </span>
                {availableTabs.length > 0 ? (
                  <select
                    value={sheetTabName}
                    onChange={(e) => {
                      setSheetTabName(e.target.value);
                      setSyncError(null);
                    }}
                    className="rounded border border-light-outline-variant bg-light-surface px-3 py-2 text-body-md"
                  >
                    {!availableTabs.includes(sheetTabName) && sheetTabName && (
                      <option value={sheetTabName}>{sheetTabName}</option>
                    )}
                    {availableTabs.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={sheetTabName}
                    onChange={(e) => {
                      setSheetTabName(e.target.value);
                      setSyncError(null);
                    }}
                    placeholder="Details for CRM"
                    className="rounded border border-light-outline-variant bg-light-surface px-3 py-2 text-body-md"
                  />
                )}
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={syncBusy || authBusy || !sheetInput.trim()}
                  onClick={() => void handleLoadTabs()}
                  className="px-3.5 py-2 rounded border border-light-outline-variant bg-light-surface font-label text-label-md hover:bg-light-surface-container-low disabled:opacity-50"
                >
                  1. Detect Tabs
                </button>
                <button
                  type="button"
                  disabled={syncBusy || authBusy || !sheetInput.trim()}
                  onClick={() => void handleTestConnection()}
                  className="px-3.5 py-2 rounded border border-light-outline-variant bg-light-surface font-label text-label-md hover:bg-light-surface-container-low disabled:opacity-50"
                >
                  Test Connection
                </button>
                <button
                  type="button"
                  disabled={syncBusy || authBusy || !sheetInput.trim()}
                  onClick={() => void handlePreviewGoogleSheet()}
                  className="px-4 py-2 rounded bg-brand-navy text-on-brand-navy font-label text-label-md hover:bg-brand-navy-muted disabled:opacity-50"
                >
                  {syncBusy ? 'Reading Source...' : '2. Preview Client Sync'}
                </button>
              </div>

              <label className="inline-flex items-center gap-2 px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low font-label text-label-sm cursor-pointer hover:bg-light-surface-container">
                <span className="material-symbols-outlined text-[16px]">upload_file</span>
                <span>Or Upload Client CSV</span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={(e) => void handleCsvUpload(e)}
                  className="hidden"
                />
              </label>
            </div>
          </>
        ) : (
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Only workspace Admins can trigger data synchronization or modify source connections.
          </p>
        )}

        {/* Sync Preview Diff Panel */}
        {preview && (
          <div className="mt-2 p-4 rounded border border-accent-blue bg-info-container/20 flex flex-col gap-4">
            <header className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-headline text-title-md text-light-on-surface">
                  Sync Preview — {preview.spreadsheetName} [{preview.sheetTabName}]
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Scanned {preview.totalRowsScanned} client records · Review changes before applying updates.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPreview(null)}
                  className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface font-label text-label-sm"
                >
                  Discard
                </button>
                <button
                  type="button"
                  disabled={syncBusy}
                  onClick={() => void handleConfirmSync()}
                  className="px-4 py-1.5 rounded bg-success text-on-success font-label text-label-md hover:opacity-90 disabled:opacity-50"
                >
                  {syncBusy ? 'Syncing...' : 'Confirm & Apply Sync'}
                </button>
              </div>
            </header>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="p-2.5 rounded bg-light-surface border border-light-outline-variant">
                <span className="font-label text-label-sm text-light-on-surface-variant block">New Clients</span>
                <span className="font-headline text-headline-sm text-success">{preview.newClients.length}</span>
              </div>
              <div className="p-2.5 rounded bg-light-surface border border-light-outline-variant">
                <span className="font-label text-label-sm text-light-on-surface-variant block">Updated</span>
                <span className="font-headline text-headline-sm text-accent-blue">{preview.updatedClients.length}</span>
              </div>
              <div className="p-2.5 rounded bg-light-surface border border-light-outline-variant">
                <span className="font-label text-label-sm text-light-on-surface-variant block">Unchanged</span>
                <span className="font-headline text-headline-sm">{preview.unchangedCount}</span>
              </div>
              <div className="p-2.5 rounded bg-light-surface border border-light-outline-variant">
                <span className="font-label text-label-sm text-light-on-surface-variant block">To Archive</span>
                <span className="font-headline text-headline-sm text-warning">{preview.toArchive.length}</span>
              </div>
              <div className="p-2.5 rounded bg-light-surface border border-light-outline-variant">
                <span className="font-label text-label-sm text-light-on-surface-variant block">Sample Records</span>
                <span className="font-headline text-headline-sm text-light-on-surface-variant">{preview.sampleRows.length}</span>
              </div>
            </div>

            {preview.sampleRows.length > 0 && (
              <div className="p-3 rounded bg-warning-container/60 border border-warning flex flex-wrap items-center justify-between gap-2">
                <div className="font-body text-body-sm text-on-warning-container">
                  Detected <strong>{preview.sampleRows.length}</strong> sample/example records (e.g.{' '}
                  {preview.sampleRows.slice(0, 2).map((s) => s.clientName).join(', ')}). Excluded from
                  production by default.
                </div>
                <label className="inline-flex items-center gap-2 font-label text-label-sm text-on-warning-container cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeSampleRows}
                    onChange={(e) => setIncludeSampleRows(e.target.checked)}
                  />
                  <span>Include sample records anyway</span>
                </label>
              </div>
            )}

            {preview.warnings.length > 0 && (
              <div className="p-3 rounded bg-light-surface border border-light-outline-variant text-body-sm text-light-on-surface-variant">
                {preview.warnings.slice(0, 5).map((w) => (
                  <p key={w}>{w}</p>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Tier Contact Frequency Rules */}
      <section className="bg-light-surface border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
        <header className="pb-3 border-b border-light-outline-variant">
          <h2 className="font-headline text-headline-sm text-light-on-surface">
            Tier Contact Frequency Rules
          </h2>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Maximum days allowed between contacts before flagging a client as Frequency Exceeded.
          </p>
        </header>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-md text-light-on-surface">Tier A Frequency Limit (Days)</span>
            <input
              type="number"
              min={1}
              max={365}
              disabled={!isAdmin}
              value={tierA}
              onChange={(e) => setTierA(Number(e.target.value))}
              className="rounded border border-light-outline-variant bg-light-surface px-3 py-2 font-mono text-mono-sm"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-md text-light-on-surface">Tier B Frequency Limit (Days)</span>
            <input
              type="number"
              min={1}
              max={365}
              disabled={!isAdmin}
              value={tierB}
              onChange={(e) => setTierB(Number(e.target.value))}
              className="rounded border border-light-outline-variant bg-light-surface px-3 py-2 font-mono text-mono-sm"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-md text-light-on-surface">Tier C Frequency Limit (Days)</span>
            <input
              type="number"
              min={1}
              max={365}
              disabled={!isAdmin}
              value={tierC}
              onChange={(e) => setTierC(Number(e.target.value))}
              className="rounded border border-light-outline-variant bg-light-surface px-3 py-2 font-mono text-mono-sm"
            />
          </label>
        </div>
      </section>

      {/* Outcome Follow-up Rules */}
      <section className="bg-light-surface border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
        <header className="pb-3 border-b border-light-outline-variant">
          <h2 className="font-headline text-headline-sm text-light-on-surface">
            Outcome Follow-up Rules
          </h2>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Automatically determines the suggested next follow-up date and default next action when logging calls.
          </p>
        </header>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th className="px-3 py-2 font-label text-label-sm">Call Outcome</th>
                <th className="px-3 py-2 font-label text-label-sm w-28">Default Days</th>
                <th className="px-3 py-2 font-label text-label-sm">What To Do Next</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {outcomeRules.map((rule, idx) => (
                <tr key={rule.outcome}>
                  <td className="px-3 py-2.5 font-label text-label-md text-light-on-surface">
                    {rule.outcome}
                  </td>
                  <td className="px-3 py-2.5">
                    <input
                      type="number"
                      min={0}
                      max={365}
                      disabled={!isAdmin}
                      value={rule.defaultDays}
                      onChange={(e) => updateOutcomeRule(idx, 'defaultDays', Number(e.target.value))}
                      className="w-20 rounded border border-light-outline-variant px-2 py-1 font-mono text-mono-sm"
                    />
                  </td>
                  <td className="px-3 py-2.5">
                    <input
                      type="text"
                      disabled={!isAdmin}
                      value={rule.suggestedNextAction}
                      onChange={(e) => updateOutcomeRule(idx, 'suggestedNextAction', e.target.value)}
                      className="w-full rounded border border-light-outline-variant px-2.5 py-1 text-body-sm"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Workflow Preferences */}
      <section className="bg-light-surface border border-light-outline-variant rounded-md p-5 flex flex-col gap-3">
        <h2 className="font-headline text-headline-sm text-light-on-surface">
          Workflow Guardrails &amp; Preferences
        </h2>
        <label className="flex items-center justify-between py-2 border-b border-light-outline-variant cursor-pointer">
          <span className="font-body text-body-md text-light-on-surface">
            Highlight Frequency Exceeded accounts in Daily Call List
          </span>
          <input
            type="checkbox"
            disabled={!isAdmin}
            checked={highlightCadence}
            onChange={(e) => setHighlightCadence(e.target.checked)}
          />
        </label>
        <label className="flex items-center justify-between py-2 border-b border-light-outline-variant cursor-pointer">
          <span className="font-body text-body-md text-light-on-surface">
            Enable daily owner queue digest summary
          </span>
          <input
            type="checkbox"
            disabled={!isAdmin}
            checked={dailyDigest}
            onChange={(e) => setDailyDigest(e.target.checked)}
          />
        </label>
        <label className="flex items-center justify-between py-2 cursor-pointer">
          <span className="font-body text-body-md text-light-on-surface">
            Allow authorized exception to skip Next Follow-up Date (not recommended)
          </span>
          <input
            type="checkbox"
            disabled={!isAdmin}
            checked={allowNoDateException}
            onChange={(e) => setAllowNoDateException(e.target.checked)}
          />
        </label>
      </section>
    </AppShell>
  );
};
