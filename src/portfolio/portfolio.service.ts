export class PortfolioService {
  constructor(public equity: number) {}
  applyPnl(pnl: number): void {
    this.equity += pnl;
  }
}
