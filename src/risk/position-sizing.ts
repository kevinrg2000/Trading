export const fixedRiskSize = (equity: number, riskPct: number, entry: number, stop: number): number => {
  const riskAmount = equity * (riskPct / 100);
  const perUnitRisk = Math.abs(entry - stop);
  return perUnitRisk <= 0 ? 0 : riskAmount / perUnitRisk;
};

export const cappedKellySize = (equity: number, winRate: number, rr: number, capPct: number): number => {
  const kelly = winRate - (1 - winRate) / rr;
  const used = Math.max(0, Math.min(kelly, capPct / 100));
  return equity * used;
};
