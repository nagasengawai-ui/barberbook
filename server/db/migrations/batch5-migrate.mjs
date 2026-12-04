import 'dotenv/config';
import fs from 'node:fs';
import { query, closeDatabase } from '../index.js';

try {
  const sql = fs.readFileSync(
    new URL('../schemas/batch5-schema.sql', import.meta.url),
    'utf8'
  );

  const statements = sql
    .split(';')
    .map(s => s.trim())
    .filter(Boolean);

  for (let i = 0; i < statements.length; i++) {
    await query(statements[i]);
    console.log(`Batch 5 migration ${i + 1}/${statements.length}`);
  }

  console.log('Batch 5 migration successful.');
} catch (error) {
  console.error('Migration failed:', error.message);
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
