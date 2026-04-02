export const realizedVolatility = (closes: number[]): number => {
  if (closes.length < 2) return 0;
  const returns = closes.slice(1).map((v, i) => Math.log(v / closes[i]));
  const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
  const varx = returns.reduce((a, r) => a + (r - mean) ** 2, 0) / returns.length;
  return Math.sqrt(varx) * Math.sqrt(252);
};
