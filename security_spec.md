# VVK Client Follow-up CRM Security Specification

## 1. Data Invariants
1. **Identity Integrity**: Every `users/{uid}` profile must match `request.auth.uid`; users cannot self-assign `Admin` or `Manager` roles on creation or elevate their own role on update. Only the bootstrapped Admin (`info@vijayvallabhknitfab.com`) or an active `Admin` may modify `role` or `status`.
2. **Source-of-Truth Protection (`A:J`)**: Only `Admin` (via the Google Sheets sync workflow) may create, update, or archive `clients_master/{clientId}` records. Salespeople and Managers can never overwrite source-owned `A:J` fields.
3. **Referential Integrity & Atomicity**: A `call_logs/{logId}` entry cannot exist without a valid parent `clients_master/{clientId}` document (`exists()`), and creating a `call_logs` record must occur alongside a valid `client_followups/{clientId}` snapshot (`existsAfter()`).
4. **Append-Only History**: Normal users (`Salesperson`, `Manager`) can only create `call_logs` documents (`createdByUid == request.auth.uid`); `update` and `delete` on `call_logs` are strictly restricted to `Admin`, and `audit_logs` are immutable (`allow update, delete: if false`).
5. **RBAC Read Isolation**: `Salesperson` accounts can only read/list `clients_master`, `client_followups`, and `call_logs` assigned to their `ownerName` / `ownerEmail`. `Admin` and `Manager` can view all records.
6. **Temporal & Size Bounds**: All timestamps (`createdAt`, `updatedAt`, `syncedAt`) must equal `request.time`; all string fields and document IDs are strictly bounded (`isValidId`, `.size()`).

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read**: Anonymous user attempts `get` on `/clients_master/VVK-101`.
2. **Unverified email**: Signed-in user with `email_verified: false` attempts `create` on `/call_logs/log1`.
3. **Privilege escalation on signup**: New user attempts `create` on `/users/{uid}` with `role: "Admin"`.
4. **Self-promotion**: Existing `Salesperson` attempts `update` on `/users/{uid}` changing `role` to `"Admin"`.
5. **Ghost field injection (Shadow Update)**: User submits `/client_followups/VVK-101` update including an extra key `isAdminOverride: true`.
6. **Source-owned A:J tampering**: `Salesperson` attempts `update` on `/clients_master/VVK-101` changing `tier` or `clientName`.
7. **Orphan call log**: User attempts `create` on `/call_logs/log99` referencing non-existent `clientId: "VVK-999999"`.
8. **Cross-owner PII scraping**: `Salesperson` A attempts `get` or `list` on `/clients_master` belonging to `Salesperson` B.
9. **History tampering**: `Salesperson` or `Manager` attempts `update` or `delete` on `/call_logs/log1`.
10. **Audit log tampering**: Any user (even `Admin`) attempts `update` or `delete` on `/audit_logs/audit1`.
11. **Spoofed timestamp**: User submits `/call_logs/log2` with a backdated `createdAt` timestamp instead of `request.time`.
12. **Resource poisoning**: User submits `/call_logs` with a 2KB document ID or `discussionSummary` exceeding 2,000 characters.
