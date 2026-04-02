export const unrealizedPnl = (entry: number, current: number, qty: number, side: 'buy' | 'sell'): number => {
  const diff = side === 'buy' ? current - entry : entry - current;
  return diff * qty;
};
