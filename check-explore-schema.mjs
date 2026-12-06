import 'dotenv/config';
import { query, closeDatabase } from './server/db/index.js';

try {
  const result = await query(`
    SELECT
      table_name,
      column_name,
      data_type
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name IN (
        'owner_profile_details',
        'business_public_profiles',
        'customer_reviews',
        'users',
        'business_branches'
      )
    ORDER BY table_name, ordinal_position
  `);

  console.table(result.rows);
} catch (error) {
  console.error('SCHEMA CHECK FAILED:', error.message);
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
