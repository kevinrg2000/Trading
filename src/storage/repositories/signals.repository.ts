import { supabaseAdmin } from '../db';

export class SignalsRepository {
  async logBotEvent(runId: string, eventType: string, payload: Record<string, unknown>): Promise<void> {
    await supabaseAdmin.from('bot_events').insert({ bot_run_id: runId, event_type: eventType, payload });
  }
}
