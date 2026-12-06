import { checkDatabase, closeDatabase } from '../server/db/index.js';

try {
    console.log('Testing PostgreSQL connection...');

    const result = await checkDatabase();

    console.log('DATABASE CONNECTION: SUCCESS');
    console.log('Database:', result.database);
    console.log('Server time:', result.server_time);
    console.log('PostgreSQL version:', result.version);

} catch (error) {
    console.error('DATABASE CONNECTION: FAILED');
    console.error('Error:', error.message);
    console.error('Code:', error.code || 'N/A');
    console.error('Detail:', error.detail || 'N/A');

} finally {
    await closeDatabase();
}
