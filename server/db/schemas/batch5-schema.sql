ALTER TABLE pos_payments
ADD COLUMN IF NOT EXISTS register_id UUID;

ALTER TABLE pos_refunds
ADD COLUMN IF NOT EXISTS register_id UUID;

CREATE INDEX IF NOT EXISTS idx_pos_payments_register
ON pos_payments(tenant_id, register_id);

CREATE INDEX IF NOT EXISTS idx_pos_refunds_register
ON pos_refunds(tenant_id, register_id);

CREATE INDEX IF NOT EXISTS idx_cash_movements_register
ON cash_register_movements(tenant_id, register_id);

