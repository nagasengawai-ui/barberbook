import { query, closeDatabase } from '../server/db/index.js';

try {
    const result = await query(`
        SELECT table_name, column_name, data_type, is_nullable
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name IN (
            'marketplace_customers',
            'customer_profiles',
            'customer_favorites',
            'customer_reviews',
            'bookings'
          )
        ORDER BY table_name, ordinal_position
    `);

    for (const row of result.rows) {
        console.log(
            `${row.table_name}.${row.column_name} | ${row.data_type} | nullable=${row.is_nullable}`
        );
    }
} catch (error) {
    console.error('DATABASE ERROR:', error.message);
} finally {
    await closeDatabase();
}
