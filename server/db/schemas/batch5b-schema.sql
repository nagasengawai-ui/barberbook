ALTER TABLE pos_invoices
  ADD COLUMN IF NOT EXISTS tax_breakdown JSONB,
  ADD COLUMN IF NOT EXISTS tax_mode VARCHAR(20),
  ADD COLUMN IF NOT EXISTS gst_rate NUMERIC(7,3),
  ADD COLUMN IF NOT EXISTS hsn_sac VARCHAR(30),
  ADD COLUMN IF NOT EXISTS seller_legal_name VARCHAR(200),
  ADD COLUMN IF NOT EXISTS seller_address TEXT,
  ADD COLUMN IF NOT EXISTS seller_state_code VARCHAR(2);

CREATE INDEX IF NOT EXISTS idx_pos_invoices_gstin
  ON pos_invoices(tenant_id, seller_gstin, created_at DESC);
