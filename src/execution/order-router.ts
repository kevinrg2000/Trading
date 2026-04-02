import { env } from '../config/env';
import { LiveBroker } from './live-broker';
import { PaperBroker } from './paper-broker';

export class OrderRouter {
  private readonly paper = new PaperBroker();
  private readonly live = env.ENABLE_LIVE_TRADING ? new LiveBroker() : null;

  execute(side: 'BUY' | 'SELL', price: number, qty: number): Promise<{ fillPrice: number; fee: number }> {
    if (!env.ENABLE_LIVE_TRADING) return Promise.resolve(this.paper.execute(side, price, qty));
    if (!this.live) throw new Error('Live broker no disponible');
    return this.live.execute();
  }
}
