# The Condenser — Deployment & Production Cutover Guide

**Canonical App Directory:** `C:\Users\Admin\the-condenser-unified`  
**Target GitHub Repo:** `paigeincage/The-Condenser` (`main` branch)  
**Target Production Railway Project:** `condenser-unified` (`https://condenser-unified-production.up.railway.app/`)  
**Canonical Marketing Site:** `C:\Users\Admin\the-condenser-landing` (`paigeincage/BuildCoreOperations-Landing-Page`, Railway project `BuildCoreOperations Dashboard`)

> **Important:** Per non-negotiable project rules, NO push to GitHub `main`, NO Railway production deploy, and NO production database or DNS modifications have been executed without explicit owner approval.

---

## 1. Verified Deployment Chain (Target State)

```
Local Canonical Workspace (C:\Users\Admin\the-condenser-unified)
  → GitHub: paigeincage/The-Condenser (branch: main)
  → Railway Project: condenser-unified
      ├── Service: condenser-unified (build: `npm install && npm run build`, start: `npm run start:railway`)
      ├── Volume: condenser-unified-volume mounted at `/data` (5GB)
      └── Database: Postgres (managed Railway Postgres 18)
  → Live App: https://condenser-unified-production.up.railway.app/ (or custom subdomain app.buildcoreoperations.com)

Marketing Website (C:\Users\Admin\the-condenser-landing)
  → GitHub: paigeincage/BuildCoreOperations-Landing-Page (branch: master or main)
  → Railway Project: BuildCoreOperations Dashboard
  → GoDaddy DNS: buildcoreoperations.com pointed to Railway custom domain (removing Vercel)
```

---

## 2. Required Environment Variables (Railway `condenser-unified` Service)

Verify the following variable **names** exist in Railway (`condenser-unified` → Variables) before deploying. Never commit secret values to Git.

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | **Yes** | PostgreSQL connection string (linked to `condenser-unified` Postgres) |
| `JWT_SECRET` | **Yes (Fail-Fast in Prod)** | Strong random 32+ byte secret for JWT signing (`NODE_ENV=production` refuses startup if unset) |
| `NODE_ENV` | **Yes** | Set to `production` |
| `UPLOADS_DIR` | **Yes** | Set to `/data/uploads` (on the 5GB Railway persistent volume) |
| `CORS_ORIGIN` | **Yes** | `https://buildcoreoperations.com,https://www.buildcoreoperations.com,https://the-condenser-landing-production.up.railway.app` |
| `ANTHROPIC_API_KEY` | Optional | Enables Voice extraction & optional user-triggered AI PDF fallback |
| `BEEHIIV_API_KEY` | Optional | Enables automatic Beehiiv subscriber sync on `/api/waitlist` |
| `BEEHIIV_PUBLICATION_ID` | Optional | Beehiiv publication ID paired with `BEEHIIV_API_KEY` |

---

## 3. Step-by-Step Production Release Procedure (After Owner Approval)

### Step A — Back Up Prior GitHub `main` & Push Canonical Code
```powershell
# 1. Preserve older GitHub main tip as a backup branch/tag before updating main
Set-Location C:\Users\Admin\the-condenser-unified
git remote add origin https://github.com/paigeincage/The-Condenser.git
git fetch origin
git branch archive/pre-unified-main-2026-07-17 origin/main
git push origin archive/pre-unified-main-2026-07-17

# 2. Switch canonical branch to main and commit verified changes
git checkout -B main
git add -A
git commit -m "Release: complete The Condenser unified production application"
git push --force-with-lease origin main
```

### Step B — Connect Railway `condenser-unified` to GitHub & Deploy
1. In Railway (`condenser-unified` project → `condenser-unified` service → Settings):
   - Connect GitHub repo `paigeincage/The-Condenser`, branch `main` (replaces manual `railway up`).
   - Confirm Build Command: `npm install && npm run build`
   - Confirm Start Command: `npm run start:railway` (automatically runs `prisma migrate deploy` before starting Express).
   - Confirm Healthcheck Path: `/api/health`
   - Confirm Volume Mount: `/data` and `UPLOADS_DIR=/data/uploads`.
2. Deploy and verify:
   - `GET https://condenser-unified-production.up.railway.app/api/health` returns `{"status":"ok","db":"connected"}`.
   - Confirm additive migration `20261203_complete_production_features` applied cleanly in Railway deploy logs.
   - Run Playwright smoke/E2E suite against live URL:
     ```powershell
     $env:CONDENSER_URL="https://condenser-unified-production.up.railway.app"
     $env:CONDENSER_EMAIL="<test-account-email>"
     $env:CONDENSER_PASSWORD="<test-account-password>"
     npx playwright test
     ```

### Step C — Marketing Website & DNS Cutover Off Vercel (Railway-Only)
1. Push verified `C:\Users\Admin\the-condenser-landing` changes to `paigeincage/BuildCoreOperations-Landing-Page` (`.vercel` has already been staged out to `C:\Users\Admin\Condenser-Review\REVIEW_VercelStaging_2026-12-03`).
2. Confirm Railway `BuildCoreOperations Dashboard` deploys cleanly at `the-condenser-landing-production.up.railway.app`.
3. In Railway `BuildCoreOperations Dashboard` → Settings → Networking → Custom Domains: add `buildcoreoperations.com` and `www.buildcoreoperations.com`.
4. In GoDaddy DNS for `buildcoreoperations.com`: update the A/CNAME records from Vercel to the Railway target provided by Railway, wait for TLS certificate issuance, then disconnect the Vercel project.

### Step D — Orphaned Railway Services Cleanup (Owner Approval Required)
Once `condenser-unified` and `buildcoreoperations.com` on Railway are verified for 48+ hours:
- Pause/archive `aware-gentleness` (failed orphaned service).
- Pause/archive `do not use` (`the-condenser-production` + Postgres + Redis) after confirming zero needed data.
- Disconnect auto-deploy on older `The Condenser` (`condenser-app-production`) so pushes to `paigeincage/The-Condenser` `main` only deploy to `condenser-unified`.

---

## 4. Rollback Procedure

1. **Application rollback:** In Railway `condenser-unified` → Deployments, click **Rollback** on the previous `SUCCESS` deployment (`f98ee37e`, 2026-11-21).
2. **Database compatibility:** Migration `20261203_complete_production_features` is **100% additive** (nullable columns + new tables only; zero column drops or renames). The previous deployment continues running cleanly against the migrated Postgres database without needing destructive schema rollbacks.
3. **Git rollback:** `archive/pre-unified-main-2026-07-17` preserves the prior `paigeincage/The-Condenser` `main` history, and `C:\Users\Admin\Desktop\condenser-unified` preserves the exact Nov 20 pre-change snapshot locally.
