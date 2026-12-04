ALTER TABLE pos_invoices
  ADD COLUMN IF NOT EXISTS amount_refunded NUMERIC(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS seller_gstin VARCHAR(20),
  ADD COLUMN IF NOT EXISTS customer_gstin VARCHAR(20),
  ADD COLUMN IF NOT EXISTS place_of_supply VARCHAR(100),
  ADD COLUMN IF NOT EXISTS invoice_notes TEXT;

CREATE TABLE IF NOT EXISTS pos_refunds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  invoice_id UUID NOT NULL,
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  payment_method VARCHAR(40) NOT NULL,
  reason TEXT NOT NULL,
  reference TEXT,
  status VARCHAR(30) NOT NULL DEFAULT 'processed',
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pos_refunds_tenant
ON pos_refunds(tenant_id, created_at DESC);

CREATE TABLE IF NOT EXISTS cash_registers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  opening_cash NUMERIC(12,2) NOT NULL DEFAULT 0,
  expected_cash NUMERIC(12,2) NOT NULL DEFAULT 0,
  counted_cash NUMERIC(12,2),
  difference NUMERIC(12,2),
  status VARCHAR(20) NOT NULL DEFAULT 'open',
  opening_notes TEXT,
  closing_notes TEXT,
  opened_by TEXT,
  closed_by TEXT,
  opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_one_open_register_per_tenant
ON cash_registers(tenant_id) WHERE status = 'open';

CREATE TABLE IF NOT EXISTS cash_register_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  register_id UUID NOT NULL,
  movement_type VARCHAR(20) NOT NULL CHECK (movement_type IN ('cash_in','cash_out')),
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  reason TEXT NOT NULL,
  reference TEXT,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cash_movements_register
ON cash_register_movements(tenant_id, register_id, created_at);

CREATE INDEX IF NOT EXISTS idx_cash_registers_tenant
ON cash_registers(tenant_id, opened_at DESC);
