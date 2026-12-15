import type {
  AppSettingsDoc,
  CadenceStatus,
  CallType,
  ClientFollowupDoc,
  ClientMasterDoc,
  ClientType,
  ClientViewModel,
  FollowUpStatus,
  NormalizedSheetCandidate,
  OutcomeRule,
  QualifyingCondition,
  SheetSyncPreview,
  TierCode,
  UserProfile,
} from '../types/crm';

export const ASIA_KOLKATA_TZ = 'Asia/Kolkata';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'info@vijayvallabhknitfab.com';

export const CALL_TYPES: CallType[] = [
  'Startup call',
  'Follow-up call',
  'Visit',
  'Video call',
  'WhatsApp / Email',
];

export const CLIENT_TYPES: ClientType[] = [
  'Brand',
  'Wholesaler',
  'Exporter',
  'Retailer',
  'Institutional / Uniform',
  'Agent / Buying house',
  'Other',
];

export const DEFAULT_TIER_CADENCE: Record<TierCode, number> = {
  A: 14,
  B: 45,
  C: 90,
};

export const DEFAULT_OUTCOME_RULES: OutcomeRule[] = [
  {
    outcome: 'Interested - sample/quote needed',
    defaultDays: 3,
    suggestedNextAction: 'Send catalogue / quote on WhatsApp, follow up',
  },
  {
    outcome: 'Interested - no current requirement',
    defaultDays: 30,
    suggestedNextAction: 'Add to season reminder',
  },
  {
    outcome: 'Not reachable',
    defaultDays: 1,
    suggestedNextAction: 'Retry at another time, then WhatsApp (max 3 attempts)',
  },
  {
    outcome: 'Callback requested',
    defaultDays: 1,
    suggestedNextAction: 'Call exactly when promised - enter that exact date',
  },
  {
    outcome: 'Price/terms objection',
    defaultDays: 3,
    suggestedNextAction: 'Escalate to Head of Sales for a decision',
  },
  {
    outcome: 'Order received - hand over to operations',
    defaultDays: 7,
    suggestedNextAction: 'Fill handover sheet, confirm delivery plan',
  },
  {
    outcome: 'Not interested',
    defaultDays: 180,
    suggestedNextAction: 'Log the reason, review in 6 months',
  },
  {
    outcome: 'Wrong contact/number',
    defaultDays: 2,
    suggestedNextAction: 'Find the right person and update details',
  },
];

export const DEFAULT_APP_SETTINGS: AppSettingsDoc = {
  spreadsheetId: '',
  spreadsheetName: 'VVK_Client_Followup_Tracker',
  sheetTabName: 'Details for CRM',
  lastSyncAt: '',
  lastSyncStatus: 'never',
  lastSyncMessage: 'Not synchronized with Google Sheets yet.',
  tierCadenceDays: { ...DEFAULT_TIER_CADENCE },
  outcomeRules: DEFAULT_OUTCOME_RULES.map((r) => ({ ...r })),
  dailyDigestEnabled: true,
  highlightCadenceExceeded: true,
  allowAuthorizedNoDateException: false,
  autoSyncEnabled: true,
  autoSyncIntervalMinutes: 15,
  updatedByUid: '',
};

export function getTodayIstIso(now: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: ASIA_KOLKATA_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(now);
}

export function formatIstTimestamp(now: Date = new Date()): string {
  const datePart = new Intl.DateTimeFormat('en-GB', {
    timeZone: ASIA_KOLKATA_TZ,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(now);
  const timePart = new Intl.DateTimeFormat('en-US', {
    timeZone: ASIA_KOLKATA_TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(now);
  return `${datePart} · ${timePart} IST`;
}

export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function addDaysIso(baseIso: string, days: number): string {
  if (!isValidIsoDate(baseIso)) return '';
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function diffDaysIso(fromIso: string, toIso: string): number | null {
  if (!isValidIsoDate(fromIso) || !isValidIsoDate(toIso)) return null;
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = toIso.split('-').map(Number);
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((toUtc - fromUtc) / 86_400_000);
}

export function formatIstShortDate(isoDate: string): string {
  if (!isValidIsoDate(isoDate)) return '—';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(dt);
}

export function formatInr(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return '—';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function computeSuggestedFollowUp(
  callDateIso: string,
  outcomeName: string,
  outcomeRules: OutcomeRule[]
): {
  defaultDays: number;
  suggestedFollowUpDate: string;
  suggestedNextAction: string;
} {
  const matched = outcomeRules.find(
    (r) => r.outcome.toLowerCase() === outcomeName.trim().toLowerCase()
  );
  // Workbook logic defaults to 7 days if outcome lookup fails
  const defaultDays = matched ? matched.defaultDays : 7;
  const suggestedFollowUpDate = isValidIsoDate(callDateIso)
    ? addDaysIso(callDateIso, defaultDays)
    : '';
  const suggestedNextAction = matched?.suggestedNextAction ?? '';

  return {
    defaultDays,
    suggestedFollowUpDate,
    suggestedNextAction,
  };
}

export function evaluateClientFollowUp(
  master: ClientMasterDoc,
  followup: ClientFollowupDoc | undefined,
  settings: AppSettingsDoc,
  todayIso: string
): ClientViewModel {
  const lastContactDate = followup?.lastContactDate?.trim() ?? '';
  const lastCallOutcome = followup?.lastCallOutcome?.trim() ?? '';
  const nextAction = followup?.nextAction?.trim() ?? '';
  const nextFollowUpDate = followup?.nextFollowUpDate?.trim() ?? '';
  const notes = followup?.notes ?? '';
  const startupCallDone = followup?.startupCallDone ?? Boolean(lastContactDate);
  const startupCallDate = followup?.startupCallDate ?? (lastContactDate || '');

  const computedSuggestion =
    lastContactDate && lastCallOutcome
      ? computeSuggestedFollowUp(lastContactDate, lastCallOutcome, settings.outcomeRules)
          .suggestedFollowUpDate
      : '';

  const suggestedFollowUpDate =
    followup?.suggestedFollowUpDate?.trim() || computedSuggestion;

  // Column P: Status
  let status: FollowUpStatus = 'NO DATE';
  if (!nextFollowUpDate) {
    status = 'NO DATE';
  } else if (nextFollowUpDate < todayIso) {
    status = 'OVERDUE';
  } else if (nextFollowUpDate === todayIso) {
    status = 'DUE TODAY';
  } else {
    const sevenDaysAhead = addDaysIso(todayIso, 7);
    status = nextFollowUpDate <= sevenDaysAhead ? 'THIS WEEK' : 'UPCOMING';
  }

  // Column Q: Days Since Contact
  const daysSinceContact = lastContactDate ? diffDaysIso(lastContactDate, todayIso) : null;

  // Column R: Cadence Check
  const tierMaxDays = settings.tierCadenceDays[master.tier] ?? DEFAULT_TIER_CADENCE[master.tier];
  let cadenceCheck: CadenceStatus = 'OK';
  if (!lastContactDate || daysSinceContact === null) {
    cadenceCheck = 'NEVER CONTACTED';
  } else if (daysSinceContact > tierMaxDays) {
    cadenceCheck = 'EXCEEDED';
  }

  // Qualifying conditions for Daily Call List (single deduplicated queue)
  const qualifyingReasons: QualifyingCondition[] = [];
  if (!master.archived) {
    if (status === 'OVERDUE') qualifyingReasons.push('OVERDUE');
    if (status === 'DUE TODAY') qualifyingReasons.push('DUE TODAY');
    if (status === 'NO DATE') qualifyingReasons.push('NO DATE');
    if (cadenceCheck === 'NEVER CONTACTED') qualifyingReasons.push('NEVER CONTACTED');
    if (cadenceCheck === 'EXCEEDED') qualifyingReasons.push('EXCEEDED');
  }

  return {
    clientId: master.clientId,
    sr: master.sr,
    clientName: master.clientName,
    tier: master.tier,
    owner: master.owner,
    ownerEmail: master.ownerEmail,
    contactPerson: master.contactPerson,
    phone: master.phone,
    cityState: master.cityState,
    clientType: master.clientType,
    lastOrderDate: master.lastOrderDate,
    lastOrderValue: master.lastOrderValue,
    archived: master.archived,
    isSample: master.isSample,
    sourceRowHash: master.sourceRowHash,

    lastContactDate,
    lastCallOutcome,
    nextAction,
    suggestedFollowUpDate,
    nextFollowUpDate,
    notes,
    startupCallDone,
    startupCallDate,

    status,
    daysSinceContact,
    cadenceCheck,
    tierMaxDays,
    qualifyingReasons,
    isEligibleForCallList: qualifyingReasons.length > 0,
    callListNumber: null,
  };
}

const STATUS_PRIORITY: Record<FollowUpStatus, number> = {
  OVERDUE: 0,
  'DUE TODAY': 1,
  'NO DATE': 2,
  'THIS WEEK': 3,
  UPCOMING: 4,
};

const TIER_PRIORITY: Record<TierCode, number> = {
  A: 0,
  B: 1,
  C: 2,
};

export function buildCallListQueue(clients: ClientViewModel[]): ClientViewModel[] {
  const qualifying = clients
    .filter((c) => !c.archived && c.isEligibleForCallList)
    .sort((a, b) => {
      const pA = STATUS_PRIORITY[a.status];
      const pB = STATUS_PRIORITY[b.status];
      if (pA !== pB) return pA - pB;

      const cadA = a.cadenceCheck === 'EXCEEDED' ? 0 : a.cadenceCheck === 'NEVER CONTACTED' ? 1 : 2;
      const cadB = b.cadenceCheck === 'EXCEEDED' ? 0 : b.cadenceCheck === 'NEVER CONTACTED' ? 1 : 2;
      if (cadA !== cadB) return cadA - cadB;

      const tierDiff = TIER_PRIORITY[a.tier] - TIER_PRIORITY[b.tier];
      if (tierDiff !== 0) return tierDiff;

      if (a.nextFollowUpDate && b.nextFollowUpDate && a.nextFollowUpDate !== b.nextFollowUpDate) {
        return a.nextFollowUpDate.localeCompare(b.nextFollowUpDate);
      }

      return a.clientName.localeCompare(b.clientName);
    });

  return qualifying.map((item, idx) => ({
    ...item,
    callListNumber: idx + 1,
  }));
}

export function normalizeTier(raw: string): TierCode {
  const cleaned = raw.trim().toUpperCase();
  if (cleaned === 'A' || cleaned === 'TIER A') return 'A';
  if (cleaned === 'B' || cleaned === 'TIER B') return 'B';
  if (cleaned === 'C' || cleaned === 'TIER C') return 'C';
  return 'B';
}

export function normalizeClientType(raw: string): ClientType {
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) return 'Other';
  const match = CLIENT_TYPES.find((t) => t.toLowerCase() === cleaned);
  if (match) return match;
  if (cleaned.includes('brand')) return 'Brand';
  if (cleaned.includes('whole')) return 'Wholesaler';
  if (cleaned.includes('export')) return 'Exporter';
  if (cleaned.includes('retail')) return 'Retailer';
  if (cleaned.includes('instit') || cleaned.includes('uniform')) return 'Institutional / Uniform';
  if (cleaned.includes('agent') || cleaned.includes('buying')) return 'Agent / Buying house';
  return 'Other';
}

export function normalizeDateToIso(raw: string): string {
  const val = raw.trim();
  if (!val) return '';
  if (isValidIsoDate(val)) return val;

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = val.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmyMatch) {
    const d = dmyMatch[1].padStart(2, '0');
    const m = dmyMatch[2].padStart(2, '0');
    const y = dmyMatch[3];
    const candidate = `${y}-${m}-${d}`;
    if (isValidIsoDate(candidate)) return candidate;
  }

  // DD MMM YYYY (e.g. 15 Nov 2026 or 15-Nov-2026)
  const parsed = Date.parse(val);
  if (!Number.isNaN(parsed)) {
    const dt = new Date(parsed);
    const iso = getTodayIstIso(dt);
    if (isValidIsoDate(iso)) return iso;
  }

  return '';
}

export function normalizeCurrency(raw: string): number {
  const cleaned = raw.replace(/[^0-9.]/g, '');
  if (!cleaned) return 0;
  const num = Number(cleaned);
  return Number.isFinite(num) && num >= 0 ? Math.round(num) : 0;
}

export function slugifyClientKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

export function computeSimpleHash(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function detectSampleRow(
  sr: string,
  clientName: string,
  contactPerson: string,
  phone: string
): { isSample: boolean; reason: string } {
  const lowerName = clientName.toLowerCase();
  const lowerContact = contactPerson.toLowerCase();
  const lowerSr = sr.toLowerCase();
  const digits = phone.replace(/\D/g, '');

  if (
    /\b(sample|example|demo|test client|dummy|placeholder)\b/i.test(clientName) ||
    lowerName.startsWith('abc ') ||
    lowerName === 'abc textiles' ||
    lowerName === 'xyz garments'
  ) {
    return { isSample: true, reason: 'Workbook sample/example client name pattern' };
  }
  if (/\b(example|sample|dummy)\b/i.test(lowerContact) || lowerSr === 'ex' || lowerSr === 'example') {
    return { isSample: true, reason: 'Example row marker detected' };
  }
  if (digits && (/^9{8,}$/.test(digits) || /^0{8,}$/.test(digits) || digits === '9876543210')) {
    return { isSample: true, reason: 'Placeholder phone number (e.g. 9876543210)' };
  }
  return { isSample: false, reason: '' };
}

export function extractSpreadsheetId(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch) return urlMatch[1];
  if (/^[a-zA-Z0-9-_]{15,128}$/.test(trimmed)) return trimmed;
  return '';
}

export function isSheetHeaderRow(row: string[]): boolean {
  if (!row || row.length === 0) return false;

  const cells = row.map((c) => (c ?? '').trim().toLowerCase());
  const nonBlank = cells.filter(Boolean);
  if (nonBlank.length === 0) return false;

  const colA = cells[0] || '';
  const colB = cells[1] || '';

  const srHeaderKeywords = [
    'sr', 'sr.', 'sr no', 'sr. no', 'sr. no.', 'sr_no', 's.no', 's.no.', 'serial',
    'serial no', 'serial no.', 'sl no', 'sl. no', 'sl no.', '#', 'ref #',
    'reference', 'reference #', 'client id', 'id', 'col a', 's no', 's no.'
  ];

  const clientNameHeaderKeywords = [
    'client', 'client name', 'clients', 'company', 'company name',
    'customer', 'customer name', 'customers', 'party', 'party name',
    'name of client', 'name of customer', 'name of party', 'account name',
    'client / company', 'col b', 'name', 'client / party', 'customer / party',
    'details for crm', 'sheet master', 'client details'
  ];

  if (clientNameHeaderKeywords.includes(colB)) {
    return true;
  }

  if (
    srHeaderKeywords.includes(colA) &&
    (clientNameHeaderKeywords.includes(colB) ||
      colB.includes('name') ||
      colB.includes('client') ||
      colB.includes('party') ||
      colB.includes('customer'))
  ) {
    return true;
  }

  let headerMatchCount = 0;
  if (cells.some((c) => srHeaderKeywords.includes(c))) headerMatchCount += 1;
  if (
    cells.some(
      (c) =>
        clientNameHeaderKeywords.includes(c) ||
        c.includes('client name') ||
        c.includes('company name') ||
        c.includes('party name') ||
        c.includes('customer name')
    )
  ) {
    headerMatchCount += 1;
  }
  if (cells.some((c) => ['tier', 'client tier', 'category'].includes(c))) headerMatchCount += 1;
  if (
    cells.some((c) =>
      ['owner', 'account owner', 'salesperson', 'assigned to', 'sales rep'].includes(c)
    )
  ) {
    headerMatchCount += 1;
  }
  if (cells.some((c) => ['contact', 'contact person', 'contact name', 'person'].includes(c))) {
    headerMatchCount += 1;
  }
  if (
    cells.some((c) =>
      [
        'phone',
        'phone no',
        'phone number',
        'mobile',
        'mobile no',
        'contact no',
        'phone / whatsapp',
      ].some((p) => c.includes(p))
    )
  ) {
    headerMatchCount += 1;
  }
  if (
    cells.some((c) =>
      ['city', 'city / state', 'city/state', 'location', 'state'].some((loc) => c.includes(loc))
    )
  ) {
    headerMatchCount += 1;
  }
  if (cells.some((c) => ['client type', 'type', 'category type'].includes(c))) headerMatchCount += 1;
  if (
    cells.some((c) =>
      [
        'last order date',
        'order date',
        'last order value',
        'order value',
        'last order',
        'last order value (rs)',
      ].some((kw) => c.includes(kw))
    )
  ) {
    headerMatchCount += 1;
  }

  return headerMatchCount >= 2;
}

export function isHeaderLikeClient(client: {
  clientName?: string;
  sr?: string;
  owner?: string;
  tier?: string;
  phone?: string;
  contactPerson?: string;
}): boolean {
  const name = (client.clientName || '').trim().toLowerCase();
  if (!name) return false;

  const headerNames = [
    'client name',
    'client',
    'clients',
    'company name',
    'company',
    'customer name',
    'customer',
    'customers',
    'party name',
    'party',
    'name of client',
    'name of customer',
    'name of party',
    'account name',
    'client / company',
    'name',
    'col b',
    'client information',
    'sheet master',
    'client details',
    'crm follow-up tracker',
    'details for crm',
  ];

  if (headerNames.includes(name)) return true;
  if (
    name.startsWith('client name') ||
    name.startsWith('customer name') ||
    name.startsWith('company name') ||
    name.startsWith('party name')
  ) {
    return true;
  }

  const owner = (client.owner || '').trim().toLowerCase();
  const phone = (client.phone || '').trim().toLowerCase();
  const contact = (client.contactPerson || '').trim().toLowerCase();
  const tier = (client.tier || '').trim().toLowerCase();
  const sr = (client.sr || '').trim().toLowerCase();

  let headerFieldCount = 0;
  if (['owner', 'account owner', 'salesperson', 'owner name'].includes(owner)) headerFieldCount += 1;
  if (['phone', 'phone no', 'phone number', 'mobile', 'contact no', 'phone / whatsapp'].includes(phone)) {
    headerFieldCount += 1;
  }
  if (['contact', 'contact person', 'person', 'contact details'].includes(contact)) {
    headerFieldCount += 1;
  }
  if (['tier', 'client tier'].includes(tier)) headerFieldCount += 1;
  if (['sr', 'sr.', 'sr no', 's.no', 'serial', 'col a'].includes(sr)) headerFieldCount += 1;

  if (headerNames.some((h) => name.includes(h)) && headerFieldCount >= 1) return true;
  return headerFieldCount >= 2;
}

export function buildSheetSyncPreview(params: {
  spreadsheetId: string;
  spreadsheetName: string;
  sheetTabName: string;
  rawRows: string[][];
  existingClients: ClientMasterDoc[];
  users: UserProfile[];
}): SheetSyncPreview {
  const {
    spreadsheetId,
    spreadsheetName,
    sheetTabName,
    rawRows,
    existingClients,
    users,
  } = params;

  const warnings: string[] = [];
  const existingById = new Map<string, ClientMasterDoc>();
  const existingByNamePhone = new Map<string, ClientMasterDoc>();
  const existingByName = new Map<string, ClientMasterDoc>();

  for (const c of existingClients) {
    existingById.set(c.clientId, c);
    const phoneKey = c.phone.replace(/\D/g, '').slice(-10);
    const nameKey = c.clientName.trim().toLowerCase();
    if (nameKey && phoneKey) {
      existingByNamePhone.set(`${nameKey}::${phoneKey}`, c);
    }
    if (nameKey && !existingByName.has(nameKey)) {
      existingByName.set(nameKey, c);
    }
  }

  const ownerEmailByOwnerName = new Map<string, string>();
  for (const u of users) {
    if (u.ownerName && u.email) {
      ownerEmailByOwnerName.set(u.ownerName.trim().toLowerCase(), u.email);
    }
  }

  // Locate header row if present in first 10 rows
  let dataStartIndex = 0;
  for (let i = 0; i < Math.min(rawRows.length, 10); i += 1) {
    const row = rawRows[i] || [];
    if (isSheetHeaderRow(row)) {
      dataStartIndex = i + 1;
      const nextRow = rawRows[i + 1];
      if (nextRow && !isSheetHeaderRow(nextRow)) {
        break;
      }
    }
  }

  const seenClientIds = new Set<string>();
  const newClients: NormalizedSheetCandidate[] = [];
  const updatedClients: NormalizedSheetCandidate[] = [];
  const sampleRows: NormalizedSheetCandidate[] = [];
  let unchangedCount = 0;
  let totalRowsScanned = 0;

  for (let i = dataStartIndex; i < rawRows.length; i += 1) {
    const row = rawRows[i] || [];
    if (isSheetHeaderRow(row)) continue;

    const sr = (row[0] ?? '').trim().slice(0, 32);
    const clientName = (row[1] ?? '').trim().slice(0, 200);
    if (!clientName) continue;

    if (
      isHeaderLikeClient({
        clientName,
        sr,
        owner: row[3],
        contactPerson: row[4],
        phone: row[5],
        tier: row[2],
      })
    ) {
      continue;
    }

    totalRowsScanned += 1;
    const tier = normalizeTier(row[2] ?? 'B');
    const owner = ((row[3] ?? '').trim() || 'Unassigned').slice(0, 100);
    const ownerEmail = ownerEmailByOwnerName.get(owner.toLowerCase()) ?? '';
    const contactPerson = (row[4] ?? '').trim().slice(0, 120);
    const phone = (row[5] ?? '').trim().slice(0, 40);
    const cityState = (row[6] ?? '').trim().slice(0, 120);
    const clientType = normalizeClientType(row[7] ?? 'Other');
    const lastOrderDate = normalizeDateToIso(row[8] ?? '').slice(0, 20);
    const lastOrderValue = normalizeCurrency(row[9] ?? '0');

    const { isSample, reason: sampleReason } = detectSampleRow(
      sr,
      clientName,
      contactPerson,
      phone
    );

    const nameKey = clientName.toLowerCase();
    const phoneDigits = phone.replace(/\D/g, '').slice(-10);
    const matchedExisting =
      existingByNamePhone.get(`${nameKey}::${phoneDigits}`) ??
      existingByName.get(nameKey);

    let clientId = matchedExisting?.clientId ?? '';
    if (!clientId) {
      const slug = slugifyClientKey(clientName) || 'client';
      const stableHash = computeSimpleHash(`${nameKey}|${phoneDigits || cityState.toLowerCase()}`);
      clientId = `vvk-${slug}-${stableHash}`.slice(0, 64);
    }

    if (seenClientIds.has(clientId)) {
      warnings.push(
        `Duplicate client row skipped at sheet row ${i + 1}: "${clientName}".`
      );
      continue;
    }
    seenClientIds.add(clientId);

    const canonicalPayload = JSON.stringify({
      sr,
      clientName,
      tier,
      owner,
      ownerEmail,
      contactPerson,
      phone,
      cityState,
      clientType,
      lastOrderDate,
      lastOrderValue,
    });
    const sourceRowHash = computeSimpleHash(canonicalPayload);

    const changedFields: string[] = [];
    let changeType: 'new' | 'updated' | 'unchanged' = 'new';
    if (matchedExisting) {
      if (matchedExisting.sr !== sr) changedFields.push('Sr');
      if (matchedExisting.clientName !== clientName) changedFields.push('Client Name');
      if (matchedExisting.tier !== tier) changedFields.push('Tier');
      if (matchedExisting.owner !== owner) changedFields.push('Owner');
      if (matchedExisting.ownerEmail !== ownerEmail) changedFields.push('Owner Email');
      if (matchedExisting.contactPerson !== contactPerson) changedFields.push('Contact Person');
      if (matchedExisting.phone !== phone) changedFields.push('Phone / WhatsApp');
      if (matchedExisting.cityState !== cityState) changedFields.push('City / State');
      if (matchedExisting.clientType !== clientType) changedFields.push('Client Type');
      if (matchedExisting.lastOrderDate !== lastOrderDate) changedFields.push('Last Order Date');
      if (matchedExisting.lastOrderValue !== lastOrderValue) changedFields.push('Last Order Value');
      if (matchedExisting.archived) changedFields.push('Restored from Archive');

      changeType = changedFields.length > 0 ? 'updated' : 'unchanged';
    }

    const candidate: NormalizedSheetCandidate = {
      clientId,
      sr,
      clientName,
      tier,
      owner,
      ownerEmail,
      contactPerson,
      phone,
      cityState,
      clientType,
      lastOrderDate,
      lastOrderValue,
      isSample,
      sampleReason,
      sourceRowHash,
      rowIndex: i + 1,
      changeType,
      changedFields,
    };

    if (isSample) {
      sampleRows.push(candidate);
    } else if (changeType === 'new') {
      newClients.push(candidate);
    } else if (changeType === 'updated') {
      updatedClients.push(candidate);
    } else {
      unchangedCount += 1;
    }
  }

  const toArchive = existingClients
    .filter((c) => !c.archived && !c.isSample && !seenClientIds.has(c.clientId))
    .map((c) => ({
      clientId: c.clientId,
      clientName: c.clientName,
      sr: c.sr,
      owner: c.owner,
    }));

  return {
    spreadsheetId,
    spreadsheetName,
    sheetTabName,
    totalRowsScanned,
    newClients,
    updatedClients,
    unchangedCount,
    toArchive,
    sampleRows,
    warnings,
  };
}

export function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  // Neutralize spreadsheet formula injection
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function evaluateInteractionPayload(payload: {
  callDate?: string;
  callType?: string;
  outcome?: string;
  discussionSummary?: string;
  nextAction?: string;
  nextFollowUpDate?: string;
  allowAuthorizedNoDateException?: boolean;
  outcomeRules?: OutcomeRule[];
}): {
  valid: boolean;
  errors: string[];
  callDate: string;
  callTimestampIst: string;
  suggestedFollowUpDate: string;
  suggestedNextAction: string;
  defaultDays: number;
} {
  const todayIst = getTodayIstIso();
  const callDate =
    payload.callDate && isValidIsoDate(payload.callDate) ? payload.callDate : todayIst;
  const callType = String(payload.callType ?? '').trim();
  const outcome = String(payload.outcome ?? '').trim();
  const discussionSummary = String(payload.discussionSummary ?? '').trim();
  const nextAction = String(payload.nextAction ?? '').trim();
  const nextFollowUpDate = String(payload.nextFollowUpDate ?? '').trim();
  const allowNoDateException = Boolean(payload.allowAuthorizedNoDateException);
  const rules =
    Array.isArray(payload.outcomeRules) && payload.outcomeRules.length > 0
      ? payload.outcomeRules
      : DEFAULT_OUTCOME_RULES;

  const { defaultDays, suggestedFollowUpDate, suggestedNextAction } = computeSuggestedFollowUp(
    callDate,
    outcome,
    rules
  );

  const errors: string[] = [];
  if (!CALL_TYPES.includes(callType as (typeof CALL_TYPES)[number])) {
    errors.push('Select a valid Call Type.');
  }
  if (!outcome) {
    errors.push('Select a Call Outcome.');
  }
  if (!discussionSummary) {
    errors.push('Discussion Summary is required.');
  }
  if (!nextAction) {
    errors.push('Next Action is required before completing a call.');
  }
  if (!allowNoDateException && !nextFollowUpDate) {
    errors.push(
      'Next Follow-up Date is required ("No call ends without a Next Action and a Next Follow-up Date").'
    );
  }
  if (nextFollowUpDate && !isValidIsoDate(nextFollowUpDate)) {
    errors.push('Next Follow-up Date must be a valid YYYY-MM-DD date.');
  }
  if (
    outcome.toLowerCase() === 'callback requested' &&
    nextFollowUpDate &&
    nextFollowUpDate < todayIst
  ) {
    errors.push('Callback promised date cannot be in the past.');
  }

  return {
    valid: errors.length === 0,
    errors,
    callDate,
    callTimestampIst: formatIstTimestamp(new Date()),
    defaultDays,
    suggestedFollowUpDate,
    suggestedNextAction,
  };
}
