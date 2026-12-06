# BarberBook Marketplace Upgrade Scripts

These PowerShell scripts target the uploaded `BarberBook-Pro` project snapshot (React + Vite, Express, PostgreSQL).

## Before running
1. Extract your current project and open PowerShell in the project root (the folder containing `package.json`).
2. Make sure this is the latest working project, not an older copy.
3. Commit or back up your work. Each script also creates a timestamped backup under `.deploy-backups`.
4. Do not upload `.env`, database files, payment documents, or customer data to GitHub.
5. Run scripts one at a time, in order. Review the changes before pushing/deploying.

## Run
```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\scripts\phase-1-marketplace.ps1
.\scripts\phase-2-business-profile.ps1
.\scripts\phase-3-customer-engagement.ps1
.\scripts\phase-4-marketplace-growth.ps1
npm run build
```

The scripts are deliberately additive and include anchor checks. If an expected source-code anchor is missing, the script stops instead of guessing and overwriting files.

## What the phases install
- Phase 1: public marketplace listing API + visitor discovery page with keyword, category, city/area, price, and sorting filters.
- Phase 2: public profile metadata table + authenticated owner profile API + profile editor module.
- Phase 3: customer favorites and verified-review data foundation + public read endpoints and customer actions foundation. Customer identity/checkout integration must be connected to the project's actual customer-auth flow before enabling writes.
- Phase 4: business verification and featured listing foundation + marketplace ranking fields and admin-review data foundation.

## Important limitations
The archive contains an existing `.env` and database files. These scripts never copy those into backups intentionally, and they do not modify production data. SQL migrations are written to `server/db/migrations/marketplace-upgrade/`; apply them to your PostgreSQL database only after reviewing them and taking a database backup.

This is a code upgrade starter, not a claim that production payments, Google Maps billing, SMS/WhatsApp providers, or a customer login system have been configured. No credentials are generated.
