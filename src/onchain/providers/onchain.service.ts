import { MockOnchainProvider } from './mock-onchain.provider';
export class OnchainService {
  private readonly provider = new MockOnchainProvider();
  async aggregate(symbol: string) { return this.provider.fetch(symbol); }
}
