import { CircuitBreakerState } from '../types';
import { logger } from './Logger';

const MAX_CONSECUTIVE_LOSSES = 3;

export class CircuitBreaker {
  private state: CircuitBreakerState;
  private readonly maxDailyLossPct: number;
  private consecutiveLosses = 0;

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
   * Trips on EITHER:
   *   a) Daily drawdown >= maxDailyLossPct (e.g. 5%)
   *   b) 3 consecutive losing trades
   */
  registerPnl(pnlUsdt: number): boolean {
    if (this.state.triggered) return true;

    this.state.dailyPnlUsdt += pnlUsdt;
    this.state.dailyPnlPct =
      (this.state.dailyPnlUsdt / this.state.sessionStartBalance) * 100;

    // Track consecutive losses
    if (pnlUsdt < 0) {
      this.consecutiveLosses++;
    } else {
      this.consecutiveLosses = 0;
    }

    logger.debug('CircuitBreaker PnL update', {
      dailyPnlUsdt:       this.state.dailyPnlUsdt.toFixed(4),
      dailyPnlPct:        this.state.dailyPnlPct.toFixed(2) + '%',
      consecutiveLosses:  this.consecutiveLosses,
    });

    // Drawdown limit
    if (this.state.dailyPnlPct <= -Math.abs(this.maxDailyLossPct)) {
      return this.trip(
        `daily loss ${this.state.dailyPnlPct.toFixed(2)}% exceeds limit of -${this.maxDailyLossPct}%`
      );
    }

    // Consecutive losses limit
    if (this.consecutiveLosses >= MAX_CONSECUTIVE_LOSSES) {
      return this.trip(`${MAX_CONSECUTIVE_LOSSES} consecutive losing trades`);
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
    this.consecutiveLosses = 0;
    this.state = {
      triggered: false,
      dailyPnlUsdt: 0,
      dailyPnlPct: 0,
      sessionStartBalance: newBalance,
    };
    logger.info('CircuitBreaker reset for new session', { balance: newBalance });
  }

  // ─── Private ───────────────────────────────────────────────────────────────

  private trip(reason: string): boolean {
    this.state.triggered  = true;
    this.state.triggeredAt = Date.now();
    logger.error(`🔴 CIRCUIT BREAKER TRIGGERED — ${reason}. Bot halted.`, {
      dailyPnlUsdt:       this.state.dailyPnlUsdt.toFixed(4),
      dailyPnlPct:        this.state.dailyPnlPct.toFixed(2) + '%',
      consecutiveLosses:  this.consecutiveLosses,
    });
    return true;
  }
}
