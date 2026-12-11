import { transaction, closeDatabase } from '../index.js';

try {
  await transaction(async client => {
    await client.query(`
      ALTER TABLE booking_notification_settings
      ADD COLUMN IF NOT EXISTS followup_config
      JSONB NOT NULL DEFAULT '{}'::jsonb
    `);
  });

  console.log('BOOKING FOLLOW-UP CONFIG MIGRATION: PASS');
} catch (error) {
  console.error(
    'BOOKING FOLLOW-UP CONFIG MIGRATION: FAIL',
    error.message
  );
  process.exitCode = 1;
} finally {
  await closeDatabase();
}