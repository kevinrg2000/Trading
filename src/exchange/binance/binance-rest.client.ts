import { request } from 'undici';
import { env } from '../../config/env';

export class BinanceRestClient {
  async ping(): Promise<boolean> {
    const { statusCode } = await request(`${env.BINANCE_REST_BASE_URL}/api/v3/ping`);
    return statusCode === 200;
  }
}
