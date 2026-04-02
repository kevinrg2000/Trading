import { supabaseAdmin } from '../db';

export class OrdersRepository {
  async createOrder(row: Record<string, unknown>): Promise<void> {
    await supabaseAdmin.from('orders').insert(row);
  }
}
