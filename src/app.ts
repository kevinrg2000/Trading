import { BotOrchestrator } from './bot/bot.orchestrator';
import { env, validateRequiredEnv } from './config/env';
import { logger } from './lib/logger';
import { startServer } from './api/server';

export const bootstrap = async (): Promise<void> => {
  validateRequiredEnv();
  const bot = new BotOrchestrator();
  startServer(bot);
  logger.info({ port: env.PORT }, 'API running');
};
