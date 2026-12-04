# The Condenser — Implementation Plan

**Approved by owner:** 2026-12-03 (`go with all recommendations`)

## Stage 1 — Reconcile Canonical Repo & Tracking Docs
- Copy `C:\Users\Admin\Desktop\condenser-unified` → `C:\Users\Admin\the-condenser-unified` (leaving originals untouched).
- Port Playwright config & E2E tests from `the-condenser-app`.
- Initialize all required tracking docs (`PROJECT_STATUS.md`, `FEATURE_AUDIT.md`, `IMPLEMENTATION_PLAN.md`, `DECISION_LOG.md`, `CHANGELOG.md`, `TEST_RESULTS.md`, `DEPLOYMENT_GUIDE.md`, `FINAL_HANDOFF.md`).

## Stage 2 — Security, Auth, Uploads & DB Sync Hardening
- `server/src/middleware/auth.ts`: fail-fast in production if `JWT_SECRET` is unset; remove weak default in prod.
- `server/src/index.ts`: add security headers middleware, rate limiting for auth/waitlist/AI routes, global Express error handler (handles Prisma `P2023` invalid UUID cleanly as `400`).
- `server/src/routes/auth.ts`: normalize email (`trim().toLowerCase()`), enforce password min length (8 chars), add `PATCH /api/auth/me` (profile & signOff sync to Postgres) and `POST /api/auth/change-password`.
- `server/src/middleware/upload.ts` & `server/src/routes/files.ts`: validate project ownership BEFORE saving uploaded files (or atomically unlink on auth/404 failure), block `..` path traversal, validate extensions/MIME, add `DELETE /api/files/:fileId`.
- `server/src/routes/dashboard.ts`: fix UTC midnight overdue comparison (use local date string `YYYY-MM-DD` comparison).
- Remove hardcoded personal/builder defaults in `server/seed.ts` and `src/pages/Signup.tsx` / `NewProject.tsx`.

## Stage 3 — Navigation, Terminology (`Sites`) & `N/A` Status
- Navigation: upgrade `BottomNav.tsx` to **`Today · Sites · Punch · Trades · Me`** on mobile + responsive desktop left rail (`lg+`).
- Routes:
  - `/` → **Today** (actionable daily field dashboard: overdue items, due today, active sites summary, quick actions, analytics link, playbooks link — zero "coming soon" stubs).
  - `/sites` → **Sites** (Active / Spec / Completed filter, search, Create Site, Site edit/status/delete controls; `/lots` redirects cleanly to `/sites`).
  - `/punch` → **Punch** (cross-site open/WIP/done/N/A punch items, filter by site/trade/status/aging/ETA, quick-add with auto-trade classification, duplicate review trigger).
  - `/trades` → **Trades** (Trade Partners directory + trade workload + 1-tap Send Scope / Request ETA + Communication Log tab).
  - `/me` → **Me** (Profile synced to Postgres, Organization & Team management, Templates, Analytics, Playbooks, Field Language, Accessibility, Notifications, Sign Out; `/settings` routes preserved as aliases).
- Status `na`: add `'na'` to `PUNCH_ITEM_STATUSES` (`pending` | `wip` | `done` | `na`), update progress bars & analytics to exclude `na` from remaining work, surface due dates directly on punch rows and `EditItemModal`.

## Stage 4 — Communication Log, Postgres Templates & ETA Requests
- Prisma migration `20261203_comm_log_eta_orgs`:
  - `Organization` + `OrganizationMember` + optional `organizationId` on `Project`, `Contact`, `Template`, `CommunicationLog`.
  - `CommunicationLog` (`id`, `userId`, `organizationId`, `projectId`, `trade`, `recipientName`, `recipientAddress`, `channel`, `kind` (`scope`|`eta_request`|`followup`), `subject`, `body`, `itemIds`, `photoIds`, `sentAt`).
  - `PunchItem` ETA fields: `etaRequestedAt`, `etaDate`, `etaStatus` (`none`|`requested`|`confirmed`|`overdue`).
- Backend routes:
  - `/api/templates` (GET/POST/PATCH/DELETE reusable Email, SMS, and ETA templates).
  - `/api/communications` (GET list by project/trade, POST record send).
  - `/api/items/:id/eta` & `/api/items/eta/bulk` (mark ETA requested, record confirmed ETA date).
  - `/api/organizations` (GET active org & members, PATCH org name, POST invite/add member, DELETE remove member).
- Frontend UI:
  - Upgrade `SendModal.tsx` with template selector, ETA Request toggle, photo attachment selector, Quiet Hours warning, and automatic `POST /api/communications` logging + `sendDate` stamping.
  - Communication Log view inside Site detail and Trades tab.
  - ETA Request button & ETA badge on punch items and trade cards.

## Stage 5 — Photo Selection, Standardized PDF Export, Print View & Duplicate Detection
- **Photo selection:** Let users toggle which item photos to include in PDF/Print reports (`selectedPhotoIds`).
- **Standardized PDF export:** Add client-side `jspdf` (zero server Chrome/Puppeteer bloat, works offline too!) generating branded, standardized Site Punch Report & Trade Scope PDFs with headers, summary metrics, grouped items, statuses, due dates/ETAs, and embedded selected photos.
- **Print view:** Clean printer-friendly punch list modal/route + `@media print` stylesheet (hides nav/chrome, crisp borders & page breaks) wired to Print button on Site and Send views.
- **Duplicate detection & merge:** Deterministic token/Jaccard similarity detector (`src/utils/duplicates.ts` + server helper) across extracted items and existing site items, with a clean "Review & Merge Duplicates" modal to combine notes/photos and delete redundant items.

## Stage 6 — Teams/Organizations, `.zip` Intake, Chunked AI Fallback & 72h Aging
- Wire `Organization` switching & team member management under **Me → Team / Organization** with strict org-level tenant isolation on all routes.
- Add `.zip` archive unpacking in `DropZone.tsx` / `server/src/routes/extract.ts` (skips `__MACOSX`, extracts inner supported files).
- Add optional user-triggered **AI Fallback** button when local deterministic extraction cannot recognize a non-standard PDF (`POST /api/extract/:fileId?mode=ai`), using safe 15,000-char chunking + deduplication.
- Add **72-hour stale/aging indicator** (`>72h` open without update) on punch items & Today dashboard.
- Wire `POST /api/feedback` whenever a user re-categorizes a punch item's trade.

## Stage 7 — Marketing Website (`the-condenser-landing`) & BuildCore Alignment
- Remove `.vercel` configuration from `the-condenser-landing` (keep Railway-only architecture; do NOT push DNS changes without owner sign-off).
- Fix contact form (wire to API instead of no-op), replace `"lot"` copy with `"site"`, remove personal phone/email references (use `hello@buildcoreoperations.com`), wire Clock In → `/signup` with plan/trial query params, add legal pages/modals instead of `href="#"`, add Beehiiv optional server webhook support in `waitlist.ts` when env vars are set.

## Stage 8 — Full Verification & Final Handoff
- Run full `npm test` (Vitest unit/API/component tests), `npm run build`, `npm run lint`, and Playwright E2E suite covering all Section 12 Stage 6 user journeys + negative/invalid cases + cross-user isolation + mobile viewport.
- Update `TEST_RESULTS.md`, `DEPLOYMENT_GUIDE.md`, `CHANGELOG.md`, `PROJECT_STATUS.md`, and `FINAL_HANDOFF.md`.
- Present final verification and request explicit approval before pushing to GitHub `main` or deploying to Railway production.
