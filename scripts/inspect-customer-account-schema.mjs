import { query, closeDatabase } from '../server/db/index.js';

try {
  for (const table of ['bookings', 'customer_reviews', 'customer_favorites']) {
    const result = await query(`
      SELECT column_name, data_type, is_nullable
      FROM information_schema.columns
      WHERE table_schema = current_schema()
        AND table_name = $1
      ORDER BY ordinal_position
    `, [table]);

    console.log('\nTABLE:', table);
    console.table(result.rows);
  }

  const indexes = await query(`
    SELECT tablename, indexname, indexdef
    FROM pg_indexes
    WHERE schemaname = current_schema()
      AND tablename IN ('bookings', 'customer_reviews', 'customer_favorites')
    ORDER BY tablename, indexname
  `);

  console.log('\nRELEVANT INDEXES');
  console.table(indexes.rows);
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await closeDatabase();
}

