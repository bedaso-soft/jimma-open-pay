import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { getEnv } from './config/env.js';
import {
  getDatabaseStatus as defaultGetDatabaseStatus,
  isDatabaseReady as defaultIsDatabaseReady,
} from './config/database.js';
import requestId from './middleware/request-id.js';
import createApiRateLimiter, {
  createAuthRateLimiter,
  createCheckoutRateLimiter,
  createWebhookRateLimiter,
} from './middleware/rate-limit.js';
import {
  createAuthenticateMiddleware,
  createOptionalAuthenticateMiddleware,
} from './middleware/auth.js';
import notFound from './middleware/not-found.js';
import { createErrorHandler } from './middleware/error-handler.js';
import { createHealthController } from './modules/health/health.controller.js';
import { createHealthRoutes } from './modules/health/health.routes.js';
import {
  createUserRepository,
  createUserService,
} from './modules/users/user.service.js';
import { createUserController } from './modules/users/user.controller.js';
import { createUserRoutes } from './modules/users/user.routes.js';
import { createTokenService } from './modules/auth/token.service.js';
import {
  createAuthService,
  createRefreshTokenRepository,
} from './modules/auth/auth.service.js';
import { createAuthController } from './modules/auth/auth.controller.js';
import { createAuthRoutes } from './modules/auth/auth.routes.js';
import { createRequireWorkspacePermission } from './modules/memberships/permissions.js';
import { serializeMembership } from './modules/memberships/membership.model.js';
import {
  createMembershipRepository,
  createMembershipService,
} from './modules/memberships/membership.service.js';
import { createMembershipController } from './modules/memberships/membership.controller.js';
import { createMembershipRoutes } from './modules/memberships/membership.routes.js';
import {
  createAccountRepository,
  createAccountService,
} from './modules/accounts/account.service.js';
import { createAccountController } from './modules/accounts/account.controller.js';
import {
  createAccountRoutes,
  createWorkspaceAccountRoutes,
} from './modules/accounts/account.routes.js';
import { serializeWorkspace } from './modules/workspaces/workspace.model.js';
import {
  createWorkspaceRepository,
  createWorkspaceService,
} from './modules/workspaces/workspace.service.js';
import { createWorkspaceController } from './modules/workspaces/workspace.controller.js';
import { createWorkspaceRoutes } from './modules/workspaces/workspace.routes.js';
import { createProviderRegistry } from './modules/providers/adapters/provider-registry.js';
import { createMockProviderAdapter } from './modules/providers/adapters/mock.adapter.js';
import { createOpenPaymentsAdapter } from './modules/providers/adapters/open-payments.adapter.js';
import { createChapaAdapter } from './modules/providers/adapters/chapa.adapter.js';
import { createCbeAdapter } from './modules/providers/adapters/cbe.adapter.js';
import { createTelebirrAdapter } from './modules/providers/adapters/telebirr.adapter.js';
import {
  createProviderConnectionRepository,
  createProviderService,
} from './modules/providers/provider.service.js';
import { createProviderController } from './modules/providers/provider.controller.js';
import { createProviderRoutes } from './modules/providers/provider.routes.js';
import {
  createPaymentRequestRepository,
  createPaymentRequestService,
} from './modules/payment-requests/payment-request.service.js';
import { createPaymentRequestController } from './modules/payment-requests/payment-request.controller.js';
import { createPaymentRequestRoutes } from './modules/payment-requests/payment-request.routes.js';
import {
  createPaymentAttemptRepository,
  createPaymentAttemptService,
} from './modules/payment-attempts/payment-attempt.service.js';
import { createCheckoutController } from './modules/payment-attempts/payment-attempt.controller.js';
import { createCheckoutRoutes } from './modules/payment-attempts/checkout.routes.js';
import {
  createReceiptRepository,
  createReceiptService,
} from './modules/receipts/receipt.service.js';
import { createReceiptController } from './modules/receipts/receipt.controller.js';
import { createReceiptRoutes } from './modules/receipts/receipt.routes.js';
import {
  createTransactionRepository,
  createTransactionService,
} from './modules/transactions/transaction.service.js';
import { createTransactionController } from './modules/transactions/transaction.controller.js';
import { createTransactionRoutes } from './modules/transactions/transaction.routes.js';
import {
  createWebhookEventRepository,
  createWebhookService,
} from './modules/webhooks/webhook.service.js';
import { createWebhookController } from './modules/webhooks/webhook.controller.js';
import { createWebhookRoutes } from './modules/webhooks/webhook.routes.js';
import {
  createReconciliationRepository,
  createReconciliationService,
} from './modules/reconciliation/reconciliation.service.js';
import { createReconciliationController } from './modules/reconciliation/reconciliation.controller.js';
import { createReconciliationRoutes } from './modules/reconciliation/reconciliation.routes.js';
import {
  createAuditLogRepository,
  createAuditService,
} from './modules/audit/audit.service.js';
import { createAuditController } from './modules/audit/audit.controller.js';
import { createAuditRoutes } from './modules/audit/audit.routes.js';
import { createCredentialCipher } from './utils/encryption.js';
import ApiError from './utils/ApiError.js';
import defaultLogger from './utils/logger.js';

const createRequestLogger = (logger) => (req, res, next) => {
  const startedAt = process.hrtime.bigint();

  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    const isHealthCheck =
      req.path === '/api/health' || req.path === '/api/ready';
    const logFn = isHealthCheck ? logger.debug : logger.info;

    logFn('HTTP request completed', {
      requestId: req.id ?? null,
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
      durationMs: Math.round(durationMs * 100) / 100,
    });
  });

  next();
};

export const createApp = ({
  env = getEnv(),
  getDatabaseStatus = defaultGetDatabaseStatus,
  isDatabaseReady = defaultIsDatabaseReady,
  logger = defaultLogger,
  rateLimitOptions,
  authRateLimitOptions,
  checkoutRateLimitOptions,
  webhookRateLimitOptions,
  repositories = {},
  providerRegistry: customProviderRegistry,
  registerExtraApiRoutes,
} = {}) => {
  const app = express();

  app.disable('x-powered-by');

  if (env.TRUST_PROXY !== false) {
    app.set('trust proxy', env.TRUST_PROXY);
  }

  app.use(requestId);
  app.use(helmet());

  const allowedOrigins = new Set(env.ALLOWED_ORIGINS);
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.has(origin)) {
          return callback(null, true);
        }
        return callback(ApiError.forbidden('Origin not allowed by CORS'));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: [
        'Content-Type',
        'Authorization',
        'X-Request-Id',
        'Idempotency-Key',
      ],
    })
  );

  app.use(
    express.json({
      limit: '100kb',
      verify: (req, _res, buf) => {
        if (buf?.length) {
          req.rawBody = buf.toString('utf8');
        }
      },
    })
  );
  app.use(createRequestLogger(logger));

  const apiLimiter = createApiRateLimiter(
    rateLimitOptions ?? {
      windowMs: env.RATE_LIMIT_WINDOW_MS,
      max: env.RATE_LIMIT_MAX,
    }
  );
  app.use('/api', apiLimiter);

  const userRepository = repositories.userRepository ?? createUserRepository();
  const refreshTokenRepository =
    repositories.refreshTokenRepository ?? createRefreshTokenRepository();
  const workspaceRepository =
    repositories.workspaceRepository ?? createWorkspaceRepository();
  const membershipRepository =
    repositories.membershipRepository ?? createMembershipRepository();
  const accountRepository =
    repositories.accountRepository ?? createAccountRepository();
  const providerConnectionRepository =
    repositories.providerConnectionRepository ??
    createProviderConnectionRepository();
  const paymentRequestRepository =
    repositories.paymentRequestRepository ?? createPaymentRequestRepository();
  const paymentAttemptRepository =
    repositories.paymentAttemptRepository ?? createPaymentAttemptRepository();
  const transactionRepository =
    repositories.transactionRepository ?? createTransactionRepository();
  const receiptRepository =
    repositories.receiptRepository ?? createReceiptRepository();
  const webhookEventRepository =
    repositories.webhookEventRepository ?? createWebhookEventRepository();
  const reconciliationRepository =
    repositories.reconciliationRepository ?? createReconciliationRepository();
  const auditLogRepository =
    repositories.auditLogRepository ?? createAuditLogRepository();

  const credentialCipher = createCredentialCipher({ env });
  const providerRegistry =
    customProviderRegistry ??
    createProviderRegistry({
      adapters: [
        createMockProviderAdapter(),
        createOpenPaymentsAdapter(),
        createChapaAdapter(),
        createCbeAdapter(),
        createTelebirrAdapter(),
      ],
    });

  const auditService = createAuditService({
    auditLogRepository,
    accountRepository,
    membershipRepository,
    logger,
  });

  const tokenService = createTokenService({ env });
  const userService = createUserService({ userRepository });
  const accountService = createAccountService({
    accountRepository,
    membershipRepository,
  });
  const authService = createAuthService({
    env,
    userRepository,
    refreshTokenRepository,
    tokenService,
    accountService,
    auditService,
    logger,
  });
  const workspaceService = createWorkspaceService({
    workspaceRepository,
    membershipRepository,
    accountService,
    auditService,
  });
  const membershipService = createMembershipService({
    membershipRepository,
    userRepository,
    auditService,
  });
  const providerService = createProviderService({
    env,
    providerRegistry,
    providerConnectionRepository,
    accountRepository,
    membershipRepository,
    credentialCipher,
    auditService,
    logger,
  });
  const paymentRequestService = createPaymentRequestService({
    env,
    paymentRequestRepository,
    accountRepository,
    workspaceRepository,
    membershipRepository,
    providerConnectionRepository,
    logger,
  });
  const receiptService = createReceiptService({
    receiptRepository,
    accountRepository,
    membershipRepository,
  });
  const transactionService = createTransactionService({
    transactionRepository,
    accountRepository,
    membershipRepository,
    receiptService,
    providerConnectionRepository,
    providerRegistry,
    credentialCipher,
    auditService,
    env,
    logger,
  });
  const paymentAttemptService = createPaymentAttemptService({
    env,
    paymentAttemptRepository,
    paymentRequestRepository,
    paymentRequestService,
    providerConnectionRepository,
    providerRegistry,
    credentialCipher,
    transactionService,
    receiptService,
    logger,
  });
  const webhookService = createWebhookService({
    env,
    webhookEventRepository,
    providerRegistry,
    providerConnectionRepository,
    paymentAttemptRepository,
    paymentRequestRepository,
    transactionService,
    accountRepository,
    membershipRepository,
    credentialCipher,
    logger,
  });
  const reconciliationService = createReconciliationService({
    reconciliationRepository,
    accountRepository,
    membershipRepository,
    transactionRepository,
    paymentAttemptRepository,
    providerConnectionRepository,
    providerRegistry,
    webhookEventRepository,
    credentialCipher,
    auditService,
    logger,
  });

  const authenticate = createAuthenticateMiddleware({
    tokenService,
    userService,
  });
  const optionalAuthenticate = createOptionalAuthenticateMiddleware({
    tokenService,
    userService,
  });
  const requireWorkspacePermission = createRequireWorkspacePermission({
    workspaceRepository,
    membershipRepository,
    serializeWorkspace,
    serializeMembership,
  });
  const authRateLimiter = createAuthRateLimiter(authRateLimitOptions);
  const checkoutRateLimiter = createCheckoutRateLimiter(checkoutRateLimitOptions);
  const webhookRateLimiter = createWebhookRateLimiter(webhookRateLimitOptions);

  const healthController = createHealthController({
    env,
    getDatabaseStatus,
    isDatabaseReady,
  });
  const authController = createAuthController({ authService, accountService });
  const userController = createUserController({ userService });
  const accountController = createAccountController({ accountService });
  const workspaceController = createWorkspaceController({ workspaceService });
  const membershipController = createMembershipController({
    membershipService,
  });
  const providerController = createProviderController({ providerService });
  const paymentRequestController = createPaymentRequestController({
    paymentRequestService,
    paymentAttemptService,
  });
  const checkoutController = createCheckoutController({
    paymentAttemptService,
  });
  const transactionController = createTransactionController({
    transactionService,
  });
  const receiptController = createReceiptController({ receiptService });
  const webhookController = createWebhookController({ webhookService });
  const reconciliationController = createReconciliationController({
    reconciliationService,
  });
  const auditController = createAuditController({ auditService });

  const apiRouter = express.Router();
  apiRouter.use(createHealthRoutes(healthController));
  apiRouter.use(
    '/auth',
    createAuthRoutes({ authController, authenticate, authRateLimiter })
  );
  apiRouter.use('/users', createUserRoutes({ userController, authenticate }));
  apiRouter.use(
    '/accounts',
    createAccountRoutes({ accountController, authenticate })
  );
  apiRouter.use(
    '/providers',
    createProviderRoutes({ providerController, authenticate })
  );
  apiRouter.use(
    '/payment-requests',
    createPaymentRequestRoutes({ paymentRequestController, authenticate })
  );
  apiRouter.use(
    '/checkout',
    checkoutRateLimiter,
    createCheckoutRoutes({ checkoutController, optionalAuthenticate })
  );
  apiRouter.use(
    '/transactions',
    createTransactionRoutes({ transactionController, authenticate })
  );
  apiRouter.use(
    '/receipts',
    createReceiptRoutes({ receiptController, authenticate })
  );
  apiRouter.use(
    '/webhooks',
    webhookRateLimiter,
    createWebhookRoutes({ webhookController, authenticate })
  );
  apiRouter.use(
    '/reconciliation',
    createReconciliationRoutes({ reconciliationController, authenticate })
  );
  apiRouter.use(
    '/audit-logs',
    createAuditRoutes({ auditController, authenticate })
  );
  apiRouter.use(
    '/workspaces',
    createWorkspaceRoutes({
      workspaceController,
      authenticate,
      requireWorkspacePermission,
      membershipRoutes: createMembershipRoutes({
        membershipController,
        requireWorkspacePermission,
      }),
      workspaceAccountRoutes: createWorkspaceAccountRoutes({
        accountController,
        requireWorkspacePermission,
      }),
    })
  );

  if (typeof registerExtraApiRoutes === 'function') {
    registerExtraApiRoutes(apiRouter);
  }

  app.use('/api', apiRouter);

  app.use(notFound);
  app.use(
    createErrorHandler({
      logger,
    })
  );

  return app;
};

export default createApp;
