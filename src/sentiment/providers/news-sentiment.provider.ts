import { SentimentProvider } from '../sentiment.interface';
export class NewsSentimentProvider implements SentimentProvider {
  name = 'news';
  async fetch(symbol: string) { return { score: 0, confidence: 0.2, payload: { symbol, source: 'news-disabled' } }; }
}
