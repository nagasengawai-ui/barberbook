# BarberBook Owner & Business Profile patch

This is a source patch for the uploaded BarberBook project. It does not include `.env`, database files, uploads, private payment images, `node_modules`, or build output.

## Included

- Owner profile: name, account email (read-only), mobile, designation, language, avatar URL, account creation date and password change.
- Business identity: name, category/industry (read-only from the existing business setup), description, logo/cover URLs, currency, GSTIN, registration number and established year.
- Address: street, locality, city, state, country, postal code and Google Maps URL.
- Weekly business hours with closed toggles and one optional break per day.
- Social links and gallery image URLs.
- Existing branch summary and links back to the existing service/branch modules.
- Profile completion score and missing-field checklist.
- Tenant-scoped owner APIs and public shop profile enrichment.
- Additive PostgreSQL migration.

## Apply on Windows

1. Extract this ZIP into the project root `D:\BarberBook-Prolate1\BarberBook-Pro`.
2. Open PowerShell in that project folder.
3. Run:

   ```powershell
   Set-Location "D:\BarberBook-Prolate1\BarberBook-Pro"
   .\Apply-OwnerBusinessProfilePatch.ps1
   ```

The installer creates timestamped backups of every existing file it will replace under `.deploy-backups\owner-business-profile-<timestamp>` before copying the patch.

## Database migration

First take a PostgreSQL backup. Then run:

```powershell
node .\scripts\apply-owner-business-profile-migration.mjs
```

The runner uses the project's existing `DATABASE_URL` from `.env` via the existing dotenv configuration. The migration is additive and uses `IF NOT EXISTS`; it does not drop or truncate records.

## Build and verify

```powershell
npm run build
node --check .\server\routes\owner\profile.js
node --check .\server\app.js
node --check .\server\routes\public.js
```

Then sign in at `/owner`, open **Owner & Business Profile**, save the profile, and verify the public page at `/shop/<your-business-slug>`.

## Important scope notes

- This patch uses secure image URLs for owner avatar, logo, cover and gallery. It does **not** add binary file upload/storage because the uploaded project does not expose a clearly reusable business-image upload/storage service. No image binaries are stored in PostgreSQL.
- Existing services and branches remain managed by their existing modules; this profile page shows the branches and directs service edits to the existing Services section.
- Email identity is read-only. Password changes verify the current password and hash the new password with bcrypt.
- The production Vite build could not be run in the patch-generation environment because dependencies were not installed (`vite: not found`). Run `npm ci` and `npm run build` on the Windows project after applying the patch.
