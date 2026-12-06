$ErrorActionPreference = "Stop"
if (!(Test-Path "package.json")) { throw "Run from BarberBook project root." }
$stamp=Get-Date -Format "yyyyMMdd-HHmmss"; New-Item -ItemType Directory -Force ".deploy-backups\phase3-$stamp" | Out-Null
New-Item -ItemType Directory -Force "server\db\migrations\marketplace-upgrade" | Out-Null
@'
-- Phase 3: engagement foundation.
-- Customer identity must be linked to a verified customer account before enabling mutations.
CREATE TABLE IF NOT EXISTS customer_favorites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(customer_id, tenant_id)
);
CREATE INDEX IF NOT EXISTS idx_customer_favorites_customer ON customer_favorites(customer_id, created_at DESC);

CREATE TABLE IF NOT EXISTS business_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL,
  booking_id UUID,
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  review_text TEXT,
  owner_reply TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','published','hidden','rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(customer_id, booking_id)
);
CREATE INDEX IF NOT EXISTS idx_business_reviews_public ON business_reviews(tenant_id, status, created_at DESC);
'@ | Set-Content "server\db\migrations\marketplace-upgrade\phase3-customer-engagement.sql" -Encoding UTF8

@'
import { query } from '../db/index.js';
import { asyncRoute } from '../middleware/asyncRoute.js';
import { publicLimiter } from '../middleware/rateLimiters.js';

export function registerEngagementPublicRoutes(app) {
  app.get('/api/marketplace/businesses/:slug/reviews', publicLimiter, asyncRoute(async (req,res)=>{
    const result=await query(`
      SELECT r.id,r.rating,r.review_text,r.owner_reply,r.created_at
      FROM business_reviews r JOIN tenants t ON t.id=r.tenant_id
      WHERE t.slug=$1 AND t.status='active' AND r.status='published'
      ORDER BY r.created_at DESC LIMIT 50
    `,[req.params.slug]);
    res.json({reviews:result.rows});
  }));
}
'@ | Set-Content "server\routes\engagementPublic.js" -Encoding UTF8

$app=Get-Content "server\app.js" -Raw
if (!$app.Contains("registerEngagementPublicRoutes")) {
  $anchor="import { registerPublicRoutes } from './routes/public.js';"
  if (!$app.Contains($anchor)) { throw "Public routes import anchor missing; run phase 1 first." }
  $app=$app.Replace($anchor,$anchor+"`r`nimport { registerEngagementPublicRoutes } from './routes/engagementPublic.js';")
  $anchor2="registerMarketplaceRoutes(app);"
  if (!$app.Contains($anchor2)) { throw "Marketplace route registration missing; run phase 1 first." }
  $app=$app.Replace($anchor2,$anchor2+"`r`n  registerEngagementPublicRoutes(app);")
  Set-Content "server\app.js" $app -Encoding UTF8
}
Write-Host "Phase 3 schema and public reviews endpoint installed. Do not enable favorite/review writes until customer authentication and booking ownership checks are wired." -ForegroundColor Yellow
