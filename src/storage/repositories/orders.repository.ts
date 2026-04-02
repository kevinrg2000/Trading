import { supabase } from '../db';

export interface OrderInput { botId: string; symbol: string; side: 'buy' | 'sell'; type: string; quantity: number; price?: number; }

export class OrdersRepository {
  async create(order: OrderInput): Promise<string> {
    const { data, error } = await supabase.from('orders').insert(order).select('id').single();
    if (error) throw error;
    return data.id as string;
  }

  async fill(orderId: string, fillPrice: number, fillQty: number, fee: number): Promise<void> {
    await supabase.from('fills').insert({ order_id: orderId, fill_price: fillPrice, fill_qty: fillQty, fee });
    await supabase.from('orders').update({ status: 'filled' }).eq('id', orderId);
  }
}
