
import 'dotenv/config';
import pg from 'pg';

const { Pool } = pg;
pg.types.setTypeParser(1082, (value) => value); // keep DATE as YYYY-MM-DD

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is missing from .env');
}

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,

  // Production TLS configuration.
  // In production, certificate verification is enabled by default.
  // DATABASE_SSL=disable is intended only for local development.
  ssl: ['false', 'disable', '0'].includes(
    String(process.env.DATABASE_SSL || '').toLowerCase()
  ) ? false : {
    rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== undefined
      ? process.env.DB_SSL_REJECT_UNAUTHORIZED === 'true'
      : process.env.NODE_ENV === 'production',
    ...(process.env.DATABASE_SSL_CA
      ? { ca: process.env.DATABASE_SSL_CA.replace(/\\n/g, '\n') }
      : {})
  },

  max: Number(process.env.DB_POOL_MAX || 10),
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 15000,
  statement_timeout: 15000,
  application_name: 'BarberBook-SaaS'
});

pool.on('error', (error) => {
  console.error('Unexpected PostgreSQL pool error:', error.message);
});

export async function query(text, params = []) {
  return pool.query(text, params);
}

export async function getClient() {
  return pool.connect();
}

export async function transaction(callback) {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      console.error('Transaction rollback failed:', rollbackError.message);
    }

    throw error;
  } finally {
    client.release();
  }
}

export async function checkDatabase() {
  const result = await query(`
    SELECT
      current_database() AS database,
      NOW() AS server_time,
      version() AS version
  `);

  return result.rows[0];
}

export async function closeDatabase() {
  await pool.end();
}
