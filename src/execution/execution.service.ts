import { makeId } from '../lib/uuid';
import { realizedPnl } from '../portfolio/pnl.service';
import { PortfolioService } from '../portfolio/portfolio.service';
import { PaperBroker } from './paper-broker';

export class ExecutionService {
  constructor(
    private readonly broker: PaperBroker,
    private readonly portfolio: PortfolioService,
  ) {}

  roundTrip(priceIn: number, priceOut: number, qty: number): { id: string; pnl: number } {
    const buy = this.broker.execute('BUY', priceIn, qty);
    const sell = this.broker.execute('SELL', priceOut, qty);
    const pnl = realizedPnl(buy.price, sell.price, qty, buy.fee + sell.fee);
    this.portfolio.applyPnl(pnl);
    return { id: makeId(), pnl };
  }
}
