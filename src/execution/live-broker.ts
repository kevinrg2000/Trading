import { env } from '../config/env';
import { AppError } from '../lib/errors';

export class LiveBroker {
  validateActivation(): void {
    if (!env.ENABLE_LIVE_TRADING) throw new AppError('Live trading is disabled', 'LIVE_DISABLED');
    if (!env.BINANCE_API_KEY || !env.BINANCE_API_SECRET) throw new AppError('Missing API credentials', 'MISSING_KEYS');
  }
}
