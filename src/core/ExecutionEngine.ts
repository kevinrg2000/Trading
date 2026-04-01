/**
 * ExecutionEngine — places and manages orders via CCXT.
 *
 * Responsibilities:
 *   - Place market / limit orders with balance validation
 *   - Monitor open positions every tick and close at SL/TP
 *   - Emit events consumed by the main loop
 */

import { Exchange } from 'ccxt';
import { EventEmitter } from 'events';
import {
  TradeRecord,
  OrderResult,
  IndicatorSnapshot,
  MarketRegime,
} from '../types';
import { RiskManager, PositionSize } from './RiskManager';
import { TradeLogger } from '../learning/TradeLogger';
import { CircuitBreaker } from '../utils/CircuitBreaker';
import { logger } from '../utils/Logger';

// Emitted events:
//   'trade:opened'  → TradeRecord
//   'trade:closed'  → TradeRecord
//   'circuit:trip'  → CircuitBreakerState

export class ExecutionEngine extends EventEmitter {
  private exchange: Exchange;
  private riskManager: RiskManager;
  private tradeLogger: TradeLogger;
  private circuitBreaker: CircuitBreaker;
  readonly symbol: string;

  constructor(
    exchange: Exchange,
    riskManager: RiskManager,
    tradeLogger: TradeLogger,
    circuitBreaker: CircuitBreaker,
    symbol: string
  ) {
    super();
    this.exchange       = exchange;
    this.riskManager    = riskManager;
    this.tradeLogger    = tradeLogger;
    this.circuitBreaker = circuitBreaker;
    this.symbol         = symbol;
  }

  // ─── Order Entry ──────────────────────────────────────────────────────────

  async openPosition(
    direction: 'BUY' | 'SELL',
    balance: number,
    currentPrice: number,
    indicators: IndicatorSnapshot,
    regime: MarketRegime
  ): Promise<TradeRecord | null> {
    // Guard: circuit breaker
    if (this.circuitBreaker.isTriggered()) {
      logger.warn('ExecutionEngine: circuit breaker is active — trade blocked');
      return null;
    }

    // Guard: balance
    if (!this.riskManager.hasSufficientBalance(balance)) return null;

    // Guard: no duplicate open position for same symbol
    const open = (await this.tradeLogger.getOpenTrades()).filter(t => t.symbol === this.symbol);
    if (open.length > 0) {
      logger.debug('Already have an open position — skipping new entry', { count: open.length });
      return null;
    }

    const sizing = this.riskManager.calcPosition(direction, currentPrice, balance, indicators);
    if (!sizing) return null;

    try {
      const orderResult = await this.placeOrder(direction, sizing, currentPrice);
      const actualEntry = orderResult.price || currentPrice;

      const record = await this.tradeLogger.openTrade({
        symbol:     this.symbol,
        direction,
        entryPrice: actualEntry,
        amount:     sizing.amountBase,
        costUsdt:   sizing.costUsdt,
        slPrice:    sizing.slPrice,
        tpPrice:    sizing.tpPrice,
        openedAt:   Date.now(),
        indicators,
        regime,
      });

      this.emit('trade:opened', record);
      return record;
    } catch (err) {
      logger.error('ExecutionEngine: openPosition failed', { error: String(err), direction });
      return null;
    }
  }

  // ─── SL/TP Monitor ───────────────────────────────────────────────────────

  /**
   * Call this on every price tick to check if any open trade should be closed.
   */
  async monitorPositions(currentPrice: number): Promise<void> {
    const openTrades = await this.tradeLogger.getOpenTrades();

    for (const trade of openTrades) {
      const exitReason = this.riskManager.checkExit(
        trade.direction,
        currentPrice,
        trade.slPrice,
        trade.tpPrice
      );

      if (!exitReason) continue;

      try {
        // Place a closing market order
        const closeSide = trade.direction === 'BUY' ? 'SELL' : 'BUY';
        await this.exchange.createMarketOrder(this.symbol, closeSide, trade.amount);

        const closed = await this.tradeLogger.closeTrade(trade.id, currentPrice, exitReason);
        if (!closed) continue;

        // Register PnL with circuit breaker
        const tripped = this.circuitBreaker.registerPnl(closed.pnlUsdt ?? 0);
        if (tripped) {
          this.emit('circuit:trip', this.circuitBreaker.getState());
        }

        this.emit('trade:closed', closed);
      } catch (err) {
        logger.error('ExecutionEngine: failed to close position', {
          tradeId: trade.id,
          error:   String(err),
        });
      }
    }
  }

  // ─── Private ─────────────────────────────────────────────────────────────

  private async placeOrder(
    direction: 'BUY' | 'SELL',
    sizing: PositionSize,
    currentPrice: number
  ): Promise<OrderResult> {
    const side   = direction.toLowerCase() as 'buy' | 'sell';
    const amount = sizing.amountBase;

    // For scalping we use market orders for immediate fill.
    // Switch to limit orders if you want to reduce slippage on liquid pairs.
    const raw = await this.exchange.createMarketOrder(this.symbol, side, amount);

    const result: OrderResult = {
      orderId:   String(raw.id),
      symbol:    raw.symbol,
      side:      side,
      type:      'market',
      price:     (raw.average ?? raw.price ?? currentPrice) as number,
      amount:    (raw.amount ?? amount) as number,
      cost:      (raw.cost   ?? sizing.costUsdt) as number,
      status:    String(raw.status),
      timestamp: (raw.timestamp ?? Date.now()) as number,
    };

    logger.info(`Order placed — ${direction} ${amount.toFixed(6)} ${this.symbol}`, {
      orderId: result.orderId,
      price:   result.price.toFixed(4),
      cost:    result.cost.toFixed(2) + ' USDT',
    });

    return result;
  }
}
