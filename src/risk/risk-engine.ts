import { env } from '../config/env';
import { exceededDailyDrawdown } from './drawdown-guard';
import { canOpenPosition } from './exposure-limits';
import { shouldKill } from './kill-switch';

export class RiskEngine {
  allowTrade(params: {
    openCount: number;
    symbolExposure: number;
    maxOpen: number;
    maxSymbolExposure: number;
    dailyPnlPct: number;
    flashCrash: boolean;
    circuitBreaker: boolean;
  }): boolean {
    const gate = canOpenPosition(params.openCount, params.maxOpen, params.symbolExposure, params.maxSymbolExposure);
    const kill = shouldKill({
      flashCrash: params.flashCrash,
      circuitBreaker: params.circuitBreaker,
      dailyLoss: exceededDailyDrawdown(params.dailyPnlPct, env.MAX_DAILY_DRAWDOWN_PCT),
    });
    return gate && !kill;
  }
}
