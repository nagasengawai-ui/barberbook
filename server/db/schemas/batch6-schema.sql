CREATE TABLE IF NOT EXISTS pos_invoice_sequences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  financial_year VARCHAR(5) NOT NULL,
  last_number BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, financial_year)
);

CREATE INDEX IF NOT EXISTS idx_pos_invoice_sequences_tenant
ON pos_invoice_sequences(tenant_id, financial_year);
