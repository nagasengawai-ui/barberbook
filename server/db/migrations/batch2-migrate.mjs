import { query, closeDatabase } from '../index.js';
import { readFileSync } from 'node:fs';

try {
  const sql = readFileSync(new URL('../schemas/batch2-schema.sql', import.meta.url), 'utf8');
  const statements = sql.split(';').map(s => s.trim()).filter(Boolean);

  console.log(`Running Batch 2 migration: ${statements.length} statements`);

  for (let i = 0; i < statements.length; i++) {
    await query(statements[i]);
    console.log(`Completed ${i + 1}/${statements.length}`);
  }

  console.log('Batch 2 database migration successful.');
} catch (error) {
  console.error('BATCH 2 MIGRATION FAILED:', error.message);
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
