import { OrderRouter } from './order-router';

export class ExecutionService {
  private readonly router = new OrderRouter();

  executeSignal(action: 'BUY' | 'SELL', price: number, qty: number) {
    return this.router.execute(action, price, qty);
  }
}
