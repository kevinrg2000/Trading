import { SentimentService } from '../sentiment/sentiment.service';

export const runSentimentJob = async (service: SentimentService, symbol: string): Promise<number> => service.sync(symbol);
