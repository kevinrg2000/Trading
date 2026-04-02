import { DEFAULT_SLIPPAGE_BPS } from '../config/constants';
export const applySlippage = (price: number, side: 'BUY' | 'SELL', slippageBps = DEFAULT_SLIPPAGE_BPS): number => {
  const factor = slippageBps / 10000;
  return side === 'BUY' ? price * (1 + factor) : price * (1 - factor);
};
