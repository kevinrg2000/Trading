import { env } from '../config/env';
import { LiveBroker } from './live-broker';
import { PaperBroker } from './paper-broker';

export const getBroker = (): PaperBroker | LiveBroker => {
  if (!env.ENABLE_LIVE_TRADING) return new PaperBroker();
  const live = new LiveBroker();
  live.validateActivation();
  return live;
};
