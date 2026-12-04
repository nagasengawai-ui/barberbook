import 'dotenv/config';
import fs from 'node:fs';
import pg from 'pg';

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

const client = await pool.connect();

try {
  const sql = fs.readFileSync(
    new URL('../schemas/batch8-schema.sql', import.meta.url),
    'utf8'
  );

  await client.query('BEGIN');
  await client.query(sql);
  await client.query('COMMIT');

  console.log('Batch 8 migration completed successfully.');
} catch (error) {
  await client.query('ROLLBACK');
  console.error('Batch 8 migration failed:', error.message);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}