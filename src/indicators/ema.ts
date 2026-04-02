export const ema = (values: number[], period: number): number[] => {
  if (values.length < period) return [];
  const k = 2 / (period + 1);
  const seed = values.slice(0, period).reduce((a, b) => a + b, 0) / period;
  const out = [seed];
  for (let i = period; i < values.length; i += 1) out.push(values[i]! * k + out[out.length - 1]! * (1 - k));
  return out;
};
