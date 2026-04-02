/**
 * MarketAnalyzer — institutional-grade market context
 *
 * Three analysis layers:
 *
 * 1. VWAP (Volume Weighted Average Price)
 *    The benchmark price "institutions paid on average" during the session.
 *    Price above VWAP = buyers in control. Below = sellers.
 *    ±1σ / ±2σ bands show statistically significant deviations.
 *
 * 2. Market Profile
 *    Builds a volume-at-price histogram from OHLCV candles.
 *    POC  = price with most volume → strong magnet/rejection level
 *    VAH/VAL = 70% of session volume → "fair value" zone
 *    HVN  = high-volume nodes → expect slow price action / rejection
 *    LVN  = low-volume nodes  → expect fast moves through (vacuum)
 *
 * 3. Order Flow (approximated from OHLCV)
 *    Real order flow needs tick data. We approximate delta from candle
 *    anatomy: body size vs range determines buy/sell pressure ratio.
 *    CumulativeDelta trend vs price trend reveals divergences.
 */

import { Candle, VWAPData, MarketProfile, OrderFlowData, AdvancedAnalysis } from '../types';
import { logger } from '../utils/Logger';

// How many candles to look back for each calculation
const VWAP_WINDOW    = 480;   // ~8h on 1m chart
const PROFILE_WINDOW = 288;   // ~4h on 1m chart
const OF_WINDOW      = 60;    // ~1h for order flow trend
const PROFILE_BUCKETS = 60;   // price level resolution

export class MarketAnalyzer {

  analyze(candles: Readonly<Candle[]>): AdvancedAnalysis | null {
    if (candles.length < 60) return null;

    const vwap      = this.computeVWAP(candles);
    const profile   = this.computeMarketProfile(candles);
    const orderFlow = this.computeOrderFlow(candles);

    if (!vwap || !profile || !orderFlow) return null;

    const { structureBias, confluenceScore } = this.summarise(vwap, profile, orderFlow);

    return { vwap, profile, orderFlow, structureBias, confluenceScore };
  }

  // ─── VWAP ─────────────────────────────────────────────────────────────────

  computeVWAP(candles: Readonly<Candle[]>): VWAPData | null {
    const window = candles.slice(-VWAP_WINDOW);
    if (window.length < 10) return null;

    const currentPrice = window.at(-1)!.close;

    // Typical price = (H+L+C)/3
    let sumPV = 0, sumV = 0;
    const typicals: number[] = [];

    for (const c of window) {
      const tp = (c.high + c.low + c.close) / 3;
      sumPV += tp * c.volume;
      sumV  += c.volume;
      typicals.push(tp);
    }

    if (sumV === 0) return null;
    const vwap = sumPV / sumV;

    // Standard deviation of (typical_price - VWAP) weighted by volume
    let sumV2 = 0, sumVarV = 0;
    for (let i = 0; i < window.length; i++) {
      const diff = typicals[i]! - vwap;
      sumVarV += diff * diff * window[i]!.volume;
      sumV2   += window[i]!.volume;
    }
    const stdDev = Math.sqrt(sumVarV / sumV2);

    const distancePct = ((currentPrice - vwap) / vwap) * 100;

    logger.debug('VWAP computed', {
      vwap:        vwap.toFixed(4),
      distancePct: distancePct.toFixed(3) + '%',
      stdDev:      stdDev.toFixed(4),
    });

    return {
      vwap,
      band1Upper: vwap + stdDev,
      band1Lower: vwap - stdDev,
      band2Upper: vwap + 2 * stdDev,
      band2Lower: vwap - 2 * stdDev,
      distancePct,
    };
  }

  // ─── Market Profile ───────────────────────────────────────────────────────

  computeMarketProfile(candles: Readonly<Candle[]>): MarketProfile | null {
    const window = candles.slice(-PROFILE_WINDOW);
    if (window.length < 20) return null;

    const currentPrice = window.at(-1)!.close;
    const globalHigh   = Math.max(...window.map(c => c.high));
    const globalLow    = Math.min(...window.map(c => c.low));
    const range        = globalHigh - globalLow;
    if (range === 0) return null;

    const bucketSize = range / PROFILE_BUCKETS;

    // Volume at each price bucket
    const volumeMap = new Map<number, number>(); // bucket index → volume

    for (const candle of window) {
      const startBucket = Math.floor((candle.low  - globalLow) / bucketSize);
      const endBucket   = Math.floor((candle.high - globalLow) / bucketSize);
      const bucketsHit  = Math.max(1, endBucket - startBucket + 1);
      const volPerBucket = candle.volume / bucketsHit;

      for (let b = startBucket; b <= endBucket && b < PROFILE_BUCKETS; b++) {
        volumeMap.set(b, (volumeMap.get(b) ?? 0) + volPerBucket);
      }
    }

    // POC
    let pocBucket = 0, maxVol = 0;
    for (const [bucket, vol] of volumeMap) {
      if (vol > maxVol) { maxVol = vol; pocBucket = bucket; }
    }
    const poc = globalLow + (pocBucket + 0.5) * bucketSize;

    // Value Area (70% of total volume)
    const totalVol = [...volumeMap.values()].reduce((a, b) => a + b, 0);
    const target   = totalVol * 0.70;

    const sorted = [...volumeMap.entries()].sort((a, b) => b[1] - a[1]);
    let accumulated = 0, vaBuckets = new Set<number>();
    for (const [bucket, vol] of sorted) {
      accumulated += vol;
      vaBuckets.add(bucket);
      if (accumulated >= target) break;
    }

    const vahBucket = Math.max(...vaBuckets);
    const valBucket = Math.min(...vaBuckets);
    const vah = globalLow + (vahBucket + 1) * bucketSize;
    const val = globalLow + valBucket * bucketSize;

    // HVN / LVN detection
    const avgVol = totalVol / volumeMap.size;
    const hvn: number[] = [], lvn: number[] = [];

    for (const [bucket, vol] of volumeMap) {
      const price = globalLow + (bucket + 0.5) * bucketSize;
      if (vol >= avgVol * 1.5) hvn.push(price);
      else if (vol <= avgVol * 0.4) lvn.push(price);
    }

    // Determine current price zone and LVN proximity
    const priceZone = currentPrice > vah ? 'above_vah'
                    : currentPrice < val ? 'below_val'
                    : 'value_area';

    const inLVN = lvn.some(l => Math.abs(currentPrice - l) / currentPrice < 0.002); // within 0.2%

    logger.debug('Market Profile computed', {
      poc: poc.toFixed(4), vah: vah.toFixed(4), val: val.toFixed(4),
      priceZone, inLVN, hvnCount: hvn.length, lvnCount: lvn.length,
    });

    return { poc, vah, val, hvn, lvn, priceZone, inLVN };
  }

  // ─── Order Flow (OHLCV approximation) ─────────────────────────────────────
  //
  // Delta per candle: we estimate buy/sell pressure from candle anatomy.
  //
  //   range  = high - low
  //   body   = |close - open|
  //   buyPct = 0.5 + 0.5 × (body/range) × sign  (if green: sign=+1, red: -1)
  //
  // This gives 50-100% buy weight for a full-body green candle,
  // and 0-50% for a full-body red candle.

  computeOrderFlow(candles: Readonly<Candle[]>): OrderFlowData | null {
    const window = candles.slice(-OF_WINDOW);
    if (window.length < 20) return null;

    const deltas: number[] = [];
    let totalBuy = 0, totalSell = 0;

    for (const c of window) {
      const range = c.high - c.low;
      let buyPct: number;

      if (range === 0) {
        buyPct = 0.5;
      } else {
        const body   = Math.abs(c.close - c.open);
        const ratio  = body / range;
        buyPct = c.close >= c.open
          ? 0.5 + 0.5 * ratio    // green candle: 50–100% buying
          : 0.5 - 0.5 * ratio;   // red candle:   0–50%  buying
      }

      const buyVol  = c.volume * buyPct;
      const sellVol = c.volume * (1 - buyPct);
      totalBuy  += buyVol;
      totalSell += sellVol;
      deltas.push(buyVol - sellVol);
    }

    const delta           = deltas.at(-1) ?? 0;
    const cumulativeDelta = deltas.reduce((a, b) => a + b, 0);

    // CD trend: compare first half vs second half of the window
    const half    = Math.floor(deltas.length / 2);
    const cdFirst = deltas.slice(0, half).reduce((a, b) => a + b, 0);
    const cdSecond = deltas.slice(half).reduce((a, b) => a + b, 0);
    const cdTrend: OrderFlowData['cdTrend'] =
      cdSecond > cdFirst * 1.05 ? 'rising'
      : cdSecond < cdFirst * 0.95 ? 'falling'
      : 'flat';

    // Price/delta divergence: price making new high but CD falling (or vice versa)
    const priceStart = window[0]!.close;
    const priceEnd   = window.at(-1)!.close;
    const priceUp    = priceEnd > priceStart;
    const divergence = (priceUp && cdTrend === 'falling') || (!priceUp && cdTrend === 'rising');

    const buyPressurePct = totalBuy / (totalBuy + totalSell) * 100;

    logger.debug('Order Flow computed', {
      delta:           delta.toFixed(4),
      cumulativeDelta: cumulativeDelta.toFixed(4),
      cdTrend,
      divergence,
      buyPressurePct:  buyPressurePct.toFixed(1) + '%',
    });

    return { delta, cumulativeDelta, cdTrend, divergence, buyPressurePct };
  }

  // ─── Summary ──────────────────────────────────────────────────────────────

  private summarise(
    vwap: VWAPData,
    profile: MarketProfile,
    of: OrderFlowData
  ): { structureBias: AdvancedAnalysis['structureBias']; confluenceScore: number } {
    let bullish = 0, bearish = 0;

    // VWAP signals
    if (vwap.distancePct > 0.1)  bullish++;
    if (vwap.distancePct < -0.1) bearish++;
    // Overextension reversal signals
    if (vwap.distancePct > 2)    bearish++;  // too far above → fade
    if (vwap.distancePct < -2)   bullish++;  // too far below → bounce

    // Market profile signals
    if (profile.priceZone === 'above_vah') bullish++;
    if (profile.priceZone === 'below_val') bearish++;
    if (profile.priceZone === 'value_area') {
      // Inside value area — slight bias toward POC mean-reversion
      // no strong signal
    }

    // Order flow signals
    if (of.cdTrend === 'rising'  && !of.divergence) bullish++;
    if (of.cdTrend === 'falling' && !of.divergence) bearish++;
    if (of.buyPressurePct > 58)  bullish++;
    if (of.buyPressurePct < 42)  bearish++;
    if (of.divergence)           bearish += 0.5; // divergence is weakening signal

    const total = bullish + bearish;
    const confluenceScore = total === 0 ? 0.5 : bullish / total;

    const structureBias: AdvancedAnalysis['structureBias'] =
      bullish > bearish + 1 ? 'bullish'
      : bearish > bullish + 1 ? 'bearish'
      : 'neutral';

    return { structureBias, confluenceScore };
  }
}
