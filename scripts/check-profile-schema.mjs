import { query, closeDatabase } from '../server/db/index.js';

try {
  const result = await query(`
    SELECT table_name, column_name, data_type
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name IN (
        'business_profiles',
        'business_branches',
        'shop_settings'
      )
    ORDER BY table_name, ordinal_position
  `);

  console.log('\n===== EXISTING TABLE COLUMNS =====');
  console.table(result.rows);

  const indexes = await query(`
    SELECT tablename, indexname, indexdef
    FROM pg_indexes
    WHERE schemaname = 'public'
      AND tablename IN ('business_profiles', 'shop_settings')
    ORDER BY tablename, indexname
  `);

  console.log('\n===== EXISTING INDEXES =====');
  console.table(indexes.rows);

} catch (error) {
  console.error('SCHEMA CHECK FAILED:', error.message);
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
