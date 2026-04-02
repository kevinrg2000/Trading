export class DrawdownGuard {
  breached(maxDailyDrawdownPct: number, equityStart: number, equityNow: number): boolean {
    const dd = ((equityStart - equityNow) / equityStart) * 100;
    return dd >= maxDailyDrawdownPct;
  }
}
