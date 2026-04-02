import { FastifyInstance, FastifyRequest } from 'fastify';
import { env } from '../../config/env';

let runtimeConfig = { symbol: env.DEFAULT_SYMBOL, interval: env.DEFAULT_INTERVAL };

export const configRoutes = async (app: FastifyInstance): Promise<void> => {
  app.get('/bot/config', async () => runtimeConfig);
  app.post('/bot/config', async (req: FastifyRequest<{ Body: { symbol?: string; interval?: string } }>) => {
    runtimeConfig = { symbol: req.body.symbol ?? runtimeConfig.symbol, interval: req.body.interval ?? runtimeConfig.interval };
    return runtimeConfig;
  });
};
