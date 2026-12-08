# Vijay Vallabh Knitfab (VVKF) — Client Follow-up CRM Setup & Operations Guide

## 1. Architecture Overview
- **Frontend**: React 19 + TypeScript + Vite + Tailwind CSS (v4) faithfully implementing the VVK Stitch UI design system.
- **Backend API (`server.ts`)**: Express server running on port `3000` handling:
  - Firebase ID Token verification (`verifyIdToken`) on every protected `/api/*` route.
  - Server-side rule validation & `Asia/Kolkata` timestamping (`/api/rules/evaluate`).
  - Google Sheets read-only API proxy (`/api/sheets/metadata`, `/api/sheets/preview`) using in-memory Google OAuth access tokens (`https://www.googleapis.com/auth/spreadsheets.readonly`).
  - Formula-safe RFC 4180 CSV report generation (`/api/reports/export`).
- **Database & Auth**: Firebase Authentication (Google Sign-In) + Cloud Firestore Enterprise with hardened RBAC security rules (`firestore.rules`).

## 2. Database Entities (`firebase-blueprint.json`)
- `users/{uid}` — CRM team members (`Admin`, `Manager`, `Salesperson`), assigned Sheet `ownerName` (Col D), and `active`/`inactive` status.
- `clients_master/{clientId}` — Source-owned Google Sheets Columns `A:J` (`Sr`, `Client Name`, `Tier`, `Owner`, `Contact Person`, `Phone / WhatsApp`, `City / State`, `Client Type`, `Last Order Date`, `Last Order Value`). Read-only in CRM; never overwrites Google Sheets.
- `client_followups/{clientId}` — CRM-managed current follow-up snapshot (`K:O`, `S`).
- `call_logs/{logId}` — Append-only historical interaction records. Admin-only edits/deletes require an audit reason.
- `app_settings/config` — Google Sheet ID/Tab, Tier cadence limits (`14 / 45 / 90` days), 8 Outcome rules, and workflow toggles.
- `audit_logs/{auditId}` — Immutable trail of Admin log corrections, role updates, settings edits, and sheet syncs.
- `sync_runs/{syncId}` — History of Google Sheets synchronization executions.

## 3. First-Time Admin Sign-In & Google Sheets Setup
1. Open the application and click **Continue with Google**.
2. Sign in with **`info@vijayvallabhknitfab.com`** (automatically provisioned as `Admin`).
3. Approve read-only Google Sheets access when prompted.
4. Go to **Settings & Sync**:
   - Paste your Google Sheet URL or Spreadsheet ID and click **1. Detect Tabs**.
   - Select your `Client Tracker` tab and click **2. Preview Sync Now (A:J)** (or upload a CSV export if migrating offline).
   - Review New, Updated, Archived, and flagged Sample/Example rows (sample rows are excluded by default).
   - Click **Confirm & Activate Sync** to load all clients (unlimited rows, no 200-row cap).

## 4. Team Roles & Permissions (`Users & Audit`)
- **Admin**: Full access to all clients, Google Sheets Sync, Tier/Outcome rules, User Role management, and audited Call Log corrections.
- **Manager**: Read access across all clients, reports, call history, and Daily Call List; can log calls.
- **Salesperson**: Scoped strictly by Firestore rules to clients matching their assigned `ownerName` (Col D) or `ownerEmail`.
- **Important**: After a salesperson signs in for the first time, an Admin should open **Users & Audit** and verify their **Sheet Owner Name** exactly matches Column D in the spreadsheet.

## 5. Backup, Recovery & Maintenance
- Historical `call_logs` are preserved even when a client is removed from Google Sheets (`clients_master.archived = true`).
- Always review and test any changes to `firestore.rules` using `npm run lint:rules` before deploying via Firebase.
- Verify server health anytime via `GET /api/health`.
