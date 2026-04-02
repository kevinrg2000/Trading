import { OnchainProvider } from '../onchain.interface';
export class MockOnchainProvider implements OnchainProvider {
  name = 'mock-onchain';
  async fetch(symbol: string) { return { score: Math.cos(Date.now() / 120_000) * 0.3, payload: { symbol } }; }
}
