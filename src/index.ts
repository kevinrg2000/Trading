import { bootstrap } from './app';
import { logger } from './lib/logger';

void bootstrap().catch((err) => {
  logger.error({ err }, 'Fatal startup error');
  process.exit(1);
});
