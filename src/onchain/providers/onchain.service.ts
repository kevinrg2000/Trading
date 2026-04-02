import { supabaseAdmin } from '../../storage/db';
import { OnchainProvider } from '../onchain.interface';

export class OnchainService {
  constructor(private readonly providers: OnchainProvider[]) {}
  async sync(symbol: string): Promise<number> {
    const vals = await Promise.all(this.providers.map((p) => p.score(symbol)));
    const score = vals.reduce((a, b) => a + b, 0) / Math.max(vals.length, 1);
    await supabaseAdmin.from('onchain_signals').insert({ symbol, score, source: 'aggregate' });
    return score;
  }
}
