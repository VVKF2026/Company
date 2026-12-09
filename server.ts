import 'dotenv/config';
import crypto from 'crypto';
import express, { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { adminAuth } from './src/lib/firebase-admin.ts';
import {
  ASIA_KOLKATA_TZ,
  buildSheetSyncPreview,
  CALL_TYPES,
  computeSuggestedFollowUp,
  DEFAULT_OUTCOME_RULES,
  escapeCsvCell,
  extractSpreadsheetId,
  formatIstTimestamp,
  getTodayIstIso,
  isValidIsoDate,
} from './src/shared/crmRules.ts';
import type {
  ClientMasterDoc,
  ClientViewModel,
  OutcomeRule,
  UserProfile,
} from './src/types/crm.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SHEETS_READONLY_SCOPE = 'https://www.googleapis.com/auth/spreadsheets.readonly';
const SHEETS_RW_SCOPE = 'https://www.googleapis.com/auth/spreadsheets';
const SHEETS_COOKIE_NAME = 'vvk_sheets_auth';

// Session encryption key: uses SHEETS_SESSION_SECRET when configured, with an ephemeral CSPRNG fallback.
const SHEETS_SESSION_KEY = process.env.SHEETS_SESSION_SECRET
  ? crypto.createHash('sha256').update(process.env.SHEETS_SESSION_SECRET).digest()
  : crypto.randomBytes(32);

interface StoredSheetsCredential {
  uid: string;
  accessToken: string;
  googleEmail: string;
  grantedScope: string;
  expiresAtMs: number;
  connectedAtIst: string;
  lastVerifiedMs: number;
}

interface ExpiredSheetsMarker {
  googleEmail: string;
  reason: 'expired' | 'insufficient_scope';
  message: string;
}

const sheetsTokenStore = new Map<string, StoredSheetsCredential>();
const sheetsIssueMarkers = new Map<string, ExpiredSheetsMarker>();

interface AuthenticatedRequest extends Request {
  authUser?: {
    uid: string;
    email: string;
    emailVerified: boolean;
  };
}

function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  const result: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

function isHttpsRequest(req: Request): boolean {
  const proto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  const appUrl = String(process.env.APP_URL || '').toLowerCase();
  return req.secure || proto.includes('https') || appUrl.startsWith('https://');
}

function encryptSheetsPayload(cred: StoredSheetsCredential): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', SHEETS_SESSION_KEY, iv);
  const plaintext = JSON.stringify({
    uid: cred.uid,
    accessToken: cred.accessToken,
    googleEmail: cred.googleEmail,
    grantedScope: cred.grantedScope,
    expiresAtMs: cred.expiresAtMs,
    connectedAtIst: cred.connectedAtIst,
  });
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

function decryptSheetsPayload(token: string, expectedUid: string): StoredSheetsCredential | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const iv = Buffer.from(parts[0], 'base64url');
    const tag = Buffer.from(parts[1], 'base64url');
    const ciphertext = Buffer.from(parts[2], 'base64url');
    const decipher = crypto.createDecipheriv('aes-256-gcm', SHEETS_SESSION_KEY, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
    const parsed = JSON.parse(decrypted) as Partial<StoredSheetsCredential>;
    if (
      !parsed.uid ||
      parsed.uid !== expectedUid ||
      !parsed.accessToken ||
      typeof parsed.expiresAtMs !== 'number'
    ) {
      return null;
    }
    return {
      uid: parsed.uid,
      accessToken: parsed.accessToken,
      googleEmail: parsed.googleEmail || '',
      grantedScope: parsed.grantedScope || '',
      expiresAtMs: parsed.expiresAtMs,
      connectedAtIst: parsed.connectedAtIst || formatIstTimestamp(new Date()),
      lastVerifiedMs: 0,
    };
  } catch {
    return null;
  }
}

function setSheetsAuthCookie(req: Request, res: Response, cred: StoredSheetsCredential): void {
  const value = encodeURIComponent(encryptSheetsPayload(cred));
  const maxAgeSec = Math.max(60, Math.floor((cred.expiresAtMs - Date.now()) / 1000));
  const attrs = [
    `${SHEETS_COOKIE_NAME}=${value}`,
    'Path=/api/sheets',
    `Max-Age=${maxAgeSec}`,
    'HttpOnly',
  ];
  if (isHttpsRequest(req)) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.append('Set-Cookie', attrs.join('; '));
}

function clearSheetsAuthCookie(req: Request, res: Response): void {
  const attrs = [
    `${SHEETS_COOKIE_NAME}=`,
    'Path=/api/sheets',
    'Max-Age=0',
    'HttpOnly',
  ];
  if (isHttpsRequest(req)) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.append('Set-Cookie', attrs.join('; '));
}

function invalidateStoredSheetsCredential(
  req: AuthenticatedRequest,
  res: Response,
  marker?: ExpiredSheetsMarker
): void {
  const uid = req.authUser?.uid;
  if (uid) {
    sheetsTokenStore.delete(uid);
    if (marker) {
      sheetsIssueMarkers.set(uid, marker);
    } else {
      sheetsIssueMarkers.delete(uid);
    }
  }
  clearSheetsAuthCookie(req, res);
}

function getStoredSheetsCredential(
  req: AuthenticatedRequest,
  res?: Response
): StoredSheetsCredential | null {
  const uid = req.authUser?.uid;
  if (!uid) return null;

  let cred = sheetsTokenStore.get(uid) ?? null;
  if (!cred) {
    const cookies = parseCookies(req);
    const cookieVal = cookies[SHEETS_COOKIE_NAME];
    if (cookieVal) {
      cred = decryptSheetsPayload(cookieVal, uid);
      if (cred) {
        sheetsTokenStore.set(uid, cred);
      }
    }
  }

  if (!cred) return null;

  if (Date.now() >= cred.expiresAtMs - 15_000) {
    sheetsTokenStore.delete(uid);
    sheetsIssueMarkers.set(uid, {
      googleEmail: cred.googleEmail,
      reason: 'expired',
      message: 'Google Sheets authorization expired. Please reconnect your Google account.',
    });
    if (res) {
      clearSheetsAuthCookie(req, res);
    }
    return null;
  }

  return cred;
}

async function verifyGoogleAccessToken(accessToken: string): Promise<{
  valid: boolean;
  hasSheetsScope: boolean;
  email: string;
  scope: string;
  expiresInSec: number;
  errorReason?: string;
}> {
  try {
    const res = await fetch(
      `https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${encodeURIComponent(accessToken)}`,
      { signal: AbortSignal.timeout(8000) }
    );
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      console.warn('[sheets-auth] tokeninfo rejected token', {
        httpStatus: res.status,
        reason: errText.slice(0, 120),
      });
      return {
        valid: false,
        hasSheetsScope: false,
        email: '',
        scope: '',
        expiresInSec: 0,
        errorReason: 'Google rejected the authorization token as expired or invalid.',
      };
    }

    const info = (await res.json()) as {
      email?: string;
      scope?: string;
      expires_in?: string | number;
      error_description?: string;
    };

    const expiresInSec = Number(info.expires_in ?? 0);
    const scope = String(info.scope ?? '');
    const scopes = scope.split(/\s+/).filter(Boolean);
    const hasSheetsScope =
      scopes.includes(SHEETS_READONLY_SCOPE) || scopes.includes(SHEETS_RW_SCOPE);

    if (!Number.isFinite(expiresInSec) || expiresInSec <= 0) {
      console.warn('[sheets-auth] tokeninfo reported expired token', { expiresInSec });
      return {
        valid: false,
        hasSheetsScope: false,
        email: String(info.email ?? ''),
        scope,
        expiresInSec: 0,
        errorReason: 'Google Sheets authorization token has expired.',
      };
    }

    console.info('[sheets-auth] tokeninfo verified', {
      email: String(info.email ?? ''),
      expiresInSec,
      hasSheetsScope,
    });

    return {
      valid: true,
      hasSheetsScope,
      email: String(info.email ?? ''),
      scope,
      expiresInSec,
    };
  } catch (err) {
    console.warn('[sheets-auth] tokeninfo network error', {
      message: err instanceof Error ? err.message : 'Unknown error',
    });
    return {
      valid: false,
      hasSheetsScope: false,
      email: '',
      scope: '',
      expiresInSec: 0,
      errorReason:
        err instanceof Error ? err.message : 'Unable to verify Google authorization token.',
    };
  }
}

function findMatchingTab(availableTabs: string[], requestedTab: string): string | null {
  const cleaned = requestedTab.trim();
  if (!cleaned) return null;
  const exact = availableTabs.find((t) => t === cleaned);
  if (exact) return exact;
  const lower = cleaned.toLowerCase();
  const ci = availableTabs.find((t) => t.trim().toLowerCase() === lower);
  return ci ?? null;
}

function pickPreferredTab(availableTabs: string[]): string {
  return (
    availableTabs.find((t) => t.trim().toLowerCase() === 'details for crm') ||
    availableTabs.find((t) => t.toLowerCase().includes('details for crm')) ||
    availableTabs.find((t) => t.toLowerCase().includes('client tracker')) ||
    availableTabs[0] ||
    ''
  );
}

interface SpreadsheetTestResult {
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

async function runSpreadsheetAccessTest(params: {
  req: AuthenticatedRequest;
  res: Response;
  cred: StoredSheetsCredential;
  spreadsheetIdOrUrl: string;
  requestedTabName?: string;
}): Promise<{ httpStatus: number; result: SpreadsheetTestResult }> {
  const { req, res, cred, spreadsheetIdOrUrl, requestedTabName } = params;
  const spreadsheetId = extractSpreadsheetId(spreadsheetIdOrUrl);
  if (!spreadsheetId) {
    return {
      httpStatus: 400,
      result: {
        ok: false,
        spreadsheetId: '',
        spreadsheetName: '',
        tabs: [],
        testedTabName: requestedTabName || '',
        tabFound: false,
        tabReadable: false,
        sampleRowCount: 0,
        headersDetected: [],
        errorCode: 'INVALID_SPREADSHEET_ID',
        error: 'Enter a valid Google Sheets URL or Spreadsheet ID to test access.',
      },
    };
  }

  const metaUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}?fields=properties.title,sheets.properties.title`;

  const metaRes = await fetch(metaUrl, {
    headers: { Authorization: `Bearer ${cred.accessToken}` },
    signal: AbortSignal.timeout(10000),
  });

  if (metaRes.status === 401) {
    invalidateStoredSheetsCredential(req, res, {
      googleEmail: cred.googleEmail,
      reason: 'expired',
      message: 'Google Sheets authorization expired. Please reconnect your Google account.',
    });
    return {
      httpStatus: 401,
      result: {
        ok: false,
        spreadsheetId,
        spreadsheetName: '',
        tabs: [],
        testedTabName: requestedTabName || '',
        tabFound: false,
        tabReadable: false,
        sampleRowCount: 0,
        headersDetected: [],
        errorCode: 'NEEDS_SHEETS_REAUTH',
        error: 'Google Sheets authorization expired. Please reconnect your Google account.',
      },
    };
  }

  if (metaRes.status === 403) {
    const tokenCheck = await verifyGoogleAccessToken(cred.accessToken);
    if (!tokenCheck.valid || !tokenCheck.hasSheetsScope) {
      const reason = !tokenCheck.valid ? 'expired' : 'insufficient_scope';
      const msg = !tokenCheck.valid
        ? 'Google Sheets authorization expired. Please reconnect your Google account.'
        : 'Google Sheets read permission was not granted. Please reconnect and allow Google Sheets access.';
      invalidateStoredSheetsCredential(req, res, {
        googleEmail: cred.googleEmail,
        reason,
        message: msg,
      });
      return {
        httpStatus: 401,
        result: {
          ok: false,
          spreadsheetId,
          spreadsheetName: '',
          tabs: [],
          testedTabName: requestedTabName || '',
          tabFound: false,
          tabReadable: false,
          sampleRowCount: 0,
          headersDetected: [],
          errorCode: 'NEEDS_SHEETS_REAUTH',
          error: msg,
        },
      };
    }

    const accountLabel = cred.googleEmail || req.authUser?.email || 'your Google account';
    return {
      httpStatus: 403,
      result: {
        ok: false,
        spreadsheetId,
        spreadsheetName: '',
        tabs: [],
        testedTabName: requestedTabName || '',
        tabFound: false,
        tabReadable: false,
        sampleRowCount: 0,
        headersDetected: [],
        errorCode: 'SHEETS_PERMISSION_DENIED',
        error: `Google authorization is active for ${accountLabel}, but that account does not have read access to this spreadsheet. Share the spreadsheet (Viewer) with ${accountLabel} or reconnect using the Google account that owns it.`,
      },
    };
  }

  if (metaRes.status === 404) {
    return {
      httpStatus: 404,
      result: {
        ok: false,
        spreadsheetId,
        spreadsheetName: '',
        tabs: [],
        testedTabName: requestedTabName || '',
        tabFound: false,
        tabReadable: false,
        sampleRowCount: 0,
        headersDetected: [],
        errorCode: 'SPREADSHEET_NOT_FOUND',
        error: 'Spreadsheet was not found. Check that the Google Sheet URL or ID is correct.',
      },
    };
  }

  if (!metaRes.ok) {
    const errText = await metaRes.text();
    return {
      httpStatus: metaRes.status,
      result: {
        ok: false,
        spreadsheetId,
        spreadsheetName: '',
        tabs: [],
        testedTabName: requestedTabName || '',
        tabFound: false,
        tabReadable: false,
        sampleRowCount: 0,
        headersDetected: [],
        errorCode: 'SHEETS_API_ERROR',
        error: `Google Sheets API error (${metaRes.status}): ${errText.slice(0, 240)}`,
      },
    };
  }

  const metaData = (await metaRes.json()) as {
    properties?: { title?: string };
    sheets?: { properties?: { title?: string } }[];
  };
  const spreadsheetName = metaData.properties?.title ?? 'Google Spreadsheet';
  const tabs = (metaData.sheets ?? []).map((s) => s.properties?.title ?? '').filter(Boolean);

  const desiredTab = (requestedTabName ?? '').trim();
  const matchedDesired = desiredTab ? findMatchingTab(tabs, desiredTab) : null;
  const effectiveTab =
    matchedDesired ||
    (!desiredTab || desiredTab.toLowerCase() === 'client tracker' ? pickPreferredTab(tabs) : null);

  if (!effectiveTab) {
    return {
      httpStatus: 200,
      result: {
        ok: false,
        spreadsheetId,
        spreadsheetName,
        tabs,
        testedTabName: desiredTab,
        tabFound: false,
        tabReadable: false,
        sampleRowCount: 0,
        headersDetected: [],
        errorCode: 'TAB_NOT_FOUND',
        error: `Connected to "${spreadsheetName}", but worksheet tab "${desiredTab}" was not found. Available tabs: ${
          tabs.join(', ') || 'None'
        }.`,
      },
    };
  }

  const rangeQuery = `'${effectiveTab.replace(/'/g, "''")}'!A1:J10`;
  const valuesUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}/values/${encodeURIComponent(rangeQuery)}?majorDimension=ROWS&valueRenderOption=FORMATTED_VALUE`;

  const valuesRes = await fetch(valuesUrl, {
    headers: { Authorization: `Bearer ${cred.accessToken}` },
    signal: AbortSignal.timeout(10000),
  });

  if (!valuesRes.ok) {
    const errText = await valuesRes.text();
    return {
      httpStatus: valuesRes.status === 401 || valuesRes.status === 403 ? 401 : valuesRes.status,
      result: {
        ok: false,
        spreadsheetId,
        spreadsheetName,
        tabs,
        testedTabName: effectiveTab,
        tabFound: true,
        tabReadable: false,
        sampleRowCount: 0,
        headersDetected: [],
        errorCode:
          valuesRes.status === 401 || valuesRes.status === 403
            ? 'NEEDS_SHEETS_REAUTH'
            : 'SHEETS_API_ERROR',
        error: `Found worksheet tab "${effectiveTab}", but failed to read cells: ${errText.slice(0, 200)}`,
      },
    };
  }

  const valuesJson = (await valuesRes.json()) as { values?: string[][] };
  const sampleRows = valuesJson.values ?? [];
  const headersDetected = (sampleRows[0] ?? []).map((h) => String(h ?? '').trim()).filter(Boolean);

  return {
    httpStatus: 200,
    result: {
      ok: true,
      spreadsheetId,
      spreadsheetName,
      tabs,
      testedTabName: effectiveTab,
      tabFound: true,
      tabReadable: true,
      sampleRowCount: sampleRows.length,
      headersDetected,
    },
  };
}

async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      code: 'UNAUTHENTICATED',
      error: 'Missing or invalid Authorization Bearer token.',
    });
    return;
  }

  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken) {
    res.status(401).json({
      code: 'UNAUTHENTICATED',
      error: 'Empty Firebase ID token.',
    });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    if (!decoded.email || !decoded.email_verified) {
      res.status(403).json({
        code: 'EMAIL_NOT_VERIFIED',
        error: 'Verified Google email address is required.',
      });
      return;
    }

    req.authUser = {
      uid: decoded.uid,
      email: decoded.email,
      emailVerified: Boolean(decoded.email_verified),
    };
    next();
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid ID token';
    res.status(401).json({
      code: 'INVALID_ID_TOKEN',
      error: `Authentication failed: ${message}`,
    });
  }
}

function extractBodyGoogleAccessToken(req: Request): string {
  const body = (req.body || {}) as { googleAccessToken?: unknown; accessToken?: unknown };
  const candidate =
    typeof body.googleAccessToken === 'string'
      ? body.googleAccessToken
      : typeof body.accessToken === 'string'
      ? body.accessToken
      : '';
  return candidate.trim();
}

async function resolveActiveSheetsCredential(
  req: AuthenticatedRequest,
  res: Response
): Promise<StoredSheetsCredential | null> {
  const uid = req.authUser?.uid;
  if (!uid) return null;

  // Prefer securely stored backend credential
  const stored = getStoredSheetsCredential(req, res);
  if (stored) {
    return stored;
  }

  // Fallback: verify transient body token if supplied directly
  const bodyToken = extractBodyGoogleAccessToken(req);
  if (!bodyToken) {
    return null;
  }

  const check = await verifyGoogleAccessToken(bodyToken);
  if (!check.valid || !check.hasSheetsScope) {
    sheetsIssueMarkers.set(uid, {
      googleEmail: check.email || req.authUser?.email || '',
      reason: !check.valid ? 'expired' : 'insufficient_scope',
      message: !check.valid
        ? check.errorReason || 'Google Sheets authorization expired. Reconnect Google Sheets.'
        : 'Google Sheets read permission was not granted. Click Reconnect Google Sheets and allow spreadsheet access.',
    });
    return null;
  }

  const cred: StoredSheetsCredential = {
    uid,
    accessToken: bodyToken,
    googleEmail: check.email || req.authUser?.email || '',
    grantedScope: check.scope,
    expiresAtMs: Date.now() + check.expiresInSec * 1000,
    connectedAtIst: formatIstTimestamp(new Date()),
    lastVerifiedMs: Date.now(),
  };
  sheetsTokenStore.set(uid, cred);
  sheetsIssueMarkers.delete(uid);
  setSheetsAuthCookie(req, res, cred);
  return cred;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Cross-Origin Resource Sharing (CORS) for Netlify and preview deployments
  app.use((req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    if (origin) {
      if (
        origin.endsWith('.netlify.app') ||
        origin.endsWith('.run.app') ||
        origin.includes('localhost') ||
        origin.includes('127.0.0.1') ||
        origin.includes('vijayvallabhknitfab.com')
      ) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, DELETE');
        res.setHeader(
          'Access-Control-Allow-Headers',
          'Content-Type, Authorization, X-Requested-With, Origin, Accept'
        );
      }
    }
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  app.use(express.json({ limit: '5mb' }));

  // Health endpoint
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      timezone: ASIA_KOLKATA_TZ,
      todayIst: getTodayIstIso(),
    });
  });

  // Authoritative server-side interaction & rule evaluation
  app.post('/api/rules/evaluate', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as {
      callDate?: string;
      callType?: string;
      outcome?: string;
      discussionSummary?: string;
      nextAction?: string;
      nextFollowUpDate?: string;
      allowAuthorizedNoDateException?: boolean;
      outcomeRules?: OutcomeRule[];
    };

    const todayIst = getTodayIstIso();
    const callDate = body.callDate && isValidIsoDate(body.callDate) ? body.callDate : todayIst;
    const callType = String(body.callType ?? '').trim();
    const outcome = String(body.outcome ?? '').trim();
    const discussionSummary = String(body.discussionSummary ?? '').trim();
    const nextAction = String(body.nextAction ?? '').trim();
    const nextFollowUpDate = String(body.nextFollowUpDate ?? '').trim();
    const allowNoDateException = Boolean(body.allowAuthorizedNoDateException);
    const rules =
      Array.isArray(body.outcomeRules) && body.outcomeRules.length > 0
        ? body.outcomeRules
        : DEFAULT_OUTCOME_RULES;

    const { defaultDays, suggestedFollowUpDate, suggestedNextAction } =
      computeSuggestedFollowUp(callDate, outcome, rules);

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

    res.json({
      valid: errors.length === 0,
      errors,
      callDate,
      callTimestampIst: formatIstTimestamp(new Date()),
      defaultDays,
      suggestedFollowUpDate,
      suggestedNextAction,
    });
  });

  // Google Sheets Authorization Status (never returns tokens to the browser)
  app.get('/api/sheets/status', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const uid = req.authUser!.uid;
    const forceVerify = req.query.verify === '1';
    const hadInMemory = sheetsTokenStore.has(uid);
    const cred = getStoredSheetsCredential(req, res);

    if (!cred) {
      const marker = sheetsIssueMarkers.get(uid);
      if (marker) {
        console.info('[sheets-auth] status check', { uid, status: marker.reason });
        res.json({
          connected: false,
          status: marker.reason,
          accountEmail: marker.googleEmail,
          expiresAtMs: null,
          expiresInMinutes: null,
          connectedAtIst: '',
          scopeVerified: false,
          storageMode: 'server-memory+encrypted-cookie',
          message: marker.message,
        });
        return;
      }

      console.info('[sheets-auth] status check', { uid, status: 'disconnected' });
      res.json({
        connected: false,
        status: 'disconnected',
        accountEmail: '',
        expiresAtMs: null,
        expiresInMinutes: null,
        connectedAtIst: '',
        scopeVerified: false,
        storageMode: 'server-memory+encrypted-cookie',
        message: 'Google Sheets authorization is not active yet. Click Connect Google Sheets to authorize read-only access.',
      });
      return;
    }

    // Re-verify against Google tokeninfo periodically (or on explicit verify) so revoked tokens are caught
    if (forceVerify || Date.now() - cred.lastVerifiedMs > 120_000) {
      const check = await verifyGoogleAccessToken(cred.accessToken);
      if (!check.valid || !check.hasSheetsScope) {
        const reason = !check.valid ? 'expired' : 'insufficient_scope';
        const message = !check.valid
          ? 'Google Sheets authorization expired or was revoked. Please reconnect your Google account.'
          : 'Google Sheets read permission was not granted. Please reconnect and allow Google Sheets access.';
        invalidateStoredSheetsCredential(req, res, {
          googleEmail: cred.googleEmail,
          reason,
          message,
        });
        res.json({
          connected: false,
          status: reason,
          accountEmail: cred.googleEmail,
          expiresAtMs: null,
          expiresInMinutes: null,
          connectedAtIst: '',
          scopeVerified: false,
          storageMode: 'server-memory+encrypted-cookie',
          message,
        });
        return;
      }

      cred.lastVerifiedMs = Date.now();
      cred.expiresAtMs = Date.now() + check.expiresInSec * 1000;
      if (check.email) cred.googleEmail = check.email;
      sheetsTokenStore.set(uid, cred);
    }

    const expiresInMinutes = Math.max(1, Math.round((cred.expiresAtMs - Date.now()) / 60_000));
    console.info('[sheets-auth] status check', {
      uid,
      status: 'connected',
      restoredFromCookie: !hadInMemory,
      expiresInMinutes,
    });
    res.json({
      connected: true,
      status: 'connected',
      accountEmail: cred.googleEmail || req.authUser?.email || '',
      expiresAtMs: cred.expiresAtMs,
      expiresInMinutes,
      connectedAtIst: cred.connectedAtIst,
      scopeVerified: true,
      storageMode: hadInMemory ? 'server-memory+encrypted-cookie' : 'restored-from-encrypted-cookie',
      message: `Connected as ${cred.googleEmail || req.authUser?.email} (${expiresInMinutes} min remaining in current Google session).`,
    });
  });

  // Register & verify Google Sheets OAuth token securely on the backend, and test spreadsheet if provided
  app.post('/api/sheets/connect', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const uid = req.authUser!.uid;
    const accessToken = extractBodyGoogleAccessToken(req);

    console.info('[sheets-auth] connect requested', {
      uid,
      email: req.authUser?.email,
      tokenPresentInBody: Boolean(accessToken),
    });

    if (!accessToken) {
      res.status(400).json({
        code: 'MISSING_ACCESS_TOKEN',
        error: 'Google authorization did not provide an access token. Please try reconnecting.',
      });
      return;
    }

    const check = await verifyGoogleAccessToken(accessToken);
    if (!check.valid) {
      invalidateStoredSheetsCredential(req, res, {
        googleEmail: check.email || req.authUser?.email || '',
        reason: 'expired',
        message: check.errorReason || 'Google authorization token is invalid or expired.',
      });
      res.status(401).json({
        code: 'NEEDS_SHEETS_REAUTH',
        status: 'expired',
        connected: false,
        error: check.errorReason || 'Google authorization token is invalid or expired.',
      });
      return;
    }

    if (!check.hasSheetsScope) {
      const msg =
        'Google sign-in completed, but read-only Google Sheets permission was not granted. Please reconnect and check the Google Sheets permission box.';
      invalidateStoredSheetsCredential(req, res, {
        googleEmail: check.email || req.authUser?.email || '',
        reason: 'insufficient_scope',
        message: msg,
      });
      res.status(403).json({
        code: 'MISSING_SHEETS_SCOPE',
        status: 'insufficient_scope',
        connected: false,
        accountEmail: check.email || req.authUser?.email || '',
        error: msg,
      });
      return;
    }

    const cred: StoredSheetsCredential = {
      uid,
      accessToken,
      googleEmail: check.email || req.authUser?.email || '',
      grantedScope: check.scope,
      expiresAtMs: Date.now() + check.expiresInSec * 1000,
      connectedAtIst: formatIstTimestamp(new Date()),
      lastVerifiedMs: Date.now(),
    };

    sheetsTokenStore.set(uid, cred);
    sheetsIssueMarkers.delete(uid);
    setSheetsAuthCookie(req, res, cred);

    const body = (req.body || {}) as {
      spreadsheetIdOrUrl?: string;
      sheetTabName?: string;
    };

    let testResult: SpreadsheetTestResult | null = null;
    if (body.spreadsheetIdOrUrl && extractSpreadsheetId(body.spreadsheetIdOrUrl)) {
      const tested = await runSpreadsheetAccessTest({
        req,
        res,
        cred,
        spreadsheetIdOrUrl: body.spreadsheetIdOrUrl,
        requestedTabName: body.sheetTabName,
      });
      testResult = tested.result;
      console.info('[sheets-auth] post-connect spreadsheet test', {
        uid,
        ok: testResult.ok,
        spreadsheetId: testResult.spreadsheetId,
        testedTabName: testResult.testedTabName,
        tabFound: testResult.tabFound,
        tabReadable: testResult.tabReadable,
        errorCode: testResult.errorCode || null,
      });
    }

    const expiresInMinutes = Math.max(1, Math.round((cred.expiresAtMs - Date.now()) / 60_000));
    res.json({
      connected: true,
      status: 'connected',
      accountEmail: cred.googleEmail,
      expiresAtMs: cred.expiresAtMs,
      expiresInMinutes,
      connectedAtIst: cred.connectedAtIst,
      scopeVerified: true,
      storageMode: 'server-memory+encrypted-cookie',
      message: `Connected as ${cred.googleEmail} (${expiresInMinutes} min remaining in current Google session).`,
      testResult,
    });
  });

  // Test access to configured spreadsheet and worksheet tab (e.g., "Details for CRM")
  app.post('/api/sheets/test', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const cred = await resolveActiveSheetsCredential(req, res);
    if (!cred) {
      const marker = sheetsIssueMarkers.get(req.authUser!.uid);
      res.status(401).json({
        code: 'NEEDS_SHEETS_REAUTH',
        error:
          marker?.message ||
          'Google Sheets authorization token is missing or expired. Click Reconnect Google Sheets.',
      });
      return;
    }

    const body = (req.body || {}) as {
      spreadsheetIdOrUrl?: string;
      sheetTabName?: string;
    };

    console.info('[sheets-auth] spreadsheet test requested', {
      uid: req.authUser!.uid,
      hasSpreadsheetId: Boolean(body.spreadsheetIdOrUrl),
      requestedTabName: body.sheetTabName || null,
    });

    const tested = await runSpreadsheetAccessTest({
      req,
      res,
      cred,
      spreadsheetIdOrUrl: body.spreadsheetIdOrUrl ?? '',
      requestedTabName: body.sheetTabName,
    });

    console.info('[sheets-auth] spreadsheet test completed', {
      uid: req.authUser!.uid,
      httpStatus: tested.httpStatus,
      ok: tested.result.ok,
      testedTabName: tested.result.testedTabName,
      errorCode: tested.result.errorCode || null,
    });

    res.status(tested.httpStatus).json(tested.result);
  });

  // Clear stored Google Sheets authorization on logout/disconnect
  app.post('/api/sheets/disconnect', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    console.info('[sheets-auth] disconnect requested', { uid: req.authUser!.uid });
    invalidateStoredSheetsCredential(req, res);
    res.json({ ok: true });
  });

  // Google Sheets Metadata (fetches spreadsheet title & real tab names)
  app.post('/api/sheets/metadata', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const cred = await resolveActiveSheetsCredential(req, res);
    if (!cred) {
      const marker = sheetsIssueMarkers.get(req.authUser!.uid);
      console.warn('[sheets-auth] metadata rejected: no active backend token', {
        uid: req.authUser!.uid,
        markerReason: marker?.reason || null,
      });
      res.status(401).json({
        code: 'NEEDS_SHEETS_REAUTH',
        error:
          marker?.message ||
          'Google Sheets authorization token is missing or expired. Please reconnect Google Sheets.',
      });
      return;
    }

    const body = req.body as { spreadsheetIdOrUrl?: string };
    const spreadsheetId = extractSpreadsheetId(body.spreadsheetIdOrUrl ?? '');
    if (!spreadsheetId) {
      res.status(400).json({
        code: 'INVALID_SPREADSHEET_ID',
        error: 'Enter a valid Google Sheets URL or Spreadsheet ID.',
      });
      return;
    }

    try {
      const apiUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}?fields=properties.title,sheets.properties.title`;
      const googleRes = await fetch(apiUrl, {
        headers: {
          Authorization: `Bearer ${cred.accessToken}`,
        },
        signal: AbortSignal.timeout(10000),
      });

      if (googleRes.status === 401) {
        const msg = 'Google Sheets authorization expired. Please reconnect Google Sheets.';
        invalidateStoredSheetsCredential(req, res, {
          googleEmail: cred.googleEmail,
          reason: 'expired',
          message: msg,
        });
        res.status(401).json({
          code: 'NEEDS_SHEETS_REAUTH',
          error: msg,
        });
        return;
      }

      if (googleRes.status === 403) {
        const tokenCheck = await verifyGoogleAccessToken(cred.accessToken);
        if (!tokenCheck.valid || !tokenCheck.hasSheetsScope) {
          const reason = !tokenCheck.valid ? 'expired' : 'insufficient_scope';
          const msg = !tokenCheck.valid
            ? 'Google Sheets authorization expired. Please reconnect Google Sheets.'
            : 'Google Sheets read permission was not granted. Please reconnect and allow spreadsheet access.';
          invalidateStoredSheetsCredential(req, res, {
            googleEmail: cred.googleEmail,
            reason,
            message: msg,
          });
          res.status(401).json({
            code: 'NEEDS_SHEETS_REAUTH',
            error: msg,
          });
          return;
        }

        const accountLabel = cred.googleEmail || req.authUser?.email || 'your Google account';
        res.status(403).json({
          code: 'SHEETS_PERMISSION_DENIED',
          error: `Connected as ${accountLabel}, which does not have read access to this spreadsheet. Share the file with ${accountLabel} or reconnect with the owning account.`,
        });
        return;
      }

      if (googleRes.status === 404) {
        res.status(404).json({
          code: 'SPREADSHEET_NOT_FOUND',
          error: 'Spreadsheet not found. Verify the Google Sheet URL or ID.',
        });
        return;
      }

      if (!googleRes.ok) {
        const errText = await googleRes.text();
        res.status(googleRes.status).json({
          code: 'SHEETS_API_ERROR',
          error: `Google Sheets API error (${googleRes.status}): ${errText.slice(0, 240)}`,
        });
        return;
      }

      const data = (await googleRes.json()) as {
        properties?: { title?: string };
        sheets?: { properties?: { title?: string } }[];
      };

      const title = data.properties?.title ?? 'Google Spreadsheet';
      const tabs = (data.sheets ?? [])
        .map((s) => s.properties?.title ?? '')
        .filter(Boolean);

      res.json({
        spreadsheetId,
        spreadsheetName: title,
        tabs,
      });
    } catch (err) {
      res.status(502).json({
        code: 'SHEETS_NETWORK_ERROR',
        error: err instanceof Error ? err.message : 'Failed to reach Google Sheets API.',
      });
    }
  });

  // Google Sheets Read-only Preview (Columns A:J, unlimited rows)
  app.post('/api/sheets/preview', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as {
      spreadsheetIdOrUrl?: string;
      sheetTabName?: string;
      spreadsheetName?: string;
      csvRows?: string[][];
      existingClients?: ClientMasterDoc[];
      users?: UserProfile[];
    };

    const existingClients = Array.isArray(body.existingClients) ? body.existingClients : [];
    const users = Array.isArray(body.users) ? body.users : [];

    // Option A: Preview from uploaded CSV/TSV rows (offline workbook migration)
    if (Array.isArray(body.csvRows) && body.csvRows.length > 0) {
      const preview = buildSheetSyncPreview({
        spreadsheetId: extractSpreadsheetId(body.spreadsheetIdOrUrl ?? '') || 'csv-import',
        spreadsheetName: body.spreadsheetName || 'Uploaded Workbook CSV',
        sheetTabName: body.sheetTabName || 'Client Tracker',
        rawRows: body.csvRows,
        existingClients,
        users,
      });
      res.json(preview);
      return;
    }

    // Option B: Live Google Sheets API fetch using backend-stored credential
    const cred = await resolveActiveSheetsCredential(req, res);
    if (!cred) {
      const marker = sheetsIssueMarkers.get(req.authUser!.uid);
      res.status(401).json({
        code: 'NEEDS_SHEETS_REAUTH',
        error:
          marker?.message ||
          'Google Sheets authorization token missing or expired. Reconnect Google Sheets.',
      });
      return;
    }

    const spreadsheetId = extractSpreadsheetId(body.spreadsheetIdOrUrl ?? '');
    if (!spreadsheetId) {
      res.status(400).json({
        code: 'INVALID_SPREADSHEET_ID',
        error: 'Enter a valid Google Sheets URL or Spreadsheet ID.',
      });
      return;
    }

    const requestedTab = (body.sheetTabName ?? '').trim();

    try {
      const metaUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}?fields=properties.title,sheets.properties.title`;
      const metaRes = await fetch(metaUrl, {
        headers: { Authorization: `Bearer ${cred.accessToken}` },
        signal: AbortSignal.timeout(10000),
      });

      if (metaRes.status === 401) {
        const msg = 'Google Sheets authorization expired. Please click Reconnect Google Sheets.';
        invalidateStoredSheetsCredential(req, res, {
          googleEmail: cred.googleEmail,
          reason: 'expired',
          message: msg,
        });
        res.status(401).json({
          code: 'NEEDS_SHEETS_REAUTH',
          error: msg,
        });
        return;
      }

      if (metaRes.status === 403) {
        const tokenCheck = await verifyGoogleAccessToken(cred.accessToken);
        if (!tokenCheck.valid || !tokenCheck.hasSheetsScope) {
          const reason = !tokenCheck.valid ? 'expired' : 'insufficient_scope';
          const msg = !tokenCheck.valid
            ? 'Google Sheets authorization expired. Please click Reconnect Google Sheets.'
            : 'Google Sheets read permission was not granted. Please reconnect and allow spreadsheet access.';
          invalidateStoredSheetsCredential(req, res, {
            googleEmail: cred.googleEmail,
            reason,
            message: msg,
          });
          res.status(401).json({
            code: 'NEEDS_SHEETS_REAUTH',
            error: msg,
          });
          return;
        }

        const accountLabel = cred.googleEmail || req.authUser?.email || 'your Google account';
        res.status(403).json({
          code: 'SHEETS_PERMISSION_DENIED',
          error: `Connected as ${accountLabel}, which does not have read access to this spreadsheet. Share the file with ${accountLabel} or reconnect with the owning account.`,
        });
        return;
      }

      if (metaRes.status === 404) {
        res.status(404).json({
          code: 'SPREADSHEET_NOT_FOUND',
          error: 'Spreadsheet not found. Verify the Google Sheet URL or ID.',
        });
        return;
      }

      if (!metaRes.ok) {
        const errText = await metaRes.text();
        res.status(metaRes.status).json({
          code: 'SHEETS_API_ERROR',
          error: `Google Sheets API error (${metaRes.status}): ${errText.slice(0, 240)}`,
        });
        return;
      }

      const metaData = (await metaRes.json()) as {
        properties?: { title?: string };
        sheets?: { properties?: { title?: string } }[];
      };
      const spreadsheetName = metaData.properties?.title || body.spreadsheetName || 'Google Spreadsheet';
      const availableTabs = (metaData.sheets ?? [])
        .map((s) => s.properties?.title ?? '')
        .filter(Boolean);

      const isDefaultFallback = requestedTab.toLowerCase() === 'client tracker';
      let effectiveTab = requestedTab
        ? findMatchingTab(availableTabs, requestedTab) ||
          (isDefaultFallback ? pickPreferredTab(availableTabs) : '')
        : pickPreferredTab(availableTabs);

      if (requestedTab && !effectiveTab) {
        res.status(400).json({
          code: 'TAB_NOT_FOUND',
          error: `Worksheet tab "${requestedTab}" was not found in "${spreadsheetName}". Available tabs: ${
            availableTabs.join(', ') || 'None'
          }.`,
        });
        return;
      }

      if (!effectiveTab) {
        effectiveTab = 'Details for CRM';
      }

      console.info('[sheets-auth] preview fetching worksheet', {
        uid: req.authUser!.uid,
        spreadsheetId,
        effectiveTab,
        availableTabCount: availableTabs.length,
      });

      const rangeQuery = `'${effectiveTab.replace(/'/g, "''")}'!A:J`;
      const valuesUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}/values/${encodeURIComponent(rangeQuery)}?majorDimension=ROWS&valueRenderOption=FORMATTED_VALUE`;

      const valuesRes = await fetch(valuesUrl, {
        headers: { Authorization: `Bearer ${cred.accessToken}` },
        signal: AbortSignal.timeout(15000),
      });

      if (valuesRes.status === 401) {
        const msg = 'Google Sheets authorization expired. Please reconnect Google Sheets.';
        invalidateStoredSheetsCredential(req, res, {
          googleEmail: cred.googleEmail,
          reason: 'expired',
          message: msg,
        });
        res.status(401).json({
          code: 'NEEDS_SHEETS_REAUTH',
          error: msg,
        });
        return;
      }

      if (valuesRes.status === 403) {
        const accountLabel = cred.googleEmail || req.authUser?.email || 'your Google account';
        res.status(403).json({
          code: 'SHEETS_PERMISSION_DENIED',
          error: `Connected as ${accountLabel}, which lacks read permission on worksheet "${effectiveTab}".`,
        });
        return;
      }

      if (!valuesRes.ok) {
        const errText = await valuesRes.text();
        res.status(valuesRes.status).json({
          code: 'SHEETS_API_ERROR',
          error: `Could not read worksheet "${effectiveTab}": ${errText.slice(0, 240)}`,
        });
        return;
      }

      const valuesJson = (await valuesRes.json()) as { values?: string[][] };
      const rawRows = valuesJson.values ?? [];

      const preview = buildSheetSyncPreview({
        spreadsheetId,
        spreadsheetName,
        sheetTabName: effectiveTab,
        rawRows,
        existingClients,
        users,
      });

      res.json(preview);
    } catch (err) {
      res.status(502).json({
        code: 'SHEETS_NETWORK_ERROR',
        error: err instanceof Error ? err.message : 'Failed to fetch rows from Google Sheets.',
      });
    }
  });

  // Safe CSV Report Export
  app.post('/api/reports/export', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as {
      clients?: ClientViewModel[];
      reportName?: string;
    };
    const clients = Array.isArray(body.clients) ? body.clients : [];
    const todayIst = getTodayIstIso();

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
      ...clients.map((c, idx) =>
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

    const safePrefix = String(body.reportName || 'vvk-crm-report')
      .replace(/[^a-z0-9-_]/gi, '-')
      .toLowerCase();

    res.json({
      filename: `${safePrefix}-${todayIst}.csv`,
      csv: lines.join('\r\n'),
    });
  });

  // Dedicated tutorial PDF direct download route
  app.get('/api/tutorial/pdf', (_req: Request, res: Response) => {
    const pdfPath = path.resolve('public', 'Vijay_Vallabh_CRM_User_Tutorial_Guide.pdf');
    if (fs.existsSync(pdfPath)) {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="Vijay_Vallabh_CRM_User_Tutorial_Guide.pdf"'
      );
      res.sendFile(pdfPath);
    } else {
      res.status(404).send('Tutorial PDF not found.');
    }
  });

  // Vite dev middleware vs production static serving
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`VVK CRM server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
