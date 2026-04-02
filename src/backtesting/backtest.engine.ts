import { parse } from 'csv-parse/sync';
import { readFileSync } from 'fs';
import { computeMetrics } from './metrics';
import { simulateFill } from './fill-simulator';

export class BacktestEngine {
  runCsv(path: string, startBalance = 10000): { equityCurve: number[]; metrics: Record<string, number> } {
    const raw = readFileSync(path, 'utf-8');
    const rows = parse(raw, { columns: true }) as Array<{ close: string }>;
    let equity = startBalance;
    const curve = [equity];
    const trades: Array<{ pnl: number }> = [];
    for (let i = 1; i < rows.length; i += 20) {
      const entry = Number(rows[i - 1]!.close);
      const exit = Number(rows[i]!.close);
      const qty = Math.max(0.001, (equity * 0.02) / entry);
      const buy = simulateFill('BUY', entry, qty);
      const sell = simulateFill('SELL', exit, qty);
      const pnl = (sell.fill - buy.fill) * qty - buy.fee - sell.fee;
      equity += pnl;
      curve.push(equity);
      trades.push({ pnl });
    }
    return { equityCurve: curve, metrics: computeMetrics(curve, trades) };
  }
}
