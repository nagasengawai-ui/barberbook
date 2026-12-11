import { transaction, closeDatabase } from '../index.js';

const statements = [
  `
    CREATE TABLE IF NOT EXISTS tenant_whatsapp_connections (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

      tenant_id UUID NOT NULL
        REFERENCES tenants(id) ON DELETE CASCADE,

      waba_id VARCHAR(100) NOT NULL,
      phone_number_id VARCHAR(100) NOT NULL,

      encryption_version VARCHAR(10) NOT NULL,
      access_token_ciphertext TEXT NOT NULL,
      access_token_nonce VARCHAR(100) NOT NULL,
      access_token_auth_tag VARCHAR(100) NOT NULL,

      token_expires_at TIMESTAMPTZ NULL,

      connection_status VARCHAR(20) NOT NULL DEFAULT 'pending',

      connected_at TIMESTAMPTZ NULL,
      disconnected_at TIMESTAMPTZ NULL,
      last_verified_at TIMESTAMPTZ NULL,

      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

      CONSTRAINT tenant_whatsapp_connections_status_check
        CHECK (
          connection_status IN (
            'pending',
            'connected',
            'disconnected',
            'expired',
            'error'
          )
        ),

      CONSTRAINT tenant_whatsapp_connections_version_check
        CHECK (encryption_version = 'v1'),

      CONSTRAINT tenant_whatsapp_connections_tenant_unique
        UNIQUE (tenant_id),

      CONSTRAINT tenant_whatsapp_connections_phone_unique
        UNIQUE (phone_number_id)
    )
  `,
  `
    CREATE INDEX IF NOT EXISTS
      idx_tenant_whatsapp_connections_status
    ON tenant_whatsapp_connections (
      connection_status,
      token_expires_at
    )
  `
];

try {
  await transaction(async client => {
    for (const statement of statements) {
      await client.query(statement);
    }
  });

  console.log(
    'TENANT WHATSAPP CONNECTION MIGRATION: PASS'
  );
} catch (error) {
  console.error(
    'TENANT WHATSAPP CONNECTION MIGRATION: FAIL',
    error.message
  );
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
