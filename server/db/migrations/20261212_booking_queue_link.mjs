import 'dotenv/config';
import fs from 'node:fs';
import pg from 'pg';

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL missing');

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED === 'true' },
  connectionTimeoutMillis: 15000
});

const client = await pool.connect();

try {
  const tables = await client.query(`
    SELECT
      to_regclass('public.bookings') IS NOT NULL AS bookings_exists,
      to_regclass('public.queue_entries') IS NOT NULL AS queue_entries_exists
  `);

  if (!tables.rows[0].bookings_exists || !tables.rows[0].queue_entries_exists) {
    throw new Error('Required tables missing.');
  }

  const existing = await client.query(`
    SELECT
      EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema='public'
          AND table_name='queue_entries'
          AND column_name='booking_id'
          AND data_type='uuid'
      ) AS column_exists,
      EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid='public.queue_entries'::regclass
          AND conname='queue_entries_booking_id_fkey'
          AND contype='f'
      ) AS foreign_key_exists,
      to_regclass('public.idx_queue_entries_booking_id') IS NOT NULL AS index_exists
  `);

  const state = existing.rows[0];

  if (state.column_exists && state.foreign_key_exists && state.index_exists) {
    console.log('Migration already applied. No changes needed.');
  } else if (state.column_exists) {
    throw new Error('Partial or unexpected migration detected. Manual inspection required.');
  } else {
    await client.query('BEGIN');
    await client.query(`SET LOCAL lock_timeout = '10s'`);
    await client.query(`SET LOCAL statement_timeout = '120s'`);

    const sql = fs.readFileSync(
      new URL('./20261212_booking_queue_link.sql', import.meta.url),
      'utf8'
    );

    for (const statement of sql.split(";").map(part => part.trim()).filter(Boolean)) {
    await client.query(statement);
  }

    const verify = await client.query(`
      SELECT
        EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema='public'
            AND table_name='queue_entries'
            AND column_name='booking_id'
            AND data_type='uuid'
        ) AS column_exists,
        EXISTS (
          SELECT 1 FROM pg_constraint
          WHERE conrelid='public.queue_entries'::regclass
            AND conname='queue_entries_booking_id_fkey'
            AND contype='f'
        ) AS foreign_key_exists,
        to_regclass('public.idx_queue_entries_booking_id') IS NOT NULL AS index_exists
    `);

    const result = verify.rows[0];

    if (!result.column_exists || !result.foreign_key_exists || !result.index_exists) {
      throw new Error('Migration verification failed.');
    }

    await client.query('COMMIT');
    console.log('SUCCESS: Booking-to-queue migration applied and verified.');
  }
} catch (error) {
  try { await client.query('ROLLBACK'); } catch {}
  console.error('MIGRATION FAILED:', error.message);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
