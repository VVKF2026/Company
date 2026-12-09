import fs from 'fs';
import path from 'path';
import PDFDocument from 'pdfkit';

const outputPath = path.resolve('public', 'Vijay_Vallabh_CRM_User_Tutorial_Guide.pdf');

// Ensure public dir exists
if (!fs.existsSync(path.resolve('public'))) {
  fs.mkdirSync(path.resolve('public'), { recursive: true });
}

const doc = new PDFDocument({
  size: 'A4',
  margins: { top: 54, bottom: 54, left: 54, right: 54 },
  bufferPages: true,
  info: {
    Title: 'Vijay Vallabh Knit Fab CRM - Comprehensive User Tutorial & System Handbook',
    Author: 'Vijay Vallabh Knit Fab Software Engineering Team',
    Subject: 'CRM System Documentation, Table Glossary, KPI Definitions, and Operational Tutorial',
    Keywords: 'CRM, Google Sheets, Vijay Vallabh, Follow-up, Sales, Tutorial, Manual',
  },
});

const writeStream = fs.createWriteStream(outputPath);
doc.pipe(writeStream);

// Color Palette
const NAVY = '#0B192C';
const ACCENT = '#1E3E62';
const TEXT_DARK = '#1F2937';
const TEXT_MUTED = '#4B5563';
const BG_LIGHT = '#F8FAFC';
const BORDER_COLOR = '#E2E8F0';
const SUCCESS = '#166534';
const WARNING = '#854D0E';
const DANGER = '#991B1B';

function drawHeader(title: string) {
  doc.rect(54, 30, doc.page.width - 108, 18).fill('#F1F5F9');
  doc.fillColor(NAVY).fontSize(8).font('Helvetica-Bold');
  doc.text('VIJAY VALLABH KNIT FAB · CLIENT FOLLOW-UP CRM SYSTEM HANDBOOK', 60, 35, {
    width: doc.page.width - 120,
    align: 'left',
  });
  doc.fillColor(TEXT_MUTED).fontSize(8).font('Helvetica');
  doc.text(title, 60, 35, {
    width: doc.page.width - 120,
    align: 'right',
  });
  doc.moveTo(54, 50).lineTo(doc.page.width - 54, 50).strokeColor(BORDER_COLOR).stroke();
  doc.y = 65;
}

function drawSectionHeading(num: string, title: string) {
  if (doc.y > 680) {
    doc.addPage();
    drawHeader(title);
  }
  doc.moveDown(0.8);
  doc.rect(54, doc.y, 4, 18).fill(NAVY);
  doc.fillColor(NAVY).fontSize(14).font('Helvetica-Bold');
  doc.text(`${num}. ${title}`, 64, doc.y + 2);
  doc.moveDown(0.6);
}

function drawSubHeading(title: string) {
  if (doc.y > 700) {
    doc.addPage();
    drawHeader(title);
  }
  doc.moveDown(0.4);
  doc.fillColor(ACCENT).fontSize(11).font('Helvetica-Bold');
  doc.text(title, 54, doc.y);
  doc.moveDown(0.3);
}

function drawParagraph(text: string) {
  if (doc.y > 720) {
    doc.addPage();
    drawHeader('Operational Handbook');
  }
  doc.fillColor(TEXT_DARK).fontSize(9.5).font('Helvetica').lineGap(3);
  doc.text(text, 54, doc.y, { width: doc.page.width - 108, align: 'justify' });
  doc.moveDown(0.4);
}

function drawBullet(title: string, desc: string) {
  if (doc.y > 720) {
    doc.addPage();
    drawHeader('Operational Handbook');
  }
  doc.circle(60, doc.y + 5, 2.5).fill(ACCENT);
  doc.fillColor(NAVY).fontSize(9.5).font('Helvetica-Bold');
  doc.text(title + ': ', 68, doc.y, { continued: true });
  doc.fillColor(TEXT_DARK).font('Helvetica');
  doc.text(desc, { width: doc.page.width - 122, align: 'justify' });
  doc.moveDown(0.3);
}

function drawCallout(title: string, message: string, type: 'info' | 'warning' | 'success' = 'info') {
  if (doc.y > 670) {
    doc.addPage();
    drawHeader('Important Notes');
  }
  const bg = type === 'warning' ? '#FEFCE8' : type === 'success' ? '#F0FDF4' : '#EFF6FF';
  const border = type === 'warning' ? '#FDE047' : type === 'success' ? '#86EFAC' : '#BFDBFE';
  const textCol = type === 'warning' ? WARNING : type === 'success' ? SUCCESS : ACCENT;

  const startY = doc.y;
  const width = doc.page.width - 108;
  const padding = 10;

  // Measure text height
  doc.fontSize(9.5).font('Helvetica');
  const textHeight = doc.heightOfString(message, { width: width - padding * 2 });
  const totalHeight = 18 + textHeight + padding * 2;

  doc.rect(54, startY, width, totalHeight).fillAndStroke(bg, border);
  doc.rect(54, startY, 4, totalHeight).fill(textCol);

  doc.fillColor(textCol).fontSize(10).font('Helvetica-Bold');
  doc.text(title, 68, startY + padding);
  doc.fillColor(TEXT_DARK).fontSize(9).font('Helvetica').lineGap(2);
  doc.text(message, 68, startY + padding + 16, { width: width - padding * 2 - 10, align: 'justify' });

  doc.y = startY + totalHeight + 12;
}

function drawTable(headers: string[], rows: string[][], colWidths: number[]) {
  if (doc.y > 620) {
    doc.addPage();
    drawHeader('Reference Tables');
  }

  const tableLeft = 54;
  let currentY = doc.y;
  const rowHeight = 22;

  // Header row
  doc.rect(tableLeft, currentY, doc.page.width - 108, rowHeight).fill(NAVY);
  let curX = tableLeft;
  doc.fillColor('#FFFFFF').fontSize(8.5).font('Helvetica-Bold');
  headers.forEach((h, idx) => {
    doc.text(h, curX + 6, currentY + 6, { width: colWidths[idx] - 12, align: 'left' });
    curX += colWidths[idx];
  });

  currentY += rowHeight;

  // Rows
  rows.forEach((row, rIdx) => {
    if (currentY > 740) {
      doc.addPage();
      drawHeader('Reference Tables (Continued)');
      currentY = 65;
      // Re-draw header
      doc.rect(tableLeft, currentY, doc.page.width - 108, rowHeight).fill(NAVY);
      curX = tableLeft;
      doc.fillColor('#FFFFFF').fontSize(8.5).font('Helvetica-Bold');
      headers.forEach((h, idx) => {
        doc.text(h, curX + 6, currentY + 6, { width: colWidths[idx] - 12, align: 'left' });
        curX += colWidths[idx];
      });
      currentY += rowHeight;
    }

    const isEven = rIdx % 2 === 0;
    doc.rect(tableLeft, currentY, doc.page.width - 108, rowHeight).fill(isEven ? '#FFFFFF' : '#F8FAFC');
    doc.rect(tableLeft, currentY, doc.page.width - 108, rowHeight).strokeColor(BORDER_COLOR).stroke();

    curX = tableLeft;
    row.forEach((cell, cIdx) => {
      doc.fillColor(cIdx === 0 ? NAVY : TEXT_DARK).fontSize(8).font(cIdx === 0 ? 'Helvetica-Bold' : 'Helvetica');
      doc.text(cell, curX + 6, currentY + 6, { width: colWidths[cIdx] - 12, align: 'left' });
      curX += colWidths[cIdx];
    });

    currentY += rowHeight;
  });

  doc.y = currentY + 12;
}

// ==========================================
// COVER PAGE
// ==========================================
doc.rect(0, 0, doc.page.width, doc.page.height).fill(NAVY);

// Decorative top accent bar
doc.rect(0, 0, doc.page.width, 10).fill('#3B82F6');

// Center logo badge
doc.rect(doc.page.width / 2 - 45, 140, 90, 90).fill('#FFFFFF');
doc.fillColor(NAVY).fontSize(36).font('Helvetica-Bold');
doc.text('VVK', doc.page.width / 2 - 45, 168, { width: 90, align: 'center' });

// Titles
doc.fillColor('#FFFFFF').fontSize(26).font('Helvetica-Bold');
doc.text('Vijay Vallabh Knit Fab', 54, 260, { align: 'center' });
doc.fontSize(16).font('Helvetica');
doc.fillColor('#93C5FD').text('Client Follow-up CRM System Handbook', 54, 295, { align: 'center' });

doc.moveTo(150, 330).lineTo(doc.page.width - 150, 330).strokeColor('#1E3E62').lineWidth(2).stroke();

doc.fillColor('#E2E8F0').fontSize(11).font('Helvetica');
doc.text(
  'A Complete Operational Guide from Basic to Advanced Usage\nTable Glossary · KPI Formulas · Calling Rules · Google Sheets Integration',
  54,
  350,
  { align: 'center', lineGap: 6 }
);

// Meta card at bottom
const cardY = 560;
doc.rect(80, cardY, doc.page.width - 160, 140).fillAndStroke('#112240', '#1E3E62');

doc.fillColor('#93C5FD').fontSize(9).font('Helvetica-Bold');
doc.text('SYSTEM SPECIFICATION & AUDIENCE', 100, cardY + 18);

doc.fillColor('#FFFFFF').fontSize(9).font('Helvetica').lineGap(5);
doc.text('• Organization: Vijay Vallabh Knit Fab (Ludhiana & Surat Facilities)', 100, cardY + 36);
doc.text('• Document Purpose: Staff Onboarding, Field Sales & Operations Reference Manual', 100, cardY + 52);
doc.text('• System Scope: Two-tier Storage (Google Sheets Master + CRM Follow-up Database)', 100, cardY + 68);
doc.text('• Security & Permissions: Role-Based (Admin, Manager, Salesperson, Public Team)', 100, cardY + 84);
doc.text('• Publication Date: December 2026 · Official System Version 2.4 Enterprise', 100, cardY + 100);

// ==========================================
// PAGE 2: TABLE OF CONTENTS & ARCHITECTURE
// ==========================================
doc.addPage();
drawHeader('Executive Summary & Architecture');

drawSectionHeading('1', 'Executive Overview & Core System Purpose');
drawParagraph(
  'The Vijay Vallabh Knit Fab Mini CRM is purpose-built to solve a critical operational challenge in B2B textile manufacturing and distribution: maintaining a rigorous, disciplined client follow-up cadence without cluttering or corrupting the master client spreadsheet. It bridges customer contact records with actionable calling pipelines, ensuring no customer relationship goes cold.'
);

drawParagraph(
  'Key principles underpinning the CRM design include:'
);
drawBullet('Separation of Concerns', 'Client identification, contact numbers, and historic order data remain strictly read-only from Google Sheets (Client Information, Columns A:J), while follow-up logs, notes, next action dates, and outcome history are stored in a dedicated, high-speed database (Follow-up Management, Columns K:T).');
drawBullet('Automated Cadence Enforcement', 'Every client is categorized into Tier A, Tier B, or Tier C with strict maximum allowable contact gaps (14 days for Tier A, 30 days for Tier B, 60 days for Tier C). The system automatically flags overdue accounts and surfaces them directly on the calling queue.');
drawBullet('Instant Browser Access', 'Team members can access their assigned calling queues directly on mobile, tablet, or desktop without mandatory authentication barriers, while sensitive spreadsheet synchronization and user access administration remain safely guarded.');

drawSectionHeading('2', 'Two-Tier System Architecture: Sheets vs CRM Store');
drawParagraph(
  'Understanding how data flows between Google Sheets and the CRM database is essential for both sales representatives and administrators. The diagram below summarizes this relationship:'
);

drawCallout(
  'DATA ARCHITECTURE AT A GLANCE',
  '1. Google Sheets Master Worksheet ("Details for CRM"): Serves as the Single Source of Truth for business identity (Client Name, Tier, Account Owner, Phone, City, Client Type, Last Order Date, Order Value). Field reps NEVER edit this sheet directly.\n' +
  '2. CRM Follow-up Store (Cloud Database): Tracks operational data (Call Logs, Last Contact Date, Call Outcomes, Discussion Notes, Suggested Next Dates, Next Action Items). Changes here sync instantly across all team devices in real-time.\n' +
  '3. Safe Sync Engine: When an Admin synchronizes from Google Sheets, existing CRM follow-up records are matched by stable Client ID and preserved. Follow-up history is NEVER wiped or overwritten during synchronization.',
  'info'
);

// ==========================================
// PAGE 3: COMPLETE TABLES & COLUMNS GLOSSARY
// ==========================================
doc.addPage();
drawHeader('Tables & Columns Glossary');

drawSectionHeading('3', 'Complete Tables & Data Fields Reference');
drawParagraph(
  'The CRM presents data in clear business terminology rather than technical database or spreadsheet references. The following tables describe what each column represents across the primary modules:'
);

drawSubHeading('3.1 Client Master Table (Full Customer Directory)');
drawTable(
  ['Column Name', 'Source', 'Business Meaning & Usage'],
  [
    ['Serial Ref #', 'CRM', 'Sequential display index (1, 2, 3...) based on the client list order. Used for quick verbal reference among team members.'],
    ['Client & Location', 'Sheets', 'Registered company/firm name alongside their city and state (e.g. "Arvind Knitwear Mills · Surat, Gujarat").'],
    ['Client Tier', 'Sheets', 'Relationship grade (Tier A, Tier B, or Tier C). Determines follow-up urgency and maximum contact gap allowed.'],
    ['Account Owner', 'Sheets/CRM', 'Assigned sales representative or executive responsible for client communications.'],
    ['Contact Details', 'Sheets', 'Primary contact person and phone/WhatsApp number. Clicking phone prompts instant dialing on mobile.'],
    ['Last Order Details', 'Sheets', 'Date and rupee value of the client’s last recorded commercial transaction with Vijay Vallabh.'],
    ['Follow-up Status', 'CRM', 'Urgency state based on scheduled next follow-up date (OVERDUE, DUE TODAY, THIS WEEK, UPCOMING, or NO DATE).'],
    ['Contact Frequency', 'CRM', 'Cadence compliance state (OK, EXCEEDED, or NEVER CONTACTED) based on days elapsed since last verified contact.'],
    ['Actions', 'CRM', 'Quick-action buttons: "View Details" (open 360° client profile) and "Log Call" (record phone call, visit, or message).'],
  ],
  [90, 60, 334]
);

drawSubHeading('3.2 Daily Call Queue Table');
drawTable(
  ['Column Name', 'Type', 'Description'],
  [
    ['Call Queue #', 'System', 'Prioritized sequence number (1, 2, 3...) for the calling shift. Ranked by urgency (Overdue > Due Today > Exceeded).'],
    ['Reason', 'Badge', 'Why the client qualified for today’s call list (e.g., OVERDUE, DUE TODAY, NEVER CONTACTED, or CADENCE EXCEEDED).'],
    ['Client & Tier', 'Text', 'Client company name with Tier badge (A, B, or C). Helps rep calibrate conversation expectations.'],
    ['Last Contact', 'Date', 'Date and outcome of the last recorded interaction with days elapsed since contact.'],
    ['Next Action', 'Text', 'Action item scheduled during the previous interaction (e.g., "Send revised 2/30 count lycra shade card").'],
    ['Call Now', 'Button', 'One-click launcher to open the Log Interaction modal pre-populated with client context.'],
  ],
  [80, 70, 110, 80, 94, 50]
);

// ==========================================
// PAGE 4: CALL HISTORY & KPI DEFINITIONS
// ==========================================
doc.addPage();
drawHeader('KPIs & Dashboard Metrics');

drawSubHeading('3.3 Call History & Interaction Log Table');
drawTable(
  ['Column Name', 'Format', 'Operational Purpose'],
  [
    ['Date & Time (IST)', 'Timestamp', 'Indian Standard Time when the communication took place.'],
    ['Client Name', 'Text', 'Client company and assigned account owner.'],
    ['Interaction Type', 'Badge', 'Channel used: Startup call, Follow-up call, On-site visit, Video call, or WhatsApp / Email.'],
    ['Outcome', 'Badge', 'One of 8 standardized business results (e.g. Interested - sample/quote needed, Callback requested).'],
    ['Discussion Summary', 'Text', 'Detailed notes describing client requirements, fabric specifications, competitor quotes, or objections.'],
    ['Next Action', 'Text', 'Agreed next deliverable or commitment made to the customer.'],
    ['Scheduled Follow-up', 'Date', 'Calculated or custom follow-up date scheduled for future contact.'],
    ['Logged By', 'User', 'Name and role of the team member who logged the conversation.'],
  ],
  [85, 90, 75, 80, 84, 70]
);

drawSectionHeading('4', 'Understanding KPIs, Badges & Dashboard Metrics');
drawParagraph(
  'The CRM Dashboard calculates real-time operational indicators so managers and team members can gauge sales momentum at a single glance. Here is the exact calculation logic behind every dashboard metric:'
);

drawBullet('Total Managed Clients', 'Total active commercial accounts registered in the CRM master directory, excluding archived or deleted accounts.');
drawBullet('Active Follow-up Pipeline', 'Clients with an active follow-up relationship who have at least one scheduled next contact date on the calendar.');
drawBullet('Daily Call Queue', 'Total accounts requiring immediate contact today. Includes accounts that are OVERDUE, DUE TODAY, NEVER CONTACTED, or have EXCEEDED their maximum tier contact interval.');
drawBullet('Overdue Follow-ups', 'Accounts whose scheduled next follow-up date has already passed without a new interaction being logged (Next Date < Today IST).');
drawBullet('Cadence Exceeded', 'Accounts where the gap since last contact exceeds the allowed threshold for their tier (Tier A > 14 days, Tier B > 30 days, Tier C > 60 days).');
drawBullet('Calls Logged Today', 'Count of verified interactions recorded in Indian Standard Time since 00:00 AM today.');
drawBullet('Weekly Contact Rate', 'Percentage of active client accounts contacted within the past 7 calendar days.');

drawCallout(
  'COLOR-CODED STATUS BADGES EXPLAINED',
  '• RED (OVERDUE): Scheduled date was yesterday or earlier. Immediate priority.\n' +
  '• AMBER (DUE TODAY): Scheduled for contact today. Must be completed before shift end.\n' +
  '• BLUE (THIS WEEK): Scheduled within the next 7 calendar days.\n' +
  '• GREEN (UPCOMING): Scheduled more than 7 days ahead; currently in good standing.\n' +
  '• GREY (NO DATE): No future follow-up scheduled. System warns if allowed exception is inactive.\n' +
  '• RED BADGE (NEVER CONTACTED): Newly onboarded client who has never received a startup call.\n' +
  '• ORANGE BADGE (EXCEEDED): Contact gap exceeds Tier cadence policy.',
  'warning'
);

// ==========================================
// PAGE 5: STEP-BY-STEP USER TUTORIAL
// ==========================================
doc.addPage();
drawHeader('Step-by-Step Operational Tutorial');

drawSectionHeading('5', 'Step-by-Step User Tutorial: From Basic to Advanced');

drawSubHeading('Level 1: Basic Daily Workflow (For Sales Representatives & Calling Staff)');
drawParagraph(
  'Every sales representative should follow this straightforward 5-step daily workflow to ensure 100% cadence compliance:'
);

drawBullet('Step 1: Open CRM & Check Daily Call List', 'Navigate to "Daily Call List" from the left menu. The list automatically ranks your customers in order of urgency. You do not need to hunt through spreadsheets or notebooks.');
drawBullet('Step 2: Review Client Context', 'Click on any customer name to view their 360° Client Profile. Review past discussion notes, who they spoke with previously, recent order values, and specific next actions promised.');
drawBullet('Step 3: Dial or Message the Customer', 'Click the phone number to call directly. If on mobile, your dialer launches automatically. If via WhatsApp, note the message sent.');
drawBullet('Step 4: Click "Log Call" & Record Interaction', 'Select the interaction type (Startup call, Follow-up call, Visit, WhatsApp). Pick the appropriate Outcome. Type a brief summary of what was discussed (e.g., "Requested price quote for 10,000 meters of 100% cotton single jersey 180 GSM").');
drawBullet('Step 5: Verify Next Action & Follow-up Date', 'The CRM automatically recommends a Next Action and suggests a Follow-up Date based on the outcome (e.g. 3 days for sample requests). You can accept or adjust the date. Click "Save & Complete Call". The client is instantly removed from today’s call list and scheduled on the calendar!');

drawSubHeading('Level 2: Intermediate Workflow (For Team Leads & Sales Managers)');
drawParagraph(
  'Supervisors use intermediate features to audit team execution, prevent client churn, and monitor call quality:'
);

drawBullet('Portfolio Filtering', 'On the Client Master or Daily Call List, filter by "Account Owner" to inspect individual rep workloads and unworked accounts.');
drawBullet('Call History Audits', 'Go to "Call History" to review team logs. Filter by outcome (e.g. "Price/terms objection" or "Order received") to identify market trends or objections that require managerial intervention.');
drawBullet('Follow-up Calendar Inspection', 'Open "Follow-up Calendar" to review scheduled workload density across days and weeks, ensuring calls are evenly distributed.');
drawBullet('Reports & Export', 'Visit "Reports" to review team outcome distributions, tier contact rates, and cadence compliance. Click "Export CSV Report" to download formula-injection-safe reports for executive briefings.');

// ==========================================
// PAGE 6: ADVANCED ADMIN & OUTCOME MATRIX
// ==========================================
doc.addPage();
drawHeader('Advanced Admin Guide & Rules Matrix');

drawSubHeading('Level 3: Advanced Administration & Google Sheets Sync');
drawParagraph(
  'Administrators maintain the master integration with Google Sheets, configure rules, and manage user accounts:'
);

drawBullet('Google Sheets Reconnection', 'In "Settings & Sync", administrators connect their Google Workspace account. The CRM uses encrypted backend token storage so credentials never leak to client browsers.');
drawBullet('Worksheet Tab Detection', 'Click "Detect Tabs" to automatically read all sheet tabs in your spreadsheet. Select the operational tab (e.g., "Details for CRM").');
drawBullet('Preview Client Sync', 'Click "Preview Sync". The CRM scans Columns A:J, detects headers, verifies sample rows, calculates changed fields, and flags removed clients for archiving. No changes are committed without Admin confirmation.');
drawBullet('Commit Synchronization', 'Click "Confirm & Run Sync". The system imports new clients and updates existing records in atomic batches without overwriting CRM follow-up dates.');
drawBullet('Cadence & Outcome Customization', 'Adjust Tier A/B/C days or edit the 8 default outcome rules directly under Settings & Sync.');

drawSectionHeading('6', 'Outcome Rules & Follow-up Calculation Matrix');
drawParagraph(
  'When an outcome is selected during call logging, the CRM automatically calculates the Suggested Next Follow-up Date and auto-fills the Next Action as defined in this master rulebook:'
);

drawTable(
  ['Outcome Name', 'Default Gap', 'Suggested Next Action', 'Business Strategy'],
  [
    ['Interested - sample/quote needed', '3 Days', 'Prepare & dispatch shade card / lab dip / price quote', 'Fast turnaround before interest cools.'],
    ['Interested - no current requirement', '14 Days', 'Mid-season requirement check-in with new catalog', 'Stay top-of-mind for next buying cycle.'],
    ['Not reachable', '1 Day', 'Retry call at alternate time; verify WhatsApp receipt', 'Persistent follow-up within 24-48 hours.'],
    ['Callback requested', '2 Days', 'Call back at customer’s specifically requested time', 'Honor client appointment precisely.'],
    ['Price/terms objection', '5 Days', 'Review pricing structure with sales head & re-quote', 'Managerial review of margin leeway.'],
    ['Order received - hand over', '7 Days', 'Confirm delivery timeline with mill operations team', 'Smooth production handoff.'],
    ['Not interested', '180 Days', 'Long-term dormant relationship re-activation check', 'Avoid burning bridges; annual re-check.'],
    ['Wrong contact/number', '1 Day', 'Trace owner/director via Indiamart/buyer directory', 'Correct contact intelligence immediately.'],
  ],
  [120, 55, 175, 134]
);

drawCallout(
  'NEED ASSISTANCE OR HAVE FEEDBACK?',
  'For CRM technical support, spreadsheet column mapping updates, or new employee role provisioning, contact the Workspace Administrator at: info@vijayvallabhknitfab.com.\nVijay Vallabh Knit Fab · Surat & Ludhiana Textile Divisions.',
  'success'
);

// ==========================================
// PAGE NUMBERING PASS
// ==========================================
const range = doc.bufferedPageRange();
for (let i = 0; i < range.count; i++) {
  doc.switchToPage(i);
  if (i === 0) continue; // Skip cover page footer

  // Bottom footer
  doc.moveTo(54, doc.page.height - 40).lineTo(doc.page.width - 54, doc.page.height - 40).strokeColor(BORDER_COLOR).stroke();
  doc.fillColor(TEXT_MUTED).fontSize(8).font('Helvetica');
  doc.text('Vijay Vallabh Knit Fab CRM · Confidential Internal Operations Guide', 54, doc.page.height - 32, {
    width: doc.page.width - 108,
    align: 'left',
  });
  doc.text(`Page ${i + 1} of ${range.count}`, 54, doc.page.height - 32, {
    width: doc.page.width - 108,
    align: 'right',
  });
}

doc.end();

writeStream.on('finish', () => {
  console.log(`PDF successfully generated at: ${outputPath}`);
});
