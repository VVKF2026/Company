export type TierCode = 'A' | 'B' | 'C';

export type ClientType =
  | 'Brand'
  | 'Wholesaler'
  | 'Exporter'
  | 'Retailer'
  | 'Institutional / Uniform'
  | 'Agent / Buying house'
  | 'Other';

export type CallType =
  | 'Startup call'
  | 'Follow-up call'
  | 'Visit'
  | 'Video call'
  | 'WhatsApp / Email';

export type CallOutcomeName =
  | 'Interested - sample/quote needed'
  | 'Interested - no current requirement'
  | 'Not reachable'
  | 'Callback requested'
  | 'Price/terms objection'
  | 'Order received - hand over to operations'
  | 'Not interested'
  | 'Wrong contact/number';

export type FollowUpStatus =
  | 'NO DATE'
  | 'OVERDUE'
  | 'DUE TODAY'
  | 'THIS WEEK'
  | 'UPCOMING';

export type CadenceStatus = 'NEVER CONTACTED' | 'EXCEEDED' | 'OK';

export type QualifyingCondition =
  | 'OVERDUE'
  | 'DUE TODAY'
  | 'NO DATE'
  | 'NEVER CONTACTED'
  | 'EXCEEDED';

export type UserRole = 'Admin' | 'Manager' | 'Salesperson';

export type UserStatus = 'active' | 'inactive';

export type PageRoute =
  | 'login'
  | 'dashboard'
  | 'daily-call-list'
  | 'client-master'
  | 'client-profile'
  | 'calendar'
  | 'log-interaction'
  | 'call-history'
  | 'reports'
  | 'users-roles'
  | 'settings'
  | 'tutorial';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  initials: string;
  role: UserRole;
  ownerName: string;
  status: UserStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ClientMasterDoc {
  clientId: string;
  sr: string; // Col A
  clientName: string; // Col B
  tier: TierCode; // Col C
  owner: string; // Col D
  ownerEmail: string;
  contactPerson: string; // Col E
  phone: string; // Col F
  cityState: string; // Col G
  clientType: ClientType; // Col H
  lastOrderDate: string; // Col I (YYYY-MM-DD or '')
  lastOrderValue: number; // Col J (INR)
  archived: boolean;
  isSample: boolean;
  sourceRowHash: string;
  syncedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ClientFollowupDoc {
  clientId: string;
  owner: string;
  ownerEmail: string;
  tier: TierCode;
  lastContactDate: string; // Col K (YYYY-MM-DD or '')
  lastCallOutcome: string; // Col L
  nextAction: string; // Col M
  suggestedFollowUpDate: string; // Col N (YYYY-MM-DD or '')
  nextFollowUpDate: string; // Col O (YYYY-MM-DD or '')
  notes: string; // Col S
  startupCallDone: boolean;
  startupCallDate: string; // YYYY-MM-DD or ''
  updatedByUid: string;
  updatedAt?: unknown;
}

export interface ClientViewModel {
  // Master A:J (Read-only)
  clientId: string;
  sr: string;
  clientName: string;
  tier: TierCode;
  owner: string;
  ownerEmail: string;
  contactPerson: string;
  phone: string;
  cityState: string;
  clientType: ClientType;
  lastOrderDate: string;
  lastOrderValue: number;
  archived: boolean;
  isSample: boolean;
  sourceRowHash: string;

  // CRM K:O, S
  lastContactDate: string;
  lastCallOutcome: string;
  nextAction: string;
  suggestedFollowUpDate: string;
  nextFollowUpDate: string;
  notes: string;
  startupCallDone: boolean;
  startupCallDate: string;

  // Calculated P, Q, R, T
  status: FollowUpStatus; // Col P
  daysSinceContact: number | null; // Col Q
  cadenceCheck: CadenceStatus; // Col R
  tierMaxDays: number;
  qualifyingReasons: QualifyingCondition[];
  isEligibleForCallList: boolean;
  callListNumber: number | null; // Col T
}

export interface CallLogDoc {
  logId: string;
  clientId: string;
  clientName: string;
  tier: TierCode;
  owner: string;
  ownerEmail: string;
  callDate: string; // YYYY-MM-DD (IST)
  callTimestampIst: string; // e.g. '06 Dec 2026 · 04:15 PM IST'
  callType: CallType;
  outcome: string;
  discussionSummary: string;
  nextAction: string;
  suggestedFollowUpDate: string;
  nextFollowUpDate: string;
  createdByUid: string;
  createdByEmail: string;
  createdAt?: unknown;
}

export interface OutcomeRule {
  outcome: string;
  defaultDays: number;
  suggestedNextAction: string;
}

export interface AppSettingsDoc {
  spreadsheetId: string;
  spreadsheetName: string;
  sheetTabName: string;
  lastSyncAt: string;
  lastSyncStatus: 'never' | 'success' | 'error';
  lastSyncMessage: string;
  tierCadenceDays: {
    A: number;
    B: number;
    C: number;
  };
  outcomeRules: OutcomeRule[];
  dailyDigestEnabled: boolean;
  highlightCadenceExceeded: boolean;
  allowAuthorizedNoDateException: boolean;
  autoSyncEnabled?: boolean;
  autoSyncIntervalMinutes?: number;
  updatedByUid: string;
  updatedAt?: unknown;
}

export type SyncStatusType = 'idle' | 'checking' | 'syncing' | 'success' | 'error';

export interface SyncSummaryResult {
  addedCount: number;
  updatedCount: number;
  unchangedCount: number;
  archivedCount: number;
  skippedSampleCount: number;
  totalScanned: number;
  changed: boolean;
  message: string;
  error?: string;
  completedAtIst: string;
}

export interface AuditLogDoc {
  auditId: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  actorUid: string;
  actorEmail: string;
  createdAt?: unknown;
}

export interface SyncRunDoc {
  syncId: string;
  spreadsheetId: string;
  sheetTabName: string;
  status: 'success' | 'error';
  addedCount: number;
  updatedCount: number;
  archivedCount: number;
  skippedSampleCount: number;
  errorMessage: string;
  triggeredByUid: string;
  triggeredByEmail: string;
  createdAt?: unknown;
}

export interface NormalizedSheetCandidate {
  clientId: string;
  sr: string;
  clientName: string;
  tier: TierCode;
  owner: string;
  ownerEmail: string;
  contactPerson: string;
  phone: string;
  cityState: string;
  clientType: ClientType;
  lastOrderDate: string;
  lastOrderValue: number;
  isSample: boolean;
  sampleReason: string;
  sourceRowHash: string;
  rowIndex: number;
  changeType: 'new' | 'updated' | 'unchanged';
  changedFields: string[];
}

export interface SheetSyncPreview {
  spreadsheetId: string;
  spreadsheetName: string;
  sheetTabName: string;
  totalRowsScanned: number;
  newClients: NormalizedSheetCandidate[];
  updatedClients: NormalizedSheetCandidate[];
  unchangedCount: number;
  toArchive: { clientId: string; clientName: string; sr: string; owner: string }[];
  sampleRows: NormalizedSheetCandidate[];
  warnings: string[];
}

export type SheetsAuthStateCode =
  | 'checking'
  | 'connected'
  | 'expired'
  | 'insufficient_scope'
  | 'disconnected';

export interface SheetsConnectionState {
  connected: boolean;
  status: SheetsAuthStateCode;
  accountEmail: string;
  expiresAtMs: number | null;
  expiresInMinutes: number | null;
  connectedAtIst: string;
  scopeVerified: boolean;
  storageMode?: string;
  message: string;
}

export interface SpreadsheetTestResult {
  ok: boolean;
  spreadsheetId: string;
  spreadsheetName: string;
  tabs: string[];
  testedTabName: string;
  tabFound: boolean;
  tabReadable: boolean;
  sampleRowCount: number;
  headersDetected: string[];
  errorCode?: string;
  error?: string;
}

