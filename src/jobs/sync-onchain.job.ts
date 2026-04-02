import { env } from '../config/env';
import { OnchainService } from '../onchain/providers/onchain.service';
import { SignalsRepository } from '../storage/repositories/signals.repository';

export const runOnchainJob = async (): Promise<void> => {
  if (!env.ENABLE_ONCHAIN) return;
  const service = new OnchainService();
  const repo = new SignalsRepository();
  const res = await service.aggregate(env.DEFAULT_SYMBOL);
  await repo.saveOnchain(env.DEFAULT_SYMBOL, 'aggregate', res.score, res.payload);
};
