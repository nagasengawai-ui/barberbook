CREATE TABLE IF NOT EXISTS loyalty_rewards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  name VARCHAR(120) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  points_cost INTEGER NOT NULL CHECK (points_cost > 0),
  reward_type VARCHAR(20) NOT NULL DEFAULT 'custom'
    CHECK (reward_type IN ('discount', 'service', 'product', 'custom')),
  reward_value NUMERIC(12,2),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_loyalty_rewards_tenant
ON loyalty_rewards (tenant_id, is_active, points_cost);

CREATE TABLE IF NOT EXISTS loyalty_redemptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  reward_id UUID NOT NULL REFERENCES loyalty_rewards(id),
  customer_phone VARCHAR(30) NOT NULL,
  points_spent INTEGER NOT NULL CHECK (points_spent > 0),
  status VARCHAR(20) NOT NULL DEFAULT 'completed',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_loyalty_redemptions_tenant
ON loyalty_redemptions (tenant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_loyalty_redemptions_customer
ON loyalty_redemptions (tenant_id, customer_phone, created_at DESC);