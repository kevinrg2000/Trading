import { Kline } from '../types';
export class KlineStreamService {
  private readonly history: Kline[] = [];
  push(kline: Kline): void { this.history.push(kline); if (this.history.length > 1000) this.history.shift(); }
  latestCloses(limit = 200): number[] { return this.history.slice(-limit).map((k) => k.close); }
  latestHighs(limit = 200): number[] { return this.history.slice(-limit).map((k) => k.high); }
  latestLows(limit = 200): number[] { return this.history.slice(-limit).map((k) => k.low); }
}
