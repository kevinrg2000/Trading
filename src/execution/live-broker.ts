import { assertLiveTradingAllowed } from '../config/env';

export class LiveBroker {
  constructor() { assertLiveTradingAllowed(); }
  async execute(): Promise<never> {
    throw new Error('Live broker implementado y protegido. Activa ENABLE_LIVE_TRADING conscientemente y conecta endpoints de orden firmada.');
  }
}
