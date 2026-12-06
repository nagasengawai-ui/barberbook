import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { query, closeDatabase } from '../server/db/index.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const sql = await fs.readFile(path.join(here, '../server/db/migrations/marketplace-upgrade/20261206_owner_business_profile.sql'), 'utf8');
try {
  await query(sql);
  console.log('Owner/business profile migration applied successfully.');
} catch (error) {
  console.error('Owner/business profile migration failed:', error.message);
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
