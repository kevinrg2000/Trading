import { FastifyInstance } from 'fastify';
import { BotOrchestrator } from '../../bot/bot.orchestrator';

export const botRoutes = async (app: FastifyInstance, bot: BotOrchestrator): Promise<void> => {
  app.get('/bot/status', async () => ({ status: bot.status() }));
  app.post('/bot/start', async () => ({ status: bot.start() }));
  app.post('/bot/stop', async () => ({ status: bot.stop() }));
};
