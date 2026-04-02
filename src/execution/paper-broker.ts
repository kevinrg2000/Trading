import { DEFAULT_SLIPPAGE_BPS } from '../config/constants';
import { calcFee } from './fees';
import { applySlippage } from './slippage';

export interface PaperFill { price: number; qty: number; fee: number; }

export class PaperBroker {
  execute(side: 'BUY' | 'SELL', price: number, qty: number): PaperFill {
    const fill = applySlippage(price, DEFAULT_SLIPPAGE_BPS, side === 'BUY');
    const fee = calcFee(fill * qty);
    return { price: fill, qty, fee };
  }
}
