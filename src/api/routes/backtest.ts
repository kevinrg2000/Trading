import { FastifyInstance, FastifyRequest } from 'fastify';
import { BacktestEngine } from '../../backtesting/backtest.engine';

const store = new Map<string, unknown>();

export const backtestRoutes = async (app: FastifyInstance): Promise<void> => {
  app.post('/backtest/run', async (req: FastifyRequest<{ Body: { id: string; csvPath: string } }>) => {
    const result = new BacktestEngine().runCsv(req.body.csvPath);
    store.set(req.body.id, result);
    return result;
  });
  app.get('/backtest/:id', async (req: FastifyRequest<{ Params: { id: string } }>) =>
    store.get(req.params.id) ?? { error: 'not_found' },
  );
};
