export interface BacktestTrade { pnl: number }

export const computeMetrics = (equityCurve: number[], trades: BacktestTrade[]) => {
  const totalReturn = (equityCurve.at(-1)! - equityCurve[0]!) / equityCurve[0]!;
  let peak = equityCurve[0]!;
  let maxDd = 0;
  for (const v of equityCurve) {
    peak = Math.max(peak, v);
    maxDd = Math.min(maxDd, (v - peak) / peak);
  }
  const wins = trades.filter((t) => t.pnl > 0).length;
  const winRate = trades.length ? wins / trades.length : 0;
  const avg = trades.length ? trades.reduce((a, b) => a + b.pnl, 0) / trades.length : 0;
  const variance = trades.length ? trades.reduce((a, b) => a + (b.pnl - avg) ** 2, 0) / trades.length : 0;
  const sharpe = variance === 0 ? 0 : avg / Math.sqrt(variance);
  return { totalReturn, maxDrawdown: Math.abs(maxDd), winRate, sharpe };
};
