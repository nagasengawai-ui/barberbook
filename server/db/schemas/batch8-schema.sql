ALTER TABLE services
ADD COLUMN IF NOT EXISTS duration_minutes INTEGER NOT NULL DEFAULT 30;

ALTER TABLE services
ADD COLUMN IF NOT EXISTS buffer_minutes INTEGER NOT NULL DEFAULT 0;

ALTER TABLE services
ADD CONSTRAINT services_duration_minutes_check
CHECK (duration_minutes > 0)
NOT VALID;

ALTER TABLE services
ADD CONSTRAINT services_buffer_minutes_check
CHECK (buffer_minutes >= 0)
NOT VALID;

CREATE INDEX IF NOT EXISTS idx_bookings_tenant_date_time
ON bookings (tenant_id, booking_date, booking_time);