# Changelog

All notable changes to The Condenser canonical codebase (`C:\Users\Admin\the-condenser-unified`).

## [2.0.0-rc1] — 2026-12-03 — Production Completion & Stabilization

### Security, Auth & Multi-Tenant Architecture
- Enforced fail-fast `JWT_SECRET` requirement in production (`server/src/middleware/auth.ts`).
- Added defensive security headers, sliding-window rate limiting on `/api/auth`, `/api/waitlist`, and AI extraction routes, UUID parameter validation, and global Express Prisma/JSON error handling (`server/src/middleware/security.ts`, `server/src/index.ts`).
- Normalized auth emails, enforced >=8-char passwords, added `PATCH /api/auth/me` (Postgres profile sync) and `POST /api/auth/change-password` (`server/src/routes/auth.ts`).
- Hardened file uploads: path-traversal blocking in `sanitizeDirName`, strict extension filtering (including `.zip`), automatic disk cleanup when unauthorized/invalid uploads are rejected, and `DELETE /api/files/:fileId`.
- Added additive `Organization` and `OrganizationMember` models with zero-breaking-change `organizationId` tenant scoping across sites, items, contacts, templates, and communications (`server/prisma/migrations/20261203_complete_production_features/migration.sql`, `server/src/lib/org-access.ts`, `server/src/routes/organizations.ts`).
- Removed hardcoded personal/builder defaults from `server/seed.ts`, `src/pages/Signup.tsx`, and `src/pages/NewProject.tsx`.

### Navigation, Field UX & Core Workflows
- Upgraded primary navigation to **`Today · Sites · Punch · Trades · Me`** on mobile with a persistent desktop left rail on `lg+` and offline status banner (`src/components/layout/BottomNav.tsx`, `src/index.css`).
- Rebuilt `/` (**Today**) into an actionable field dashboard (overdue, due today, hot, >72h stale, active sites, recent comms; removed all "coming soon" stubs).
- Added dedicated **`/sites`** page with Active/Spec/Completed/All filters, search, Site edit/stage/dates/delete modal, and standardized **"Sites"** terminology throughout.
- Added cross-site **`/punch`** queue with quick-add auto-trade classification, status/smart filters, and **`N/A`** task status (`pending | wip | done | na`).
- Added unified **`/trades`** hub combining Trade Workload & 1-tap Dispatch/ETA Request, Trade Partner Directory (with CSV/XLSX/VCF/PDF import), and searchable **Communication Log**.
- Upgraded **`/me`** (`Settings.tsx`) with Postgres-synced Profile + password change, Organization & Team management, and Postgres-backed reusable Templates library.

### Communications, ETA Requests, Photos, PDF, Print & Extraction
- Added Postgres **`CommunicationLog`** (`/api/communications`) automatically recording outbound scopes, ETA requests, PDFs, and prints, and stamping `sendDate` / `etaRequestedAt`.
- Added Postgres **`Template`** CRUD (`/api/templates`) for reusable Email, SMS, ETA Request, and Follow-up templates wired directly into `SendModal.tsx`.
- Added **ETA Request** workflow (`etaRequestedAt`, `etaDate`, `etaStatus`) across `SendModal`, `Trades`, `Project`, `Punch`, and `Dashboard`.
- Added interactive **Photo Selection** in `SendModal.tsx` embedding selected item photos into **Standardized PDF Reports** (`src/services/pdfExport.ts` via `jspdf`) and **Print View** (`printPunchReport` + `@media print`).
- Added fuzzy **Duplicate Detection & Merge** (`src/utils/duplicates.ts`, `DuplicateReviewModal.tsx`, `POST /api/items/merge`) preserving notes, photos, and trade steps.
- Added **`.zip` archive intake**, optional user-triggered **chunked Claude AI fallback** (`?mode=ai` with 15k-char chunking, JSON truncation recovery, and >80% dedupe), **72h stale aging indicators**, timezone-safe overdue calculations, clickable Analytics feeds, and automatic `POST /api/feedback` trade learning.

### Marketing Website (`the-condenser-landing`) & BuildCore Alignment
- Replaced remaining "lot" copy with "site", removed personal contact info in favor of `hello@buildcoreoperations.com`, wired Contact form to `/api/waitlist/contact`, wired plan CTAs to `/signup?plan=...&trial=7d`, added Beehiiv optional sync hook in `/api/waitlist`, replaced dead legal `#` links with a modal, and staged `.vercel` out to `C:\Users\Admin\Condenser-Review\REVIEW_VercelStaging_2026-12-03`.
