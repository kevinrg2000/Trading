import { calcFee } from './fees';
import { applySlippage } from './slippage';

export class PaperBroker {
  execute(side: 'BUY' | 'SELL', price: number, qty: number): { fillPrice: number; fee: number } {
    const fillPrice = applySlippage(price, side);
    const fee = calcFee(fillPrice * qty);
    return { fillPrice, fee };
  }
}
