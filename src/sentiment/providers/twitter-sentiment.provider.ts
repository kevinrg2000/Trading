import { SentimentProvider } from '../sentiment.interface';
export class TwitterSentimentProvider implements SentimentProvider {
  name = 'twitter';
  async fetch(symbol: string) { return { score: 0, confidence: 0.2, payload: { symbol, source: 'twitter-disabled' } }; }
}
