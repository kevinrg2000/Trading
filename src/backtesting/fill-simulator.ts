import { applySlippage } from '../execution/slippage';
import { calcFee } from '../execution/fees';

export const simulateFill = (side: 'BUY' | 'SELL', price: number, qty: number) => {
  const fillPrice = applySlippage(price, side);
  const fee = calcFee(fillPrice * qty);
  return { fillPrice, fee };
};
