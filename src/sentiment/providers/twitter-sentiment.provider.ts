import { SentimentProvider } from '../sentiment.interface';

export class TwitterSentimentProvider implements SentimentProvider {
  name = 'twitter';
  async score(): Promise<number> { return 0; }
}
