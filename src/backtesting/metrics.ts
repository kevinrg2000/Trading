export interface BacktestMetrics { totalReturn: number; maxDrawdown: number; winRate: number; sharpe: number; equityCurve: number[]; }

export const computeMetrics = (equityCurve: number[], tradePnls: number[]): BacktestMetrics => {
  const totalReturn = ((equityCurve.at(-1) ?? 0) - equityCurve[0]) / equityCurve[0];
  let peak = equityCurve[0];
  let maxDrawdown = 0;
  for (const e of equityCurve) { peak = Math.max(peak, e); maxDrawdown = Math.max(maxDrawdown, (peak - e) / peak); }
  const wins = tradePnls.filter((p) => p > 0).length;
  const winRate = tradePnls.length ? wins / tradePnls.length : 0;
  const mean = tradePnls.length ? tradePnls.reduce((a, b) => a + b, 0) / tradePnls.length : 0;
  const std = tradePnls.length ? Math.sqrt(tradePnls.reduce((a, x) => a + (x - mean) ** 2, 0) / tradePnls.length) : 0;
  const sharpe = std === 0 ? 0 : (mean / std) * Math.sqrt(252);
  return { totalReturn, maxDrawdown, winRate, sharpe, equityCurve };
};
