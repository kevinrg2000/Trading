import { supabaseAdmin } from '../db';

export class BacktestsRepository {
  async createRun(payload: Record<string, unknown>): Promise<string> {
    const { data } = await supabaseAdmin.from('backtest_runs').insert(payload).select('id').single();
    return (data?.id as string) ?? '';
  }
}
