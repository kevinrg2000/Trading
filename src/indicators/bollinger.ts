export const bollinger = (closes: number[], period = 20, k = 2): { upper: number; middle: number; lower: number } => {
  const slice = closes.slice(-period);
  const middle = slice.reduce((a, b) => a + b, 0) / Math.max(1, slice.length);
  const variance = slice.reduce((acc, c) => acc + (c - middle) ** 2, 0) / Math.max(1, slice.length);
  const std = Math.sqrt(variance);
  return { upper: middle + k * std, middle, lower: middle - k * std };
};
