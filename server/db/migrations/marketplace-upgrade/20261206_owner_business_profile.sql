-- Additive owner and public business profile metadata. Safe on both fresh
-- databases and databases where the earlier marketplace-upgrade profile table exists.
CREATE TABLE IF NOT EXISTS owner_profile_details (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  avatar_url TEXT,
  designation VARCHAR(120),
  preferred_language VARCHAR(40) NOT NULL DEFAULT 'English',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_owner_profile_details_tenant ON owner_profile_details(tenant_id);

CREATE TABLE IF NOT EXISTS business_public_profiles (
  tenant_id UUID PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  cover_url TEXT,
  website_url TEXT,
  business_email VARCHAR(180),
  whatsapp_number VARCHAR(30),
  gstin VARCHAR(15),
  registration_number VARCHAR(100),
  established_year INTEGER,
  locality VARCHAR(160),
  city VARCHAR(100),
  state VARCHAR(100),
  country VARCHAR(100) NOT NULL DEFAULT 'India',
  postal_code VARCHAR(20),
  maps_url TEXT,
  instagram_url TEXT,
  facebook_url TEXT,
  youtube_url TEXT,
  linkedin_url TEXT,
  x_url TEXT,
  business_hours JSONB NOT NULL DEFAULT '{}'::jsonb,
  gallery JSONB NOT NULL DEFAULT '[]'::jsonb,
  profile_visibility BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Upgrade columns when the table was created by an earlier phase-2 script.
ALTER TABLE business_public_profiles ADD COLUMN IF NOT EXISTS cover_url TEXT;
ALTER TABLE business_public_profiles ADD COLUMN IF NOT EXISTS website_url TEXT;
ALTER TABLE business_public_profiles ADD COLUMN IF NOT EXISTS business_email VARCHAR(180);
ALTER TABLE business_public_profiles ADD COLUMN IF NOT EXISTS whatsapp_number VARCHAR(30);
ALTER TABLE business_public_profiles ADD COLUMN IF NOT EXISTS gstin VARCHAR(15);
ALTER TABLE business_public_profiles ADD COLUMN IF NOT EXISTS registration_number VARCHAR(100);
ALTER TABLE business_public_profiles ADD COLUMN IF NOT EXISTS established_year INTEGER;
ALTER TABLE business_public_profiles ADD COLUMN IF NOT EXISTS locality VARCHAR(160);
ALTER TABLE business_public_profiles ADD COLUMN IF NOT EXISTS city VARCHAR(100);
ALTER TABLE business_public_profiles ADD COLUMN IF NOT EXISTS state VARCHAR(100);
ALTER TABLE business_public_profiles ADD COLUMN IF NOT EXISTS country VARCHAR(100) NOT NULL DEFAULT 'India';
ALTER TABLE business_public_profiles ADD COLUMN IF NOT EXISTS postal_code VARCHAR(20);
ALTER TABLE business_public_profiles ADD COLUMN IF NOT EXISTS maps_url TEXT;
ALTER TABLE business_public_profiles ADD COLUMN IF NOT EXISTS instagram_url TEXT;
ALTER TABLE business_public_profiles ADD COLUMN IF NOT EXISTS facebook_url TEXT;
ALTER TABLE business_public_profiles ADD COLUMN IF NOT EXISTS youtube_url TEXT;
ALTER TABLE business_public_profiles ADD COLUMN IF NOT EXISTS linkedin_url TEXT;
ALTER TABLE business_public_profiles ADD COLUMN IF NOT EXISTS x_url TEXT;
ALTER TABLE business_public_profiles ADD COLUMN IF NOT EXISTS business_hours JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE business_public_profiles ADD COLUMN IF NOT EXISTS gallery JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE business_public_profiles ADD COLUMN IF NOT EXISTS profile_visibility BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE business_public_profiles ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_business_public_profiles_visibility
  ON business_public_profiles(profile_visibility);
