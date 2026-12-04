import 'dotenv/config';
import fs from 'node:fs';
import { query, closeDatabase } from '../index.js';

try {
  const sql = fs.readFileSync(new URL('../schemas/batch3-schema.sql', import.meta.url), 'utf8');
  const statements = sql.split(';').map(s => s.trim()).filter(Boolean);

  console.log(`Running Batch 3 migration: ${statements.length} statements`);

  for (let i = 0; i < statements.length; i++) {
    await query(statements[i]);
    console.log(`Completed ${i + 1}/${statements.length}`);
  }

  console.log('Batch 3 migration successful.');
} catch (error) {
  console.error('Batch 3 migration failed:', error.message);
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
