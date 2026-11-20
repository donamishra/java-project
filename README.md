# CivicShield — Smart Public Grievance & Complaint Management System

**Tagline:** *Report. Track. Resolve.*

CivicShield is a full-stack smart public grievance, municipal infrastructure reporting, and complaint accountability platform. It connects **Citizens**, **Municipal Field Officers**, and **City Administrators** on a unified relational database with strict role-based access control, interactive OpenStreetMap geotagging, attachment proof workflows, real-time notifications, analytics dashboards, and exportable PDF/Excel reports.

---

## Key Features

### 1. Public Transparency Portal
- **Live SQL KPIs**: Real-time counts of total reported grievances, resolved & closed cases, resolution rate, average turnaround time, active departments, and active officers (`/api/public/stats`).
- **9 Civic Categories & Department Directory**: Interactive issue category selector mapped to live municipal department case loads (`/api/public/departments`).
- **PII-Redacted Public Complaint Tracker**: Anyone can track a complaint by ID (e.g., `CS-2026-00101`) to view status milestones without exposing citizen personal details (`/api/public/track/:complaintNumber`).
- **Persisted Contact Helpdesk**: Public inquiries are saved directly to the database and routed to the Admin Communication Center (`/api/public/contact`).

### 2. Authentication & Role-Based Access Control (RBAC)
- **BCrypt Password Hashing (`bcryptjs`)** & **SHA-256 Hashed HttpOnly Session Cookies**.
- **Three Enforced Roles**: `CITIZEN`, `OFFICER`, and `ADMIN` protected across both frontend routes and Express API middleware (`requireAuth`, `requireRole`).
- **Restricted Public Registration**: `/api/auth/register` validates all fields, blocks duplicate emails, and strictly rejects any non-`CITIZEN` role elevation attempt (`403 Forbidden`).
- **Password Recovery Flow**: Cryptographic 30-minute one-time reset tokens stored as SHA-256 hashes in `password_reset_tokens` (revokes all active sessions upon reset).

### 3. Citizen Panel
- **Dashboard & Analytics**: Total, pending, in-progress, resolved, and reopened complaint counters, Chart.js status breakdown, recent grievances, and notifications.
- **Submit Complaint**: Full form with unique sequential ID generation (`CS-YYYY-NNNNN`), image evidence (up to 4) & supporting documents (up to 2) via Multer, plus **Leaflet.js + OpenStreetMap** coordinate picker.
- **My Complaints & Detail Timeline**: Search, category/status/priority filters, sorting, chronological timeline, citizen–admin messaging, additional evidence upload, resolution confirmation/closure, **Reopening Requests**, and **1–5 Star Feedback**.
- **Municipal Service Requests**: Submit and track formal civic service requests (`SR-YYYY-NNNNN`) with search and status filters.
- **Profile & Password Management**: Update address/contact info and change password with session rotation.

### 4. Officer Panel
- **Scoped Workbench**: Officers strictly access only complaints actively assigned to their account (`403` enforced on unassigned cases).
- **Field Execution Workflow**: Accept assignments (`IN_PROGRESS`), post progress remarks, upload `BEFORE_PHOTO`, `AFTER_PHOTO`, and `RESOLUTION_PROOF` files, and submit formal resolution details.
- **Notifications**: Real-time alerts for new assignments, admin status changes, and citizen reopening requests.

### 5. Admin Panel
- **Live Dashboard & 4 Chart.js Visuals**: 12+ real-time KPIs plus Monthly Trends, Category-wise, Department-wise, and Resolved vs. Pending charts.
- **All Complaints Management**: Search, status/category/priority/department filters, sorting, and server-side pagination.
- **Complaint Triage & Audit Trail**: Inspect citizen profile, attachments, timeline, internal admin notes, assignment history, and full complaint activity audit log; verify, reject with mandatory reason, change priority, route to department, assign/reassign officer, review reopening requests, and message citizens.
- **Communication Center & Service Requests**: Unified inbox for citizen complaint messages, general queries, feedback, and service requests with read/unread tracking, direct replies, and service-request status updates.
- **Department & Officer Management**: Create, edit, activate/deactivate departments and field officer accounts with workload and resolution tracking.
- **Advanced Analytics, Citywide Incident Map & Reports**: Resolution rate, average resolution time, officer workload vs. resolution chart, department speed table, interactive Leaflet citywide incident map, feedback rating distribution, filtered report previews, and **PDF (`jspdf`) / Excel (`.xlsx`)** exports logged to `activity_logs`.
- **Notification Center & Activity Logs**: Admin notification inbox and searchable audit trail filtered by action, entity type, and date range.

---

## Technology Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Lucide React Icons, Chart.js, Leaflet.js (OpenStreetMap), jsPDF + jspdf-autotable, SheetJS (`xlsx`)
- **Backend**: Node.js, Express 4, `tsx`, Multer (validated file uploads), `bcryptjs`, `cookie-parser`
- **Database**: Relational SQLite (`node:sqlite` zero-dependency embedded engine in WAL mode with foreign keys enabled) + MySQL 8 production schema reference (`database/schema.sql`)

---

## Project Structure

```text
civicshield/
├── database/
│   └── schema.sql                       # 12-table MySQL 8 reference schema
├── server/
│   ├── auth.ts                          # BCrypt hashing, SHA-256 sessions, requireAuth & requireRole
│   ├── db.ts                            # SQLite schema init, migrations, and BCrypt seed bootstrap
│   ├── uploads.ts                       # Multer disk storage, MIME/extension allowlist, cleanup
│   ├── citizenRoutes.ts                 # Citizen dashboard, complaints, uploads, feedback, SR, profile
│   ├── officerRoutes.ts                 # Scoped officer workbench, progress, proof uploads, resolve
│   └── adminRoutes.ts                   # Admin triage, RBAC management, analytics, map, reports
├── server.ts                            # Unified Express + Vite dev/prod server entrypoint (port 3000)
├── src/
│   ├── App.tsx                          # SPA routing & session hydration
│   ├── index.css                        # Tailwind CSS v4 global stylesheet
│   ├── types/civic.ts                   # Shared TypeScript interfaces
│   └── components/
│       ├── Navbar.tsx                   # Public navigation header
│       ├── LandingPage.tsx              # Hero, live SQL KPIs, categories, FAQ, footer
│       ├── PublicTracker.tsx            # PII-redacted public complaint lookup
│       ├── ContactSection.tsx           # Persisted public helpdesk inquiry form
│       ├── auth/
│       │   ├── LoginPage.tsx
│       │   ├── RegisterPage.tsx
│       │   └── ForgotPasswordPage.tsx
│       ├── dashboards/
│       │   └── RoleDashboardShell.tsx   # Role router & 403 unauthorized boundary UI
│       ├── citizen/
│       │   ├── CitizenPanel.tsx
│       │   ├── CitizenStatusChart.tsx
│       │   ├── SubmitComplaintForm.tsx
│       │   ├── LocationPickerMap.tsx
│       │   ├── CitizenComplaintDetailView.tsx
│       │   └── CitizenServiceRequests.tsx
│       ├── officer/
│       │   ├── OfficerPanel.tsx
│       │   └── OfficerComplaintDetail.tsx
│       └── admin/
│           ├── AdminPanel.tsx
│           ├── AdminCharts.tsx
│           ├── AdminComplaintDetail.tsx
│           ├── AdminCommunicationCenter.tsx
│           ├── AdminCitizenManager.tsx
│           ├── AdminDepartmentManager.tsx
│           ├── AdminOfficerManager.tsx
│           ├── AdminServiceRequestManager.tsx
│           ├── AdminNotificationCenter.tsx
│           ├── AdminAnalyticsReports.tsx
│           └── AdminIncidentMap.tsx
├── .env.example                         # Environment variable template (no secrets)
├── package.json                         # Unified dev/build/start/lint scripts
├── tsconfig.json
└── vite.config.ts
```

---

## Database Setup & Environment Configuration

### 1. Environment Configuration
Copy `.env.example` to `.env` and set runtime configuration without committing secrets:

```bash
cp .env.example .env
```

Optional server environment variables:
- `PORT`: Defaults to `3000`.
- `DB_PATH`: Path to the SQLite database file (defaults to `./data/civicshield.db`).
- `SEED_ADMIN_PASSWORD`: Optional password for the seeded demo Admin account.
- `SEED_DEMO_PASSWORD`: Optional password for seeded demo Citizen and Officer accounts.

### 2. Automatic SQLite Provisioning (Default Runtime)
On first boot, `server.ts` executes `initializeDatabase()`:
- Enables `PRAGMA journal_mode = WAL;` and `PRAGMA foreign_keys = ON;`.
- Creates all 12 tables (`departments`, `users`, `sessions`, `complaints`, `assignments`, `complaint_updates`, `messages`, `attachments`, `feedback`, `notifications`, `service_requests`, `activity_logs`, `password_reset_tokens`) and indexes.
- Seeds 6 municipal departments, demo Citizen/Officer/Admin accounts, and sample demonstration complaints.

### 3. Default Admin & Demo Account Setup
When `SEED_ADMIN_PASSWORD` / `SEED_DEMO_PASSWORD` are not explicitly set in `.env`, CivicShield generates random BCrypt-hashed bootstrap credentials on initial seed and writes them locally (file mode `0600`) to:
- `./data/bootstrap-credentials.txt`

Seeded accounts:
- **Admin**: `admin.demo@civicshield.gov.example`
- **Officers**: `rohan.officer@civicshield.gov.example`, `meera.officer@civicshield.gov.example`
- **Citizens**: `aarav.demo@citizen.example`, `priya.demo@citizen.example`

> **Production Note**: Change seeded passwords or remove demo accounts before production deployment, and never commit `./data/bootstrap-credentials.txt` or `.env`.

### 4. External MySQL 8 Setup (Optional Standalone Reference)
To provision the schema on MySQL 8:

```bash
mysql -u root -p < database/schema.sql
```

---

## How to Run the Project

### Development Mode (Express API + Vite Middleware on Port 3000)
```bash
npm install
npm run dev
```
Open `http://localhost:3000`.

### Production Build & Start
```bash
npm run build
NODE_ENV=production npm run start
```

### Type Checking & Build Verification
```bash
npm run lint
npm run build
```

---

## Testing Instructions

### Manual End-to-End Verification Checklist
1. **Authentication & RBAC**: Register a new citizen account, verify duplicate email rejection (`409`), test login/logout, test forgot-password token generation (`./data/mail-outbox.log`) & reset, and attempt visiting `/admin/dashboard` or `/officer/dashboard` as a citizen (`403`).
2. **Citizen Workflow**: Submit a geotagged complaint with an image attachment, verify `CS-YYYY-NNNNN` generation, inspect it under **My Complaints** and the **Public Complaint Tracker**, send a follow-up message, submit a **Service Request** (`SR-YYYY-NNNNN`), and test profile/password updates.
3. **Admin Triage & Dispatch**: Verify the complaint, assign a department and field officer, review the **Communication Center**, inspect **Activity Logs**, manage departments/officers/citizens, update a service request status, and test **Analytics & Reports** (map markers, feedback summary, PDF and Excel exports).
4. **Officer Field Resolution**: Sign in as the assigned officer, confirm unassigned complaints are blocked (`403`), accept the assignment, post progress remarks, upload before/after photos or resolution proof, and mark the case `RESOLVED`.
5. **Feedback & Reopening**: As the citizen, rate the resolved complaint (`1–5` stars), submit a reopening request, and confirm the Admin and Officer receive notifications and can review the reopening decision.

---

## Security & Cloud Deployment Guide (Google Cloud Run)

### 1. Enable Required Google Cloud APIs
```bash
gcloud services enable \
  run.googleapis.com \
  secretmanager.googleapis.com \
  firestore.googleapis.com
```

### 2. Secret Manager Bindings
Never hardcode API keys, database credentials, or session secrets. Store secrets in Google Cloud Secret Manager and grant access to the Cloud Run runtime service account:

```bash
# Create and populate GEMINI_API_KEY
gcloud secrets create GEMINI_API_KEY --replication-policy="automatic"
echo -n "YOUR_API_KEY" | gcloud secrets versions add GEMINI_API_KEY --data-file=-

# Create and populate SESSION_SECRET
gcloud secrets create SESSION_SECRET --replication-policy="automatic"
openssl rand -hex 32 | gcloud secrets versions add SESSION_SECRET --data-file=-

# Grant the default Cloud Run service account access to read secrets
gcloud secrets add-iam-policy-binding GEMINI_API_KEY \
  --member="serviceAccount:YOUR_PROJECT_NUMBER-compute@developer.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"

gcloud secrets add-iam-policy-binding SESSION_SECRET \
  --member="serviceAccount:YOUR_PROJECT_NUMBER-compute@developer.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"
```

### 3. Firestore Security Rules Reference (Owner-Bound Data Isolation)
If extending with Cloud Firestore for interaction logs, enforce strict owner-bound rules (`firestore.rules`) with zero insecure defaults:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId}/interactions/{interactionId} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
  }
}
```

### 4. Deploy to Cloud Run
```bash
npm run build

gcloud run deploy civicshield \
  --source . \
  --region us-central1 \
  --platform managed \
  --allow-unauthenticated \
  --set-secrets="GEMINI_API_KEY=GEMINI_API_KEY:latest,SESSION_SECRET=SESSION_SECRET:latest"
```

### 5. Verification Label
```bash
gcloud run services update civicshield \
  --update-labels=dev-tutorial=cloud-run-ai-challenge \
  --region=us-central1
```
