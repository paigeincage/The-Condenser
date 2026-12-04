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

## 3. Live Production Verification Results (2026-12-03)

Executed immediately after owner approved Stage 7 production release (`approve all`):

- **App Deployment (`condenser-unified`):** `40db8f3e-05de-4a1b-bd48-55f560b10710` (code `6d7e7ed`) → `a44e6d99-27a3-42a8-abc9-6ef7cd59ff86` (`CORS_ORIGIN` allowlist) — **SUCCESS**
- **Database Migration:** Railway deploy log verified `Applying migration 20261203_complete_production_features` → `All migrations have been successfully applied.`
- **Health Check (`GET /api/health`):** `HTTP 200 OK` `{"status":"ok","db":"connected"}`
- **Security Headers:** Confirmed live (`x-content-type-options: nosniff`, `x-frame-options: DENY`, `referrer-policy: strict-origin-when-cross-origin`, `permissions-policy: camera=(self), microphone=(self), geolocation=(self)`, `Cache-Control: no-store`)
- **CORS Verification (`OPTIONS /api/waitlist/contact`):**
  - `Origin: https://buildcoreoperations.com` → `HTTP 204` + `access-control-allow-origin: https://buildcoreoperations.com`
  - `Origin: https://evil.example` → `HTTP 204` with no `access-control-allow-origin` header (blocked)
- **Auth Guard (`GET /api/organizations` unauthenticated):** `HTTP 401 Unauthorized`
- **PWA Manifest (`GET /manifest.webmanifest`):** `HTTP 200`, `"orientation":"any"`
- **Marketing Site (`BuildCoreOperations Dashboard`):** `6dc0db53-651d-474a-a727-68c52a8f3cbe` (`b69d90f`) — **SUCCESS**, `https://the-condenser-landing-production.up.railway.app/` → `HTTP 200 OK`
- **Stale Triggers Disconnected:** Removed GitHub auto-deploy triggers from `aware-gentleness` and legacy `The Condenser` without deleting any projects or databases.
- **Custom Domains Registered on Railway:** `buildcoreoperations.com` (`0l32oj29.up.railway.app`) & `www.buildcoreoperations.com` (`nr8y4vrf.up.railway.app`) ready for GoDaddy DNS update.

### Optional Post-Deploy E2E Walkthrough
```powershell
$env:CONDENSER_URL="https://condenser-unified-production.up.railway.app"
$env:CONDENSER_EMAIL="<test-account-email>"
$env:CONDENSER_PASSWORD="<test-account-password>"
npx playwright test
```
