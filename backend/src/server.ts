import { createApp } from './app.js';
import { env } from './config/env.js';
import { startExpirySweep, stopExpirySweep } from './services/expiry.service.js';

const HOST = '0.0.0.0';
const PORT = env.PORT;

const app = createApp();

const server = app.listen(PORT, HOST, () => {
  console.log(`Gym Management API running on http://${HOST}:${PORT} (${env.NODE_ENV})`);
  startExpirySweep(env.EXPIRY_SWEEP_INTERVAL_MINUTES);
});

const shutdown = () => {
  stopExpirySweep();
  server.close(() => process.exit(0));
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
