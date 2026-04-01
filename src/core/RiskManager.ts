/**
 * RiskManager — position sizing + dynamic SL/TP management.
 *
 * Features:
 *   1. Volatility-adjusted initial SL/TP (BB width)
 *   2. Breakeven stop — move SL to entry when profit ≥ breakevenTriggerPct
 *   3. Trailing stop  — follow price at a dynamic distance once profit ≥ trailTriggerPct
 *      Trail distance adapts to BB width: wider in volatile markets, tighter in quiet ones
 *   4. Early TP detection — close when reversal signals appear and profit is meaningful
 */

import { IndicatorSnapshot } from '../types';
import { logger } from '../utils/Logger';

const MIN_RISK_REWARD = 1.5;

export interface RiskParams {
  slPct:                number;  // base SL %
  tpPct:                number;  // base TP %
  riskPerTradePct:      number;
  orderAmountUsdt:      number;
  breakevenTriggerPct:  number;  // profit % to move SL to entry  (default 0.3)
  trailTriggerPct:      number;  // profit % to start trailing    (default 0.5)
  trailDistancePct:     number;  // min trail distance %          (default 0.3)
  earlyTpRsiThreshold:  number;  // RSI level for early TP signal (default 72)
}

export interface PositionSize {
  amountBase:  number;
  costUsdt:    number;
  slPrice:     number;
  tpPrice:     number;
  slPctActual: number;
  tpPctActual: number;
}

export interface DynamicSLResult {
  newSL:  number;
  phase:  'breakeven' | 'trailing';
  reason: string;
}

export class RiskManager {
  private params: RiskParams;

  constructor(params: RiskParams) {
    this.params = params;
  }

  // ─── Initial Position Sizing ──────────────────────────────────────────────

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

    const bbWidthPct   = this.bbWidth(indicators);
    const volMultiplier = this.volatilityMultiplier(bbWidthPct);
    const slPct = this.params.slPct * volMultiplier;
    const tpPct = Math.max(this.params.tpPct * volMultiplier, slPct * MIN_RISK_REWARD);

    const costUsdt  = Math.min(this.params.orderAmountUsdt, balance * 0.95);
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
      direction, entryPrice,
      slPrice: slPrice.toFixed(4), tpPrice: tpPrice.toFixed(4),
      slPct: slPct.toFixed(3) + '%', tpPct: tpPct.toFixed(3) + '%',
      costUsdt: costUsdt.toFixed(2), bbWidthPct: bbWidthPct.toFixed(3) + '%',
    });

    return { amountBase, costUsdt, slPrice, tpPrice, slPctActual: slPct, tpPctActual: tpPct };
  }

  // ─── Static SL/TP Check ───────────────────────────────────────────────────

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

  // ─── Dynamic Trailing SL ─────────────────────────────────────────────────

  /**
   * Returns a new SL if it should be moved, or null if no change is needed.
   *
   * Phases (BUY example):
   *   profit ≥ breakevenTriggerPct  → move SL to entry price
   *   profit ≥ trailTriggerPct      → trail SL at dynamic distance below price
   *
   * Trail distance = max(trailDistancePct, bbWidthPct × 0.35)
   * This widens automatically in volatile markets to avoid premature stops.
   *
   * @param highWaterMark  highest price seen since entry (for BUY) — tracked externally
   */
  calcDynamicSL(
    direction: 'BUY' | 'SELL',
    entryPrice: number,
    currentPrice: number,
    currentSL: number,
    highWaterMark: number,
    indicators: IndicatorSnapshot
  ): DynamicSLResult | null {
    const profitPct = direction === 'BUY'
      ? ((currentPrice - entryPrice) / entryPrice) * 100
      : ((entryPrice - currentPrice) / entryPrice) * 100;

    // Phase 1: not yet in enough profit — keep original SL
    if (profitPct < this.params.breakevenTriggerPct) return null;

    const bbWidthPct     = this.bbWidth(indicators);
    const dynamicTrailDist = Math.max(
      this.params.trailDistancePct,
      bbWidthPct * 0.35          // adapt to market volatility
    );

    if (direction === 'BUY') {
      const hwm = Math.max(highWaterMark, currentPrice);

      if (profitPct >= this.params.trailTriggerPct) {
        // Phase 3 — trail below high water mark
        const candidateSL = hwm * (1 - dynamicTrailDist / 100);
        if (candidateSL > currentSL) {
          return {
            newSL:  candidateSL,
            phase:  'trailing',
            reason: `Trail @ HWM ${hwm.toFixed(4)} - ${dynamicTrailDist.toFixed(2)}% (BB ${bbWidthPct.toFixed(2)}%)`,
          };
        }
      } else {
        // Phase 2 — breakeven
        if (entryPrice > currentSL) {
          return {
            newSL:  entryPrice,
            phase:  'breakeven',
            reason: `Breakeven — profit ${profitPct.toFixed(3)}% ≥ trigger ${this.params.breakevenTriggerPct}%`,
          };
        }
      }
    } else {
      // SELL mirror logic
      const hwm = Math.min(highWaterMark, currentPrice); // lowest price for SELL

      if (profitPct >= this.params.trailTriggerPct) {
        const candidateSL = hwm * (1 + dynamicTrailDist / 100);
        if (candidateSL < currentSL) {
          return {
            newSL:  candidateSL,
            phase:  'trailing',
            reason: `Trail @ HWM ${hwm.toFixed(4)} + ${dynamicTrailDist.toFixed(2)}%`,
          };
        }
      } else {
        if (entryPrice < currentSL) {
          return {
            newSL:  entryPrice,
            phase:  'breakeven',
            reason: `Breakeven — profit ${profitPct.toFixed(3)}%`,
          };
        }
      }
    }

    return null;
  }

  // ─── Early Take-Profit ────────────────────────────────────────────────────

  /**
   * Returns true when at least 2 reversal signals appear and the trade
   * has captured at least 50% of the expected TP distance.
   * Avoids exiting too early on noise.
   */
  shouldTakeEarlyProfit(
    direction: 'BUY' | 'SELL',
    entryPrice: number,
    currentPrice: number,
    tpPrice: number,
    indicators: IndicatorSnapshot
  ): boolean {
    const { rsi, macdHistogram, bbUpper, bbLower, lastClose } = indicators;

    // Must have captured at least half the expected TP move
    const tpDistPct  = Math.abs(tpPrice - entryPrice) / entryPrice * 100;
    const profitPct  = direction === 'BUY'
      ? (currentPrice - entryPrice) / entryPrice * 100
      : (entryPrice - currentPrice) / entryPrice * 100;

    if (profitPct < tpDistPct * 0.5) return false;

    // Reversal signals
    let reversalCount = 0;

    if (direction === 'BUY') {
      if (rsi >= this.params.earlyTpRsiThreshold)       reversalCount++; // overbought
      if (macdHistogram < 0)                             reversalCount++; // momentum turned
      if (lastClose >= bbUpper * 0.998)                  reversalCount++; // price at upper band
    } else {
      if (rsi <= 100 - this.params.earlyTpRsiThreshold) reversalCount++; // oversold
      if (macdHistogram > 0)                             reversalCount++; // momentum turned
      if (lastClose <= bbLower * 1.002)                  reversalCount++; // price at lower band
    }

    if (reversalCount >= 2) {
      logger.debug('Early TP signal', {
        direction, profitPct: profitPct.toFixed(3) + '%',
        tpDistPct: tpDistPct.toFixed(3) + '%', reversalCount,
        rsi: rsi.toFixed(1), macdHistogram: macdHistogram.toFixed(6),
      });
      return true;
    }

    return false;
  }

  // ─── Balance Check ────────────────────────────────────────────────────────

  hasSufficientBalance(balance: number): boolean {
    const required = this.params.orderAmountUsdt * 1.01;
    const ok = balance >= required;
    if (!ok) logger.warn('Insufficient balance', { balance: balance.toFixed(2), required: required.toFixed(2) });
    return ok;
  }

  // ─── Private ─────────────────────────────────────────────────────────────

  private bbWidth(indicators: IndicatorSnapshot): number {
    if (indicators.bbMiddle === 0) return 2;
    return ((indicators.bbUpper - indicators.bbLower) / indicators.bbMiddle) * 100;
  }

  private volatilityMultiplier(bbWidthPct: number): number {
    if (bbWidthPct < 1)  return 0.8;
    if (bbWidthPct <= 3) return 1.0;
    if (bbWidthPct <= 5) return 1.2;
    return 1.5;
  }
}
