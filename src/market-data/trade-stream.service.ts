import { TradeTick } from '../types';
export class TradeStreamService {
  private readonly ticks: TradeTick[] = [];
  push(t: TradeTick): void { this.ticks.push(t); if (this.ticks.length > 1000) this.ticks.shift(); }
}
