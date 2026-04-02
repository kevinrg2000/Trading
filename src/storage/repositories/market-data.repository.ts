import { Kline, OrderBookTop, TradeTick } from '../../types';
import { supabase } from '../db';

export class MarketDataRepository {
  async saveKline(k: Kline): Promise<void> {
    await supabase.from('klines').upsert({
      symbol: k.symbol,
      interval: k.interval,
      open_time: k.openTime,
      close_time: k.closeTime,
      open: k.open,
      high: k.high,
      low: k.low,
      close: k.close,
      volume: k.volume,
      is_closed: k.isClosed,
    });
  }

  async saveTrade(t: TradeTick): Promise<void> {
    await supabase.from('trades_stream').upsert({
      id: t.id,
      symbol: t.symbol,
      price: t.price,
      qty: t.qty,
      trade_time: t.tradeTime,
      is_buyer_maker: t.isBuyerMaker,
      payload: t,
    });
  }

  async saveOrderbook(ob: OrderBookTop): Promise<void> {
    await supabase.from('orderbook_snapshots').insert({
      symbol: ob.symbol,
      event_time: ob.eventTime,
      best_bid: ob.bestBid,
      best_ask: ob.bestAsk,
      bid_depth: ob.bidDepth,
      ask_depth: ob.askDepth,
      spread: ob.spread,
      payload: ob,
    });
  }
}
