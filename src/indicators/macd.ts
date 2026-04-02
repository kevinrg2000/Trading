import { ema } from './ema';

export const macd = (values: number[]): { macd: number; signal: number } => {
  const fast = ema(values, 12);
  const slow = ema(values, 26);
  if (!fast.length || !slow.length) return { macd: 0, signal: 0 };
  const aligned = fast.slice(fast.length - slow.length).map((v, i) => v - slow[i]!);
  const signalLine = ema(aligned, 9);
  return { macd: aligned[aligned.length - 1] ?? 0, signal: signalLine[signalLine.length - 1] ?? 0 };
};
