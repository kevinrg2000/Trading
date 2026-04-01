/**
 * RiskManager — computes dynamic Stop-Loss and Take-Profit levels
 * and validates position sizing against available balance.
 *
 * Dynamic SL/TP:
 *   - Base percentages from config
 *   - Widened during high-volatility periods (BB width > threshold)
 *   - Risk/Reward ratio enforced (default 1:2)
 */

import { Candle, IndicatorSnapshot } from '../types';
import { logger } from '../utils/Logger';

const MIN_RISK_REWARD = 1.5; // minimum reward per unit of risk

export interface RiskParams {
  slPct:           number;  // base SL percentage (e.g. 0.5 for 0.5%)
  tpPct:           number;  // base TP percentage (e.g. 1.0 for 1.0%)
  riskPerTradePct: number;  // % of balance to risk per trade
  orderAmountUsdt: number;  // fixed USDT amount per trade (alternative to % sizing)
}

export interface PositionSize {
  amountBase:  number;  // how many units of base currency to buy
  costUsdt:    number;  // total cost in USDT
  slPrice:     number;
  tpPrice:     number;
  slPctActual: number;
  tpPctActual: number;
}

export class RiskManager {
  private params: RiskParams;

  constructor(params: RiskParams) {
    this.params = params;
  }

  /**
   * Calculate position size and SL/TP prices.
   *
   * @param direction  'BUY' or 'SELL'
   * @param entryPrice current market price
   * @param balance    available quote balance (USDT)
   * @param indicators current indicator snapshot (for volatility adjustment)
   */
  calcPosition(
    direction: 'BUY' | 'SELL',
    entryPrice: number,
    balance: number,
    indicators: IndicatorSnapshot
  ): PositionSize | null {
    if (balance <= 0) {
      logger.warn('RiskManager: zero balance, cannot size position');
      return null;
    }

    // Volatility multiplier from Bollinger Band width
    const bbWidthPct = ((indicators.bbUpper - indicators.bbLower) / indicators.bbMiddle) * 100;
    const volMultiplier = this.volatilityMultiplier(bbWidthPct);

    const slPct = this.params.slPct * volMultiplier;
    const tpPct = Math.max(this.params.tpPct * volMultiplier, slPct * MIN_RISK_REWARD);

    // Position amount — use fixed USDT amount (safer for scalping)
    const costUsdt = Math.min(this.params.orderAmountUsdt, balance * 0.95); // never use >95%

    if (costUsdt < 1) {
      logger.warn('RiskManager: computed cost < 1 USDT, skipping');
      return null;
    }

    const amountBase = costUsdt / entryPrice;

    const slPrice = direction === 'BUY'
      ? entryPrice * (1 - slPct / 100)
      : entryPrice * (1 + slPct / 100);

    const tpPrice = direction === 'BUY'
      ? entryPrice * (1 + tpPct / 100)
      : entryPrice * (1 - tpPct / 100);

    logger.debug('Position sized', {
      direction,
      entryPrice,
      slPrice:     slPrice.toFixed(4),
      tpPrice:     tpPrice.toFixed(4),
      slPct:       slPct.toFixed(3) + '%',
      tpPct:       tpPct.toFixed(3) + '%',
      costUsdt:    costUsdt.toFixed(2),
      amountBase:  amountBase.toFixed(6),
      bbWidthPct:  bbWidthPct.toFixed(3) + '%',
      volMultiplier: volMultiplier.toFixed(2),
    });

    return { amountBase, costUsdt, slPrice, tpPrice, slPctActual: slPct, tpPctActual: tpPct };
  }

  /**
   * Check if an open trade has hit SL or TP.
   * Returns the close reason or null if neither level reached.
   */
  checkExit(
    direction: 'BUY' | 'SELL',
    currentPrice: number,
    slPrice: number,
    tpPrice: number
  ): 'stop_loss' | 'take_profit' | null {
    if (direction === 'BUY') {
      if (currentPrice <= slPrice) return 'stop_loss';
      if (currentPrice >= tpPrice) return 'take_profit';
    } else {
      if (currentPrice >= slPrice) return 'stop_loss';
      if (currentPrice <= tpPrice) return 'take_profit';
    }
    return null;
  }

  /**
   * Returns true if the balance is sufficient to place a trade.
   */
  hasSufficientBalance(balance: number): boolean {
    const required = this.params.orderAmountUsdt * 1.01; // +1% for fees buffer
    const ok = balance >= required;
    if (!ok) {
      logger.warn('Insufficient balance', {
        balance:  balance.toFixed(2),
        required: required.toFixed(2),
      });
    }
    return ok;
  }

  // ─── Private ──────────────────────────────────────────────────────────────

  /**
   * Scale SL/TP with volatility:
   *   bbWidthPct < 1%  → low volatility  → 0.8× (tighter)
   *   bbWidthPct 1–3%  → normal          → 1.0×
   *   bbWidthPct > 3%  → high volatility → 1.2× (wider, or skip trade)
   */
  private volatilityMultiplier(bbWidthPct: number): number {
    if (bbWidthPct < 1)   return 0.8;
    if (bbWidthPct <= 3)  return 1.0;
    if (bbWidthPct <= 5)  return 1.2;
    return 1.5; // very high volatility — widen significantly
  }
}
