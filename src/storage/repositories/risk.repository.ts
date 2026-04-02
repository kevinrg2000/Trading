import { supabase } from '../db';

export class RiskRepository {
  async log(botId: string, eventType: string, severity: 'info' | 'warning' | 'critical', message: string, details: object): Promise<void> {
    await supabase.from('risk_events').insert({ bot_id: botId, event_type: eventType, severity, message, details });
  }
}
