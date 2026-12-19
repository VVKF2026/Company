import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  DEFAULT_APP_SETTINGS,
  formatIstTimestamp,
} from '../shared/crmRules';
import type {
  AppSettingsDoc,
  AuditLogDoc,
  CallLogDoc,
  CallType,
  ClientFollowupDoc,
  ClientMasterDoc,
  ClientViewModel,
  NormalizedSheetCandidate,
  SheetSyncPreview,
  SyncRunDoc,
  UserProfile,
  UserRole,
  UserStatus,
} from '../types/crm';

function makeInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'VK';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase().slice(0, 4);
}

function generateCompactId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export async function ensureUserProfile(firebaseUser: User): Promise<UserProfile> {
  const path = `users/${firebaseUser.uid}`;
  const ref = doc(db, 'users', firebaseUser.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }

    const email = (firebaseUser.email || '').trim();
    const rawName = (firebaseUser.displayName || email.split('@')[0] || 'Team Member').trim();
    const displayName = rawName.slice(0, 120);
    const isBootstrapAdmin = email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL;

    const newProfile: UserProfile = {
      uid: firebaseUser.uid,
      email: email.slice(0, 254),
      displayName,
      initials: makeInitials(displayName),
      role: isBootstrapAdmin ? 'Admin' : 'Salesperson',
      ownerName: displayName.slice(0, 100),
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(ref, newProfile);
    return newProfile;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('offline') || msg.includes('unavailable') || msg.includes('network')) {
      console.warn('[crm-firestore] Offline/network issue ensuring user profile, using fallback profile:', err);
      const email = (firebaseUser.email || '').trim();
      const rawName = (firebaseUser.displayName || email.split('@')[0] || 'Team Member').trim();
      const displayName = rawName.slice(0, 120);
      const isBootstrapAdmin = email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL;
      return {
        uid: firebaseUser.uid,
        email: email.slice(0, 254),
        displayName,
        initials: makeInitials(displayName),
        role: isBootstrapAdmin ? 'Admin' : 'Salesperson',
        ownerName: displayName.slice(0, 100),
        status: 'active',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
    }
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchAppSettings(userProfile: UserProfile): Promise<AppSettingsDoc> {
  const path = 'app_settings/config';
  const ref = doc(db, 'app_settings', 'config');
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      if (userProfile.role === 'Admin') {
        const initial: AppSettingsDoc = {
          ...DEFAULT_APP_SETTINGS,
          updatedByUid: userProfile.uid,
          updatedAt: serverTimestamp(),
        };
        await setDoc(ref, initial);
      }
      return { ...DEFAULT_APP_SETTINGS };
    }
    const data = snap.data() as Partial<AppSettingsDoc>;
    return {
      ...DEFAULT_APP_SETTINGS,
      ...data,
      autoSyncEnabled: data.autoSyncEnabled ?? DEFAULT_APP_SETTINGS.autoSyncEnabled,
      autoSyncIntervalMinutes: data.autoSyncIntervalMinutes ?? DEFAULT_APP_SETTINGS.autoSyncIntervalMinutes,
      tierCadenceDays: {
        ...DEFAULT_APP_SETTINGS.tierCadenceDays,
        ...(data.tierCadenceDays || {}),
      },
      outcomeRules:
        Array.isArray(data.outcomeRules) && data.outcomeRules.length > 0
          ? data.outcomeRules
          : DEFAULT_APP_SETTINGS.outcomeRules,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('offline') || msg.includes('unavailable') || msg.includes('network')) {
      console.warn('[crm-firestore] Offline/network issue fetching settings, using defaults:', err);
      return { ...DEFAULT_APP_SETTINGS };
    }
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function fetchClientsAndFollowups(userProfile: UserProfile): Promise<{
  masters: ClientMasterDoc[];
  followups: Map<string, ClientFollowupDoc>;
}> {
  const isPrivileged = userProfile.role === 'Admin' || userProfile.role === 'Manager';
  const mastersMap = new Map<string, ClientMasterDoc>();
  const followupsMap = new Map<string, ClientFollowupDoc>();

  try {
    if (isPrivileged) {
      const [mSnap, fSnap] = await Promise.all([
        getDocs(query(collection(db, 'clients_master'), limit(1500))),
        getDocs(query(collection(db, 'client_followups'), limit(1500))),
      ]);
      mSnap.forEach((d) => {
        const data = d.data() as ClientMasterDoc;
        mastersMap.set(data.clientId, data);
      });
      fSnap.forEach((d) => {
        const data = d.data() as ClientFollowupDoc;
        followupsMap.set(data.clientId, data);
      });
    } else {
      const [mByOwner, mByEmail, fByOwner, fByEmail] = await Promise.all([
        getDocs(
          query(
            collection(db, 'clients_master'),
            where('owner', '==', userProfile.ownerName),
            limit(500)
          )
        ),
        getDocs(
          query(
            collection(db, 'clients_master'),
            where('ownerEmail', '==', userProfile.email),
            limit(500)
          )
        ),
        getDocs(
          query(
            collection(db, 'client_followups'),
            where('owner', '==', userProfile.ownerName),
            limit(500)
          )
        ),
        getDocs(
          query(
            collection(db, 'client_followups'),
            where('ownerEmail', '==', userProfile.email),
            limit(500)
          )
        ),
      ]);

      mByOwner.forEach((d) => {
        const data = d.data() as ClientMasterDoc;
        mastersMap.set(data.clientId, data);
      });
      mByEmail.forEach((d) => {
        const data = d.data() as ClientMasterDoc;
        mastersMap.set(data.clientId, data);
      });
      fByOwner.forEach((d) => {
        const data = d.data() as ClientFollowupDoc;
        followupsMap.set(data.clientId, data);
      });
      fByEmail.forEach((d) => {
        const data = d.data() as ClientFollowupDoc;
        followupsMap.set(data.clientId, data);
      });
    }

    return {
      masters: Array.from(mastersMap.values()),
      followups: followupsMap,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('offline') || msg.includes('unavailable') || msg.includes('network')) {
      console.warn('[crm-firestore] Offline/network issue fetching clients, returning cached/empty:', err);
      return {
        masters: Array.from(mastersMap.values()),
        followups: followupsMap,
      };
    }
    handleFirestoreError(err, OperationType.LIST, 'clients_master');
  }
}

export async function fetchCallLogs(userProfile: UserProfile): Promise<CallLogDoc[]> {
  const isPrivileged = userProfile.role === 'Admin' || userProfile.role === 'Manager';
  const logsMap = new Map<string, CallLogDoc>();

  try {
    if (isPrivileged) {
      let snap;
      try {
        snap = await getDocs(
          query(collection(db, 'call_logs'), orderBy('createdAt', 'desc'), limit(600))
        );
      } catch {
        snap = await getDocs(query(collection(db, 'call_logs'), limit(600)));
      }
      snap.forEach((d) => {
        const data = d.data() as CallLogDoc;
        logsMap.set(data.logId, data);
      });
    } else {
      const [byOwner, byCreator] = await Promise.all([
        getDocs(
          query(
            collection(db, 'call_logs'),
            where('owner', '==', userProfile.ownerName),
            limit(300)
          )
        ),
        getDocs(
          query(
            collection(db, 'call_logs'),
            where('createdByUid', '==', userProfile.uid),
            limit(300)
          )
        ),
      ]);
      byOwner.forEach((d) => {
        const data = d.data() as CallLogDoc;
        logsMap.set(data.logId, data);
      });
      byCreator.forEach((d) => {
        const data = d.data() as CallLogDoc;
        logsMap.set(data.logId, data);
      });
    }

    return Array.from(logsMap.values()).sort((a, b) => {
      if (a.callDate !== b.callDate) return b.callDate.localeCompare(a.callDate);
      return b.logId.localeCompare(a.logId);
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('offline') || msg.includes('unavailable') || msg.includes('network')) {
      console.warn('[crm-firestore] Offline/network issue fetching call logs:', err);
      return [];
    }
    handleFirestoreError(err, OperationType.LIST, 'call_logs');
  }
}

export async function fetchTeamUsers(): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(200)));
    return snap.docs
      .map((d) => d.data() as UserProfile)
      .sort((a, b) => a.displayName.localeCompare(b.displayName));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('offline') || msg.includes('unavailable') || msg.includes('network')) {
      console.warn('[crm-firestore] Offline/network issue fetching team users:', err);
      return [];
    }
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

export async function fetchAuditLogs(): Promise<AuditLogDoc[]> {
  try {
    let snap;
    try {
      snap = await getDocs(
        query(collection(db, 'audit_logs'), orderBy('createdAt', 'desc'), limit(200))
      );
    } catch {
      snap = await getDocs(query(collection(db, 'audit_logs'), limit(200)));
    }
    return snap.docs.map((d) => d.data() as AuditLogDoc);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('offline') || msg.includes('unavailable') || msg.includes('network')) {
      console.warn('[crm-firestore] Offline/network issue fetching audit logs:', err);
      return [];
    }
    handleFirestoreError(err, OperationType.LIST, 'audit_logs');
  }
}

export async function fetchSyncRuns(): Promise<SyncRunDoc[]> {
  try {
    let snap;
    try {
      snap = await getDocs(
        query(collection(db, 'sync_runs'), orderBy('createdAt', 'desc'), limit(50))
      );
    } catch {
      snap = await getDocs(query(collection(db, 'sync_runs'), limit(50)));
    }
    return snap.docs.map((d) => d.data() as SyncRunDoc);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('offline') || msg.includes('unavailable') || msg.includes('network')) {
      console.warn('[crm-firestore] Offline/network issue fetching sync runs:', err);
      return [];
    }
    handleFirestoreError(err, OperationType.LIST, 'sync_runs');
  }
}

export async function logInteractionAtomic(params: {
  client: ClientViewModel;
  followupExists: boolean;
  callDate: string;
  callTimestampIst: string;
  callType: CallType;
  outcome: string;
  discussionSummary: string;
  nextAction: string;
  suggestedFollowUpDate: string;
  nextFollowUpDate: string;
  actor: UserProfile;
}): Promise<CallLogDoc> {
  const {
    client,
    followupExists,
    callDate,
    callTimestampIst,
    callType,
    outcome,
    discussionSummary,
    nextAction,
    suggestedFollowUpDate,
    nextFollowUpDate,
    actor,
  } = params;

  const logId = generateCompactId('log');
  const logRef = doc(db, 'call_logs', logId);
  const followupRef = doc(db, 'client_followups', client.clientId);

  const newLog: CallLogDoc = {
    logId,
    clientId: client.clientId,
    clientName: client.clientName.slice(0, 200),
    tier: client.tier,
    owner: client.owner.slice(0, 100),
    ownerEmail: client.ownerEmail.slice(0, 254),
    callDate: callDate.slice(0, 20),
    callTimestampIst: callTimestampIst.slice(0, 40),
    callType,
    outcome: outcome.slice(0, 80),
    discussionSummary: discussionSummary.trim().slice(0, 2000),
    nextAction: nextAction.trim().slice(0, 500),
    suggestedFollowUpDate: suggestedFollowUpDate.slice(0, 20),
    nextFollowUpDate: nextFollowUpDate.slice(0, 20),
    createdByUid: actor.uid,
    createdByEmail: actor.email.slice(0, 254),
    createdAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    if (followupExists) {
      batch.update(followupRef, {
        lastContactDate: callDate.slice(0, 20),
        lastCallOutcome: outcome.slice(0, 80),
        nextAction: nextAction.trim().slice(0, 500),
        suggestedFollowUpDate: suggestedFollowUpDate.slice(0, 20),
        nextFollowUpDate: nextFollowUpDate.slice(0, 20),
        startupCallDone: true,
        startupCallDate: (client.startupCallDate || callDate).slice(0, 20),
        updatedByUid: actor.uid,
        updatedAt: serverTimestamp(),
      });
    } else {
      const newFollowup: ClientFollowupDoc = {
        clientId: client.clientId,
        owner: client.owner.slice(0, 100),
        ownerEmail: client.ownerEmail.slice(0, 254),
        tier: client.tier,
        lastContactDate: callDate.slice(0, 20),
        lastCallOutcome: outcome.slice(0, 80),
        nextAction: nextAction.trim().slice(0, 500),
        suggestedFollowUpDate: suggestedFollowUpDate.slice(0, 20),
        nextFollowUpDate: nextFollowUpDate.slice(0, 20),
        notes: client.notes.slice(0, 2000),
        startupCallDone: true,
        startupCallDate: callDate.slice(0, 20),
        updatedByUid: actor.uid,
        updatedAt: serverTimestamp(),
      };
      batch.set(followupRef, newFollowup);
    }

    batch.set(logRef, newLog);
    await batch.commit();
    return newLog;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `call_logs/${logId}`);
  }
}

export async function saveClientNotes(params: {
  client: ClientViewModel;
  followupExists: boolean;
  notes: string;
  actor: UserProfile;
}): Promise<void> {
  const { client, followupExists, notes, actor } = params;
  const ref = doc(db, 'client_followups', client.clientId);
  try {
    if (followupExists) {
      await updateDoc(ref, {
        notes: notes.slice(0, 2000),
        updatedByUid: actor.uid,
        updatedAt: serverTimestamp(),
      });
    } else {
      const newFollowup: ClientFollowupDoc = {
        clientId: client.clientId,
        owner: client.owner.slice(0, 100),
        ownerEmail: client.ownerEmail.slice(0, 254),
        tier: client.tier,
        lastContactDate: client.lastContactDate,
        lastCallOutcome: client.lastCallOutcome,
        nextAction: client.nextAction,
        suggestedFollowUpDate: client.suggestedFollowUpDate,
        nextFollowUpDate: client.nextFollowUpDate,
        notes: notes.slice(0, 2000),
        startupCallDone: client.startupCallDone,
        startupCallDate: client.startupCallDate,
        updatedByUid: actor.uid,
        updatedAt: serverTimestamp(),
      };
      await setDoc(ref, newFollowup);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `client_followups/${client.clientId}`);
  }
}

export async function adminEditCallLog(params: {
  log: CallLogDoc;
  updates: {
    callType: CallType;
    outcome: string;
    discussionSummary: string;
    nextAction: string;
    suggestedFollowUpDate: string;
    nextFollowUpDate: string;
  };
  reason: string;
  actor: UserProfile;
}): Promise<void> {
  const { log, updates, reason, actor } = params;
  const auditId = generateCompactId('audit');
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'call_logs', log.logId), {
      callType: updates.callType,
      outcome: updates.outcome.slice(0, 80),
      discussionSummary: updates.discussionSummary.trim().slice(0, 2000),
      nextAction: updates.nextAction.trim().slice(0, 500),
      suggestedFollowUpDate: updates.suggestedFollowUpDate.slice(0, 20),
      nextFollowUpDate: updates.nextFollowUpDate.slice(0, 20),
    });

    const audit: AuditLogDoc = {
      auditId,
      action: 'EDIT_CALL_LOG',
      entityType: 'call_logs',
      entityId: log.logId,
      details: `Edited call log for ${log.clientName} (${log.callDate}). Reason: ${reason.trim()}`.slice(
        0,
        1500
      ),
      actorUid: actor.uid,
      actorEmail: actor.email,
      createdAt: serverTimestamp(),
    };
    batch.set(doc(db, 'audit_logs', auditId), audit);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `call_logs/${log.logId}`);
  }
}

export async function adminDeleteCallLog(params: {
  log: CallLogDoc;
  reason: string;
  actor: UserProfile;
}): Promise<void> {
  const { log, reason, actor } = params;
  const auditId = generateCompactId('audit');
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'call_logs', log.logId));
    const audit: AuditLogDoc = {
      auditId,
      action: 'DELETE_CALL_LOG',
      entityType: 'call_logs',
      entityId: log.logId,
      details: `Deleted call log for ${log.clientName} (${log.callDate}, outcome: ${log.outcome}). Reason: ${reason.trim()}`.slice(
        0,
        1500
      ),
      actorUid: actor.uid,
      actorEmail: actor.email,
      createdAt: serverTimestamp(),
    };
    batch.set(doc(db, 'audit_logs', auditId), audit);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `call_logs/${log.logId}`);
  }
}

export async function adminUpdateUserProfile(params: {
  target: UserProfile;
  role: UserRole;
  ownerName: string;
  status: UserStatus;
  actor: UserProfile;
}): Promise<void> {
  const { target, role, ownerName, status, actor } = params;
  const auditId = generateCompactId('audit');
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', target.uid), {
      role,
      ownerName: ownerName.trim().slice(0, 100) || target.displayName,
      status,
      updatedAt: serverTimestamp(),
    });
    const audit: AuditLogDoc = {
      auditId,
      action: 'UPDATE_USER_ROLE',
      entityType: 'users',
      entityId: target.uid,
      details: `Updated ${target.email}: role=${role}, ownerName="${ownerName.trim()}", status=${status}`.slice(
        0,
        1500
      ),
      actorUid: actor.uid,
      actorEmail: actor.email,
      createdAt: serverTimestamp(),
    };
    batch.set(doc(db, 'audit_logs', auditId), audit);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${target.uid}`);
  }
}

export async function adminSaveAppSettings(
  nextSettings: AppSettingsDoc,
  actor: UserProfile
): Promise<void> {
  const auditId = generateCompactId('audit');
  try {
    const batch = writeBatch(db);
    const payload: AppSettingsDoc = {
      spreadsheetId: nextSettings.spreadsheetId.slice(0, 128),
      spreadsheetName: nextSettings.spreadsheetName.slice(0, 200),
      sheetTabName: nextSettings.sheetTabName.slice(0, 120),
      lastSyncAt: nextSettings.lastSyncAt.slice(0, 40),
      lastSyncStatus: nextSettings.lastSyncStatus,
      lastSyncMessage: nextSettings.lastSyncMessage.slice(0, 500),
      tierCadenceDays: {
        A: Math.max(1, Math.min(365, Math.round(nextSettings.tierCadenceDays.A))),
        B: Math.max(1, Math.min(365, Math.round(nextSettings.tierCadenceDays.B))),
        C: Math.max(1, Math.min(365, Math.round(nextSettings.tierCadenceDays.C))),
      },
      outcomeRules: nextSettings.outcomeRules.slice(0, 20),
      dailyDigestEnabled: Boolean(nextSettings.dailyDigestEnabled),
      highlightCadenceExceeded: Boolean(nextSettings.highlightCadenceExceeded),
      allowAuthorizedNoDateException: Boolean(nextSettings.allowAuthorizedNoDateException),
      autoSyncEnabled: Boolean(nextSettings.autoSyncEnabled),
      autoSyncIntervalMinutes: Math.max(1, Math.min(1440, Math.round(nextSettings.autoSyncIntervalMinutes || 15))),
      updatedByUid: actor.uid,
      updatedAt: serverTimestamp(),
    };
    batch.set(doc(db, 'app_settings', 'config'), payload);
    const audit: AuditLogDoc = {
      auditId,
      action: 'UPDATE_SETTINGS',
      entityType: 'app_settings',
      entityId: 'config',
      details: `Updated CRM cadence (${payload.tierCadenceDays.A}/${payload.tierCadenceDays.B}/${payload.tierCadenceDays.C} days) and follow-up rules.`,
      actorUid: actor.uid,
      actorEmail: actor.email,
      createdAt: serverTimestamp(),
    };
    batch.set(doc(db, 'audit_logs', auditId), audit);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'app_settings/config');
  }
}

export async function commitSheetSyncBatch(params: {
  preview: SheetSyncPreview;
  includeSampleRows: boolean;
  existingMasterMap: Map<string, ClientMasterDoc>;
  existingFollowupMap: Map<string, ClientFollowupDoc>;
  settings: AppSettingsDoc;
  actor: UserProfile;
}): Promise<{ syncRun: SyncRunDoc; nextSettings: AppSettingsDoc }> {
  const {
    preview,
    includeSampleRows,
    existingMasterMap,
    existingFollowupMap,
    settings,
    actor,
  } = params;

  const candidates: NormalizedSheetCandidate[] = [
    ...preview.newClients,
    ...preview.updatedClients,
    ...(includeSampleRows ? preview.sampleRows : []),
  ];

  // Collect atomic operations and chunk to <= 350 per writeBatch (Firestore limit = 500)
  type OpFn = (batch: ReturnType<typeof writeBatch>) => void;
  const operations: OpFn[] = [];

  for (const cand of candidates) {
    const masterRef = doc(db, 'clients_master', cand.clientId);
    const followupRef = doc(db, 'client_followups', cand.clientId);
    const existingMaster = existingMasterMap.get(cand.clientId);
    const existingFollowup = existingFollowupMap.get(cand.clientId);

    if (!existingMaster) {
      const newMaster: ClientMasterDoc = {
        clientId: cand.clientId,
        sr: cand.sr,
        clientName: cand.clientName,
        tier: cand.tier,
        owner: cand.owner,
        ownerEmail: cand.ownerEmail,
        contactPerson: cand.contactPerson,
        phone: cand.phone,
        cityState: cand.cityState,
        clientType: cand.clientType,
        lastOrderDate: cand.lastOrderDate,
        lastOrderValue: cand.lastOrderValue,
        archived: false,
        isSample: cand.isSample,
        sourceRowHash: cand.sourceRowHash,
        syncedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      operations.push((b) => b.set(masterRef, newMaster));
    } else {
      operations.push((b) =>
        b.update(masterRef, {
          sr: cand.sr,
          clientName: cand.clientName,
          tier: cand.tier,
          owner: cand.owner,
          ownerEmail: cand.ownerEmail,
          contactPerson: cand.contactPerson,
          phone: cand.phone,
          cityState: cand.cityState,
          clientType: cand.clientType,
          lastOrderDate: cand.lastOrderDate,
          lastOrderValue: cand.lastOrderValue,
          archived: false,
          isSample: cand.isSample,
          sourceRowHash: cand.sourceRowHash,
          syncedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }

    if (!existingFollowup) {
      const initFollowup: ClientFollowupDoc = {
        clientId: cand.clientId,
        owner: cand.owner,
        ownerEmail: cand.ownerEmail,
        tier: cand.tier,
        lastContactDate: '',
        lastCallOutcome: '',
        nextAction: '',
        suggestedFollowUpDate: '',
        nextFollowUpDate: '',
        notes: '',
        startupCallDone: false,
        startupCallDate: '',
        updatedByUid: actor.uid,
        updatedAt: serverTimestamp(),
      };
      operations.push((b) => b.set(followupRef, initFollowup));
    } else if (
      existingFollowup.owner !== cand.owner ||
      existingFollowup.ownerEmail !== cand.ownerEmail ||
      existingFollowup.tier !== cand.tier
    ) {
      operations.push((b) =>
        b.update(followupRef, {
          owner: cand.owner,
          ownerEmail: cand.ownerEmail,
          tier: cand.tier,
          updatedByUid: actor.uid,
          updatedAt: serverTimestamp(),
        })
      );
    }
  }

  // Archive removed clients without deleting historical call logs
  for (const rem of preview.toArchive) {
    const masterRef = doc(db, 'clients_master', rem.clientId);
    operations.push((b) =>
      b.update(masterRef, {
        archived: true,
        syncedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  }

  const syncTimestampLabel = formatIstTimestamp(new Date());
  const syncId = generateCompactId('sync');
  const auditId = generateCompactId('audit');
  const skippedSampleCount = includeSampleRows ? 0 : preview.sampleRows.length;
  const addedCount =
    preview.newClients.length +
    (includeSampleRows
      ? preview.sampleRows.filter((s) => !existingMasterMap.has(s.clientId)).length
      : 0);
  const updatedCount =
    preview.updatedClients.length +
    (includeSampleRows
      ? preview.sampleRows.filter((s) => existingMasterMap.has(s.clientId)).length
      : 0);
  const archivedCount = preview.toArchive.length;

  const syncMessage = `Synced ${addedCount} new, ${updatedCount} updated, ${archivedCount} archived (${skippedSampleCount} sample skipped).`;

  const nextSettings: AppSettingsDoc = {
    ...settings,
    spreadsheetId: preview.spreadsheetId.slice(0, 128),
    spreadsheetName: preview.spreadsheetName.slice(0, 200),
    sheetTabName: preview.sheetTabName.slice(0, 120),
    lastSyncAt: syncTimestampLabel.slice(0, 40),
    lastSyncStatus: 'success',
    lastSyncMessage: syncMessage.slice(0, 500),
    autoSyncEnabled: Boolean(settings.autoSyncEnabled),
    autoSyncIntervalMinutes: Math.max(1, Math.min(1440, Math.round(settings.autoSyncIntervalMinutes || 15))),
    updatedByUid: actor.uid,
    updatedAt: serverTimestamp(),
  };

  const syncRun: SyncRunDoc = {
    syncId,
    spreadsheetId: preview.spreadsheetId.slice(0, 128),
    sheetTabName: preview.sheetTabName.slice(0, 120),
    status: 'success',
    addedCount,
    updatedCount,
    archivedCount,
    skippedSampleCount,
    errorMessage: '',
    triggeredByUid: actor.uid,
    triggeredByEmail: actor.email,
    createdAt: serverTimestamp(),
  };

  const auditLog: AuditLogDoc = {
    auditId,
    action: 'GOOGLE_SHEETS_SYNC',
    entityType: 'clients_master',
    entityId: preview.spreadsheetId.slice(0, 64) || 'sheet',
    details: `${syncMessage} Sheet: ${preview.spreadsheetName} [${preview.sheetTabName}]`.slice(
      0,
      1500
    ),
    actorUid: actor.uid,
    actorEmail: actor.email,
    createdAt: serverTimestamp(),
  };

  operations.push((b) => b.set(doc(db, 'app_settings', 'config'), nextSettings));
  operations.push((b) => b.set(doc(db, 'sync_runs', syncId), syncRun));
  operations.push((b) => b.set(doc(db, 'audit_logs', auditId), auditLog));

  try {
    const CHUNK_SIZE = 350;
    for (let i = 0; i < operations.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      const slice = operations.slice(i, i + CHUNK_SIZE);
      for (const apply of slice) {
        apply(batch);
      }
      await batch.commit();
    }
    return { syncRun, nextSettings };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'clients_master');
  }
}
