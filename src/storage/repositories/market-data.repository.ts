import { supabaseAdmin } from '../db';
import { Kline } from '../../types/domain';

export class MarketDataRepository {
  async insertKline(kline: Kline): Promise<void> {
    await supabaseAdmin.from('klines').insert({
      symbol: kline.symbol,
      interval: kline.interval,
      open_time: new Date(kline.openTime).toISOString(),
      close_time: new Date(kline.closeTime).toISOString(),
      open: kline.open,
      high: kline.high,
      low: kline.low,
      close: kline.close,
      volume: kline.volume,
    });
  }
}
