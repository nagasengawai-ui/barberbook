import { query, closeDatabase } from '../server/db/index.js';

try {
  for (const table of ['tenants', 'services', 'bookings', 'customer_reviews']) {
    console.log(`\n========== ${table.toUpperCase()} COLUMNS ==========`);

    const result = await query(`
      SELECT column_name, data_type, is_nullable
      FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = $1
      ORDER BY ordinal_position
    `, [table]);

    console.table(result.rows);
  }

  console.log('\n========== BOOKING STATUS VALUES ==========');
  const bookingStatuses = await query(`
    SELECT status, COUNT(*)::int AS total
    FROM bookings
    GROUP BY status
    ORDER BY status
  `);
  console.table(bookingStatuses.rows);

  console.log('\n========== REVIEW STATUS VALUES ==========');
  const reviewStatuses = await query(`
    SELECT status, COUNT(*)::int AS total
    FROM customer_reviews
    GROUP BY status
    ORDER BY status
  `);
  console.table(reviewStatuses.rows);

  console.log('\n========== RELEVANT CONSTRAINTS ==========');
  const constraints = await query(`
    SELECT
      tc.table_name,
      tc.constraint_name,
      tc.constraint_type,
      pg_get_constraintdef(c.oid) AS definition
    FROM information_schema.table_constraints tc
    JOIN pg_constraint c
      ON c.conname = tc.constraint_name
    JOIN pg_class t
      ON t.oid = c.conrelid
    WHERE tc.table_schema = 'public'
      AND tc.table_name IN ('bookings', 'customer_reviews', 'customer_favorites')
    ORDER BY tc.table_name, tc.constraint_type, tc.constraint_name
  `);
  console.table(constraints.rows);

} catch (error) {
  console.error('Diagnostic failed:', error);
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
