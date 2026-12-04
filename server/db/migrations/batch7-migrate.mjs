import 'dotenv/config';
import fs from 'node:fs';
import pg from 'pg';

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
  connectionTimeoutMillis: 15000
});

try {
  const sql = fs.readFileSync(
    new URL('../schemas/batch7-schema.sql', import.meta.url),
    'utf8'
  );

  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await client.query(sql);
    await client.query('COMMIT');
    console.log('Batch 7 migration completed successfully.');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
} catch (error) {
  console.error('Batch 7 migration failed:', error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
