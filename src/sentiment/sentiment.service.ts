import { aggregateSentiment } from './nlp/sentiment-score';
import { MockSentimentProvider } from './providers/mock-sentiment.provider';

export class SentimentService {
  private readonly providers = [new MockSentimentProvider()];
  async aggregate(symbol: string): Promise<{ score: number; confidence: number; payload: object }> {
    const all = await Promise.all(this.providers.map((p) => p.fetch(symbol)));
    const score = aggregateSentiment(all);
    const confidence = all.reduce((acc, s) => acc + s.confidence, 0) / all.length;
    return { score, confidence, payload: all };
  }
}
