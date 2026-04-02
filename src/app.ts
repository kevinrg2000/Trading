import { createServer } from './api/server';
import { BotOrchestrator } from './bot/bot.orchestrator';
import { env } from './config/env';
import { logger } from './lib/logger';

export const startApp = async (): Promise<void> => {
  const bot = new BotOrchestrator();
  const app = createServer(bot);
  await app.listen({ port: env.PORT, host: '0.0.0.0' });
  logger.info({ port: env.PORT }, 'API started');
};
