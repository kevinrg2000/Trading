export const bollinger = (values: number[], period = 20, mult = 2): { upper: number; lower: number; mid: number } => {
  const window = values.slice(-period);
  const mid = window.reduce((a, b) => a + b, 0) / Math.max(window.length, 1);
  const variance = window.reduce((acc, v) => acc + (v - mid) ** 2, 0) / Math.max(window.length, 1);
  const std = Math.sqrt(variance);
  return { upper: mid + mult * std, lower: mid - mult * std, mid };
};
