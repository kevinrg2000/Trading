import { env } from '../config/env';
import { DrawdownGuard } from './drawdown-guard';
import { ExposureLimits } from './exposure-limits';
import { KillSwitch } from './kill-switch';
import { PositionSizing } from './position-sizing';

export class RiskEngine {
  private readonly sizing = new PositionSizing();
  private readonly dd = new DrawdownGuard();
  private readonly exposure = new ExposureLimits();
  private readonly killSwitch = new KillSwitch();

  calcOrderQty(balance: number, entry: number, stop: number): number {
    return this.sizing.fixedRisk(balance, env.MAX_POSITION_RISK_PCT, entry, stop);
  }

  allowNewPosition(openCount: number, symbolExposurePct: number): boolean {
    return this.exposure.canOpen(openCount, env.MAX_CONCURRENT_POSITIONS) && this.exposure.symbolExposureAllowed(symbolExposurePct, env.MAX_SYMBOL_EXPOSURE_PCT);
  }

  shouldStopTrading(equityStart: number, equityNow: number): boolean {
    return this.dd.breached(env.MAX_DAILY_DRAWDOWN_PCT, equityStart, equityNow);
  }

  shouldTriggerEmergency(lastPrice: number, currentPrice: number, orderFailures: number, wsConnected: boolean): boolean {
    return this.killSwitch.shouldTriggerFlashCrash(lastPrice, currentPrice, env.FLASH_CRASH_THRESHOLD_PCT) || this.killSwitch.shouldTriggerCircuitBreaker(orderFailures, env.ORDER_FAILURE_THRESHOLD, wsConnected);
  }
}
