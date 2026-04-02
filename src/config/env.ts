import 'dotenv/config';

const bool = (v: string | undefined, d: boolean): boolean => (v === undefined ? d : v === 'true');
const num = (v: string | undefined, d: number): number => (v === undefined ? d : Number(v));

export const env = {
  NODE_ENV: process.env.NODE_ENV ?? 'development',
  PORT: num(process.env.PORT, 3000),
  LOG_LEVEL: process.env.LOG_LEVEL ?? 'info',
  SUPABASE_URL: process.env.SUPABASE_URL ?? 'http://localhost:54321',
  SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY ?? '',
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY ?? 'dev-service-role-key',
  SUPABASE_DB_URL: process.env.SUPABASE_DB_URL ?? '',
  BINANCE_API_KEY: process.env.BINANCE_API_KEY ?? '',
  BINANCE_API_SECRET: process.env.BINANCE_API_SECRET ?? '',
  BINANCE_WS_BASE_URL: process.env.BINANCE_WS_BASE_URL ?? 'wss://stream.binance.com:9443/stream',
  BINANCE_REST_BASE_URL: process.env.BINANCE_REST_BASE_URL ?? 'https://api.binance.com',
  DEFAULT_SYMBOL: process.env.DEFAULT_SYMBOL ?? 'BTCUSDT',
  DEFAULT_INTERVAL: process.env.DEFAULT_INTERVAL ?? '1m',
  ENABLE_LIVE_TRADING: bool(process.env.ENABLE_LIVE_TRADING, false),
  ENABLE_SENTIMENT: bool(process.env.ENABLE_SENTIMENT, true),
  ENABLE_ONCHAIN: bool(process.env.ENABLE_ONCHAIN, true),
  MAX_DAILY_DRAWDOWN_PCT: num(process.env.MAX_DAILY_DRAWDOWN_PCT, 5),
  MAX_POSITION_RISK_PCT: num(process.env.MAX_POSITION_RISK_PCT, 1),
  PAPER_START_BALANCE: num(process.env.PAPER_START_BALANCE, 10000),
  ATR_PERIOD: num(process.env.ATR_PERIOD, 14),
  TRAILING_STOP_ATR_MULTIPLIER: num(process.env.TRAILING_STOP_ATR_MULTIPLIER, 2),
  MAX_CONCURRENT_POSITIONS: num(process.env.MAX_CONCURRENT_POSITIONS, 3),
  MAX_SYMBOL_EXPOSURE_PCT: num(process.env.MAX_SYMBOL_EXPOSURE_PCT, 40),
  ORDER_FAILURE_THRESHOLD: num(process.env.ORDER_FAILURE_THRESHOLD, 3),
  FLASH_CRASH_THRESHOLD_PCT: num(process.env.FLASH_CRASH_THRESHOLD_PCT, 8),
};

export const validateRequiredEnv = (): void => {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) throw new Error('SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY son obligatorias');
};

export const assertLiveTradingAllowed = (): void => {
  if (env.ENABLE_LIVE_TRADING && (!env.BINANCE_API_KEY || !env.BINANCE_API_SECRET)) throw new Error('ENABLE_LIVE_TRADING=true requiere API keys');
};
