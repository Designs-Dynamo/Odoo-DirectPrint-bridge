import { apiServer } from './api/server';
import { wsServer } from './services/websocket-server';
import { queueManager } from './services/queue-manager';
import { configManager } from './config';
import { logger } from './utils/logger';

async function bootstrap() {
  logger.info('==================================================');
  logger.info('   Starting Odoo POS Multi Printer Bridge...');
  logger.info('==================================================');

  try {
    queueManager.initialize();

    const config = configManager.getConfig();
    const { host, port } = config.server;

    const httpServer = apiServer.start(host, port);
    wsServer.initialize(httpServer);

    logger.info('Odoo POS Multi Printer Bridge is successfully running.');
  } catch (err) {
    logger.error('Failed to bootstrap application:', err);
    process.exit(1);
  }
}

const shutdown = async () => {
  logger.info('Shutting down gracefully...');
  try {
    wsServer.shutdown();
    apiServer.stop();
    queueManager.shutdown();
    logger.info('Shutdown complete. Exiting.');
    process.exit(0);
  } catch (err) {
    logger.error('Error during graceful shutdown:', err);
    process.exit(1);
  }
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

bootstrap();
