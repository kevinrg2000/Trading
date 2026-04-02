import { supabaseAdmin } from '../storage/db';
import { normalizeSentiment } from './nlp/sentiment-score';
import { SentimentProvider } from './sentiment.interface';

export class SentimentService {
  constructor(private readonly providers: SentimentProvider[]) {}
  async sync(symbol: string): Promise<number> {
    const values = await Promise.all(this.providers.map((p) => p.score(symbol)));
    const score = normalizeSentiment(values);
    await supabaseAdmin.from('sentiment_signals').insert({ symbol, score, source: 'aggregate' });
    return score;
  }
}
