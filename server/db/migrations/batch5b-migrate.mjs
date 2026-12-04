import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { query, closeDatabase } from '../index.js';

try {
  const sql = await readFile(
    new URL('../schemas/batch5b-schema.sql', import.meta.url),
    'utf8'
  );

  const statements = sql
    .split(';')
    .map(s => s.trim())
    .filter(Boolean);

  console.log(`Running Batch 5B migration: ${statements.length} statements`);

  for (let i = 0; i < statements.length; i++) {
    await query(statements[i]);
    console.log(`Completed ${i + 1}/${statements.length}`);
  }

  console.log('Batch 5B GST migration successful.');
} catch (error) {
  console.error('Batch 5B migration failed:', error);
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
