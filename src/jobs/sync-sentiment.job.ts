import { env } from '../config/env';
import { SentimentService } from '../sentiment/sentiment.service';
import { SignalsRepository } from '../storage/repositories/signals.repository';

export const runSentimentJob = async (): Promise<void> => {
  if (!env.ENABLE_SENTIMENT) return;
  const service = new SentimentService();
  const repo = new SignalsRepository();
  const res = await service.aggregate(env.DEFAULT_SYMBOL);
  await repo.saveSentiment(env.DEFAULT_SYMBOL, 'aggregate', res.score, res.confidence, res.payload);
};
