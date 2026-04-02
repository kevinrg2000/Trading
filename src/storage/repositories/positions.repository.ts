import { supabaseAdmin } from '../db';

export class PositionsRepository {
  async upsertPosition(row: Record<string, unknown>): Promise<void> {
    await supabaseAdmin.from('positions').upsert(row, { onConflict: 'bot_id,symbol,side,status' });
  }
}
