import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  auth,
  createGoogleSignInProvider,
  testConnection,
} from '../lib/firebase';
import {
  adminDeleteCallLog,
  adminEditCallLog,
  adminSaveAppSettings,
  adminUpdateUserProfile,
  commitSheetSyncBatch,
  ensureUserProfile,
  fetchAppSettings,
  fetchAuditLogs,
  fetchCallLogs,
  fetchClientsAndFollowups,
  fetchSyncRuns,
  fetchTeamUsers,
  logInteractionAtomic,
  saveClientNotes,
} from '../services/crmFirestore';
import {
  buildCallListQueue,
  buildSheetSyncPreview,
  DEFAULT_APP_SETTINGS,
  escapeCsvCell,
  evaluateClientFollowUp,
  evaluateInteractionPayload,
  extractSpreadsheetId,
  formatIstTimestamp,
  getTodayIstIso,
  isHeaderLikeClient,
} from '../shared/crmRules';
import type {
  AppSettingsDoc,
  AuditLogDoc,
  CallLogDoc,
  CallType,
  ClientFollowupDoc,
  ClientMasterDoc,
  ClientViewModel,
  PageRoute,
  SheetsConnectionState,
  SheetSyncPreview,
  SpreadsheetTestResult,
  SyncRunDoc,
  SyncStatusType,
  SyncSummaryResult,
  UserProfile,
  UserRole,
  UserStatus,
} from '../types/crm';

export const DEFAULT_PUBLIC_PROFILE: UserProfile = {
  uid: 'shared-team-access',
  email: 'team@vijayvallabhknitfab.com',
  displayName: 'Vijay Vallabh Team',
  initials: 'VV',
  role: 'Admin',
  ownerName: 'Team',
  status: 'active',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

interface StoredSheetsSession {
  accessToken: string;
  accountEmail: string;
  expiresAtMs: number;
  connectedAtIst: string;
  scopeVerified: boolean;
}

const SHEETS_SESSION_KEY = 'vvk_crm_sheets_auth_session';

function getStoredSheetsSession(): StoredSheetsSession | null {
  try {
    const raw = sessionStorage.getItem(SHEETS_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSheetsSession;
    if (!parsed?.accessToken || typeof parsed.expiresAtMs !== 'number') {
      sessionStorage.removeItem(SHEETS_SESSION_KEY);
      return null;
    }
    // Check if token has expired or is within 15 seconds of expiration
    if (Date.now() >= parsed.expiresAtMs - 15_000) {
      sessionStorage.removeItem(SHEETS_SESSION_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function saveStoredSheetsSession(session: StoredSheetsSession): void {
  try {
    sessionStorage.setItem(SHEETS_SESSION_KEY, JSON.stringify(session));
  } catch (err) {
    console.warn('[crm-sheets] Failed to save session to sessionStorage', err);
  }
}

function clearStoredSheetsSession(): void {
  try {
    sessionStorage.removeItem(SHEETS_SESSION_KEY);
  } catch {
    // Ignore
  }
}

function getApiUrl(path: string): string {
  const base = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
  const clean = path.startsWith('/') ? path : `/${path}`;
  return base ? `${base}${clean}` : clean;
}

export interface ReconnectSheetsResult {
  connected: boolean;
  status: SheetsConnectionState;
  testResult: SpreadsheetTestResult | null;
  error?: string;
}

const DEFAULT_SHEETS_STATE: SheetsConnectionState = {
  connected: false,
  status: 'checking',
  accountEmail: '',
  expiresAtMs: null,
  expiresInMinutes: null,
  connectedAtIst: '',
  scopeVerified: false,
  message: 'Checking Google Sheets authorization...',
};

interface CrmContextValue {
  firebaseUser: User | null;
  currentUser: UserProfile | null;
  authReady: boolean;
  dataLoading: boolean;
  authError: string | null;
  route: PageRoute;
  selectedClientId: string;
  todayIso: string;

  // Data sets
  clients: ClientViewModel[];
  callListQueue: ClientViewModel[];
  callLogs: CallLogDoc[];
  teamUsers: UserProfile[];
  auditLogs: AuditLogDoc[];
  syncRuns: SyncRunDoc[];
  settings: AppSettingsDoc;

  // Google Sheets authorization status (survives page refresh in session)
  sheetsAuth: SheetsConnectionState;
  hasSheetsToken: boolean;
  needsSheetsReauth: boolean;

  // UI state
  toastMessage: string | null;
  dismissToast: () => void;
  showToast: (msg: string) => void;

  // Navigation
  navigate: (route: PageRoute, clientId?: string) => void;

  // Auth Actions
  signInWithGoogle: () => Promise<void>;
  refreshSheetsStatus: (verify?: boolean) => Promise<SheetsConnectionState>;
  reconnectGoogleSheets: (options?: {
    spreadsheetIdOrUrl?: string;
    sheetTabName?: string;
  }) => Promise<ReconnectSheetsResult>;
  testSpreadsheetConnection: (
    spreadsheetIdOrUrl: string,
    sheetTabName?: string
  ) => Promise<SpreadsheetTestResult>;
  logout: () => Promise<void>;
  refreshAllData: () => Promise<void>;

  // Core CRM Mutations
  logInteraction: (payload: {
    clientId: string;
    callDate: string;
    callType: CallType;
    outcome: string;
    discussionSummary: string;
    nextAction: string;
    nextFollowUpDate: string;
  }) => Promise<{ ok: boolean; errors?: string[] }>;

  updateClientNotes: (clientId: string, notes: string) => Promise<void>;

  editCallLog: (
    log: CallLogDoc,
    updates: {
      callType: CallType;
      outcome: string;
      discussionSummary: string;
      nextAction: string;
      suggestedFollowUpDate: string;
      nextFollowUpDate: string;
    },
    reason: string
  ) => Promise<void>;

  deleteCallLog: (log: CallLogDoc, reason: string) => Promise<void>;

  updateUserAccount: (
    target: UserProfile,
    role: UserRole,
    ownerName: string,
    status: UserStatus
  ) => Promise<void>;

  saveSettings: (next: AppSettingsDoc) => Promise<void>;

  // Google Sheets Sync Actions
  fetchSheetMetadata: (
    spreadsheetIdOrUrl: string
  ) => Promise<{ spreadsheetId: string; spreadsheetName: string; tabs: string[] }>;

  previewSheetSync: (params: {
    spreadsheetIdOrUrl?: string;
    sheetTabName?: string;
    spreadsheetName?: string;
    csvRows?: string[][];
  }) => Promise<SheetSyncPreview>;

  commitSheetSync: (
    preview: SheetSyncPreview,
    includeSampleRows: boolean
  ) => Promise<SyncRunDoc>;

  exportCsvReport: (clientsSubset: ClientViewModel[], reportName: string) => Promise<void>;

  // Google Sheets Auto-Sync & 1-Click Sync
  syncStatus: SyncStatusType;
  syncSummary: SyncSummaryResult | null;
  syncError: string | null;
  nextSyncCountdown: string | null;
  runOneClickSync: (options?: { silentIfUnchanged?: boolean; interactive?: boolean }) => Promise<SyncSummaryResult>;
  clearSyncSummary: () => void;
}

const CrmContext = createContext<CrmContextValue | undefined>(undefined);

export const CrmProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(DEFAULT_PUBLIC_PROFILE);
  const [authReady, setAuthReady] = useState(false);
  const [dataLoading, setDataLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [route, setRoute] = useState<PageRoute>('dashboard');
  const [selectedClientId, setSelectedClientId] = useState<string>('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // In-memory OAuth access token for direct Google Sheets API calls
  const clientAccessTokenRef = useRef<string | null>(null);

  // Google Sheets authorization state
  const [sheetsAuth, setSheetsAuth] = useState<SheetsConnectionState>(() => {
    const stored = getStoredSheetsSession();
    if (stored) {
      clientAccessTokenRef.current = stored.accessToken;
      const remainingMinutes = Math.max(0, Math.floor((stored.expiresAtMs - Date.now()) / 60000));
      return {
        connected: true,
        status: 'connected',
        accountEmail: stored.accountEmail,
        expiresAtMs: stored.expiresAtMs,
        expiresInMinutes: remainingMinutes,
        connectedAtIst: stored.connectedAtIst,
        scopeVerified: stored.scopeVerified,
        storageMode: 'direct_oauth_session',
        message: `Google Sheets authorization active for ${stored.accountEmail}.`,
      };
    }
    return DEFAULT_SHEETS_STATE;
  });

  // Raw Firestore docs
  const [masters, setMasters] = useState<ClientMasterDoc[]>([]);
  const [followupsMap, setFollowupsMap] = useState<Map<string, ClientFollowupDoc>>(new Map());
  const [callLogs, setCallLogs] = useState<CallLogDoc[]>([]);
  const [teamUsers, setTeamUsers] = useState<UserProfile[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogDoc[]>([]);
  const [syncRuns, setSyncRuns] = useState<SyncRunDoc[]>([]);
  const [settings, setSettings] = useState<AppSettingsDoc>(DEFAULT_APP_SETTINGS);

  // Google Sheets Auto-Sync & 1-Click Sync state
  const [syncStatus, setSyncStatus] = useState<SyncStatusType>('idle');
  const [syncSummary, setSyncSummary] = useState<SyncSummaryResult | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [nextSyncCountdown, setNextSyncCountdown] = useState<string | null>(null);
  const syncMutexRef = useRef<boolean>(false);
  const nextSyncDueTimeRef = useRef<number | null>(null);
  const hasRunInitialAutoSyncRef = useRef<boolean>(false);
  const lastSyncTimestampRef = useRef<number>(0);

  const clearSyncSummary = useCallback(() => {
    setSyncSummary(null);
  }, []);

  const todayIso = useMemo(() => getTodayIstIso(), []);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  const dismissToast = useCallback(() => {
    setToastMessage(null);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  // Restore stored session if present on mount
  useEffect(() => {
    const stored = getStoredSheetsSession();
    if (stored) {
      clientAccessTokenRef.current = stored.accessToken;
      const remainingMinutes = Math.max(0, Math.floor((stored.expiresAtMs - Date.now()) / 60000));
      setSheetsAuth({
        connected: true,
        status: 'connected',
        accountEmail: stored.accountEmail,
        expiresAtMs: stored.expiresAtMs,
        expiresInMinutes: remainingMinutes,
        connectedAtIst: stored.connectedAtIst,
        scopeVerified: stored.scopeVerified,
        storageMode: 'direct_oauth_session',
        message: `Google Sheets authorization active for ${stored.accountEmail}.`,
      });
    } else {
      setSheetsAuth({
        connected: false,
        status: 'disconnected',
        accountEmail: '',
        expiresAtMs: null,
        expiresInMinutes: null,
        connectedAtIst: '',
        scopeVerified: false,
        message: 'Google Sheets not connected. Click Reconnect Google Sheets to authorize access.',
      });
    }
  }, []);

  const fetchSheetsStatusForUser = useCallback(
    async (user: User, _verify = false): Promise<SheetsConnectionState> => {
      // 1. Check client-side stored session first (for serverless/Netlify deployment)
      const stored = getStoredSheetsSession();
      if (stored) {
        clientAccessTokenRef.current = stored.accessToken;
        const remainingMinutes = Math.max(0, Math.floor((stored.expiresAtMs - Date.now()) / 60000));
        const status: SheetsConnectionState = {
          connected: true,
          status: 'connected',
          accountEmail: stored.accountEmail,
          expiresAtMs: stored.expiresAtMs,
          expiresInMinutes: remainingMinutes,
          connectedAtIst: stored.connectedAtIst,
          scopeVerified: stored.scopeVerified,
          storageMode: 'direct_oauth_session',
          message: `Google Sheets authorization active for ${stored.accountEmail}.`,
        };
        setSheetsAuth(status);
        return status;
      }

      // 2. If no client session, try backend in case running with full-stack server
      try {
        const idToken = await user.getIdToken();
        const res = await fetch(getApiUrl('/api/sheets/status'), {
          method: 'GET',
          credentials: 'include',
          headers: {
            Authorization: `Bearer ${idToken}`,
          },
        });
        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.includes('application/json')) {
          const status = (await res.json()) as SheetsConnectionState;
          setSheetsAuth(status);
          return status;
        }
      } catch {
        // Static hosting fallback
      }

      const fallback: SheetsConnectionState = {
        connected: false,
        status: 'disconnected',
        accountEmail: user.email || '',
        expiresAtMs: null,
        expiresInMinutes: null,
        connectedAtIst: '',
        scopeVerified: false,
        message: 'Google Sheets not connected. Click Reconnect Google Sheets to authorize access.',
      };
      setSheetsAuth(fallback);
      return fallback;
    },
    []
  );

  const testSpreadsheetConnection = useCallback(
    async (
      spreadsheetIdOrUrl: string,
      sheetTabName?: string
    ): Promise<SpreadsheetTestResult> => {
      const sheetId = extractSpreadsheetId(spreadsheetIdOrUrl) || spreadsheetIdOrUrl.trim();
      if (!sheetId) {
        return {
          ok: false,
          spreadsheetId: '',
          spreadsheetName: '',
          tabs: [],
          testedTabName: sheetTabName || '',
          tabFound: false,
          tabReadable: false,
          sampleRowCount: 0,
          headersDetected: [],
          error: 'Please enter a valid Google Sheets URL or Spreadsheet ID.',
        };
      }

      let token = clientAccessTokenRef.current;
      if (!token) {
        const stored = getStoredSheetsSession();
        if (stored) {
          token = stored.accessToken;
          clientAccessTokenRef.current = stored.accessToken;
        }
      }

      if (!token) {
        return {
          ok: false,
          spreadsheetId: sheetId,
          spreadsheetName: '',
          tabs: [],
          testedTabName: sheetTabName || '',
          tabFound: false,
          tabReadable: false,
          sampleRowCount: 0,
          headersDetected: [],
          error: 'Google Sheets authorization required. Click Connect Google Sheets.',
        };
      }

      try {
        const metaRes = await fetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sheetId)}?fields=properties.title,sheets.properties.title`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (!metaRes.ok) {
          if (metaRes.status === 401) {
            clearStoredSheetsSession();
            clientAccessTokenRef.current = null;
            setSheetsAuth((prev) => ({
              ...prev,
              connected: false,
              status: 'expired',
              expiresInMinutes: null,
              scopeVerified: false,
              message: 'Google Sheets authorization expired. Please click Reconnect Google Sheets.',
            }));
            return {
              ok: false,
              spreadsheetId: sheetId,
              spreadsheetName: '',
              tabs: [],
              testedTabName: sheetTabName || '',
              tabFound: false,
              tabReadable: false,
              sampleRowCount: 0,
              headersDetected: [],
              error: 'Google authorization token expired. Please reconnect Google Sheets.',
            };
          }
          if (metaRes.status === 403) {
            return {
              ok: false,
              spreadsheetId: sheetId,
              spreadsheetName: '',
              tabs: [],
              testedTabName: sheetTabName || '',
              tabFound: false,
              tabReadable: false,
              sampleRowCount: 0,
              headersDetected: [],
              error: 'Access forbidden (403). The connected Google account does not have read access to this spreadsheet.',
            };
          }
          const errText = await metaRes.text();
          return {
            ok: false,
            spreadsheetId: sheetId,
            spreadsheetName: '',
            tabs: [],
            testedTabName: sheetTabName || '',
            tabFound: false,
            tabReadable: false,
            sampleRowCount: 0,
            headersDetected: [],
            error: `Spreadsheet check failed (${metaRes.status}): ${errText.slice(0, 160)}`,
          };
        }

        const metaData = await metaRes.json();
        const title = metaData.properties?.title || 'Google Spreadsheet';
        const tabs = (metaData.sheets || [])
          .map((s: { properties?: { title?: string } }) => s.properties?.title || '')
          .filter(Boolean);
        const effectiveTab = sheetTabName || tabs[0] || 'Details for CRM';
        const range = `'${effectiveTab.replace(/'/g, "''")}'!A1:J10`;
        const valRes = await fetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sheetId)}/values/${encodeURIComponent(range)}?majorDimension=ROWS&valueRenderOption=FORMATTED_VALUE`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        const valData = valRes.ok ? await valRes.json() : { values: [] };
        const rows = (valData.values || []) as string[][];
        const headers = rows[0] || [];
        return {
          ok: true,
          spreadsheetId: sheetId,
          spreadsheetName: title,
          tabs,
          testedTabName: effectiveTab,
          tabFound: true,
          tabReadable: true,
          sampleRowCount: Math.max(0, rows.length - 1),
          headersDetected: headers,
        };
      } catch (clientErr) {
        return {
          ok: false,
          spreadsheetId: sheetId,
          spreadsheetName: '',
          tabs: [],
          testedTabName: sheetTabName || '',
          tabFound: false,
          tabReadable: false,
          sampleRowCount: 0,
          headersDetected: [],
          error: clientErr instanceof Error ? clientErr.message : 'Failed to reach Google Sheets API.',
        };
      }
    },
    []
  );

  const registerSheetsAccessToken = useCallback(
    async (
      user: User,
      accessToken: string,
      options?: { spreadsheetIdOrUrl?: string; sheetTabName?: string }
    ): Promise<ReconnectSheetsResult> => {
      clientAccessTokenRef.current = accessToken;
      const expiresAtMs = Date.now() + 3500 * 1000;
      const connectedAtIst = formatIstTimestamp(new Date());

      const session: StoredSheetsSession = {
        accessToken,
        accountEmail: user.email || '',
        expiresAtMs,
        connectedAtIst,
        scopeVerified: true,
      };
      saveStoredSheetsSession(session);

      const clientState: SheetsConnectionState = {
        connected: true,
        status: 'connected',
        accountEmail: user.email || '',
        expiresAtMs,
        expiresInMinutes: 58,
        connectedAtIst,
        scopeVerified: true,
        storageMode: 'direct_oauth_session',
        message: `Google Sheets authorization active for ${user.email || 'user'}.`,
      };
      setSheetsAuth(clientState);

      // Best-effort backend notification (silently ignored on static Netlify hosting)
      try {
        const idToken = await user.getIdToken();
        await fetch(getApiUrl('/api/sheets/connect'), {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            googleAccessToken: accessToken,
            spreadsheetIdOrUrl: options?.spreadsheetIdOrUrl ?? '',
            sheetTabName: options?.sheetTabName ?? '',
          }),
        });
      } catch {
        // Backend optional
      }

      // Verify connection to the configured spreadsheet directly via Google Sheets API
      const testResult = await testSpreadsheetConnection(
        options?.spreadsheetIdOrUrl ?? settings.spreadsheetId,
        options?.sheetTabName ?? settings.sheetTabName
      );

      return {
        connected: true,
        status: clientState,
        testResult,
      };
    },
    [settings.spreadsheetId, settings.sheetTabName, testSpreadsheetConnection]
  );

  const loadCrmData = useCallback(
    async (profile: UserProfile, activeUser?: User | null) => {
      if (profile.status !== 'active') {
        setAuthError(
          'Your CRM account is currently inactive. Contact the Admin (info@vijayvallabhknitfab.com).'
        );
        return;
      }

      setDataLoading(true);
      try {
        const isPrivileged = profile.role === 'Admin' || profile.role === 'Manager';
        const [loadedSettings, clientData, logs] = await Promise.all([
          fetchAppSettings(profile),
          fetchClientsAndFollowups(profile),
          fetchCallLogs(profile),
        ]);

        const sanitizedMasters = clientData.masters.filter((m) => !isHeaderLikeClient(m));

        setSettings(loadedSettings);
        setMasters(sanitizedMasters);
        setFollowupsMap(clientData.followups);
        setCallLogs(logs);

        if (isPrivileged) {
          const [users, audits, syncs] = await Promise.all([
            fetchTeamUsers(),
            fetchAuditLogs(),
            fetchSyncRuns(),
          ]);
          setTeamUsers(users);
          setAuditLogs(audits);
          setSyncRuns(syncs);
        } else {
          setTeamUsers([profile]);
          setAuditLogs([]);
          setSyncRuns([]);
        }

        const userForStatus = activeUser ?? auth.currentUser;
        if (profile.role === 'Admin' && userForStatus) {
          const stored = getStoredSheetsSession();
          if (!stored) {
            await fetchSheetsStatusForUser(userForStatus, false);
          }
        }
      } finally {
        setDataLoading(false);
      }
    },
    [fetchSheetsStatusForUser]
  );

  useEffect(() => {
    let cancelled = false;
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthError(null);
      if (!user) {
        // Direct public browser access without login: unauthenticated visitors receive shared team profile with Admin access
        setCurrentUser(DEFAULT_PUBLIC_PROFILE);
        try {
          await loadCrmData(DEFAULT_PUBLIC_PROFILE, null);
        } catch (err) {
          console.warn('[crm-public] Error loading CRM data for public session:', err);
        } finally {
          if (!cancelled) setAuthReady(true);
        }
        return;
      }

      try {
        await testConnection();
        const profile = await ensureUserProfile(user);
        if (!cancelled) {
          setCurrentUser(profile);
          await loadCrmData(profile, user);
        }
      } catch (err) {
        console.warn(
          '[crm-auth] Could not load profile for signed-in user, falling back to shared profile:',
          err
        );
        if (!cancelled) {
          setCurrentUser(DEFAULT_PUBLIC_PROFILE);
          await loadCrmData(DEFAULT_PUBLIC_PROFILE, null);
        }
      } finally {
        if (!cancelled) setAuthReady(true);
      }
    });

    return () => {
      cancelled = true;
      unsub();
    };
  }, [loadCrmData]);

  // Automatically expire client UI status when the OAuth session reaches expiry
  useEffect(() => {
    if (!sheetsAuth.connected || !sheetsAuth.expiresAtMs) return;
    const msUntilExpiry = sheetsAuth.expiresAtMs - Date.now() - 15_000;
    if (msUntilExpiry <= 0) {
      clearStoredSheetsSession();
      clientAccessTokenRef.current = null;
      setSheetsAuth((prev) => ({
        ...prev,
        connected: false,
        status: 'expired',
        expiresInMinutes: null,
        scopeVerified: false,
        message: 'Google Sheets authorization expired. Please reconnect your Google account.',
      }));
      return;
    }

    const timer = window.setTimeout(() => {
      clearStoredSheetsSession();
      clientAccessTokenRef.current = null;
      setSheetsAuth((prev) => ({
        ...prev,
        connected: false,
        status: 'expired',
        expiresInMinutes: null,
        scopeVerified: false,
        message: 'Google Sheets authorization expired. Please reconnect your Google account.',
      }));
    }, msUntilExpiry);

    return () => window.clearTimeout(timer);
  }, [sheetsAuth.connected, sheetsAuth.expiresAtMs]);

  const refreshAllData = useCallback(async () => {
    if (!currentUser) return;
    await loadCrmData(currentUser, firebaseUser);
  }, [currentUser, firebaseUser, loadCrmData]);

  // Derived evaluated clients & deduplicated Daily Call List
  const evaluatedClients = useMemo(() => {
    const evaluated = masters.map((m) =>
      evaluateClientFollowUp(m, followupsMap.get(m.clientId), settings, todayIso)
    );
    const queue = buildCallListQueue(evaluated);
    const queueIndex = new Map<string, number>();
    queue.forEach((item) => {
      if (item.callListNumber !== null) {
        queueIndex.set(item.clientId, item.callListNumber);
      }
    });

    return evaluated
      .map((c) => ({
        ...c,
        callListNumber: queueIndex.get(c.clientId) ?? null,
      }))
      .sort((a, b) => {
        const srA = Number(a.sr);
        const srB = Number(b.sr);
        if (Number.isFinite(srA) && Number.isFinite(srB) && srA !== srB) {
          return srA - srB;
        }
        return a.clientName.localeCompare(b.clientName);
      });
  }, [masters, followupsMap, settings, todayIso]);

  const callListQueue = useMemo(
    () => buildCallListQueue(evaluatedClients),
    [evaluatedClients]
  );

  const navigate = useCallback((nextRoute: PageRoute, clientId?: string) => {
    if (clientId) setSelectedClientId(clientId);
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      const provider = createGoogleSignInProvider(false);
      const result = await signInWithPopup(auth, provider);
      const cred = GoogleAuthProvider.credentialFromResult(result);
      if (cred?.accessToken) {
        clientAccessTokenRef.current = cred.accessToken;
        await registerSheetsAccessToken(result.user, cred.accessToken);
      }
      setRoute('dashboard');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError(msg);
      }
    }
  }, [registerSheetsAccessToken]);

  const refreshSheetsStatus = useCallback(
    async (verify = true): Promise<SheetsConnectionState> => {
      const activeUser = firebaseUser ?? auth.currentUser;
      if (!activeUser) return DEFAULT_SHEETS_STATE;
      return fetchSheetsStatusForUser(activeUser, verify);
    },
    [firebaseUser, fetchSheetsStatusForUser]
  );

  const reconnectGoogleSheets = useCallback(
    async (options?: {
      spreadsheetIdOrUrl?: string;
      sheetTabName?: string;
    }): Promise<ReconnectSheetsResult> => {
      try {
        const loginHint = currentUser?.email || auth.currentUser?.email || undefined;
        const provider = createGoogleSignInProvider(true, loginHint);
        const result = await signInWithPopup(auth, provider);
        const cred = GoogleAuthProvider.credentialFromResult(result);

        if (!cred?.accessToken) {
          const nextState: SheetsConnectionState = {
            connected: false,
            status: 'insufficient_scope',
            accountEmail: result.user.email || '',
            expiresAtMs: null,
            expiresInMinutes: null,
            connectedAtIst: '',
            scopeVerified: false,
            message:
              'Google sign-in did not return an authorization token. Please try again and allow read-only Sheets access.',
          };
          setSheetsAuth(nextState);
          showToast(nextState.message);
          return {
            connected: false,
            status: nextState,
            testResult: null,
            error: nextState.message,
          };
        }

        const reg = await registerSheetsAccessToken(result.user, cred.accessToken, {
          spreadsheetIdOrUrl: options?.spreadsheetIdOrUrl ?? settings.spreadsheetId,
          sheetTabName: options?.sheetTabName ?? settings.sheetTabName,
        });

        if (reg.connected) {
          showToast(`Google Sheets authorized for ${reg.status.accountEmail}.`);
        } else {
          showToast(reg.error || 'Google Sheets permission was not granted.');
        }
        return reg;
      } catch (err) {
        const rawCode =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code || '')
            : '';
        const msg =
          err instanceof Error ? err.message : 'Failed to reconnect Google Sheets.';
        const friendlyError =
          rawCode === 'auth/popup-blocked' || msg.includes('popup-blocked')
            ? 'Google authorization popup was blocked by your browser. Please allow popups for this site and click Reconnect Google Sheets again.'
            : msg.includes('popup-closed-by-user')
              ? 'Google authorization window was closed before completing sign-in.'
              : msg;
        if (!msg.includes('popup-closed-by-user')) {
          showToast(friendlyError);
        }
        return {
          connected: false,
          status: sheetsAuth,
          testResult: null,
          error: friendlyError,
        };
      }
    },
    [
      currentUser?.email,
      registerSheetsAccessToken,
      settings.spreadsheetId,
      settings.sheetTabName,
      sheetsAuth,
      showToast,
    ]
  );

  const logout = useCallback(async () => {
    clearStoredSheetsSession();
    clientAccessTokenRef.current = null;
    try {
      const activeUser = firebaseUser ?? auth.currentUser;
      if (activeUser) {
        const idToken = await activeUser.getIdToken();
        await fetch(getApiUrl('/api/sheets/disconnect'), {
          method: 'POST',
          credentials: 'include',
          headers: {
            Authorization: `Bearer ${idToken}`,
          },
        });
      }
    } catch {
      // Best-effort backend session cleanup
    }
    await signOut(auth);
    setSheetsAuth({
      connected: false,
      status: 'disconnected',
      accountEmail: '',
      expiresAtMs: null,
      expiresInMinutes: null,
      connectedAtIst: '',
      scopeVerified: false,
      message: 'Signed out of personal Google session.',
    });
    setCurrentUser(DEFAULT_PUBLIC_PROFILE);
    setRoute('dashboard');
    showToast('Signed out of personal Google session. Continuing with shared team access.');
    await loadCrmData(DEFAULT_PUBLIC_PROFILE, null);
  }, [firebaseUser, loadCrmData, showToast]);

  const callAuthorizedApi = useCallback(
    async <T,>(endpoint: string, payload: unknown): Promise<T> => {
      const activeUser = firebaseUser ?? auth.currentUser;
      if (!activeUser) {
        throw new Error('You must be signed in.');
      }
      const idToken = await activeUser.getIdToken();
      const res = await fetch(getApiUrl(endpoint), {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify(payload),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        const text = await res.text();
        throw new Error(
          `Server returned non-JSON response (${res.status}): ${text.slice(0, 100)}`
        );
      }

      const json = (await res.json()) as T & { code?: string; error?: string };
      if (!res.ok) {
        if (json.code === 'NEEDS_SHEETS_REAUTH' || json.code === 'MISSING_SHEETS_SCOPE') {
          setSheetsAuth((prev) => ({
            ...prev,
            connected: false,
            status: json.code === 'MISSING_SHEETS_SCOPE' ? 'insufficient_scope' : 'expired',
            expiresAtMs: null,
            expiresInMinutes: null,
            scopeVerified: false,
            message:
              json.error ||
              'Google Sheets authorization expired or missing. Please reconnect Google Sheets.',
          }));
        }
        throw new Error(json.error || `API request failed (${res.status})`);
      }
      return json;
    },
    [firebaseUser]
  );

  const logInteraction = useCallback(
    async (payload: {
      clientId: string;
      callDate: string;
      callType: CallType;
      outcome: string;
      discussionSummary: string;
      nextAction: string;
      nextFollowUpDate: string;
    }): Promise<{ ok: boolean; errors?: string[] }> => {
      if (!currentUser) return { ok: false, errors: ['Not signed in.'] };
      const client = evaluatedClients.find((c) => c.clientId === payload.clientId);
      if (!client) return { ok: false, errors: ['Selected client not found.'] };

      const evaluation = evaluateInteractionPayload({
        callDate: payload.callDate,
        callType: payload.callType,
        outcome: payload.outcome,
        discussionSummary: payload.discussionSummary,
        nextAction: payload.nextAction,
        nextFollowUpDate: payload.nextFollowUpDate,
        allowAuthorizedNoDateException: settings.allowAuthorizedNoDateException,
        outcomeRules: settings.outcomeRules,
      });

      if (!evaluation.valid) {
        return { ok: false, errors: evaluation.errors };
      }

      await logInteractionAtomic({
        client,
        followupExists: followupsMap.has(client.clientId),
        callDate: evaluation.callDate,
        callTimestampIst: evaluation.callTimestampIst,
        callType: payload.callType,
        outcome: payload.outcome,
        discussionSummary: payload.discussionSummary,
        nextAction: payload.nextAction,
        suggestedFollowUpDate: evaluation.suggestedFollowUpDate,
        nextFollowUpDate: payload.nextFollowUpDate,
        actor: currentUser,
      });

      await refreshAllData();
      showToast(`Interaction logged & follow-up updated for ${client.clientName}.`);
      return { ok: true };
    },
    [currentUser, evaluatedClients, followupsMap, settings, refreshAllData, showToast]
  );

  const updateClientNotes = useCallback(
    async (clientId: string, notes: string) => {
      if (!currentUser) return;
      const client = evaluatedClients.find((c) => c.clientId === clientId);
      if (!client) return;
      await saveClientNotes({
        client,
        followupExists: followupsMap.has(clientId),
        notes,
        actor: currentUser,
      });
      await refreshAllData();
      showToast(`Notes saved for ${client.clientName}.`);
    },
    [currentUser, evaluatedClients, followupsMap, refreshAllData, showToast]
  );

  const editCallLog = useCallback(
    async (
      log: CallLogDoc,
      updates: {
        callType: CallType;
        outcome: string;
        discussionSummary: string;
        nextAction: string;
        suggestedFollowUpDate: string;
        nextFollowUpDate: string;
      },
      reason: string
    ) => {
      if (!currentUser || currentUser.role !== 'Admin') {
        throw new Error('Only Admin can edit historical call logs.');
      }
      await adminEditCallLog({ log, updates, reason, actor: currentUser });
      await refreshAllData();
      showToast('Call log corrected and recorded in Audit Log.');
    },
    [currentUser, refreshAllData, showToast]
  );

  const deleteCallLog = useCallback(
    async (log: CallLogDoc, reason: string) => {
      if (!currentUser || currentUser.role !== 'Admin') {
        throw new Error('Only Admin can delete call logs.');
      }
      await adminDeleteCallLog({ log, reason, actor: currentUser });
      await refreshAllData();
      showToast('Call log deleted and recorded in Audit Log.');
    },
    [currentUser, refreshAllData, showToast]
  );

  const updateUserAccount = useCallback(
    async (target: UserProfile, role: UserRole, ownerName: string, status: UserStatus) => {
      if (!currentUser || currentUser.role !== 'Admin') {
        throw new Error('Only Admin can manage users and roles.');
      }
      await adminUpdateUserProfile({ target, role, ownerName, status, actor: currentUser });
      await refreshAllData();
      showToast(`Updated permissions for ${target.displayName}.`);
    },
    [currentUser, refreshAllData, showToast]
  );

  const saveSettings = useCallback(
    async (next: AppSettingsDoc) => {
      if (!currentUser || currentUser.role !== 'Admin') {
        throw new Error('Only Admin can save CRM settings.');
      }
      await adminSaveAppSettings(next, currentUser);
      await refreshAllData();
      showToast('Settings and follow-up rules saved.');
    },
    [currentUser, refreshAllData, showToast]
  );

  const fetchSheetMetadata = useCallback(
    async (spreadsheetIdOrUrl: string) => {
      const sheetId = extractSpreadsheetId(spreadsheetIdOrUrl) || spreadsheetIdOrUrl.trim();
      if (!sheetId) throw new Error('Enter a valid Google Sheets URL or ID.');

      let token = clientAccessTokenRef.current;
      if (!token) {
        const stored = getStoredSheetsSession();
        if (stored) {
          token = stored.accessToken;
          clientAccessTokenRef.current = stored.accessToken;
        }
      }

      if (!token) {
        const reauth = await reconnectGoogleSheets({ spreadsheetIdOrUrl: sheetId });
        if (!reauth.connected || !clientAccessTokenRef.current) {
          throw new Error('Google Sheets permission required. Please click Connect Google Sheets.');
        }
        token = clientAccessTokenRef.current;
      }

      const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sheetId)}?fields=properties.title,sheets.properties.title`;
      const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) {
        if (res.status === 401) {
          clearStoredSheetsSession();
          clientAccessTokenRef.current = null;
          setSheetsAuth((prev) => ({
            ...prev,
            connected: false,
            status: 'expired',
            message: 'Google Sheets authorization expired. Please click Reconnect Google Sheets.',
          }));
          throw new Error('Google authorization token expired. Please click Reconnect Google Sheets.');
        }
        const text = await res.text();
        throw new Error(`Google Sheets API error (${res.status}): ${text.slice(0, 160)}`);
      }
      const data = await res.json();
      return {
        spreadsheetId: sheetId,
        spreadsheetName: data.properties?.title || 'Google Spreadsheet',
        tabs: (data.sheets || [])
          .map((s: { properties?: { title?: string } }) => s.properties?.title || '')
          .filter(Boolean),
      };
    },
    [reconnectGoogleSheets]
  );

  const previewSheetSync = useCallback(
    async (params: {
      spreadsheetIdOrUrl?: string;
      sheetTabName?: string;
      spreadsheetName?: string;
      csvRows?: string[][];
    }) => {
      const isCsv = Array.isArray(params.csvRows) && params.csvRows.length > 0;
      if (isCsv) {
        return buildSheetSyncPreview({
          spreadsheetId: extractSpreadsheetId(params.spreadsheetIdOrUrl || '') || 'csv-import',
          spreadsheetName: params.spreadsheetName || 'Uploaded CSV',
          sheetTabName: params.sheetTabName || 'Details for CRM',
          rawRows: params.csvRows!,
          existingClients: masters,
          users: teamUsers,
        });
      }

      const sheetId =
        extractSpreadsheetId(params.spreadsheetIdOrUrl || '') ||
        params.spreadsheetIdOrUrl?.trim() ||
        settings.spreadsheetId;

      if (!sheetId) {
        throw new Error('No Google Spreadsheet configured. Enter a spreadsheet URL in Settings.');
      }

      let token = clientAccessTokenRef.current;
      if (!token) {
        const stored = getStoredSheetsSession();
        if (stored) {
          token = stored.accessToken;
          clientAccessTokenRef.current = stored.accessToken;
        }
      }

      if (!token) {
        const reauth = await reconnectGoogleSheets({
          spreadsheetIdOrUrl: sheetId,
          sheetTabName: params.sheetTabName,
        });
        if (!reauth.connected || !clientAccessTokenRef.current) {
          throw new Error('Google Sheets authorization required to preview client sync.');
        }
        token = clientAccessTokenRef.current;
      }

      const effectiveTab = (params.sheetTabName || settings.sheetTabName || 'Details for CRM').trim();
      const range = `'${effectiveTab.replace(/'/g, "''")}'!A:J`;
      const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sheetId)}/values/${encodeURIComponent(range)}?majorDimension=ROWS&valueRenderOption=FORMATTED_VALUE`;
      const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) {
        if (res.status === 401) {
          clearStoredSheetsSession();
          clientAccessTokenRef.current = null;
          setSheetsAuth((prev) => ({
            ...prev,
            connected: false,
            status: 'expired',
            message: 'Google Sheets authorization expired. Please click Reconnect Google Sheets.',
          }));
          throw new Error('Google authorization token expired. Please click Reconnect Google Sheets.');
        }
        const text = await res.text();
        throw new Error(`Google Sheets API error (${res.status}): ${text.slice(0, 160)}`);
      }
      const data = await res.json();
      const rawRows = (data.values || []) as string[][];
      return buildSheetSyncPreview({
        spreadsheetId: sheetId,
        spreadsheetName: params.spreadsheetName || 'Google Spreadsheet',
        sheetTabName: effectiveTab,
        rawRows,
        existingClients: masters,
        users: teamUsers,
      });
    },
    [reconnectGoogleSheets, settings.spreadsheetId, settings.sheetTabName, masters, teamUsers]
  );

  const commitSheetSync = useCallback(
    async (preview: SheetSyncPreview, includeSampleRows: boolean) => {
      if (!currentUser || currentUser.role !== 'Admin') {
        throw new Error('Only Admin can synchronize Client Master records.');
      }
      const existingMasterMap = new Map<string, ClientMasterDoc>();
      masters.forEach((m) => existingMasterMap.set(m.clientId, m));

      const { syncRun } = await commitSheetSyncBatch({
        preview,
        includeSampleRows,
        existingMasterMap,
        existingFollowupMap: followupsMap,
        settings,
        actor: currentUser,
      });

      await refreshAllData();
      showToast(
        `Sync complete: ${syncRun.addedCount} added, ${syncRun.updatedCount} updated, ${syncRun.archivedCount} archived.`
      );
      return syncRun;
    },
    [currentUser, masters, followupsMap, settings, refreshAllData, showToast]
  );

  const exportCsvReport = useCallback(
    async (clientsSubset: ClientViewModel[], reportName: string) => {
      const filename = `${reportName}-${todayIso}.csv`;
      const headers = [
        'Client ID',
        'Sr',
        'Client Name',
        'Tier',
        'Owner',
        'Contact Person',
        'Phone / WhatsApp',
        'City / State',
        'Client Type',
        'Last Order Date',
        'Last Order Value (INR)',
        'Last Contact Date',
        'Last Call Outcome',
        'Next Action',
        'Suggested Follow-up',
        'Next Follow-up Date',
        'Status',
        'Days Since Contact',
        'Cadence Check',
        'Notes',
      ];
      const lines = [
        headers.map(escapeCsvCell).join(','),
        ...clientsSubset.map((c, idx) =>
          [
            c.clientId,
            c.sr || String(idx + 1),
            c.clientName,
            `Tier ${c.tier}`,
            c.owner,
            c.contactPerson,
            c.phone,
            c.cityState,
            c.clientType,
            c.lastOrderDate,
            c.lastOrderValue || '',
            c.lastContactDate,
            c.lastCallOutcome,
            c.nextAction,
            c.suggestedFollowUpDate,
            c.nextFollowUpDate,
            c.status,
            c.daysSinceContact ?? '',
            c.cadenceCheck,
            c.notes,
          ]
            .map(escapeCsvCell)
            .join(',')
        ),
      ];
      const csvContent = lines.join('\r\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      showToast(`Exported ${clientsSubset.length} records to ${filename}`);
    },
    [showToast, todayIso]
  );

  const runOneClickSync = useCallback(
    async (options?: { silentIfUnchanged?: boolean; interactive?: boolean }): Promise<SyncSummaryResult> => {
      const isInteractive = options?.interactive !== false;
      const isSilent = Boolean(options?.silentIfUnchanged) || !isInteractive;
      const nowIst = formatIstTimestamp(new Date());

      // If background auto-sync, enforce a minimum 60-second cooldown between sync executions
      if (!isInteractive && Date.now() - lastSyncTimestampRef.current < 60000) {
        return {
          addedCount: 0,
          updatedCount: 0,
          unchangedCount: masters.length,
          archivedCount: 0,
          skippedSampleCount: 0,
          totalScanned: 0,
          changed: false,
          message: 'Auto-sync throttled.',
          completedAtIst: nowIst,
        };
      }

      if (syncMutexRef.current) {
        return {
          addedCount: 0,
          updatedCount: 0,
          unchangedCount: masters.length,
          archivedCount: 0,
          skippedSampleCount: 0,
          totalScanned: 0,
          changed: false,
          message: 'Synchronization already in progress.',
          completedAtIst: nowIst,
        };
      }

      if (!currentUser || currentUser.role !== 'Admin') {
        const msg = 'Only Admin users can synchronize Google Sheets data.';
        if (isInteractive) {
          setSyncStatus('error');
          setSyncError(msg);
          showToast(msg);
        }
        return {
          addedCount: 0,
          updatedCount: 0,
          unchangedCount: masters.length,
          archivedCount: 0,
          skippedSampleCount: 0,
          totalScanned: 0,
          changed: false,
          message: msg,
          error: msg,
          completedAtIst: nowIst,
        };
      }

      const sheetId = extractSpreadsheetId(settings.spreadsheetId) || settings.spreadsheetId.trim();
      if (!sheetId) {
        const msg = 'No spreadsheet configured. Enter a Google Sheet URL in Settings.';
        if (isInteractive) {
          setSyncStatus('error');
          setSyncError(msg);
          showToast(msg);
        }
        return {
          addedCount: 0,
          updatedCount: 0,
          unchangedCount: masters.length,
          archivedCount: 0,
          skippedSampleCount: 0,
          totalScanned: 0,
          changed: false,
          message: msg,
          error: msg,
          completedAtIst: nowIst,
        };
      }

      let token = clientAccessTokenRef.current;
      if (!token) {
        const stored = getStoredSheetsSession();
        if (stored) {
          token = stored.accessToken;
          clientAccessTokenRef.current = stored.accessToken;
        }
      }

      if (!token) {
        const msg = 'Google Sheets authorization expired or missing. Please click Reconnect Google Sheets.';
        setSheetsAuth((prev) => ({
          ...prev,
          connected: false,
          status: 'expired',
          message: msg,
        }));
        if (isInteractive) {
          setSyncStatus('error');
          setSyncError(msg);
          showToast(msg);
        }
        return {
          addedCount: 0,
          updatedCount: 0,
          unchangedCount: masters.length,
          archivedCount: 0,
          skippedSampleCount: 0,
          totalScanned: 0,
          changed: false,
          message: msg,
          error: msg,
          completedAtIst: nowIst,
        };
      }

      syncMutexRef.current = true;
      lastSyncTimestampRef.current = Date.now();
      setSyncStatus('syncing');
      setSyncError(null);

      try {
        const effectiveTab = (settings.sheetTabName || 'Details for CRM').trim();
        const range = `'${effectiveTab.replace(/'/g, "''")}'!A:J`;
        const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sheetId)}/values/${encodeURIComponent(range)}?majorDimension=ROWS&valueRenderOption=FORMATTED_VALUE`;

        const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
        if (!res.ok) {
          if (res.status === 401) {
            clearStoredSheetsSession();
            clientAccessTokenRef.current = null;
            const reauthMsg = 'Google Sheets authorization expired. Please click Reconnect Google Sheets.';
            setSheetsAuth((prev) => ({
              ...prev,
              connected: false,
              status: 'expired',
              message: reauthMsg,
            }));
            setSyncStatus('error');
            setSyncError(reauthMsg);
            if (isInteractive) showToast(reauthMsg);
            return {
              addedCount: 0,
              updatedCount: 0,
              unchangedCount: masters.length,
              archivedCount: 0,
              skippedSampleCount: 0,
              totalScanned: 0,
              changed: false,
              message: reauthMsg,
              error: reauthMsg,
              completedAtIst: nowIst,
            };
          }
          const text = await res.text();
          throw new Error(`Google Sheets API error (${res.status}): ${text.slice(0, 160)}`);
        }

        const data = await res.json();
        const rawRows = (data.values || []) as string[][];

        const preview = buildSheetSyncPreview({
          spreadsheetId: sheetId,
          spreadsheetName: settings.spreadsheetName || 'Google Spreadsheet',
          sheetTabName: effectiveTab,
          rawRows,
          existingClients: masters,
          users: teamUsers,
        });

        const hasChanges =
          preview.newClients.length > 0 ||
          preview.updatedClients.length > 0 ||
          preview.toArchive.length > 0;

        if (!hasChanges) {
          // Source data unchanged: avoid unnecessary database writes!
          const result: SyncSummaryResult = {
            addedCount: 0,
            updatedCount: 0,
            unchangedCount: preview.unchangedCount,
            archivedCount: 0,
            skippedSampleCount: preview.sampleRows.length,
            totalScanned: preview.totalRowsScanned,
            changed: false,
            message: `Google Sheets is already up to date (${preview.unchangedCount} clients unchanged, 0 changes detected).`,
            completedAtIst: nowIst,
          };
          setSyncStatus('success');
          // Only show popup modal if user clicked "Sync Now"
          if (isInteractive) {
            setSyncSummary(result);
          }
          setSyncError(null);

          // Update in-memory timestamp for last check
          setSettings((prev) => {
            if (prev.lastSyncAt === nowIst && prev.lastSyncStatus === 'success') return prev;
            return {
              ...prev,
              lastSyncAt: nowIst,
              lastSyncStatus: 'success',
              lastSyncMessage: `Checked at ${nowIst} · Source data up to date (${preview.unchangedCount} unchanged).`,
            };
          });

          if (isInteractive && !isSilent) {
            showToast(result.message);
          }
          return result;
        }

        // Apply changes atomically to Firestore
        const existingMasterMap = new Map<string, ClientMasterDoc>();
        masters.forEach((m) => existingMasterMap.set(m.clientId, m));

        const { syncRun } = await commitSheetSyncBatch({
          preview,
          includeSampleRows: false,
          existingMasterMap,
          existingFollowupMap: followupsMap,
          settings,
          actor: currentUser,
        });

        await refreshAllData();

        const successSummary: SyncSummaryResult = {
          addedCount: syncRun.addedCount,
          updatedCount: syncRun.updatedCount,
          unchangedCount: preview.unchangedCount,
          archivedCount: syncRun.archivedCount,
          skippedSampleCount: syncRun.skippedSampleCount,
          totalScanned: preview.totalRowsScanned,
          changed: true,
          message: `Synced ${syncRun.addedCount} new, ${syncRun.updatedCount} updated, ${syncRun.archivedCount} archived (${preview.unchangedCount} unchanged).`,
          completedAtIst: nowIst,
        };

        setSyncStatus('success');
        // Only show popup modal if user clicked "Sync Now"
        if (isInteractive) {
          setSyncSummary(successSummary);
        }
        setSyncError(null);
        showToast(successSummary.message);
        return successSummary;
      } catch (err) {
        const errorMsg = err instanceof Error ? err.message : 'Google Sheets synchronization failed.';
        setSyncStatus('error');
        setSyncError(errorMsg);
        if (isInteractive) {
          showToast(`Sync failed: ${errorMsg}`);
        }
        return {
          addedCount: 0,
          updatedCount: 0,
          unchangedCount: masters.length,
          archivedCount: 0,
          skippedSampleCount: 0,
          totalScanned: 0,
          changed: false,
          message: errorMsg,
          error: errorMsg,
          completedAtIst: nowIst,
        };
      } finally {
        syncMutexRef.current = false;
        if (settings.autoSyncEnabled) {
          const intervalMs = Math.max(60000, (settings.autoSyncIntervalMinutes || 15) * 60 * 1000);
          nextSyncDueTimeRef.current = Date.now() + intervalMs;
        }
        // Auto-reset status back to 'idle' after 3 seconds so button returns to normal
        setTimeout(() => {
          setSyncStatus((s) => (s === 'syncing' ? s : 'idle'));
        }, 3000);
      }
    },
    [
      currentUser,
      masters,
      followupsMap,
      settings.spreadsheetId,
      settings.sheetTabName,
      settings.spreadsheetName,
      settings.autoSyncEnabled,
      settings.autoSyncIntervalMinutes,
      teamUsers,
      refreshAllData,
      showToast,
    ]
  );

  const runOneClickSyncRef = useRef(runOneClickSync);
  runOneClickSyncRef.current = runOneClickSync;

  // Automatic Sync: On CRM open + periodic 15-minute background checking while Admin has CRM open
  useEffect(() => {
    if (!authReady || !currentUser || currentUser.role !== 'Admin') return;
    if (!settings.autoSyncEnabled || !settings.spreadsheetId) return;

    let cancelled = false;
    const intervalMs = Math.max(60000, (settings.autoSyncIntervalMinutes || 15) * 60 * 1000);

    nextSyncDueTimeRef.current = Date.now() + intervalMs;

    // Check updates once on app open after 3s to allow initial data load to complete
    let initialTimer: number | undefined;
    if (!hasRunInitialAutoSyncRef.current) {
      hasRunInitialAutoSyncRef.current = true;
      initialTimer = window.setTimeout(() => {
        if (!cancelled && !syncMutexRef.current) {
          const stored = getStoredSheetsSession();
          if (stored?.accessToken) {
            console.info('[crm-sync] Automatic on-open sync check running...');
            void runOneClickSyncRef.current({ interactive: false, silentIfUnchanged: true });
          }
        }
      }, 3000);
    }

    // Periodic timer (every 15 min) while CRM is open in browser
    const periodicInterval = window.setInterval(() => {
      if (!cancelled && !syncMutexRef.current) {
        const stored = getStoredSheetsSession();
        if (stored?.accessToken) {
          console.info('[crm-sync] Periodic auto-sync check running...');
          void runOneClickSyncRef.current({ interactive: false, silentIfUnchanged: true });
        }
      }
    }, intervalMs);

    // Countdown updater (updates every 10s for the UI)
    const countdownTimer = window.setInterval(() => {
      if (!nextSyncDueTimeRef.current || !settings.autoSyncEnabled) {
        setNextSyncCountdown(null);
        return;
      }
      const msLeft = nextSyncDueTimeRef.current - Date.now();
      if (msLeft <= 0) {
        setNextSyncCountdown('Checking soon...');
      } else {
        const mins = Math.ceil(msLeft / 60000);
        setNextSyncCountdown(`~${mins}m`);
      }
    }, 10000);

    return () => {
      cancelled = true;
      if (initialTimer) window.clearTimeout(initialTimer);
      window.clearInterval(periodicInterval);
      window.clearInterval(countdownTimer);
    };
  }, [
    authReady,
    currentUser?.role,
    settings.autoSyncEnabled,
    settings.autoSyncIntervalMinutes,
    settings.spreadsheetId,
  ]);

  const hasSheetsToken = sheetsAuth.connected && sheetsAuth.status === 'connected';
  const needsSheetsReauth =
    !sheetsAuth.connected &&
    (sheetsAuth.status === 'expired' || sheetsAuth.status === 'insufficient_scope');

  const value: CrmContextValue = {
    firebaseUser,
    currentUser,
    authReady,
    dataLoading,
    authError,
    route,
    selectedClientId: selectedClientId || evaluatedClients[0]?.clientId || '',
    todayIso,
    clients: evaluatedClients,
    callListQueue,
    callLogs,
    teamUsers,
    auditLogs,
    syncRuns,
    settings,
    sheetsAuth,
    hasSheetsToken,
    needsSheetsReauth,
    toastMessage,
    dismissToast,
    showToast,
    navigate,
    signInWithGoogle,
    refreshSheetsStatus,
    reconnectGoogleSheets,
    testSpreadsheetConnection,
    logout,
    refreshAllData,
    logInteraction,
    updateClientNotes,
    editCallLog,
    deleteCallLog,
    updateUserAccount,
    saveSettings,
    fetchSheetMetadata,
    previewSheetSync,
    commitSheetSync,
    exportCsvReport,
    syncStatus,
    syncSummary,
    syncError,
    nextSyncCountdown,
    runOneClickSync,
    clearSyncSummary,
  };

  return <CrmContext.Provider value={value}>{children}</CrmContext.Provider>;
};

export function useCrm(): CrmContextValue {
  const ctx = useContext(CrmContext);
  if (!ctx) {
    throw new Error('useCrm must be used inside CrmProvider');
  }
  return ctx;
}

