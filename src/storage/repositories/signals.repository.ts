import { supabase } from '../db';

export class SignalsRepository {
  async saveSentiment(symbol: string, provider: string, score: number, confidence: number, payload: object): Promise<void> {
    await supabase.from('sentiment_signals').insert({ symbol, provider, score, confidence, payload });
  }

  async saveOnchain(symbol: string, provider: string, score: number, payload: object): Promise<void> {
    await supabase.from('onchain_signals').insert({ symbol, provider, score, payload });
  }
}
