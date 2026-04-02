/* eslint-disable no-console */
export const logger = {
  info: (meta: unknown, msg?: string) => console.log('[INFO]', msg ?? '', meta ?? ''),
  warn: (meta: unknown, msg?: string) => console.warn('[WARN]', msg ?? '', meta ?? ''),
  error: (meta: unknown, msg?: string) => console.error('[ERROR]', msg ?? '', meta ?? ''),
  debug: (meta: unknown, msg?: string) => console.debug('[DEBUG]', msg ?? '', meta ?? ''),
};
