import { query, closeDatabase } from '../server/db/index.js';

try {
  const columns = await query(`
    SELECT table_name, column_name, data_type, is_nullable
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name IN (
        'tenants',
        'business_public_profiles',
        'business_profiles',
        'business_branches',
        'shop_settings'
      )
    ORDER BY table_name, ordinal_position
  `);

  console.log('\n===== TABLE COLUMNS =====');
  console.table(columns.rows);

  const constraints = await query(`
    SELECT
      tc.table_name,
      tc.constraint_type,
      tc.constraint_name,
      kcu.column_name,
      ccu.table_name AS referenced_table,
      ccu.column_name AS referenced_column
    FROM information_schema.table_constraints tc
    LEFT JOIN information_schema.key_column_usage kcu
      ON tc.constraint_name = kcu.constraint_name
      AND tc.constraint_schema = kcu.constraint_schema
    LEFT JOIN information_schema.constraint_column_usage ccu
      ON tc.constraint_name = ccu.constraint_name
      AND tc.constraint_schema = ccu.constraint_schema
    WHERE tc.table_schema = 'public'
      AND tc.table_name IN (
        'tenants',
        'business_public_profiles',
        'business_profiles',
        'business_branches',
        'shop_settings'
      )
    ORDER BY tc.table_name, tc.constraint_type, tc.constraint_name
  `);

  console.log('\n===== TABLE CONSTRAINTS / RELATIONSHIPS =====');
  console.table(constraints.rows);

} catch (error) {
  console.error('INSPECTION FAILED:', error.message);
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
