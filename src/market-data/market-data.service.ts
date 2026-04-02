import { Kline, OrderBookTop, TradeTick } from '../types';
import { KlineStreamService } from './kline-stream.service';
import { TickerStreamService } from './ticker-stream.service';
import { TradeStreamService } from './trade-stream.service';

export class MarketDataService {
  readonly kline = new KlineStreamService();
  readonly ticker = new TickerStreamService();
  readonly trades = new TradeStreamService();
  latestOrderbook?: OrderBookTop;

  onKline(k: Kline): void { this.kline.push(k); }
  onTrade(t: TradeTick): void { this.trades.push(t); this.ticker.push(t); }
  onOrderbook(o: OrderBookTop): void { this.latestOrderbook = o; }
}
