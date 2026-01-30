import { createApp } from './app';
import { config } from './config/env';
import { testConnection, prisma } from './config/db';
import { logger } from './config/logger';

async function start() {
  try {
    // Test database connection
    await testConnection();

    // Create app and HTTP server
    const { httpServer } = await createApp();

    // Start server
    httpServer.listen(config.port, () => {
      logger.info(`Server running on port ${config.port}`, {
        env: config.nodeEnv,
        port: config.port,
      });
    });

    // Graceful shutdown
    process.on('SIGTERM', async () => {
      logger.info('SIGTERM received, shutting down gracefully');
      httpServer.close(async () => {
        logger.info('HTTP server closed');
        await prisma.$disconnect();
        process.exit(0);
      });
    });
  } catch (err) {
    logger.error('Failed to start server', { error: err });
    process.exit(1);
  }
}

start();
