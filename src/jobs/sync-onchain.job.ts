import { OnchainService } from '../onchain/providers/onchain.service';

export const runOnchainJob = async (service: OnchainService, symbol: string): Promise<number> => service.sync(symbol);
