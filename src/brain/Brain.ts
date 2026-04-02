/**
 * Brain — DeepSeek R1 local inference via Ollama.
 *
 * Every tick the bot calls decideTrade() with:
 *   - Latest technical indicators (RSI, MACD, BB as EMA proxy)
 *   - Current open position context (entry, live PnL)
 *   - Order book snapshot (bid/ask depth, top-of-book)
 *   - Last 5 closed trades (short-term memory for self-correction)
 *
 * DeepSeek R1 models emit <think>...</think> reasoning blocks before the
 * JSON answer. These are stripped before parsing to avoid JSON errors.
 */

import { Ollama } from 'ollama';
import { IndicatorSnapshot, OrderBook, TradeRecord } from '../types';
import { TradeHistoryFile } from '../learning/TradeHistoryFile';
import { logger } from '../utils/Logger';

export interface BrainDecision {
  action: 'BUY' | 'SELL' | 'HOLD' | 'EMERGENCY_CLOSE';
  confidence: number; // 0–100
  reason: string;
}

const BRAIN_SYSTEM_PROMPT = `You are a professional crypto scalping assistant. Your job is to analyze market conditions and make precise, data-driven trading decisions.

RULES:
- Respond ONLY with a single JSON object. No extra text.
- Use EMERGENCY_CLOSE only when you detect a strong, confirmed trend reversal that directly threatens an open position.
- Use BUY or SELL only when there is a clear, high-confidence opportunity with multiple confirming signals.
- Default to HOLD when data is ambiguous or insufficient.
- confidence must be an integer from 0 to 100.

REQUIRED JSON FORMAT (exactly):
{"action": "BUY" | "SELL" | "HOLD" | "EMERGENCY_CLOSE", "confidence": <integer 0-100>, "reason": "<brief explanation>"}`;

export class Brain {
  private readonly ollama: InstanceType<typeof Ollama>;
  private readonly model: string;
  private readonly historyFile: TradeHistoryFile;

  constructor(
    historyFile: TradeHistoryFile,
    model = 'deepseek-r1:14b',
    host = 'http://localhost:11434'
  ) {
    this.ollama      = new Ollama({ host });
    this.model       = model;
    this.historyFile = historyFile;
  }

  /**
   * Ask DeepSeek to evaluate current market state and decide the next action.
   *
   * @param indicators   Latest RSI / MACD / BB snapshot
   * @param orderBook    Current order book (depth + top levels)
   * @param openTrade    Active trade for this symbol, or null if none
   * @param currentPrice Latest close price
   */
  async decideTrade(
    indicators: IndicatorSnapshot,
    orderBook: OrderBook,
    openTrade: TradeRecord | null,
    currentPrice: number
  ): Promise<BrainDecision> {
    const recentTrades = await this.historyFile.getLastN(5);
    const userPrompt   = this.buildPrompt(indicators, orderBook, openTrade, currentPrice, recentTrades);

    try {
      const response = await this.ollama.chat({
        model:    this.model,
        messages: [
          { role: 'system', content: BRAIN_SYSTEM_PROMPT },
          { role: 'user',   content: userPrompt },
        ],
        // NOTE: format:'json' causes empty responses on smaller models (e.g. 7b);
        // extractJsonObject() already handles free-form output reliably.
        options: {
          temperature: 0.1,   // low temperature for deterministic decisions
          num_predict: -1,    // unlimited — reasoning models need variable token budgets
        },
      });

      const raw     = response.message.content;
      const cleaned = this.stripThinkTags(raw);
      if (!cleaned) {
        logger.warn('[Brain] Model returned empty content after stripping think tags — defaulting to HOLD');
        return { action: 'HOLD', confidence: 0, reason: 'Brain empty response' };
      }
      const jsonStr = this.extractJsonObject(cleaned);
      const parsed  = JSON.parse(jsonStr) as Partial<BrainDecision>;

      return this.validateDecision(parsed);
    } catch (err) {
      logger.warn('[Brain] Failed to get/parse DeepSeek response — defaulting to HOLD', {
        error: String(err),
      });
      return { action: 'HOLD', confidence: 0, reason: 'Brain error — safe default' };
    }
  }

  // ─── Private helpers ───────────────────────────────────────────────────────

  /**
   * Remove DeepSeek R1 chain-of-thought blocks.
   * These appear as <think>...</think> BEFORE the actual JSON output.
   */
  private stripThinkTags(text: string): string {
    return text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  }

  /**
   * Extract the first JSON object found in the string.
   * Handles cases where the model adds surrounding text despite the format prompt.
   */
  private extractJsonObject(text: string): string {
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) throw new Error(`No JSON object found in Brain response: "${text.slice(0, 200)}"`);
    return match[0];
  }

  private validateDecision(parsed: Partial<BrainDecision>): BrainDecision {
    const validActions = new Set<string>(['BUY', 'SELL', 'HOLD', 'EMERGENCY_CLOSE']);

    const action     = String(parsed.action ?? 'HOLD').toUpperCase();
    const confidence = Number(parsed.confidence ?? 0);
    const reason     = String(parsed.reason ?? '');

    if (!validActions.has(action)) {
      logger.warn(`[Brain] Unknown action "${action}", defaulting to HOLD`);
      return { action: 'HOLD', confidence: 0, reason: `Unknown action: ${action}` };
    }

    const decision: BrainDecision = {
      action:     action as BrainDecision['action'],
      confidence: Math.max(0, Math.min(100, Math.round(confidence))),
      reason,
    };

    logger.info(`[Brain] ${decision.action} (${decision.confidence}%) — ${decision.reason}`);
    return decision;
  }

  private buildPrompt(
    indicators: IndicatorSnapshot,
    orderBook: OrderBook,
    openTrade: TradeRecord | null,
    currentPrice: number,
    recentTrades: TradeRecord[]
  ): string {
    const totalBookDepth = orderBook.bidDepth + orderBook.askDepth;
    const bidPct = totalBookDepth > 0
      ? ((orderBook.bidDepth / totalBookDepth) * 100).toFixed(1)
      : '50.0';

    const orderBookSummary = {
      bidDepth:   orderBook.bidDepth.toFixed(4),
      askDepth:   orderBook.askDepth.toFixed(4),
      bidPct:     bidPct + '% (>50 = buy pressure)',
      topBidPrice: orderBook.bids[0]?.price.toFixed(4) ?? 'N/A',
      topAskPrice: orderBook.asks[0]?.price.toFixed(4) ?? 'N/A',
      spread:     orderBook.asks[0] && orderBook.bids[0]
        ? (orderBook.asks[0].price - orderBook.bids[0].price).toFixed(4)
        : 'N/A',
    };

    const openPositionCtx = openTrade
      ? {
          direction:     openTrade.direction,
          entryPrice:    openTrade.entryPrice,
          currentPrice,
          livePnlUsdt:   (
            (currentPrice - openTrade.entryPrice) *
            openTrade.amount *
            (openTrade.direction === 'BUY' ? 1 : -1)
          ).toFixed(4),
          livePnlPct:    (
            ((currentPrice - openTrade.entryPrice) / openTrade.entryPrice) *
            100 *
            (openTrade.direction === 'BUY' ? 1 : -1)
          ).toFixed(3) + '%',
          sl:            openTrade.slPrice,
          tp:            openTrade.tpPrice,
          openedAt:      new Date(openTrade.openedAt).toISOString(),
        }
      : 'NONE';

    const tradeSummary = recentTrades.length > 0
      ? recentTrades.slice().reverse().map((t, i) => ({
          '#':          i + 1,
          dir:          t.direction,
          pnlUsdt:      (t.pnlUsdt ?? 0).toFixed(4),
          pnlPct:       (t.pnlPct  ?? 0).toFixed(3) + '%',
          closeReason:  t.closeReason ?? 'N/A',
          regime:       t.regime,
        }))
      : 'NO_HISTORY';

    return `CURRENT PRICE: ${currentPrice.toFixed(4)}

TECHNICAL INDICATORS:
- RSI(14):    ${indicators.rsi.toFixed(2)}
- MACD:       ${indicators.macd.toFixed(6)}
- MACD Signal:${indicators.macdSignal.toFixed(6)}
- MACD Hist:  ${indicators.macdHistogram.toFixed(6)}
- EMA (BB Mid/20):  ${indicators.bbMiddle.toFixed(4)}
- BB Upper:   ${indicators.bbUpper.toFixed(4)}
- BB Lower:   ${indicators.bbLower.toFixed(4)}

ORDER BOOK:
${JSON.stringify(orderBookSummary, null, 2)}

OPEN POSITION:
${JSON.stringify(openPositionCtx, null, 2)}

LAST 5 TRADES (oldest → newest):
${JSON.stringify(tradeSummary, null, 2)}

Respond with JSON only.`;
  }
}
