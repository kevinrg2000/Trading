import { env } from '../config/env';
import { logger } from '../lib/logger';
import { BacktestsRepository } from '../storage/repositories/backtests.repository';
import { BacktestEngine } from './backtest.engine';

const run = async (): Promise<void> => {
  const csv = process.argv[2] ?? 'data/sample.csv';
  const engine = new BacktestEngine();
  const repo = new BacktestsRepository();
  const runId = await repo.createRun(env.DEFAULT_SYMBOL, env.DEFAULT_INTERVAL, { csv });
  const metrics = engine.runCsv(csv, env.PAPER_START_BALANCE);
  await repo.completeRun(runId, metrics);
  logger.info({ runId, metrics }, 'Backtest completed');
};

void run();
