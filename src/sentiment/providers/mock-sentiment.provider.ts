import { SentimentProvider } from '../sentiment.interface';

export class MockSentimentProvider implements SentimentProvider {
  name = 'mock';
  async score(): Promise<number> {
    return 0.1;
  }
}
