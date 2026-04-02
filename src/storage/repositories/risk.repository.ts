import { supabaseAdmin } from '../db';

export class RiskRepository {
  async createRiskEvent(row: Record<string, unknown>): Promise<void> {
    await supabaseAdmin.from('risk_events').insert(row);
  }
}
