CREATE TABLE IF NOT EXISTS marketplace_customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL,
  email VARCHAR(255) NOT NULL,
  password_hash TEXT NOT NULL,
  phone VARCHAR(30),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  email_verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT marketplace_customers_name_check
    CHECK (LENGTH(TRIM(name)) BETWEEN 2 AND 120),
  CONSTRAINT marketplace_customers_email_check
    CHECK (email = LOWER(TRIM(email)))
);

CREATE UNIQUE INDEX IF NOT EXISTS
  idx_marketplace_customers_email_unique
ON marketplace_customers (LOWER(email));

ALTER TABLE bookings
ADD COLUMN IF NOT EXISTS customer_id UUID
REFERENCES marketplace_customers(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS
  idx_bookings_customer_history
ON bookings(customer_id, booking_date DESC, booking_time DESC)
WHERE customer_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS customer_favorites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL
    REFERENCES marketplace_customers(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL
    REFERENCES tenants(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT customer_favorites_customer_tenant_unique
    UNIQUE(customer_id, tenant_id)
);

CREATE INDEX IF NOT EXISTS
  idx_customer_favorites_customer
ON customer_favorites(customer_id, created_at DESC);

CREATE TABLE IF NOT EXISTS customer_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL
    REFERENCES marketplace_customers(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL
    REFERENCES tenants(id) ON DELETE CASCADE,
  booking_id UUID NOT NULL UNIQUE
    REFERENCES bookings(id) ON DELETE CASCADE,
  rating SMALLINT NOT NULL,
  title VARCHAR(160),
  comment TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT customer_reviews_rating_check
    CHECK (rating BETWEEN 1 AND 5),
  CONSTRAINT customer_reviews_status_check
    CHECK (status IN ('pending', 'approved', 'rejected'))
);

CREATE INDEX IF NOT EXISTS
  idx_customer_reviews_business_status
ON customer_reviews(tenant_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS
  idx_customer_reviews_customer
ON customer_reviews(customer_id, created_at DESC);
