import cors from '@fastify/cors';
import Fastify from 'fastify';
import { botRoutes } from './routes/bot';
import { BotOrchestrator } from '../bot/bot.orchestrator';
import { healthRoutes } from './routes/health';
import { configRoutes } from './routes/config';
import { backtestRoutes } from './routes/backtest';

export const createServer = (bot: BotOrchestrator) => {
  const app = Fastify();
  app.register(cors);
  app.register(healthRoutes);
  app.register(async (instance) => botRoutes(instance, bot));
  app.register(configRoutes);
  app.register(backtestRoutes);
  return app;
};
