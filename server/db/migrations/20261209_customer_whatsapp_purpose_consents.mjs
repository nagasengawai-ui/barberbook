import 'dotenv/config';
import { transaction, closeDatabase } from '../index.js';

const statements = [
  `CREATE TABLE IF NOT EXISTS booking_whatsapp_consent_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    booking_id UUID NULL REFERENCES bookings(id) ON DELETE SET NULL,
    customer_phone VARCHAR(40) NOT NULL,
    channel VARCHAR(20) NOT NULL DEFAULT 'whatsapp',
    purpose VARCHAR(40) NOT NULL,
    consent_given BOOLEAN NOT NULL,
    consent_source VARCHAR(30) NOT NULL,
    consent_text TEXT NOT NULL,
    consent_version VARCHAR(30) NOT NULL,
    consent_at TIMESTAMPTZ NULL,
    withdrawn_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT booking_whatsapp_consent_channel_check
      CHECK (channel = 'whatsapp'),

    CONSTRAINT booking_whatsapp_consent_purpose_check
      CHECK (purpose IN ('transactional', 'post_visit_followup')),

    CONSTRAINT booking_whatsapp_consent_source_check
      CHECK (consent_source IN ('booking_form', 'owner_dashboard')),

    CONSTRAINT booking_whatsapp_consent_timestamps_check
      CHECK (
        (consent_given = TRUE AND consent_at IS NOT NULL)
        OR
        (consent_given = FALSE AND withdrawn_at IS NOT NULL)
      )
  )`,

  `CREATE INDEX IF NOT EXISTS
   idx_booking_whatsapp_consent_latest
   ON booking_whatsapp_consent_events
   (tenant_id, customer_phone, channel, purpose, created_at DESC)`
];

try {
  const appliedCount = await transaction(async (client) => {
    for (let i = 0; i < statements.length; i++) {
      await client.query(statements[i]);
    }

    return statements.length;
  });

  console.log(
    'Customer WhatsApp consent migration statements: ' +
    appliedCount + '/' + statements.length + ' PASS'
  );

  console.log('CUSTOMER WHATSAPP CONSENT MIGRATION: PASS');
} catch (error) {
  console.error('Migration failed; transaction rolled back:', error.message);
  process.exitCode = 1;
} finally {
  await closeDatabase();
}