import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { loadEnv } from './config/env.js';
import { connectDB, disconnectDB } from './config/database.js';
import { createApp } from './app.js';
import { createLogger } from './utils/logger.js';

let server = null;
let isShuttingDown = false;
let shutdownPromise = null;

const shutdown = async (signal, logger, exitCode = 0) => {
  if (isShuttingDown) {
    return shutdownPromise;
  }

  isShuttingDown = true;
  logger.info('Shutting down API server', { signal });

  shutdownPromise = (async () => {
    try {
      if (server) {
        await new Promise((resolve, reject) => {
          const forceTimer = setTimeout(() => {
            logger.warn('Forced HTTP server shutdown after timeout');
            server.closeAllConnections?.();
            resolve();
          }, 10000);
          forceTimer.unref();

          server.closeIdleConnections?.();
          server.close((err) => {
            clearTimeout(forceTimer);
            if (err) {
              reject(err);
              return;
            }
            resolve();
          });
        });
        server = null;
      }

      await disconnectDB();
      logger.info('Shutdown completed cleanly', { signal });
      process.exit(exitCode);
    } catch (error) {
      logger.error('Error during graceful shutdown', { signal, error });
      process.exit(1);
    }
  })();

  return shutdownPromise;
};

export const startServer = async () => {
  if (server) {
    return server;
  }

  let env;
  try {
    env = loadEnv();
  } catch (error) {
    const bootstrapLogger = createLogger({ level: 'error' });
    bootstrapLogger.error('Environment validation failed', { error });
    process.exit(1);
  }

  const logger = createLogger({ level: env.LOG_LEVEL });

  if (env.USED_DEPRECATED_MONGODB_URL) {
    logger.warn(
      'MONGODB_URL is deprecated; please rename it to MONGODB_URI in your environment configuration'
    );
  }

  process.once('SIGTERM', () => {
    void shutdown('SIGTERM', logger, 0);
  });

  process.once('SIGINT', () => {
    void shutdown('SIGINT', logger, 0);
  });

  process.on('unhandledRejection', (reason) => {
    const error = reason instanceof Error ? reason : new Error(String(reason));
    logger.error('Unhandled promise rejection', { error });
    void shutdown('unhandledRejection', logger, 1);
  });

  process.on('uncaughtException', (error) => {
    logger.error('Uncaught exception', { error });
    void shutdown('uncaughtException', logger, 1);
  });

  try {
    await connectDB(env.MONGODB_URI);

    const app = createApp({ env, logger });

    await new Promise((resolve, reject) => {
      const candidateServer = app.listen(env.PORT, () => {
        server = candidateServer;
        logger.info('Jimma Open Pay API listening', {
          port: env.PORT,
          environment: env.NODE_ENV,
        });
        resolve();
      });

      candidateServer.once('error', (error) => {
        reject(error);
      });
    });

    return server;
  } catch (error) {
    logger.error('Failed to start API server', { error });
    try {
      await disconnectDB();
    } catch {
      // Ignore disconnect errors while aborting startup.
    }
    process.exit(1);
  }
};

const isDirectExecution = (() => {
  if (!process.argv[1]) {
    return false;
  }
  try {
    return import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href;
  } catch {
    return false;
  }
})();

if (isDirectExecution) {
  void startServer();
}
