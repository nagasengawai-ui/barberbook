import { query, closeDatabase } from '../server/db/index.js';

try {
  const result = await query(`
    SELECT
      to_regclass('public.users') AS users_table,
      to_regclass('public.tenants') AS tenants_table,
      to_regclass('public.business_public_profiles') AS business_profiles_table,
      current_database() AS database_name
  `);

  console.log('\nDATABASE CHECK:', result.rows[0]);

} catch (error) {
  console.error('\nDATABASE CHECK FAILED:', error.message);
  process.exitCode = 1;

} finally {
  await closeDatabase();
}
