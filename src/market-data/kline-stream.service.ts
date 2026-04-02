import { MarketDataRepository } from '../storage/repositories/market-data.repository';
import { Kline } from '../types/domain';

export class KlineStreamService {
  constructor(private readonly repo: MarketDataRepository) {}
  async persist(kline: Kline): Promise<void> {
    await this.repo.insertKline(kline);
  }
}
