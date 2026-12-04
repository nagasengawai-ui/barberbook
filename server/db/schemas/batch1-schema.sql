CREATE TABLE IF NOT EXISTS customer_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  phone VARCHAR(30) NOT NULL,
  customer_name VARCHAR(180),
  email VARCHAR(255),
  notes TEXT NOT NULL DEFAULT '',
  tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, phone)
);

CREATE TABLE IF NOT EXISTS customer_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  phone VARCHAR(30) NOT NULL,
  note TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customer_profiles_tenant
ON customer_profiles(tenant_id);

CREATE INDEX IF NOT EXISTS idx_customer_notes_tenant_phone
ON customer_notes(tenant_id, phone);

CREATE INDEX IF NOT EXISTS idx_bookings_tenant_date
ON bookings(tenant_id, booking_date);

CREATE INDEX IF NOT EXISTS idx_bookings_tenant_phone
ON bookings(tenant_id, phone);
