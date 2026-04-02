export class PositionSizing {
  fixedRisk(balance: number, riskPct: number, entry: number, stop: number): number {
    const riskAmount = balance * (riskPct / 100);
    const unitRisk = Math.abs(entry - stop);
    return unitRisk === 0 ? 0 : riskAmount / unitRisk;
  }

  kellyCapped(winRate: number, rr: number, capPct: number): number {
    const edge = winRate - (1 - winRate) / rr;
    return Math.max(0, Math.min(edge, capPct / 100));
  }
}
