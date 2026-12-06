import { query, closeDatabase } from '../server/db/index.js';

try {
  const result = await query(`
    SELECT
      to_regclass('public.business_profiles') AS business_profiles,
      to_regclass('public.business_branches') AS business_branches,
      to_regclass('public.shop_settings') AS shop_settings,
      to_regclass('public.owner_profile_details') AS owner_profile_details
  `);

  console.log('\nEXISTING TABLES:', result.rows[0]);

  const columns = await query(`
    SELECT table_name, column_name, data_type
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name IN ('users', 'tenants')
    ORDER BY table_name, ordinal_position
  `);

  console.log('\nREQUIRED COLUMNS:');
  console.table(columns.rows);

} catch (error) {
  console.error('CHECK FAILED:', error.message);
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
