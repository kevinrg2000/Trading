import fs from 'node:fs';
import { StrategyRegistry } from '../strategies/strategy-registry';
import { MarketRegimeClassifier } from '../strategies/regime/market-regime.classifier';
import { computeMetrics } from './metrics';

export class BacktestEngine {
  private readonly strategies = new StrategyRegistry().strategies;
  private readonly regime = new MarketRegimeClassifier();

  runCsv(path: string, startBalance: number) {
    const lines = fs.readFileSync(path, 'utf8').trim().split('\n');
    const header = lines.shift();
    if (!header) throw new Error('CSV vacío');
    const cols = header.split(',');
    const rows = lines.map((line) => Object.fromEntries(line.split(',').map((v, i) => [cols[i], v])));

    const closes: number[] = [];
    const highs: number[] = [];
    const lows: number[] = [];
    let equity = startBalance;
    const equityCurve = [startBalance];
    const tradePnls: number[] = [];

    for (const row of rows) {
      const close = Number(row.close);
      closes.push(close); highs.push(Number(row.high)); lows.push(Number(row.low));
      if (closes.length < 40) continue;
      const regime = this.regime.classify(closes);
      const latest = { symbol: row.symbol ?? 'BTCUSDT', interval: row.interval ?? '1m', openTime: Number(row.timestamp ?? Date.now()), closeTime: Number(row.timestamp ?? Date.now()), open: close, high: Number(row.high), low: Number(row.low), close, volume: Number(row.volume ?? 0), isClosed: true };
      const sigs = this.strategies.map((s) => s.onMarketData({ regime, closes, highs, lows, latest }));
      const pnl = sigs.filter((s) => s.action === 'BUY').length > sigs.filter((s) => s.action === 'SELL').length ? equity * 0.001 : -equity * 0.0005;
      equity += pnl;
      tradePnls.push(pnl);
      equityCurve.push(equity);
    }

    return computeMetrics(equityCurve, tradePnls);
  }
}
