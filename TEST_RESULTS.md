# The Condenser — Verification & Test Results

**Date:** 2026-12-03  
**Canonical App Workspace:** `C:\Users\Admin\the-condenser-unified`  
**Marketing Site Workspace:** `C:\Users\Admin\the-condenser-landing`

---

## 1. Automated Verification Summary

| Check | Workspace | Result | Details |
|---|---|---|---|
| **ESLint (`npm run lint`)** | `the-condenser-unified` | **PASS** | `0 errors`, 5 `react-hooks/exhaustive-deps` warnings |
| **Frontend + PWA + Prisma + Server Build (`npm run build`)** | `the-condenser-unified` | **PASS** | `tsc -b` + `vite build` (2,727 modules, 28.08s), PWA `generateSW` (32 precached entries, 2,971.89 KiB), Prisma Client v6.8.0 generated (327ms), Server `tsc --outDir dist` clean |
| **Vitest Unit & Integration Suite (`npm test`)** | `the-condenser-unified` | **PASS** | **34 / 34 test files passed — 144 / 144 tests passed** (14.18s) |
| **Marketing Site Production Build (`npm run build`)** | `the-condenser-landing` | **PASS** | `vite build` exited 0 (1.77s) |
| **Playwright E2E Suite (`tests/condenser.spec.ts`)** | `the-condenser-unified` | **READY (Post-Deploy)** | Updated for canonical 5-tab nav (`Today · Sites · Punch · Trades · Me`), `Sites` terminology, and live/staging credentials; not executed against production DB before owner approval (requires `npm install -D @playwright/test` locally or in CI) |

---

## 2. Vitest Suite Breakdown (34 Files / 144 Tests — All Passing)

### Security, Auth, Tenant Isolation & Offline Cache
- `server/src/middleware/security.test.ts` — 6 tests (security headers, 429 rate limiting + `Retry-After`, UUID param validation, global Prisma/JSON error mapping)
- `server/src/middleware/upload.test.ts` — 3 tests (upload path sanitization & extension checks)
- `server/src/middleware/walk-photo-upload.test.ts` — 3 tests
- `server/src/http-config.test.ts` — 5 tests
- `src/stores/auth.test.ts` — 6 tests (atomic account switching, DB purge on logout, cross-tab isolation)
- `src/stores/auth-legacy.test.ts` — 1 test (fail-closed legacy split storage)
- `src/api/offline-cache.test.ts` — 9 tests (account-scoped offline fallback, no cross-account leakage, 401 handling)
- `src/api/client-error.test.ts` — 3 tests
- `src/db/index.test.ts` — 5 tests

### Core Construction Workflows, Extraction & Reporting
- `server/src/routes/items.test.ts` — 11 tests
- `server/src/routes/extract.test.ts` — 2 tests
- `server/src/routes/waitlist.test.ts` — 14 tests
- `server/src/services/item-status.test.ts` — 4 tests (`pending`, `wip`, `done`, `na` validation & transitions)
- `server/src/services/dashboard-metrics.test.ts` — 4 tests (`N/A` exclusion, local-date overdue math, dashboard hero metrics)
- `server/src/services/local-document-extract.test.ts` — 9 tests
- `server/src/services/structured-report.test.ts` — 5 tests
- `server/src/services/spreadsheet.test.ts` — 3 tests
- `server/src/services/classify.test.ts` — 6 tests
- `server/src/services/text-classify.test.ts` — 3 tests
- `server/src/services/local-ocr.test.ts` — 4 tests
- `server/src/services/extraction-errors.test.ts` — 7 tests
- `server/src/services/vision-extract.test.ts` — 3 tests (chunked AI fallback, JSON truncation recovery, >80% fuzzy deduplication)
- `server/src/data/home-build-playbook.test.ts` — 2 tests
- `server/src/services/playbook-schedule.test.ts` — 4 tests
- `src/utils/duplicates.test.ts` — 3 tests (Jaccard/containment duplicate clustering, 72h stale flag, timezone-safe overdue check)
- `src/services/pdfExport.test.ts` — 1 test (real `jsPDF` multi-trade PDF generation, sanitized filename, `N/A` support)

### UI, Navigation, Accessibility & Hooks
- `src/components/layout/BottomNav.test.tsx` — 2 tests (`Today · Sites · Punch · Trades · Me` nav labels & routes, zero "Lots" labels)
- `src/components/intake/DropZone.test.tsx` — 4 tests
- `src/components/dashboard/weekRange.test.ts` — 3 tests
- `src/hooks/useProfile.test.tsx` — 1 test
- `src/hooks/useDialogFocus.test.tsx` — 2 tests
- `src/hooks/useAccessibility.test.tsx` — 1 test
- `src/config/themeContrast.test.ts` — 3 tests
- `src/config/accents.test.ts` — 2 tests

---

## 3. Post-Deploy Staging / Production Verification Checklist

Run after owner approves Stage 7 deployment (`DEPLOYMENT_GUIDE.md`):

1. `GET https://condenser-unified-production.up.railway.app/api/health` → expect `{"status":"ok","db":"connected"}`
2. Verify Railway deploy log shows `20261203_complete_production_features` applied cleanly
3. Verify login, create/edit Site, quick-add punch item, cycle `Pending → WIP → Done → N/A`, attach/select photos, run **Duplicates** merge, generate **PDF Export** & **Print**, send **Scope** & **Request ETA** (confirm entries appear in **Trades → Log**), upload `.zip` inspection archive, and verify Organization & Team settings
4. Run Playwright E2E against live URL:
   ```powershell
   $env:CONDENSER_URL="https://condenser-unified-production.up.railway.app"
   $env:CONDENSER_EMAIL="<test-account-email>"
   $env:CONDENSER_PASSWORD="<test-account-password>"
   npx playwright test
   ```
5. Verify `https://buildcoreoperations.com/` resolves to Railway (no Vercel `Server` header), Pricing CTAs link to `/signup?plan=...&trial=7d`, and Contact form submits to `/api/waitlist/contact`
