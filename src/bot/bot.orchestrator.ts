import { env } from '../config/env';
import { BinanceWsClient } from '../exchange/binance/binance-ws.client';
import { ExecutionService } from '../execution/execution.service';
import { MarketDataService } from '../market-data/market-data.service';
import { logger } from '../lib/logger';
import { RiskEngine } from '../risk/risk-engine';
import { MarketDataRepository } from '../storage/repositories/market-data.repository';
import { StrategyRegistry } from '../strategies/strategy-registry';
import { MarketRegimeClassifier } from '../strategies/regime/market-regime.classifier';
import { BotStateMachine } from './bot.state-machine';

export class BotOrchestrator {
  private readonly state = new BotStateMachine();
  private readonly market = new MarketDataService();
  private readonly dataRepo = new MarketDataRepository();
  private readonly strategies = new StrategyRegistry();
  private readonly regime = new MarketRegimeClassifier();
  private readonly risk = new RiskEngine();
  private readonly execution = new ExecutionService();
  private readonly ws = new BinanceWsClient(env.BINANCE_WS_BASE_URL, env.DEFAULT_SYMBOL, env.DEFAULT_INTERVAL, {
    onKline: async (k) => {
      this.market.onKline(k);
      await this.dataRepo.saveKline(k);
      if (!k.isClosed) return;
      const closes = this.market.kline.latestCloses();
      const highs = this.market.kline.latestHighs();
      const lows = this.market.kline.latestLows();
      const regime = this.regime.classify(closes);
      const signals = this.strategies.strategies.map((s) => s.onMarketData({ regime, closes, highs, lows, latest: k }));
      const buy = signals.filter((s) => s.action === 'BUY').length;
      const sell = signals.filter((s) => s.action === 'SELL').length;
      if (buy === sell) return;
      const action = buy > sell ? 'BUY' : 'SELL';
      const stop = action === 'BUY' ? k.close * 0.99 : k.close * 1.01;
      const qty = this.risk.calcOrderQty(10_000, k.close, stop);
      if (qty <= 0) return;
      const fill = await this.execution.executeSignal(action, k.close, qty);
      logger.info({ action, qty, fill }, 'Paper execution complete');
    },
    onTrade: async (t) => { this.market.onTrade(t); await this.dataRepo.saveTrade(t); },
    onOrderbook: async (o) => { this.market.onOrderbook(o); await this.dataRepo.saveOrderbook(o); },
  });

  start(): void { this.state.start(); this.ws.connect(); }
  stop(): void { this.state.stop(); this.ws.disconnect(); }
  status(): string { return this.state.current; }
}
