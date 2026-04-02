import { Kline } from '../types/domain';

export const atr = (klines: Kline[], period = 14): number => {
  if (klines.length < period + 1) return 0;
  const trs: number[] = [];
  for (let i = 1; i < klines.length; i += 1) {
    const curr = klines[i]!;
    const prev = klines[i - 1]!;
    trs.push(Math.max(curr.high - curr.low, Math.abs(curr.high - prev.close), Math.abs(curr.low - prev.close)));
  }
  return trs.slice(-period).reduce((a, b) => a + b, 0) / period;
};
