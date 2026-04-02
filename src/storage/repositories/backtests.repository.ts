import { supabase } from '../db';

export class BacktestsRepository {
  async createRun(symbol: string, interval: string, config: object): Promise<string> {
    const { data, error } = await supabase
      .from('backtest_runs')
      .insert({ symbol, interval, status: 'running', config })
      .select('id')
      .single();
    if (error) throw error;
    return data.id as string;
  }

  async completeRun(id: string, result: { totalReturn: number; maxDrawdown: number; winRate: number; sharpe: number; equityCurve: number[]; }): Promise<void> {
    await supabase.from('backtest_results').insert({
      run_id: id,
      total_return: result.totalReturn,
      max_drawdown: result.maxDrawdown,
      win_rate: result.winRate,
      sharpe: result.sharpe,
      equity_curve: result.equityCurve,
    });
    await supabase.from('backtest_runs').update({ status: 'completed', finished_at: new Date().toISOString() }).eq('id', id);
  }
}
