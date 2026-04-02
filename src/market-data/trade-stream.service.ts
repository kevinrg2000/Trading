import { supabaseAdmin } from '../storage/db';

export class TradeStreamService {
  async persist(payload: Record<string, unknown>): Promise<void> {
    await supabaseAdmin.from('trades_stream').insert(payload);
  }
}
