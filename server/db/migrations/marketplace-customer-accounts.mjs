import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { transaction, closeDatabase } from '../index.js';

const sql = fs.readFileSync(
  fileURLToPath(new URL('./marketplace-customer-accounts.sql', import.meta.url)),
  'utf8'
);

const statements = sql
  .split(';')
  .map(statement => statement.trim())
  .filter(Boolean);

try {
  await transaction(async client => {
    for (let i = 0; i < statements.length; i++) {
      try {
        await client.query(statements[i]);
        console.log(`Statement ${i + 1}/${statements.length}: PASS`);
      } catch (error) {
        console.error(`Statement ${i + 1}/${statements.length}: FAILED`);
        console.error('SQL:', statements[i]);
        throw error;
      }
    }
  });

  console.log('\nMarketplace customer accounts migration: PASS');
} catch (error) {
  console.error('\nMarketplace customer accounts migration: FAILED');
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
