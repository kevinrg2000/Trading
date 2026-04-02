import { env } from '../../config/env';

export class BinanceRestClient {
  async ping(): Promise<boolean> {
    const res = await fetch(`${env.BINANCE_REST_BASE_URL}/api/v3/ping`);
    return res.ok;
  }
}
