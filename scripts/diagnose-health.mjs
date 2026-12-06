import { createApp } from '../server/app.js';
import { closeDatabase } from '../server/db/index.js';

const app = createApp();

const server = app.listen(4101, async () => {
    console.log('\n========== FRESH SERVER TEST ==========');

    try {
        const response = await fetch('http://localhost:4101/api/health');

        console.log('HTTP STATUS:', response.status);
        console.log('RESPONSE:', await response.text());

    } catch (error) {
        console.error('REQUEST FAILED:', error.message);

    } finally {
        server.close(async () => {
            await closeDatabase();
            console.log('TEST SERVER CLOSED');
        });
    }
});
