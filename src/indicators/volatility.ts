export const volatility = (values: number[]): number => {
  if (values.length < 2) return 0;
  const returns = values.slice(1).map((v, i) => (v - values[i]!) / values[i]!);
  const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
  const variance = returns.reduce((a, b) => a + (b - mean) ** 2, 0) / returns.length;
  return Math.sqrt(variance);
};
