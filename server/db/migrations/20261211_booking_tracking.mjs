import 'dotenv/config';
import fs from 'node:fs';
import pg from 'pg';

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is missing');
}

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: ['false', 'disable', '0'].includes(
    String(process.env.DATABASE_SSL || '').toLowerCase()
  )
    ? false
    : {
        rejectUnauthorized:
          process.env.DB_SSL_REJECT_UNAUTHORIZED !== undefined
            ? process.env.DB_SSL_REJECT_UNAUTHORIZED === 'true'
            : process.env.NODE_ENV === 'production'
      },
  connectionTimeoutMillis: 15000
});

const client = await pool.connect();

try {
  const sql = fs.readFileSync(
    new URL('./20261211_booking_tracking.sql', import.meta.url),
    'utf8'
  );

  await client.query('BEGIN');
  for (const statement of sql.split(";").map(part => part.trim()).filter(Boolean)) {
    await client.query(statement);
  }
  await client.query('COMMIT');

  console.log('Booking Tracking migration completed.');
} catch (error) {
  await client.query('ROLLBACK');
  console.error('Booking Tracking migration failed:', error.message);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
