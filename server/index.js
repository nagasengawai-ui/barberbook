import { createApp } from './app.js';
import { PORT } from './config/env.js';
import { closeDatabase } from './db/index.js';
import { startBookingNotificationWorker } from './services/bookingNotificationEngine.js';

const app = createApp();

startBookingNotificationWorker();

const server = app.listen(PORT, () => {
  console.log(`BarberBook SaaS API running on port ${PORT}`);
});

async function shutdown() {
  console.log('Shutting down BarberBook API...');

  server.close(async () => {
    try {
      await closeDatabase();
      process.exit(0);
    } catch (error) {
      console.error('Shutdown error:', error.message);
      process.exit(1);
    }
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
