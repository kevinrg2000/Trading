/**
 * TradeHistoryFile — appends closed trade records to a local JSON file.
 *
 * This runs alongside Supabase (TradeLogger) and provides:
 *   1. A fast, offline record of every closed trade.
 *   2. The short-term memory feed for Brain.decideTrade() — last N trades
 *      are passed to DeepSeek so it can "learn" from recent mistakes.
 *
 * File format: a top-level JSON array, appended on every close.
 */

import * as fs   from 'fs/promises';
import * as path from 'path';
import { TradeRecord } from '../types';
import { logger } from '../utils/Logger';

export class TradeHistoryFile {
  private readonly filePath: string;

  constructor(filePath = 'trade_history.json') {
    this.filePath = path.resolve(filePath);
  }

  /** Append a closed trade. Creates the file if it doesn't exist. */
  async append(trade: TradeRecord): Promise<void> {
    const history = await this.readAll();
    history.push(trade);
    await fs.writeFile(this.filePath, JSON.stringify(history, null, 2), 'utf-8');
    logger.debug(`[TradeHistoryFile] Saved trade ${trade.id.slice(0, 8)} (total on disk: ${history.length})`);
  }

  /** Return the most recent N closed trades (oldest first for context prompts). */
  async getLastN(n: number): Promise<TradeRecord[]> {
    const history = await this.readAll();
    return history.slice(-n);
  }

  /** Return total number of saved trades. */
  async count(): Promise<number> {
    const history = await this.readAll();
    return history.length;
  }

  // ─── Private ───────────────────────────────────────────────────────────────

  private async readAll(): Promise<TradeRecord[]> {
    try {
      const raw = await fs.readFile(this.filePath, 'utf-8');
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        logger.warn('[TradeHistoryFile] Unexpected file format — resetting to empty array');
        return [];
      }
      return parsed as TradeRecord[];
    } catch (err: unknown) {
      // File not found or invalid JSON — start fresh
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
        logger.warn('[TradeHistoryFile] Could not read history file', { error: String(err) });
      }
      return [];
    }
  }
}
