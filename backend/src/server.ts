import { createApp } from './app.js';
import { env } from './config/env.js';
import { startExpirySweep, stopExpirySweep } from './services/expiry.service.js';

const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log(`Gym Management API running on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  startExpirySweep(env.EXPIRY_SWEEP_INTERVAL_MINUTES);
});

const shutdown = () => {
  stopExpirySweep();
  server.close(() => process.exit(0));
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
