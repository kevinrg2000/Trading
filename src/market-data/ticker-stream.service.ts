import { supabaseAdmin } from '../storage/db';

export class TickerStreamService {
  async persist(payload: Record<string, unknown>): Promise<void> {
    await supabaseAdmin.from('system_logs').insert({ level: 'info', message: 'ticker', context: payload });
  }
}
