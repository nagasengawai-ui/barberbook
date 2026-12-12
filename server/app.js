import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { allowedOrigins } from './config/env.js';
import { query } from './db/index.js';
import {
  authenticate,
  checkTenant,
  requireActiveSubscription,
  requireOwner,
  requirePlatformAdmin,
  requireTenant
} from './middleware/auth.js';
import { registerAdvancedRoutes } from './routes/admin/advanced.js';
import { registerAdminBookingRoutes } from './routes/admin/bookings.js';
import { registerCustomerIntelligenceRoutes } from './routes/admin/customerIntelligence.js';
import { registerAdminDashboardRoutes } from './routes/admin/dashboard.js';
import { registerFinanceRoutes } from './routes/admin/finance.js';
import { registerGrowthRoutes } from './routes/admin/growth.js';
import { registerHRRoutes } from './routes/admin/hr.js';
import { registerLoyaltyRewardsRoutes } from './routes/admin/loyalty.js';
import { registerBatch2Routes } from './routes/admin/operations.js';
import { registerAdminServiceRoutes } from './routes/admin/services.js';
import { registerAdminSettingsRoutes } from './routes/admin/settings.js';
import { registerSubscriptionRoutes } from './routes/admin/subscription.js';
import { registerUniversalRoutes } from './routes/admin/universal.js';
import { registerBusinessWorkspaceRoutes } from './routes/admin/workspace.js';
import { registerAuthRoutes } from './routes/auth.js';
import { registerCustomerAuthRoutes } from './routes/customerAuth.js';
import { registerBookingRoutes } from './routes/bookings.js';
import { registerHealthRoutes } from './routes/health.js';
import { registerPlatformAdminRoutes } from './routes/platform/adminExtensions.js';
import { registerPlatformDashboardRoutes } from './routes/platform/dashboard.js';
import { registerPlatformPlanRoutes } from './routes/platform/plans.js';
import { registerPublicRoutes } from './routes/public.js';
import { registerOwnerProfileRoutes } from './routes/owner/profile.js';
import { registerOwnerWhatsAppRoutes } from './routes/owner/whatsapp.js';
import { registerWebhookRoutes } from './routes/webhooks.js';
import { registerBookingNotificationRoutes } from './services/bookingNotificationEngine.js';
import { registerQueueRoutes } from './routes/queue.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' }
  }));

  app.use(cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      callback(new Error('Origin not allowed'));
    }
  }));

  // Webhook route requires raw body before express.json()
  registerWebhookRoutes(app);
  app.use(express.json({ limit: '1mb' }));

  const tenantMiddleware = {
    authenticate,
    requireTenant,
    checkTenant,
    requireOwner,
    requireActiveSubscription
  };

  // Core public, auth, and booking routes
  registerHealthRoutes(app);
  registerAuthRoutes(app);
  registerCustomerAuthRoutes(app);
  registerPublicRoutes(app);
  registerBookingRoutes(app);

  // Tenant admin routes
  registerAdminDashboardRoutes(app);
  registerAdminBookingRoutes(app);
  registerAdminServiceRoutes(app);
  registerAdminSettingsRoutes(app);
  registerSubscriptionRoutes(app);
  registerHRRoutes(app, tenantMiddleware);
  registerBatch2Routes(app, tenantMiddleware);
  registerFinanceRoutes(app, tenantMiddleware);
  registerAdvancedRoutes(app, tenantMiddleware);
  registerGrowthRoutes(app, { authenticate, requireTenant, checkTenant, requireOwner });
  registerCustomerIntelligenceRoutes(app, tenantMiddleware);
  registerLoyaltyRewardsRoutes(app, tenantMiddleware);
  registerBookingNotificationRoutes(app, tenantMiddleware);
  registerQueueRoutes(app, tenantMiddleware);
  registerUniversalRoutes(app, tenantMiddleware);
  registerBusinessWorkspaceRoutes(app, tenantMiddleware);
  registerOwnerProfileRoutes(app, tenantMiddleware);
  registerOwnerWhatsAppRoutes(app, tenantMiddleware);

  // Platform super-admin routes
  registerPlatformPlanRoutes(app);
  registerPlatformDashboardRoutes(app);
  registerPlatformAdminRoutes(app, { authenticate, requirePlatformAdmin, query });

  // Production frontend serving
  app.use(express.static('dist', { index: false }));

  // React application fallback; API and uploads remain backend routes.
  app.get('*', (req, res, next) => {
    if (
      req.path === '/api' ||
      req.path.startsWith('/api/') ||
      req.path.startsWith('/uploads/')
    ) return next();

    if (!req.accepts('html')) return next();

    res.sendFile('index.html', { root: process.cwd() + '/dist' });
  });

  // Not found
  app.use((req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  // Error handler
  app.use((error, req, res, next) => {
    console.error('API error:', error.message);
    console.error('API request:', req.method, req.originalUrl);
    console.error('API stack:', error.stack);

    const status = Number.isInteger(error.status) ? error.status : 500;

    res.status(status).json({
      error: status === 500 ? 'Internal server error' : error.message
    });
  });

  return app;
}

