$ErrorActionPreference = "Stop"
if (!(Test-Path "package.json")) { throw "Run from BarberBook project root." }
$stamp=Get-Date -Format "yyyyMMdd-HHmmss"; New-Item -ItemType Directory -Force ".deploy-backups\phase4-$stamp" | Out-Null
New-Item -ItemType Directory -Force "server\db\migrations\marketplace-upgrade" | Out-Null
@'
-- Phase 4: trust, moderation and sponsored placement foundation.
ALTER TABLE business_public_profiles
  ADD COLUMN IF NOT EXISTS verification_submitted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS verification_notes TEXT,
  ADD COLUMN IF NOT EXISTS featured_until TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS featured_priority INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS business_verification_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  submitted_by UUID,
  document_references JSONB NOT NULL DEFAULT '[]'::jsonb,
  business_registration_name VARCHAR(220),
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','needs_information')),
  reviewer_notes TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_verification_queue ON business_verification_requests(status, created_at);

CREATE TABLE IF NOT EXISTS marketplace_promotions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  title VARCHAR(160) NOT NULL,
  description TEXT,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','paused','ended')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (ends_at > starts_at)
);
CREATE INDEX IF NOT EXISTS idx_marketplace_promotions_active ON marketplace_promotions(status, starts_at, ends_at);
'@ | Set-Content "server\db\migrations\marketplace-upgrade\phase4-growth.sql" -Encoding UTF8
Write-Host "Phase 4 trust and promotion schema installed. Admin review UI, payment capture, promotion billing and moderation workflows remain to be connected before selling featured placement." -ForegroundColor Green
