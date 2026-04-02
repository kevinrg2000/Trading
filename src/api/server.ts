import http from 'node:http';
import { BotOrchestrator } from '../bot/bot.orchestrator';
import { env } from '../config/env';
import { BacktestEngine } from '../backtesting/backtest.engine';
import { BacktestsRepository } from '../storage/repositories/backtests.repository';

export const startServer = (bot: BotOrchestrator): http.Server => {
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', `http://${req.headers.host}`);
    res.setHeader('content-type', 'application/json');

    if (req.method === 'GET' && url.pathname === '/health') {
      res.end(JSON.stringify({ status: 'ok', ts: new Date().toISOString() }));
      return;
    }
    if (req.method === 'GET' && url.pathname === '/bot/status') {
      res.end(JSON.stringify({ status: bot.status() }));
      return;
    }
    if (req.method === 'POST' && url.pathname === '/bot/start') {
      bot.start();
      res.end(JSON.stringify({ status: bot.status() }));
      return;
    }
    if (req.method === 'POST' && url.pathname === '/bot/stop') {
      bot.stop();
      res.end(JSON.stringify({ status: bot.status() }));
      return;
    }
    if (req.method === 'POST' && url.pathname === '/backtest/run') {
      const engine = new BacktestEngine();
      const repo = new BacktestsRepository();
      const runId = await repo.createRun(env.DEFAULT_SYMBOL, env.DEFAULT_INTERVAL, { csvPath: 'data/sample.csv' });
      const metrics = engine.runCsv('data/sample.csv', env.PAPER_START_BALANCE);
      await repo.completeRun(runId, metrics);
      res.end(JSON.stringify({ runId, metrics }));
      return;
    }
    if (req.method === 'GET' && url.pathname.startsWith('/backtest/')) {
      const id = url.pathname.split('/')[2];
      res.end(JSON.stringify({ runId: id, note: 'Consultar Supabase backtest_results' }));
      return;
    }

    res.statusCode = 404;
    res.end(JSON.stringify({ error: 'Not found' }));
  });

  server.listen(env.PORT, '0.0.0.0');
  return server;
};
