
CREATE TABLE IF NOT EXISTS shop_queues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  queue_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status VARCHAR(20) NOT NULL DEFAULT 'open'
    CHECK (status IN ('open','paused','closed')),
  capacity INTEGER NOT NULL DEFAULT 100 CHECK (capacity BETWEEN 1 AND 2000),
  qr_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  allow_public_join BOOLEAN NOT NULL DEFAULT TRUE,
  next_sequence INTEGER NOT NULL DEFAULT 1 CHECK (next_sequence > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, queue_date)
);
CREATE TABLE IF NOT EXISTS queue_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  queue_id UUID NOT NULL REFERENCES shop_queues(id) ON DELETE CASCADE,
  sequence_number INTEGER NOT NULL,
  token VARCHAR(24) NOT NULL,
  tracking_token_hash CHAR(64) NOT NULL,
  customer_name VARCHAR(180),
  customer_phone VARCHAR(30),
  service_id UUID,
  service_name VARCHAR(180) NOT NULL,
  duration_minutes INTEGER NOT NULL DEFAULT 30 CHECK (duration_minutes BETWEEN 1 AND 600),
  preference_type VARCHAR(20) NOT NULL DEFAULT 'any'
    CHECK (preference_type IN ('any','preferred')),
  preferred_staff_id UUID,
  assigned_staff_id UUID,
  status VARCHAR(20) NOT NULL DEFAULT 'waiting'
    CHECK (status IN ('waiting','called','in_service','completed','skipped','no_show','cancelled','left')),
  entry_source VARCHAR(20) NOT NULL DEFAULT 'manual'
    CHECK (entry_source IN ('manual','qr','online')),
  notes VARCHAR(500),
  called_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  estimated_wait_minutes INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (queue_id, sequence_number),
  UNIQUE (tenant_id, tracking_token_hash)
);
CREATE INDEX IF NOT EXISTS idx_queue_entries_waiting
  ON queue_entries(queue_id, sequence_number)
  WHERE status='waiting';
CREATE INDEX IF NOT EXISTS idx_queue_entries_active_staff
  ON queue_entries(tenant_id, assigned_staff_id)
  WHERE status IN ('called','in_service');
CREATE INDEX IF NOT EXISTS idx_queue_entries_tenant_day
  ON queue_entries(tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_shop_queues_tenant_day
  ON shop_queues(tenant_id, queue_date DESC);
CREATE TABLE IF NOT EXISTS queue_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  queue_entry_id UUID NOT NULL REFERENCES queue_entries(id) ON DELETE CASCADE,
  actor_user_id UUID,
  event_type VARCHAR(40) NOT NULL,
  from_status VARCHAR(20),
  to_status VARCHAR(20),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_queue_events_entry ON queue_events(queue_entry_id, created_at DESC);
