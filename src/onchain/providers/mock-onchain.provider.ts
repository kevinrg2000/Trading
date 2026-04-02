import { OnchainProvider } from '../onchain.interface';
export class MockOnchainProvider implements OnchainProvider {
  name = 'mock_onchain';
  async score(): Promise<number> { return 0.05; }
}
