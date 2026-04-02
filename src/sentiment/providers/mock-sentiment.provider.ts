import { SentimentProvider } from '../sentiment.interface';

export class MockSentimentProvider implements SentimentProvider {
  name = 'mock';
  async fetch(symbol: string) {
    const score = Math.sin(Date.now() / 60_000) * 0.4;
    return { score, confidence: 0.7, payload: { symbol, source: 'mock' } };
  }
}
