import { env } from '../config/env';
import { BinanceWsClient } from '../exchange/binance/binance-ws.client';
import { MarketDataService } from '../market-data/market-data.service';
import { KlineStreamService } from '../market-data/kline-stream.service';
import { TradeStreamService } from '../market-data/trade-stream.service';
import { MarketDataRepository } from '../storage/repositories/market-data.repository';
import { BotStateMachine } from './bot.state-machine';

export class BotOrchestrator {
  private readonly fsm = new BotStateMachine();
  private readonly md = new MarketDataService(new BinanceWsClient(), new KlineStreamService(new MarketDataRepository()), new TradeStreamService());

  start(): string {
    if (this.fsm.status() === 'running') return this.fsm.status();
    this.md.start(env.DEFAULT_SYMBOL, env.DEFAULT_INTERVAL);
    return this.fsm.start();
  }

  stop(): string {
    this.md.stop();
    return this.fsm.stop();
  }

  status(): string {
    return this.fsm.status();
  }
}
