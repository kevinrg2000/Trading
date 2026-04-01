import { CircuitBreakerState } from '../types';
import { logger } from './Logger';

export class CircuitBreaker {
  private state: CircuitBreakerState;
  private readonly maxDailyLossPct: number;

  constructor(sessionStartBalance: number, maxDailyLossPct: number) {
    this.maxDailyLossPct = maxDailyLossPct;
    this.state = {
      triggered: false,
      dailyPnlUsdt: 0,
      dailyPnlPct: 0,
      sessionStartBalance,
    };
  }

  /**
   * Register a closed trade's PnL. Returns true if the circuit was just triggered.
   */
  registerPnl(pnlUsdt: number): boolean {
    if (this.state.triggered) return true;

    this.state.dailyPnlUsdt += pnlUsdt;
    this.state.dailyPnlPct =
      (this.state.dailyPnlUsdt / this.state.sessionStartBalance) * 100;

    logger.debug('CircuitBreaker PnL update', {
      dailyPnlUsdt: this.state.dailyPnlUsdt.toFixed(4),
      dailyPnlPct: this.state.dailyPnlPct.toFixed(2) + '%',
    });

    if (this.state.dailyPnlPct <= -Math.abs(this.maxDailyLossPct)) {
      this.state.triggered = true;
      this.state.triggeredAt = Date.now();
      logger.error(
        `🔴 CIRCUIT BREAKER TRIGGERED — daily loss ${this.state.dailyPnlPct.toFixed(2)}% ` +
          `exceeds limit of -${this.maxDailyLossPct}%. Bot halted.`,
        { dailyPnlUsdt: this.state.dailyPnlUsdt }
      );
      return true;
    }

    return false;
  }

  isTriggered(): boolean {
    return this.state.triggered;
  }

  getState(): Readonly<CircuitBreakerState> {
    return { ...this.state };
  }

  /** Call at the start of a new trading day to reset counters */
  reset(newBalance: number): void {
    this.state = {
      triggered: false,
      dailyPnlUsdt: 0,
      dailyPnlPct: 0,
      sessionStartBalance: newBalance,
    };
    logger.info('CircuitBreaker reset for new session', { balance: newBalance });
  }
}
