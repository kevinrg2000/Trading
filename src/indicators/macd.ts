import { ema } from './ema';
export const macd = (closes: number[]): { macd: number; signal: number; hist: number } => {
  const fast = ema(closes, 12);
  const slow = ema(closes, 26);
  const line = fast.map((f, i) => f - (slow[i] ?? f));
  const signalLine = ema(line, 9);
  const m = line.at(-1) ?? 0;
  const s = signalLine.at(-1) ?? 0;
  return { macd: m, signal: s, hist: m - s };
};
