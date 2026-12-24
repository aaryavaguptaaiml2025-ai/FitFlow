import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { allowedOrigins } from './config/env.js';
import { generalApiLimiter } from './middleware/rateLimit.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import authRoutes from './routes/auth.routes.js';
import dashboardRoutes from './routes/dashboard.routes.js';
import plansRoutes from './routes/plans.routes.js';
import membersRoutes from './routes/members.routes.js';
import paymentsRoutes from './routes/payments.routes.js';
import reportsRoutes from './routes/reports.routes.js';
import settingsRoutes from './routes/settings.routes.js';
import publicRoutes from './routes/public.routes.js';
import superAdminRoutes from './routes/superAdmin.routes.js';
import accessRoutes from './routes/access.routes.js';

import { supabaseAdmin } from './config/supabase.js';
import { createSchemaChecker } from './utils/schemaCheck.js';

export function createApp() {
  const app = express();
  const checkDatabaseSchema = createSchemaChecker(supabaseAdmin);

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin(origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) {
        if (!origin) {
          callback(null, true);
          return;
        }
        if (allowedOrigins.includes(origin) || allowedOrigins.includes('*')) {
          callback(null, true);
          return;
        }
        callback(new Error('Origin not allowed by CORS'));
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use('/api', generalApiLimiter);

  app.get('/api/health', async (_req, res) => {
    const schema_ok = await checkDatabaseSchema();
    res.json({ status: 'ok', schema_ok, timestamp: new Date().toISOString() });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/plans', plansRoutes);
  app.use('/api/members', membersRoutes);
  app.use('/api/payments', paymentsRoutes);
  app.use('/api/reports', reportsRoutes);
  app.use('/api/settings', settingsRoutes);
  app.use('/api/public', publicRoutes);
  app.use('/api/super-admin', superAdminRoutes);
  app.use('/api/access', accessRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
