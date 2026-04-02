import { SentimentProvider } from '../sentiment.interface';

export class NewsSentimentProvider implements SentimentProvider {
  name = 'news';
  async score(): Promise<number> { return 0; }
}
