import 'dotenv/config';
import fs from 'node:fs';
import pg from 'pg';

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is missing');
}

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized:
      process.env.DB_SSL_REJECT_UNAUTHORIZED === 'true'
  },
  connectionTimeoutMillis: 15000
});

const required = [
  'shop_queues_tenant_id_id_key',
  'queue_entries_tenant_id_id_key',
  'queue_entries_tenant_queue_fk',
  'queue_events_tenant_entry_fk'
];

const client = await pool.connect();

try {
  const existing = await client.query(`
    SELECT conname
    FROM pg_constraint
    WHERE conname = ANY($1::text[])
  `, [required]);

  if (existing.rowCount === required.length) {
    console.log('Migration already applied. No changes made.');
    process.exitCode = 0;
  } else if (existing.rowCount > 0) {
    throw new Error(
      'Partial migration detected. Manual inspection required.'
    );
  } else {
    const integrity = await client.query(`
      SELECT
        (SELECT COUNT(*)
         FROM queue_entries e
         LEFT JOIN shop_queues q ON q.id=e.queue_id
         WHERE q.id IS NULL OR q.tenant_id<>e.tenant_id) AS entry_mismatches,
        (SELECT COUNT(*)
         FROM queue_events ev
         LEFT JOIN queue_entries e ON e.id=ev.queue_entry_id
         WHERE e.id IS NULL OR e.tenant_id<>ev.tenant_id) AS event_mismatches
    `);

    const result = integrity.rows[0];

    if (
      Number(result.entry_mismatches) !== 0 ||
      Number(result.event_mismatches) !== 0
    ) {
      throw new Error('Tenant integrity check failed. Migration stopped.');
    }

    await client.query('BEGIN');
    await client.query(`SET LOCAL lock_timeout = '10s'`);
    await client.query(`SET LOCAL statement_timeout = '120s'`);

    const sql = fs.readFileSync(
      new URL('./20261212_queue_tenant_integrity.sql', import.meta.url),
      'utf8'
    );

    await client.query(sql);
    await client.query('COMMIT');

    console.log('Smart Queue tenant integrity migration completed.');
  }
} catch (error) {
  try {
    await client.query('ROLLBACK');
  } catch {}

  console.error('Migration failed:', {
    message: error.message,
    code: error.code,
    position: error.position,
    detail: error.detail,
    where: error.where,
    internalQuery: error.internalQuery
  });
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
