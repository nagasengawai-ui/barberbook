import { query, closeDatabase } from '../server/db/index.js';

try {
    const result = await query(`
        SELECT
            table_name
        FROM information_schema.tables
        WHERE table_schema = 'public'
          AND (
              table_name ILIKE '%customer%'
              OR table_name ILIKE '%session%'
          )
        ORDER BY table_name
    `);

    console.log('\n========== MARKETPLACE TABLES ==========');

    for (const row of result.rows) {
        console.log(row.table_name);
    }

    console.log('\nTotal tables:', result.rows.length);

} catch (error) {
    console.error('DATABASE ERROR:', error.message);
} finally {
    await closeDatabase();
}
