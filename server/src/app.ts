import express, { type Express } from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { pinoHttp } from 'pino-http';
import type { Logger } from 'pino';
import { errorHandler, notFoundHandler } from './middleware/error-handler.js';
import { createCorsAndCsrfMiddleware } from './middleware/security.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { createProfileRouter } from './modules/profile/profile.routes.js';
import { createListingsRouter } from './modules/listings/listings.routes.js';
import { createLocationSharingRouter } from './modules/location/location-sharing.routes.js';
import { createLandlordRouter } from './modules/landlord/landlord.routes.js';
import { createHouseSeekerRouter } from './modules/house-seeker/house-seeker.routes.js';
import { createMessagingRouter } from './modules/messaging/messaging.routes.js';
import { createRentalApplicationRouter } from './modules/rental-applications/rental-application.routes.js';
import { createTenantRouter } from './modules/tenant/tenant.routes.js';
import { createProviderRouter } from './modules/provider/provider.routes.js';
import { createAgentRouter } from './modules/agent/agent.routes.js';
import { createCaretakerRouter } from './modules/caretaker/caretaker.routes.js';
import { createMarketplaceRouter } from './modules/marketplace/marketplace.routes.js';
import { createMovingRouter } from './modules/moving/moving.routes.js';
import { createMovingMarketplaceRouter } from './modules/moving/marketplace/moving-marketplace.routes.js';
import { createGarbageRouter } from './modules/garbage/garbage.routes.js';
import { createLaundryRouter } from './modules/laundry/laundry.routes.js';
import { createHomeMaintenanceRouter } from './modules/home-maintenance/home-maintenance.routes.js';
import { createCleaningOperationsRouter } from './modules/cleaning-operations/cleaning-operations.routes.js';
import { createInstallationOperationsRouter } from './modules/installation-operations/installation-operations.routes.js';
import { createFinishingOperationsRouter } from './modules/finishing-operations/finishing-operations.routes.js';
import { createProviderDashboardRouter } from './modules/provider-dashboard/provider-dashboard.routes.js';
import { createProviderReportingRouter } from './modules/provider-reporting/provider-reporting.routes.js';
import { createReviewsRouter } from './modules/reviews/reviews.routes.js';
import { createComplaintsRouter } from './modules/complaints/complaints.routes.js';
import { createSchedulingRouter } from './modules/scheduling/scheduling.routes.js';
import { createPaymentsRouter } from './modules/payments/payments.routes.js';
import { createBillingRouter } from './modules/rms/billing/billing.routes.js';
import { createFinanceRouter } from './modules/rms/finance/finance.routes.js';
import { createReconciliationRouter, createReceiptsRouter } from './modules/rms/reconciliation/reconciliation.routes.js';
import { createArrearsRouter } from './modules/rms/arrears/arrears.routes.js';
import { createExpensesRouter } from './modules/rms/expenses/expenses.routes.js';
import { createStatementsRouter } from './modules/rms/statements/statements.routes.js';
import { createUtilitiesRouter } from './modules/rms/utilities/utilities.routes.js';
import { createRentalAdminRouter } from './modules/rental-admin/rental-admin.routes.js';
import { createAdminFinanceRouter } from './modules/admin-finance/admin-finance.routes.js';
import { createMarketplaceInvoiceRouter } from './modules/marketplace/marketplace-invoices.routes.js';
import { createWalletRouter } from './modules/wallets/wallet.routes.js';

export interface CreateAppOptions {
  logger?: Logger;
  cookieSecret?: string;
  trustProxy?: boolean | number | string;
  bodyLimit?: number | string;
  nodeEnv?: 'development' | 'test' | 'production';
  allowedOrigins?: string[];
  readinessCheck?: () => Promise<void>;
}

export function createApp({
  logger,
  cookieSecret,
  trustProxy = false,
  bodyLimit = '1mb',
  nodeEnv = 'development',
  allowedOrigins = ['http://localhost:3000'],
  readinessCheck,
}: CreateAppOptions = {}): Express {
  const app = express();
  app.locals.nodeEnv = nodeEnv;

  app.disable('x-powered-by');
  if (trustProxy !== false) {
    app.set('trust proxy', trustProxy);
  }

  app.use(helmet());
  app.use(createCorsAndCsrfMiddleware(allowedOrigins));
  if (logger) {
    app.use(
      pinoHttp({
        logger,
        serializers: {
          req: (req) => ({
            id: req.id,
            method: req.method,
            url: (req.url ?? '/').split('?')[0],
          }),
          res: (res) => ({ statusCode: res.statusCode }),
        },
        customLogLevel: (_req, res, error) => {
          if (error || res.statusCode >= 500) return 'error';
          if (res.statusCode >= 400) return 'warn';
          return 'info';
        },
      }),
    );
  }
  app.use(express.json({ limit: bodyLimit }));
  app.use(cookieParser(cookieSecret));
  const authRouter = createAuthRouter(nodeEnv);
  app.use('/api/auth', authRouter);
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/profile', createProfileRouter());
  app.use('/api/profile', createProfileRouter());
  app.use('/api/v1/listings', createListingsRouter());
  app.use('/api/v1/location-sharing', createLocationSharingRouter());
  app.use('/api/v1/landlord', createLandlordRouter());
  app.use('/api/v1/house-seeker', createHouseSeekerRouter());
  app.use('/api/v1/messaging', createMessagingRouter());
  app.use('/api/v1/rental-applications', createRentalApplicationRouter());
  app.use('/api/v1/tenant', createTenantRouter());
  // Unified provider dashboard/reports are mounted before the legacy provider
  // router so the more specific /provider/dashboard and /provider/reports
  // namespaces resolve to the new handlers.
  app.use('/api/v1/provider/dashboard', createProviderDashboardRouter());
  app.use('/api/v1/provider/reports', createProviderReportingRouter());
  app.use('/api/v1/provider', createProviderRouter());
  app.use('/api/v1/agent', createAgentRouter());
  app.use('/api/v1/caretaker', createCaretakerRouter());
  app.use('/api/v1/marketplace', createMarketplaceRouter());
  app.use('/api/v1/marketplace', createMarketplaceInvoiceRouter());
  app.use('/api/v1/moving', createMovingRouter());
  app.use('/api/v1/moving/marketplace', createMovingMarketplaceRouter());
  app.use('/api/v1/garbage', createGarbageRouter());
  app.use('/api/v1/laundry', createLaundryRouter());
  app.use('/api/v1/home-maintenance', createHomeMaintenanceRouter());
  app.use('/api/v1/cleaning-operations', createCleaningOperationsRouter());
  app.use('/api/v1/installation-operations', createInstallationOperationsRouter());
  app.use('/api/v1/finishing-operations', createFinishingOperationsRouter());
  app.use('/api/v1/reviews', createReviewsRouter());
  app.use('/api/v1/complaints', createComplaintsRouter());
  app.use('/api/v1/scheduling', createSchedulingRouter());
  app.use('/api/v1/payments', createPaymentsRouter());
  app.use('/api/v1/rms/billing', createBillingRouter());
  app.use('/api/v1/rms/finance', createFinanceRouter());
  app.use('/api/v1/rms/finance/reconciliation', createReconciliationRouter());
  app.use('/api/v1/rms/finance/receipts', createReceiptsRouter());
  app.use('/api/v1/rms/arrears', createArrearsRouter());
  app.use('/api/v1/rms/expenses', createExpensesRouter());
  app.use('/api/v1/rms/statements', createStatementsRouter());
  app.use('/api/v1/rms/utilities', createUtilitiesRouter());
  app.use('/api/v1/rental-admin', createRentalAdminRouter());
  app.use('/api/v1/admin/finance', createAdminFinanceRouter());
  app.use('/api/v1/wallets', createWalletRouter());

  app.get('/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });
  app.get('/ready', async (_req, res) => {
    try {
      await readinessCheck?.();
      res.status(200).json({ status: 'ready' });
    } catch (error) {
      logger?.error({ err: error }, 'readiness check failed');
      res.status(503).json({ status: 'not_ready' });
    }
  });

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
