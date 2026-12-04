CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Universal business profile for every tenant
CREATE TABLE IF NOT EXISTS business_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL UNIQUE REFERENCES tenants(id) ON DELETE CASCADE,
    business_type VARCHAR(60) NOT NULL DEFAULT 'barber',
    industry VARCHAR(80) NOT NULL DEFAULT 'personal_care',
    display_name VARCHAR(180),
    description TEXT,
    timezone VARCHAR(80) NOT NULL DEFAULT 'Asia/Kolkata',
    currency VARCHAR(3) NOT NULL DEFAULT 'INR',
    booking_mode VARCHAR(30) NOT NULL DEFAULT 'instant',
    booking_settings JSONB NOT NULL DEFAULT '{}'::jsonb,
    custom_fields JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Multiple business locations
CREATE TABLE IF NOT EXISTS business_branches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name VARCHAR(160) NOT NULL,
    code VARCHAR(30),
    phone VARCHAR(30),
    email VARCHAR(180),
    address TEXT,
    city VARCHAR(100),
    state VARCHAR(100),
    postal_code VARCHAR(20),
    country VARCHAR(2) NOT NULL DEFAULT 'IN',
    timezone VARCHAR(80) NOT NULL DEFAULT 'Asia/Kolkata',
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    settings JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, code)
);

-- Rooms, chairs, equipment, vehicles, consultation cabins etc.
CREATE TABLE IF NOT EXISTS business_resources (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID REFERENCES business_branches(id) ON DELETE SET NULL,
    name VARCHAR(160) NOT NULL,
    resource_type VARCHAR(60) NOT NULL DEFAULT 'room',
    description TEXT,
    capacity INTEGER NOT NULL DEFAULT 1 CHECK (capacity > 0),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    availability JSONB NOT NULL DEFAULT '{}'::jsonb,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Which staff members can perform which services
CREATE TABLE IF NOT EXISTS staff_services (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    staff_id UUID NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
    service_id UUID NOT NULL REFERENCES services(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, staff_id, service_id)
);

-- Which resources are required by a service
CREATE TABLE IF NOT EXISTS service_resources (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    service_id UUID NOT NULL REFERENCES services(id) ON DELETE CASCADE,
    resource_id UUID NOT NULL REFERENCES business_resources(id) ON DELETE CASCADE,
    quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, service_id, resource_id)
);

-- Additive appointment compatibility fields
ALTER TABLE bookings
    ADD COLUMN IF NOT EXISTS branch_id UUID REFERENCES business_branches(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS resource_id UUID REFERENCES business_resources(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS staff_id UUID REFERENCES staff(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS appointment_end_time TIME,
    ADD COLUMN IF NOT EXISTS buffer_minutes INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS booking_source VARCHAR(30) NOT NULL DEFAULT 'public',
    ADD COLUMN IF NOT EXISTS custom_answers JSONB NOT NULL DEFAULT '{}'::jsonb;

-- Indexes
CREATE INDEX IF NOT EXISTS idx_business_branches_tenant
    ON business_branches(tenant_id);

CREATE INDEX IF NOT EXISTS idx_business_resources_tenant
    ON business_resources(tenant_id, branch_id, active);

CREATE INDEX IF NOT EXISTS idx_staff_services_staff
    ON staff_services(tenant_id, staff_id);

CREATE INDEX IF NOT EXISTS idx_staff_services_service
    ON staff_services(tenant_id, service_id);

CREATE INDEX IF NOT EXISTS idx_service_resources_service
    ON service_resources(tenant_id, service_id);

CREATE INDEX IF NOT EXISTS idx_bookings_branch_date
    ON bookings(tenant_id, branch_id, booking_date);

CREATE INDEX IF NOT EXISTS idx_bookings_resource_date
    ON bookings(tenant_id, resource_id, booking_date);

CREATE INDEX IF NOT EXISTS idx_bookings_staff_date
    ON bookings(tenant_id, staff_id, booking_date);
