export class PortfolioService {
  constructor(public balance: number) {}
  applyFill(side: 'BUY' | 'SELL', notional: number, fee: number): void {
    this.balance += side === 'SELL' ? notional - fee : -notional - fee;
  }
}
