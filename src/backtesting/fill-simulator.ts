import { calcFee } from '../execution/fees';
import { applySlippage } from '../execution/slippage';

export const simulateFill = (side: 'BUY' | 'SELL', price: number, qty: number): { fill: number; fee: number } => {
  const fill = applySlippage(price, 8, side === 'BUY');
  return { fill, fee: calcFee(fill * qty) };
};
