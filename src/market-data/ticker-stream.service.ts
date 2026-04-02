import { TradeTick } from '../types';
export class TickerStreamService { latest?: TradeTick; push(t: TradeTick): void { this.latest = t; } }
