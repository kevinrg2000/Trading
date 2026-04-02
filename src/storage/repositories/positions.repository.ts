import { supabase } from '../db';

export class PositionsRepository {
  async open(input: Record<string, unknown>): Promise<string> {
    const { data, error } = await supabase.from('positions').insert(input).select('id').single();
    if (error) throw error;
    return data.id as string;
  }

  async updatePnL(positionId: string, currentPrice: number, unrealizedPnl: number): Promise<void> {
    await supabase.from('positions').update({ current_price: currentPrice, unrealized_pnl: unrealizedPnl }).eq('id', positionId);
  }
}
