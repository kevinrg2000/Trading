/**
 * StrategyManager — computes technical indicators and generates trade signals.
 *
 * Indicators used:
 *   • RSI  — momentum / overbought-oversold
 *   • MACD — trend direction & momentum shift
 *   • Bollinger Bands — volatility & mean-reversion
 *
 * Advanced analysis (MarketAnalyzer):
 *   • VWAP  — institutional price benchmark + deviation bands
 *   • Market Profile — POC, VAH/VAL, HVN/LVN zones
 *   • Order Flow — buy/sell delta, cumulative delta divergence
 *
 * The base signal confidence is adjusted ±15% based on how aligned
 * the advanced analysis is with the signal direction.
 */

import {
  RSI,
  MACD,
  BollingerBands,
} from 'technicalindicators';

import {
  Candle,
  OrderBook,
  IndicatorSnapshot,
  TradeSignal,
  MarketRegime,
  AdaptiveThresholds,
  AdvancedAnalysis,
} from '../types';
import { TradeLogger } from '../learning/TradeLogger';
import { MarketAnalyzer } from './MarketAnalyzer';
import { logger } from '../utils/Logger';

const MIN_CANDLES = 50;
const TREND_IMBALANCE_RATIO = 1.35;

export class StrategyManager {
  private tradeLogger: TradeLogger;
  private marketAnalyzer: MarketAnalyzer;

  constructor(tradeLogger: TradeLogger) {
    this.tradeLogger    = tradeLogger;
    this.marketAnalyzer = new MarketAnalyzer();
  }

  // ─── Market Regime ────────────────────────────────────────────────────────

  /**
   * Determine whether the market is currently trending or ranging
   * based on the order book depth imbalance.
   */
  detectRegime(orderBook: OrderBook): MarketRegime {
    if (orderBook.bidDepth === 0 || orderBook.askDepth === 0) return 'unknown';

    const ratio = orderBook.bidDepth / orderBook.askDepth;

    if (ratio >= TREND_IMBALANCE_RATIO) {
      logger.debug('Market regime: TREND (buy pressure)', { ratio: ratio.toFixed(3) });
      return 'trend';
    }

    if (ratio <= 1 / TREND_IMBALANCE_RATIO) {
      logger.debug('Market regime: TREND (sell pressure)', { ratio: ratio.toFixed(3) });
      return 'trend';
    }

    logger.debug('Market regime: RANGE (balanced book)', { ratio: ratio.toFixed(3) });
    return 'range';
  }

  // ─── Indicators ───────────────────────────────────────────────────────────

  computeIndicators(candles: Readonly<Candle[]>): IndicatorSnapshot | null {
    if (candles.length < MIN_CANDLES) {
      logger.warn(`Not enough candles to compute indicators (${candles.length} < ${MIN_CANDLES})`);
      return null;
    }

    const closes  = candles.map(c => c.close);
    const highs   = candles.map(c => c.high);
    const lows    = candles.map(c => c.low);

    // ── RSI (14) ────────────────────────────────────────────────────────────
    const rsiValues = RSI.calculate({ values: closes, period: 14 });
    const rsi = rsiValues.at(-1);
    if (rsi === undefined) return null;

    // ── MACD (12, 26, 9) ────────────────────────────────────────────────────
    const macdResult = MACD.calculate({
      values:             closes,
      fastPeriod:         12,
      slowPeriod:         26,
      signalPeriod:       9,
      SimpleMAOscillator: false,
      SimpleMASignal:     false,
    });
    const macdLast = macdResult.at(-1);
    if (!macdLast || macdLast.MACD === undefined || macdLast.signal === undefined) return null;

    // ── Bollinger Bands (20, ±2σ) ────────────────────────────────────────────
    const bbResult = BollingerBands.calculate({
      values: closes,
      period: 20,
      stdDev: 2,
    });
    const bbLast = bbResult.at(-1);
    if (!bbLast) return null;

    return {
      rsi,
      macd:          macdLast.MACD,
      macdSignal:    macdLast.signal,
      macdHistogram: macdLast.histogram ?? (macdLast.MACD - macdLast.signal),
      bbUpper:       bbLast.upper,
      bbMiddle:      bbLast.middle,
      bbLower:       bbLast.lower,
      lastClose:     closes.at(-1)!,
    };
  }

  // ─── Signal Generation ────────────────────────────────────────────────────

  /**
   * Core signal logic. Returns BUY / SELL / HOLD.
   *
   * Regime-aware:
   *   trend  → follow momentum (RSI + MACD crossover)
   *   range  → mean-reversion (BB bounce + RSI extremes)
   */
  async generateSignal(
    candles: Readonly<Candle[]>,
    orderBook: OrderBook
  ): Promise<TradeSignal> {
    const regime     = this.detectRegime(orderBook);
    const thresholds = await this.tradeLogger.loadThresholds();
    const snap       = this.computeIndicators(candles);

    if (!snap) {
      return this.holdSignal('Insufficient data', regime, thresholds);
    }

    // Base signal from technical indicators
    const base = regime === 'range'
      ? this.rangeSignal(snap, thresholds)
      : this.trendSignal(snap, thresholds);

    if (base.direction === 'HOLD') {
      return { ...base, indicators: snap, regime };
    }

    // Advanced market analysis — adjust confidence based on structural confluence
    const advanced = this.marketAnalyzer.analyze(candles);
    const adjusted = advanced
      ? this.applyAdvancedFilter(base, advanced, regime)
      : base;

    // Block trade if LVN (unpredictable fast move)
    if (advanced?.profile.inLVN) {
      logger.debug('Signal blocked — price in Low Volume Node (fast move risk)');
      return this.holdSignal('LVN zone — skip', regime, thresholds);
    }

    // Block if price is overextended beyond VWAP band 2 in signal direction
    if (advanced) {
      const { distancePct } = advanced.vwap;
      if (base.direction === 'BUY'  && distancePct >  2.5) {
        return this.holdSignal('Price overextended above VWAP band 2', regime, thresholds);
      }
      if (base.direction === 'SELL' && distancePct < -2.5) {
        return this.holdSignal('Price overextended below VWAP band 2', regime, thresholds);
      }
    }

    logger.debug('Signal generated', {
      direction:      adjusted.direction,
      confidence:     adjusted.confidence.toFixed(2),
      reason:         adjusted.reason,
      rsi:            snap.rsi.toFixed(2),
      macdHist:       snap.macdHistogram.toFixed(6),
      regime,
      structureBias:  advanced?.structureBias ?? 'n/a',
      vwapDist:       advanced ? advanced.vwap.distancePct.toFixed(2) + '%' : 'n/a',
      priceZone:      advanced?.profile.priceZone ?? 'n/a',
      cdTrend:        advanced?.orderFlow.cdTrend ?? 'n/a',
      divergence:     advanced?.orderFlow.divergence ?? false,
    });

    return { ...adjusted, indicators: snap, regime };
  }

  /**
   * Adjusts confidence based on structural alignment:
   *   - Each advanced layer (VWAP, profile, order flow) adds ±5% to confidence
   *   - Divergence in order flow applies a -10% penalty
   */
  private applyAdvancedFilter(
    signal: Pick<TradeSignal, 'direction' | 'reason' | 'confidence'>,
    advanced: AdvancedAnalysis,
    regime: MarketRegime
  ): Pick<TradeSignal, 'direction' | 'reason' | 'confidence'> {
    let delta = 0;
    const isBuy = signal.direction === 'BUY';
    const { vwap, profile, orderFlow } = advanced;

    // VWAP alignment
    if (isBuy  && vwap.distancePct > 0)   delta += 0.05;
    if (!isBuy && vwap.distancePct < 0)   delta += 0.05;
    if (isBuy  && vwap.distancePct < 0)   delta -= 0.05;
    if (!isBuy && vwap.distancePct > 0)   delta -= 0.05;

    // Market profile alignment
    if (isBuy  && profile.priceZone === 'above_vah') delta += 0.05;
    if (!isBuy && profile.priceZone === 'below_val') delta += 0.05;
    if (isBuy  && profile.priceZone === 'below_val') delta -= 0.05;
    if (!isBuy && profile.priceZone === 'above_vah') delta -= 0.05;

    // Order flow alignment
    if (isBuy  && orderFlow.cdTrend === 'rising'  && !orderFlow.divergence) delta += 0.05;
    if (!isBuy && orderFlow.cdTrend === 'falling' && !orderFlow.divergence) delta += 0.05;
    if (orderFlow.divergence)                                                delta -= 0.10;

    const newConfidence = Math.max(0, Math.min(1, signal.confidence + delta));
    const confluenceTag = delta > 0 ? ' [+confluence]' : delta < 0 ? ' [-confluence]' : '';

    return {
      ...signal,
      confidence: newConfidence,
      reason: signal.reason + confluenceTag,
    };
  }

  // ─── Trend Strategy ───────────────────────────────────────────────────────
  // Momentum-following: enter when RSI shows strength and MACD confirms direction.

  private trendSignal(
    snap: IndicatorSnapshot,
    t: AdaptiveThresholds
  ): Pick<TradeSignal, 'direction' | 'reason' | 'confidence'> {
    const { rsi, macdHistogram, macdSignal, macd, lastClose, bbUpper, bbLower } = snap;

    // ── BUY conditions ──────────────────────────────────────────────────────
    const rsiBuyOk   = rsi > t.rsiOversold && rsi < 55; // exiting oversold in uptrend
    const macdBuyOk  = macdHistogram > 0 && macd > macdSignal;   // bullish crossover
    const bbBuyOk    = lastClose > snap.bbMiddle;                 // above mid-band

    if (rsiBuyOk && (!t.macdConfirmRequired || macdBuyOk)) {
      const confidence = computeConfidence([
        rsiBuyOk, macdBuyOk, bbBuyOk,
      ]);
      if (confidence >= t.minConfidence) {
        return {
          direction:  'BUY',
          reason:     `Trend BUY — RSI: ${rsi.toFixed(1)}, MACD hist: ${macdHistogram.toFixed(6)}`,
          confidence,
        };
      }
    }

    // ── SELL conditions ─────────────────────────────────────────────────────
    const rsiSellOk  = rsi < t.rsiOverbought && rsi > 45;
    const macdSellOk = macdHistogram < 0 && macd < macdSignal;
    const bbSellOk   = lastClose < snap.bbMiddle;

    if (rsiSellOk && (!t.macdConfirmRequired || macdSellOk)) {
      const confidence = computeConfidence([
        rsiSellOk, macdSellOk, bbSellOk,
      ]);
      if (confidence >= t.minConfidence) {
        return {
          direction:  'SELL',
          reason:     `Trend SELL — RSI: ${rsi.toFixed(1)}, MACD hist: ${macdHistogram.toFixed(6)}`,
          confidence,
        };
      }
    }

    return { direction: 'HOLD', reason: 'No trend signal', confidence: 0 };
  }

  // ─── Range Strategy ───────────────────────────────────────────────────────
  // Mean-reversion: buy at lower band, sell at upper band, confirmed by RSI extremes.

  private rangeSignal(
    snap: IndicatorSnapshot,
    t: AdaptiveThresholds
  ): Pick<TradeSignal, 'direction' | 'reason' | 'confidence'> {
    const { rsi, lastClose, bbUpper, bbLower, bbMiddle, macdHistogram } = snap;

    // Percentage distance from bands
    const bandWidth     = bbUpper - bbLower;
    const distFromLower = (lastClose - bbLower) / bandWidth;
    const distFromUpper = (bbUpper - lastClose) / bandWidth;

    // ── BUY at lower band ───────────────────────────────────────────────────
    const priceBuyOk  = distFromLower < 0.15;   // within 15% of lower band
    const rsiBuyOk    = rsi <= t.rsiOversold + 5;
    const macdBuyOk   = macdHistogram > 0;

    if (priceBuyOk && rsiBuyOk) {
      const conditions = [priceBuyOk, rsiBuyOk, macdBuyOk];
      if (t.bbBounceConfirmRequired) conditions.push(macdBuyOk);

      const confidence = computeConfidence(conditions);
      if (confidence >= t.minConfidence) {
        return {
          direction:  'BUY',
          reason:     `Range BUY — BB lower bounce, RSI: ${rsi.toFixed(1)}`,
          confidence,
        };
      }
    }

    // ── SELL at upper band ──────────────────────────────────────────────────
    const priceSellOk = distFromUpper < 0.15;
    const rsiSellOk   = rsi >= t.rsiOverbought - 5;
    const macdSellOk  = macdHistogram < 0;

    if (priceSellOk && rsiSellOk) {
      const conditions = [priceSellOk, rsiSellOk, macdSellOk];
      if (t.bbBounceConfirmRequired) conditions.push(macdSellOk);

      const confidence = computeConfidence(conditions);
      if (confidence >= t.minConfidence) {
        return {
          direction:  'SELL',
          reason:     `Range SELL — BB upper rejection, RSI: ${rsi.toFixed(1)}`,
          confidence,
        };
      }
    }

    return { direction: 'HOLD', reason: 'No range signal', confidence: 0 };
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────

  private holdSignal(
    reason: string,
    regime: MarketRegime,
    thresholds: AdaptiveThresholds
  ): TradeSignal {
    return {
      direction:  'HOLD',
      reason,
      regime,
      confidence: 0,
      indicators: {
        rsi: 50, macd: 0, macdSignal: 0, macdHistogram: 0,
        bbUpper: 0, bbMiddle: 0, bbLower: 0, lastClose: 0,
      },
    };
  }
}

/**
 * Simple confidence score: ratio of true conditions.
 * Can be enhanced with weighted scoring if needed.
 */
function computeConfidence(conditions: boolean[]): number {
  const trueCount = conditions.filter(Boolean).length;
  return trueCount / conditions.length;
}
