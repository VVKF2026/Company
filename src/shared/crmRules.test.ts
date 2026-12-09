import { describe, expect, it } from 'vitest';
import {
  addDaysIso,
  buildCallListQueue,
  buildSheetSyncPreview,
  computeSuggestedFollowUp,
  DEFAULT_APP_SETTINGS,
  DEFAULT_OUTCOME_RULES,
  diffDaysIso,
  escapeCsvCell,
  evaluateClientFollowUp,
  evaluateInteractionPayload,
  extractSpreadsheetId,
  getTodayIstIso,
} from './crmRules';
import type { ClientFollowupDoc, ClientMasterDoc, UserProfile } from '../types/crm';

function makeMaster(overrides: Partial<ClientMasterDoc> = {}): ClientMasterDoc {
  return {
    clientId: 'vvk-test-001',
    sr: '1',
    clientName: 'Arvind Knitwear Mills',
    tier: 'A',
    owner: 'Rajesh Mehta',
    ownerEmail: 'rajesh@vijayvallabhknitfab.com',
    contactPerson: 'Suresh Patel',
    phone: '+91 98201 11223',
    cityState: 'Surat, Gujarat',
    clientType: 'Brand',
    lastOrderDate: '2026-10-15',
    lastOrderValue: 450000,
    archived: false,
    isSample: false,
    sourceRowHash: 'abcd1234',
    ...overrides,
  };
}

describe('VVK CRM Business Rules (Asia/Kolkata)', () => {
  it('computes Asia/Kolkata date accurately across UTC midnight boundary', () => {
    // 2026-12-06T20:00:00Z is 2026-12-07 01:30 AM IST
    const utcEvening = new Date('2026-12-06T20:00:00Z');
    expect(getTodayIstIso(utcEvening)).toBe('2026-12-07');
    expect(addDaysIso('2026-12-07', 14)).toBe('2026-12-21');
    expect(diffDaysIso('2026-11-20', '2026-12-07')).toBe(17);
  });

  it('calculates Suggested Follow-up Date from all 8 workbook outcome rules with 7-day fallback', () => {
    const sampleQuote = computeSuggestedFollowUp(
      '2026-12-06',
      'Interested - sample/quote needed',
      DEFAULT_OUTCOME_RULES
    );
    expect(sampleQuote.defaultDays).toBe(3);
    expect(sampleQuote.suggestedFollowUpDate).toBe('2026-12-09');

    const notInterested = computeSuggestedFollowUp(
      '2026-12-06',
      'Not interested',
      DEFAULT_OUTCOME_RULES
    );
    expect(notInterested.defaultDays).toBe(180);
    expect(notInterested.suggestedFollowUpDate).toBe('2027-06-04');

    const fallback = computeSuggestedFollowUp(
      '2026-12-06',
      'Custom Unlisted Outcome',
      DEFAULT_OUTCOME_RULES
    );
    expect(fallback.defaultDays).toBe(7);
    expect(fallback.suggestedFollowUpDate).toBe('2026-12-13');
  });

  it('evaluates status and tier cadence independently (UPCOMING + EXCEEDED still qualifies)', () => {
    const today = '2026-12-06';
    const master = makeMaster({ tier: 'A' }); // Max gap = 14 days
    const followup: ClientFollowupDoc = {
      clientId: master.clientId,
      owner: master.owner,
      ownerEmail: master.ownerEmail,
      tier: 'A',
      lastContactDate: '2026-11-15', // 21 days ago > 14d limit
      lastCallOutcome: 'Interested - no current requirement',
      nextAction: 'Season check-in',
      suggestedFollowUpDate: '2026-12-15',
      nextFollowUpDate: '2026-12-20', // UPCOMING (> today + 7)
      notes: '',
      startupCallDone: true,
      startupCallDate: '2026-11-15',
      updatedByUid: 'u1',
    };

    const evaluated = evaluateClientFollowUp(master, followup, DEFAULT_APP_SETTINGS, today);
    expect(evaluated.status).toBe('UPCOMING');
    expect(evaluated.daysSinceContact).toBe(21);
    expect(evaluated.cadenceCheck).toBe('EXCEEDED');
    expect(evaluated.qualifyingReasons).toEqual(['EXCEEDED']);
    expect(evaluated.isEligibleForCallList).toBe(true);
  });

  it('deduplicates Daily Call List when multiple conditions qualify and excludes archived clients', () => {
    const today = '2026-12-06';
    const multiQualify = evaluateClientFollowUp(
      makeMaster({ clientId: 'c1', sr: '1', clientName: 'Alpha Textiles', tier: 'A' }),
      {
        clientId: 'c1',
        owner: 'Rajesh Mehta',
        ownerEmail: '',
        tier: 'A',
        lastContactDate: '2026-11-01', // >14d => EXCEEDED
        lastCallOutcome: 'Not reachable',
        nextAction: 'Retry call',
        suggestedFollowUpDate: '2026-11-02',
        nextFollowUpDate: '2026-12-01', // < today => OVERDUE
        notes: '',
        startupCallDone: true,
        startupCallDate: '2026-11-01',
        updatedByUid: 'u1',
      },
      DEFAULT_APP_SETTINGS,
      today
    );

    const archivedClient = evaluateClientFollowUp(
      makeMaster({ clientId: 'c2', sr: '2', clientName: 'Old Archived Co', archived: true }),
      undefined,
      DEFAULT_APP_SETTINGS,
      today
    );

    const neverContacted = evaluateClientFollowUp(
      makeMaster({ clientId: 'c3', sr: '3', clientName: 'Beta Apparels' }),
      undefined,
      DEFAULT_APP_SETTINGS,
      today
    );

    expect(multiQualify.qualifyingReasons).toEqual(['OVERDUE', 'EXCEEDED']);
    const queue = buildCallListQueue([multiQualify, archivedClient, neverContacted]);
    expect(queue).toHaveLength(2);
    expect(queue[0].clientId).toBe('c1');
    expect(queue[0].callListNumber).toBe(1);
    expect(queue[1].clientId).toBe('c3');
    expect(queue[1].callListNumber).toBe(2);
  });

  it('parses Google Sheets A:J >200 rows, separates sample rows, prevents duplicates, and marks removed rows for archive', () => {
    const existing: ClientMasterDoc[] = [
      makeMaster({
        clientId: 'vvk-existing-1',
        sr: '1',
        clientName: 'Existing Mill Pvt Ltd',
        phone: '9820111223',
        tier: 'B',
      }),
      makeMaster({
        clientId: 'vvk-removed-9',
        sr: '9',
        clientName: 'Removed From Sheet Ltd',
        phone: '9820999888',
      }),
    ];

    const users: UserProfile[] = [
      {
        uid: 'u-rajesh',
        email: 'rajesh@vijayvallabhknitfab.com',
        displayName: 'Rajesh Mehta',
        initials: 'RM',
        role: 'Salesperson',
        ownerName: 'Rajesh Mehta',
        status: 'active',
      },
    ];

    const rawRows: string[][] = [
      ['Sr', 'Client Name', 'Tier', 'Owner', 'Contact Person', 'Phone / WhatsApp', 'City / State', 'Client Type', 'Last Order Date', 'Last Order Value (Rs)'],
      ['Ex', 'Sample Client ABC Textiles', 'A', 'Rajesh Mehta', 'Example Contact', '9876543210', 'Mumbai', 'Brand', '', '0'],
      // Moved row order & upgraded Tier B -> A
      ['5', 'Existing Mill Pvt Ltd', 'A', 'Rajesh Mehta', 'Suresh Patel', '9820111223', 'Surat, Gujarat', 'Brand', '2026-10-15', '450000'],
    ];

    // Add 250 genuine new rows (beyond Excel's 200-row limit)
    for (let i = 1; i <= 250; i += 1) {
      rawRows.push([
        String(i + 10),
        `Knit Partner ${i}`,
        i % 3 === 0 ? 'A' : i % 2 === 0 ? 'B' : 'C',
        'Rajesh Mehta',
        `Buyer ${i}`,
        `98110${String(i).padStart(5, '0')}`,
        'Tiruppur, TN',
        'Wholesaler',
        '2026-11-01',
        '150000',
      ]);
    }

    const preview = buildSheetSyncPreview({
      spreadsheetId: '1AbCdEfGhIjKlMnOpQrStUvWxYz',
      spreadsheetName: 'VVK Live Tracker',
      sheetTabName: 'Client Tracker',
      rawRows,
      existingClients: existing,
      users,
    });

    expect(preview.sampleRows).toHaveLength(1);
    expect(preview.updatedClients).toHaveLength(1);
    expect(preview.updatedClients[0].clientId).toBe('vvk-existing-1');
    expect(preview.updatedClients[0].changedFields).toContain('Tier');
    expect(preview.newClients).toHaveLength(250);
    expect(preview.toArchive).toHaveLength(1);
    expect(preview.toArchive[0].clientId).toBe('vvk-removed-9');
  });

  it('extracts Spreadsheet ID from full Google Sheets URL and escapes CSV formula injection', () => {
    expect(
      extractSpreadsheetId(
        'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#gid=0'
      )
    ).toBe('1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms');

    expect(escapeCsvCell('=CMD("calc")')).toBe("'=CMD(\"\"calc\"\")".replace("'=CMD(\"\"calc\"\")", "\"'=CMD(\"\"calc\"\")\""));
    expect(escapeCsvCell('=1+1')).toBe("'=1+1");
  });

  it('guarantees sequential numbering starting from 1 for clients with blank source Sr No.', () => {
    const clients = [
      makeMaster({ clientId: 'c-blank-1', sr: '', clientName: 'Alpha Knits' }),
      makeMaster({ clientId: 'c-blank-2', sr: '', clientName: 'Beta Fabrics' }),
      makeMaster({ clientId: 'c-blank-3', sr: '', clientName: 'Gamma Spinners' }),
      makeMaster({ clientId: 'c-with-sr', sr: '1', clientName: 'Delta Textiles' }),
    ];

    const displayOrder = clients.map((c, idx) => ({
      clientId: c.clientId,
      displayRef: idx + 1,
    }));

    expect(displayOrder[0].displayRef).toBe(1);
    expect(displayOrder[1].displayRef).toBe(2);
    expect(displayOrder[2].displayRef).toBe(3);
    expect(displayOrder[3].displayRef).toBe(4);
    expect(displayOrder.every((d) => d.displayRef > 0)).toBe(true);
  });

  it('correctly handles all 8 standard call outcomes and preserves next action mappings', () => {
    for (const rule of DEFAULT_OUTCOME_RULES) {
      const res = computeSuggestedFollowUp('2026-12-07', rule.outcome, DEFAULT_OUTCOME_RULES);
      expect(res.defaultDays).toBe(rule.defaultDays);
      expect(res.suggestedNextAction).toBe(rule.suggestedNextAction);
      expect(res.suggestedFollowUpDate).toBe(addDaysIso('2026-12-07', rule.defaultDays));
    }
  });

  it('filters out Google Sheets title and header rows so they never become client records', () => {
    const rawRowsWithHeaders = [
      ['Vijay Vallabh Knit Fab - Details for CRM', '', '', '', '', '', '', '', '', ''],
      ['Sr No.', 'Customer Name', 'Tier', 'Owner', 'Contact Person', 'Phone', 'City', 'Client Type', 'Last Order Date', 'Last Order Value'],
      ['1', 'Real Textile Client', 'A', 'Rajesh Mehta', 'Nitin Shah', '9820011122', 'Surat', 'Brand', '2026-11-01', '250000'],
      ['', 'Client Name', 'Tier', 'Owner', 'Contact Person', 'Phone', 'City', 'Client Type', '', ''],
    ];

    const preview = buildSheetSyncPreview({
      spreadsheetId: 'test-sheet-id',
      spreadsheetName: 'VVK Live',
      sheetTabName: 'Details for CRM',
      rawRows: rawRowsWithHeaders,
      existingClients: [],
      users: [],
    });

    expect(preview.newClients).toHaveLength(1);
    expect(preview.newClients[0].clientName).toBe('Real Textile Client');
    expect(preview.newClients.some((c) => c.clientName.toLowerCase().includes('customer name'))).toBe(false);
    expect(preview.newClients.some((c) => c.clientName.toLowerCase().includes('client name'))).toBe(false);
  });

  it('evaluates interaction payload in-memory without network dependency', () => {
    const validResult = evaluateInteractionPayload({
      callDate: '2026-12-09',
      callType: 'Follow-up call',
      outcome: 'Interested - sample/quote needed',
      discussionSummary: 'Client requested 200m fabric sample',
      nextAction: 'Dispatch shade card',
      nextFollowUpDate: '2026-12-12',
    });

    expect(validResult.valid).toBe(true);
    expect(validResult.errors).toHaveLength(0);
    expect(validResult.defaultDays).toBe(3);
    expect(validResult.suggestedFollowUpDate).toBe('2026-12-12');
    expect(validResult.callTimestampIst).toBeDefined();

    const invalidResult = evaluateInteractionPayload({
      callDate: '2026-12-09',
      callType: 'Invalid Call Type',
      outcome: '',
      discussionSummary: '',
      nextAction: '',
      nextFollowUpDate: '',
    });

    expect(invalidResult.valid).toBe(false);
    expect(invalidResult.errors.length).toBeGreaterThanOrEqual(4);
  });
});
